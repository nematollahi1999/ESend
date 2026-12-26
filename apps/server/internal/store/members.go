package store

// The people of a workspace. Only its owners see or change them.

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

// How many a workspace holds, joined or not, so that one cannot fill the database.
const mostMembers = 100

type Member struct {
	ID    string
	Email string
	Role  Role
	// False until that person has used the app with this address confirmed.
	Joined bool
	You    bool
}

func (s *Store) MembersOf(ctx context.Context, scope Scope) ([]Member, error) {
	if err := scope.RequireOwner(); err != nil {
		return nil, err
	}
	rows, err := s.pool.Query(ctx,
		`select id, email, role, user_id is not null, coalesce(user_id = $2, false) from member
		 where workspace_id = $1 order by created_at, email`, scope.workspaceID, scope.UserID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Member])
}

func roleOf(typed string) (Role, error) {
	if typed != string(Owner) && typed != string(Editor) {
		return "", Refuse(400, "A role is owner or editor.")
	}
	return Role(typed), nil
}

// One plain address. The marks refused here are those a mailer reads as a name or as a list
// of addresses: `a<b@example.com>` would be kept as one address and sent to another.
const part = `[^\s\p{Z}\p{Cc}@<>()\[\]\\,;:"]+`

var address = regexp.MustCompile(`^` + part + `@` + part + `\.` + part + `$`)

// Address is what was typed as an address is kept, or nothing if it is not one address.
func Address(typed string) string {
	email := strings.ToLower(strings.TrimSpace(typed))
	if len(email) > 254 || !utf8.ValidString(email) || !address.MatchString(email) {
		return ""
	}
	return email
}

// AddMember adds an address. The person gets the workspace when they next use the app, so
// nothing here says whether that address has an account. It returns the address, to write
// to it, and whether it was not there before.
func (s *Store) AddMember(ctx context.Context, scope Scope, typed, as string) (string, bool, error) {
	if err := scope.RequireOwner(); err != nil {
		return "", false, err
	}
	email := Address(typed)
	if email == "" {
		return "", false, Refuse(400, "Enter an email address.")
	}
	role, err := roleOf(as)
	if err != nil {
		return "", false, err
	}
	added := false
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		// Locked, so that additions sent together cannot pass the limit.
		if _, err := tx.Exec(ctx, `select 1 from workspace where id = $1 for update`, scope.workspaceID); err != nil {
			return err
		}
		var already bool
		var total int
		if err := tx.QueryRow(ctx,
			`select exists (select 1 from member where workspace_id = $1 and email = $2), (select count(*) from member where workspace_id = $1)`,
			scope.workspaceID, email).Scan(&already, &total); err != nil {
			return err
		}
		if already {
			return nil
		}
		if total >= mostMembers {
			return Refuse(409, fmt.Sprintf("A workspace can have %d members.", mostMembers))
		}
		if _, err := tx.Exec(ctx, `insert into member (workspace_id, email, role) values ($1, $2, $3)`, scope.workspaceID, email, role); err != nil {
			return err
		}
		added = true
		return nil
	})
	return email, added, err
}

var uuid = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

// Removes or changes one member of this workspace, never leaving it without an owner.
func (s *Store) change(ctx context.Context, scope Scope, id string, next Role) error {
	if err := scope.RequireOwner(); err != nil {
		return err
	}
	missing := Refuse(404, "There is no such member.")
	if !uuid.MatchString(id) {
		return missing
	}
	id = strings.ToLower(id)
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		// Locked, so that two owners cannot remove each other at once. The workspace and not
		// its owners' rows: who the owners are may have changed by the time those are free.
		if _, err := tx.Exec(ctx, `select 1 from workspace where id = $1 for update`, scope.workspaceID); err != nil {
			return err
		}
		rows, err := tx.Query(ctx, `select id from member where workspace_id = $1 and role = 'owner' and user_id is not null`, scope.workspaceID)
		if err != nil {
			return err
		}
		owners, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			return err
		}
		// Both conditions, so that an id from another workspace finds nothing.
		var found bool
		if err := tx.QueryRow(ctx, `select exists (select 1 from member where id = $1 and workspace_id = $2)`, id, scope.workspaceID).Scan(&found); err != nil {
			return err
		}
		if !found {
			return missing
		}
		if next != Owner && len(owners) == 1 && slices.Contains(owners, id) {
			return Refuse(409, "A workspace needs an owner. Make someone else an owner first.")
		}
		if next == "" {
			_, err = tx.Exec(ctx, `delete from member where id = $1 and workspace_id = $2`, id, scope.workspaceID)
		} else {
			_, err = tx.Exec(ctx, `update member set role = $3 where id = $1 and workspace_id = $2`, id, scope.workspaceID, next)
		}
		return err
	})
}

func (s *Store) RemoveMember(ctx context.Context, scope Scope, id string) error {
	return s.change(ctx, scope, id, "")
}

func (s *Store) SetRole(ctx context.Context, scope Scope, id, as string) error {
	role, err := roleOf(as)
	if err != nil {
		return err
	}
	return s.change(ctx, scope, id, role)
}
