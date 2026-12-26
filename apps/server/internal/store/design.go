package store

// A workspace's design system and its saved block styles, which are saved together. Both are
// carried as the JSON they are: the renderer checks them.

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
)

// Look is a workspace's design system as it is stored, which can be only a part of one or
// nothing: the renderer lays it over the plain one.
type Look struct {
	DesignSystem json.RawMessage
	// A list of styles, in the order they were saved.
	Variants json.RawMessage
	// Changes with every save. "0" where nothing has been stored.
	Revision string
}

// LookOf reads all of it in one statement, so that a revision is never of other values.
func (s *Store) LookOf(ctx context.Context, scope Scope) (Look, error) {
	var values, variants []byte
	var look Look
	err := s.pool.QueryRow(ctx,
		`select coalesce(d.values, '{}'), coalesce(d.revision, 0)::text,
		   coalesce((select jsonb_agg(v.settings order by v.position) from variant v where v.workspace_id = w.id), '[]')
		 from workspace w left join design_system d on d.workspace_id = w.id where w.id = $1`, scope.workspaceID).
		Scan(&values, &look.Revision, &variants)
	look.DesignSystem, look.Variants = values, variants
	return look, err
}

// Style is one saved block style, as the renderer checked it.
type Style struct {
	Block, Name string
	Settings    json.RawMessage
}

// SaveLook replaces the design system and the styles with these, unless someone has saved
// since `revision` was read. `images` are the ids of the pictures the design system shows.
func (s *Store) SaveLook(ctx context.Context, scope Scope, revision string, designSystem json.RawMessage, styles []Style, images []string) (string, error) {
	var next string
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		var current string
		err := tx.QueryRow(ctx, `select coalesce((select revision from design_system where workspace_id = $1), 0)::text`, scope.workspaceID).Scan(&current)
		if err != nil {
			return err
		}
		// As text, so that a revision that is no number is only an old one.
		if current != revision {
			return Refuse(409, "The design system was changed since you opened it. Load it again, then save.")
		}
		if err := ownImages(ctx, tx, scope, images); err != nil {
			return err
		}
		err = tx.QueryRow(ctx,
			`insert into design_system (workspace_id, values) values ($1, $2)
			 on conflict (workspace_id) do update set values = excluded.values, revision = design_system.revision + 1, updated_at = now()
			 returning revision::text`, scope.workspaceID, designSystem).Scan(&next)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `delete from variant where workspace_id = $1`, scope.workspaceID); err != nil {
			return err
		}
		for position, style := range styles {
			if _, err := tx.Exec(ctx, `insert into variant (workspace_id, position, block, name, settings) values ($1, $2, $3, $4, $5)`,
				scope.workspaceID, position, style.Block, style.Name, style.Settings); err != nil {
				return err
			}
		}
		return nil
	})
	return next, unstorable(err)
}
