package store

// The pictures a workspace has uploaded. Their files are in the image storage, under their
// ids. An id is all it takes to fetch one, as emails must, so whether a picture is the
// workspace's own is checked whenever one is named.

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"
)

// What a workspace can hold, so that one cannot fill the storage.
const (
	mostImages     = 100
	mostImageBytes = 50_000_000
)

var idWritten = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

// IsID says whether this is written as the ids of the database are.
func IsID(id string) bool { return idWritten.MatchString(id) }

// One change of a workspace at a time, where one depends on what another writes.
func lock(ctx context.Context, tx pgx.Tx, scope Scope) error {
	_, err := tx.Exec(ctx, `select 1 from workspace where id = $1 for no key update`, scope.workspaceID)
	return err
}

type querier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Refuses the first of these that is not a picture of the workspace, with the same words
// for one that is nowhere and one that is someone else's.
func ownImages(ctx context.Context, q querier, scope Scope, ids []string) error {
	if len(ids) == 0 {
		return nil
	}
	var foreign string
	err := q.QueryRow(ctx,
		`select wanted from unnest($2::text[]) wanted
		 where not exists (select 1 from asset where workspace_id = $1 and id::text = wanted) limit 1`,
		scope.workspaceID, ids).Scan(&foreign)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return unstorable(err)
	}
	// Without saying which: the sender knows what was sent, and nothing else is to be said.
	return Refuse(400, "A picture used here is not one of this workspace's. Upload it, or choose another.")
}

// OwnImages is ownImages for what is only drawn, and not saved.
func (s *Store) OwnImages(ctx context.Context, scope Scope, ids []string) error {
	return ownImages(ctx, s.pool, scope, ids)
}

// Asset is a picture of a workspace.
type Asset struct {
	ID            string
	Name          string
	Width, Height int
	Bytes         int
	Alt           string
}

func (s *Store) AssetsOf(ctx context.Context, scope Scope) ([]Asset, error) {
	rows, err := s.pool.Query(ctx, `select id, name, width, height, bytes, alt from asset where workspace_id = $1 order by created_at, id`, scope.workspaceID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Asset])
}

// RoomForImage says whether the workspace can take one more of this size.
func (s *Store) RoomForImage(ctx context.Context, scope Scope, size int) error {
	return roomForImage(ctx, s.pool, scope, size)
}

func roomForImage(ctx context.Context, q querier, scope Scope, size int) error {
	var held, bytes int
	if err := q.QueryRow(ctx, `select count(*), coalesce(sum(bytes), 0) from asset where workspace_id = $1`, scope.workspaceID).Scan(&held, &bytes); err != nil {
		return err
	}
	if held >= mostImages {
		return Refuse(409, fmt.Sprintf("A workspace can hold %d pictures. Delete one first.", mostImages))
	}
	if bytes+size > mostImageBytes {
		return Refuse(409, fmt.Sprintf("A workspace can hold %d MB of pictures. Delete some first.", mostImageBytes/1_000_000))
	}
	return nil
}

// AddImage notes a picture whose file is stored.
func (s *Store) AddImage(ctx context.Context, scope Scope, image Asset) error {
	return unstorable(pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		if err := roomForImage(ctx, tx, scope, image.Bytes); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `insert into asset (id, workspace_id, name, width, height, bytes) values ($1, $2, $3, $4, $5, $6)`,
			image.ID, scope.workspaceID, image.Name, image.Width, image.Height, image.Bytes)
		return err
	}))
}

// DeleteImage removes a picture that nothing of the workspace shows. `remove` takes its
// file away, and the picture stays listed if that fails, so that it can be tried again.
func (s *Store) DeleteImage(ctx context.Context, scope Scope, id string, remove func() error) error {
	missing := Refuse(404, "There is no such picture.")
	if !IsID(id) {
		return missing
	}
	// Seen through even if who asked has left: once the file is gone, the row has to go.
	ctx = context.WithoutCancel(ctx)
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `delete from asset where workspace_id = $1 and id = $2`, scope.workspaceID, id)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return missing
		}
		used, err := usesOf(ctx, tx, scope, id)
		if err != nil {
			return err
		}
		if len(used) > 0 {
			return Refuse(409, "This picture is shown by "+strings.Join(used, ", ")+". Take it out there first.")
		}
		return remove()
	})
}

// Where a picture is named. The first few are enough to say.
func usesOf(ctx context.Context, tx pgx.Tx, scope Scope, id string) ([]string, error) {
	rows, err := tx.Query(ctx,
		`select 'the design system' from design_system where workspace_id = $1 and values::text ilike $2
		 union all select 'the template ' || t.slug from template t join template_draft d on d.template_id = t.id
		   where t.workspace_id = $1 and d.design::text ilike $2
		 union all select 'the saved section "' || name || '"' from section where workspace_id = $1 and node::text ilike $2
		 -- Emails already sent keep asking for what a published version shows.
		 union all select distinct 'a published version of ' || t.slug from template t join template_version v on v.template_id = t.id
		   where t.workspace_id = $1 and (v.design::text ilike $2 or v.design_system::text ilike $2 or v.variants::text ilike $2)`,
		scope.workspaceID, "%asset:"+id+"%")
	if err != nil {
		return nil, err
	}
	used, err := pgx.CollectRows(rows, pgx.RowTo[string])
	return slices.Clip(used[:min(len(used), 3)]), err
}
