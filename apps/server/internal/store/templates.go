package store

// A workspace's templates. Each has one draft, which the builder edits; what apps are sent
// are its published versions (versions.go). A design and its sample data are carried as the JSON they are:
// the renderer checks them, and nothing here reads into them.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// How many a workspace may hold, so that one cannot fill the database.
const mostTemplates = 200

func missingTemplate() error { return Refuse(404, "There is no such template.") }

type Listed struct {
	Name    string
	Subject string
	Updated time.Time
}

// Design is what the list and a save need to know of a checked design.
type Design struct {
	Title, Subject string
	JSON           json.RawMessage
	// The ids of the uploaded pictures it shows.
	Images []string
}

// TemplatesOf gives the start of each subject only: one can be as large as a design, and
// this is a list of all of them.
func (s *Store) TemplatesOf(ctx context.Context, scope Scope) ([]Listed, error) {
	rows, err := s.pool.Query(ctx,
		`select t.slug, left(t.subject, 200), d.updated_at from template t join template_draft d on d.template_id = t.id
		 where t.workspace_id = $1 order by t.slug`, scope.workspaceID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Listed])
}

func (s *Store) ReadTemplate(ctx context.Context, scope Scope, slug string) (design, sample json.RawMessage, err error) {
	if !storable(slug) {
		return nil, nil, missingTemplate()
	}
	var d, m []byte
	err = s.pool.QueryRow(ctx,
		`select d.design, d.sample from template t join template_draft d on d.template_id = t.id
		 where t.workspace_id = $1 and t.slug = $2`, scope.workspaceID, slug).Scan(&d, &m)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, missingTemplate()
	}
	return d, m, err
}

func (s *Store) CreateTemplate(ctx context.Context, scope Scope, slug string, design Design, sample json.RawMessage) error {
	return unstorable(pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		var held int
		if err := tx.QueryRow(ctx, `select count(*) from template where workspace_id = $1`, scope.workspaceID).Scan(&held); err != nil {
			return err
		}
		if held >= mostTemplates {
			return Refuse(409, fmt.Sprintf("A workspace can hold %d templates.", mostTemplates))
		}
		var id string
		err := tx.QueryRow(ctx, `insert into template (workspace_id, slug, title, subject) values ($1, $2, $3, $4) on conflict do nothing returning id`,
			scope.workspaceID, slug, design.Title, design.Subject).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			return Refuse(409, fmt.Sprintf("A template called %s already exists.", slug))
		}
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `insert into template_draft (template_id, design, sample, edited_by) values ($1, $2, $3, $4)`, id, design.JSON, sample, scope.UserID)
		return err
	}))
}

func (s *Store) SaveTemplate(ctx context.Context, scope Scope, slug string, design Design, sample json.RawMessage) error {
	if !storable(slug) {
		return missingTemplate()
	}
	return unstorable(pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		if err := ownImages(ctx, tx, scope, design.Images); err != nil {
			return err
		}
		var id string
		err := tx.QueryRow(ctx, `update template set title = $3, subject = $4 where workspace_id = $1 and slug = $2 returning id`,
			scope.workspaceID, slug, design.Title, design.Subject).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			return missingTemplate()
		}
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `update template_draft set design = $2, sample = $3, edited_by = $4, updated_at = now() where template_id = $1`,
			id, design.JSON, sample, scope.UserID)
		return err
	}))
}
