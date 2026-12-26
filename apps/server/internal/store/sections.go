package store

// Groups of blocks saved to be inserted again. The renderer checks them.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// How many a workspace may hold, so that one cannot fill the database.
const mostSections = 100

type Section struct {
	ID     string          `json:"id"`
	Name   string          `json:"name"`
	Node   json.RawMessage `json:"node"`
	Fields json.RawMessage `json:"fields"`
	Sample json.RawMessage `json:"sample"`
}

func (s *Store) SectionsOf(ctx context.Context, scope Scope) ([]Section, error) {
	rows, err := s.pool.Query(ctx, `select id, name, node, fields, sample from section where workspace_id = $1 order by created_at, name`, scope.workspaceID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Section])
}

// AddSection keeps a section under a name that no other has. `images` are the ids of the
// pictures it shows.
func (s *Store) AddSection(ctx context.Context, scope Scope, section Section, images []string) (string, error) {
	var id string
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		if err := ownImages(ctx, tx, scope, images); err != nil {
			return err
		}
		var held int
		if err := tx.QueryRow(ctx, `select count(*) from section where workspace_id = $1`, scope.workspaceID).Scan(&held); err != nil {
			return err
		}
		if held >= mostSections {
			return Refuse(409, fmt.Sprintf("A workspace can hold %d saved sections. Delete one first.", mostSections))
		}
		err := tx.QueryRow(ctx,
			`insert into section (workspace_id, name, node, fields, sample) values ($1, $2, $3, $4, $5) on conflict do nothing returning id`,
			scope.workspaceID, section.Name, section.Node, section.Fields, section.Sample).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			return Refuse(409, fmt.Sprintf("A saved section called %s already exists.", section.Name))
		}
		return err
	})
	return id, unstorable(err)
}

func (s *Store) DeleteSection(ctx context.Context, scope Scope, id string) error {
	missing := Refuse(404, "There is no such saved section.")
	if !IsID(id) {
		return missing
	}
	tag, err := s.pool.Exec(ctx, `delete from section where workspace_id = $1 and id = $2`, scope.workspaceID, id)
	if err == nil && tag.RowsAffected() == 0 {
		return missing
	}
	return err
}
