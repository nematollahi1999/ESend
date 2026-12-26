package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"golang.org/x/text/unicode/norm"
)

// How many an account may create, so that one cannot fill the database.
const mostWorkspaces = 20

type Workspace struct {
	Slug string
	Name string
	Role Role
}

func (s *Store) WorkspacesOf(ctx context.Context, userID string) ([]Workspace, error) {
	rows, err := s.pool.Query(ctx,
		`select w.slug, w.name, m.role from member m join workspace w on w.id = m.workspace_id
		 where m.user_id = $1 and w.status = 'active' order by w.created_at, w.slug`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Workspace])
}

// WorkspaceName checks a typed name and returns it as it will be kept.
func WorkspaceName(typed string) (string, error) {
	name := strings.TrimSpace(typed)
	n := utf8.RuneCountInString(name)
	if n == 0 || n > 60 || !utf8.ValidString(name) || strings.ContainsFunc(name, unicode.IsControl) {
		return "", Refuse(400, "Give the workspace a name of 1 to 60 characters.")
	}
	return name, nil
}

var notWord = regexp.MustCompile(`[^a-z0-9]+`)

// The name, then letters by chance: an address never says whether someone else has the name.
func slugFor(name string) string {
	words := strings.Trim(notWord.ReplaceAllString(strings.ToLower(norm.NFKD.String(name)), "-"), "-")
	if len(words) > 40 {
		words = words[:40]
	}
	if words == "" {
		words = "workspace"
	}
	chance := make([]byte, 4)
	rand.Read(chance)
	return words + "-" + hex.EncodeToString(chance)
}

// CreateWorkspace takes a name that WorkspaceName has passed.
func (s *Store) CreateWorkspace(ctx context.Context, userID, email, name string, designSystem json.RawMessage) (string, error) {
	slug := slugFor(name)
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		// One at a time for each account, so that requests sent together cannot pass the limit.
		if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, userID); err != nil {
			return err
		}
		var made int
		if err := tx.QueryRow(ctx, `select count(*) from workspace where created_by = $1`, userID).Scan(&made); err != nil {
			return err
		}
		if made >= mostWorkspaces {
			return Refuse(409, fmt.Sprintf("An account can create %d workspaces.", mostWorkspaces))
		}
		var id string
		if err := tx.QueryRow(ctx, `insert into workspace (slug, name, created_by) values ($1, $2, $3) returning id`, slug, name, userID).Scan(&id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, 'owner')`, id, userID, strings.ToLower(email)); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `insert into design_system (workspace_id, values) values ($1, $2)`, id, designSystem)
		return err
	})
	return slug, err
}

// Claim gives a person the workspaces they were added to by address. Only for someone who
// has confirmed that the address is theirs.
func (s *Store) Claim(ctx context.Context, userID, email string) error {
	_, err := s.pool.Exec(ctx, `update member set user_id = $1 where email = $2 and user_id is null`, userID, strings.ToLower(email))
	return err
}

// DesignSystemOf is what is stored, as it is. The renderer lays it over the plain one.
func (s *Store) DesignSystemOf(ctx context.Context, scope Scope) (json.RawMessage, error) {
	var values []byte
	err := s.pool.QueryRow(ctx, `select coalesce((select values from design_system where workspace_id = $1), '{}')`, scope.workspaceID).Scan(&values)
	return values, err
}

func (s *Store) MergeFieldsOf(ctx context.Context, scope Scope) (json.RawMessage, error) {
	var fields []byte
	err := s.pool.QueryRow(ctx, `select merge_fields from workspace where id = $1`, scope.workspaceID).Scan(&fields)
	return fields, err
}

// Asset is an image of a workspace. They are uploaded from Milestone 3.
type Asset struct {
	ID            string
	URL           string
	Width, Height int
	Alt           string
}

func (s *Store) AssetsOf(ctx context.Context, scope Scope) ([]Asset, error) {
	rows, err := s.pool.Query(ctx, `select id, url, width, height, alt from asset where workspace_id = $1 order by created_at`, scope.workspaceID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Asset])
}
