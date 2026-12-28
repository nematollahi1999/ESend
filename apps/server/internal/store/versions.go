package store

// Published versions. One is written once and never changed. Its JSON is carried as it is:
// the renderer made it, and nothing here reads into it.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// How many versions one template may have, so that publishing cannot fill the database.
const mostVersions = 500

func missingVersion() error { return Refuse(404, "There is no such published version.") }

// Published is the part of a version that fills, describes and exports it.
type Published struct {
	Major, Minor                 int
	Schema, JSONSchema           json.RawMessage
	HTML, Text, Subject, Preview string
}

// Version is a published copy of a template and all it was made from.
type Version struct {
	Published
	Title                                  string
	Design, DesignSystem, Variants, Sample json.RawMessage
}

type VersionListed struct {
	Major, Minor int
	At           time.Time
	// The name of who published it. Empty once their account is gone.
	By string
}

// Latest is what the number of the next version is worked out from.
type Latest struct {
	ID           string
	Major, Minor int
	Schema       json.RawMessage
}

func (s *Store) templateID(ctx context.Context, q querier, scope Scope, slug string) (string, error) {
	if !storable(slug) {
		return "", missingTemplate()
	}
	var id string
	err := q.QueryRow(ctx, `select id from template where workspace_id = $1 and slug = $2`, scope.workspaceID, slug).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", missingTemplate()
	}
	return id, err
}

func latestOf(ctx context.Context, q querier, template string) (*Latest, error) {
	var found Latest
	var schema []byte
	err := q.QueryRow(ctx,
		`select id, major, minor, schema from template_version where template_id = $1 order by major desc, minor desc limit 1`, template).
		Scan(&found.ID, &found.Major, &found.Minor, &schema)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	found.Schema = schema
	return &found, err
}

// LatestVersion is nil for a template that was never published.
func (s *Store) LatestVersion(ctx context.Context, scope Scope, slug string) (*Latest, error) {
	template, err := s.templateID(ctx, s.pool, scope, slug)
	if err != nil {
		return nil, err
	}
	return latestOf(ctx, s.pool, template)
}

// AddVersion keeps a new version. Its number was worked out from `after`, the newest there
// was, so it is refused if another was published meanwhile. `images` are the pictures it
// shows, where that is not already known to be the workspace's.
func (s *Store) AddVersion(ctx context.Context, scope Scope, slug string, after *Latest, v Version, images []string) error {
	return unstorable(pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		if err := ownImages(ctx, tx, scope, images); err != nil {
			return err
		}
		template, err := s.templateID(ctx, tx, scope, slug)
		if err != nil {
			return err
		}
		newest, err := latestOf(ctx, tx, template)
		if err != nil {
			return err
		}
		if (newest == nil) != (after == nil) || newest != nil && newest.ID != after.ID {
			return Refuse(409, "Someone published this template just now. Try again.")
		}
		var held int
		if err := tx.QueryRow(ctx, `select count(*) from template_version where template_id = $1`, template).Scan(&held); err != nil {
			return err
		}
		if held >= mostVersions {
			return Refuse(409, fmt.Sprintf("A template can be published %d times.", mostVersions))
		}
		_, err = tx.Exec(ctx,
			`insert into template_version (template_id, major, minor, title, design, design_system, variants, sample, schema, json_schema, html, body, subject, preview, published_by)
			 values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
			template, v.Major, v.Minor, v.Title, v.Design, v.DesignSystem, v.Variants, v.Sample, v.Schema, v.JSONSchema, v.HTML, v.Text, v.Subject, v.Preview, scope.UserID)
		return err
	}))
}

func (s *Store) VersionsOf(ctx context.Context, scope Scope, slug string) ([]VersionListed, error) {
	template, err := s.templateID(ctx, s.pool, scope, slug)
	if err != nil {
		return nil, err
	}
	rows, err := s.pool.Query(ctx,
		`select v.major, v.minor, v.published_at, coalesce(u.name, '') from template_version v
		 left join "user" u on u.id = v.published_by where v.template_id = $1 order by v.major desc, v.minor desc`, template)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[VersionListed])
}

// ReadVersion reads one version with all it was made from.
func (s *Store) ReadVersion(ctx context.Context, scope Scope, slug string, major, minor int) (Version, error) {
	template, err := s.templateID(ctx, s.pool, scope, slug)
	if err != nil {
		return Version{}, err
	}
	v := Version{Published: Published{Major: major, Minor: minor}}
	var design, system, variants, sample, schema, described []byte
	err = s.pool.QueryRow(ctx,
		`select title, design, design_system, variants, sample, schema, json_schema, html, body, subject, preview
		 from template_version where template_id = $1 and major = $2 and minor = $3`, template, major, minor).
		Scan(&v.Title, &design, &system, &variants, &sample, &schema, &described, &v.HTML, &v.Text, &v.Subject, &v.Preview)
	if errors.Is(err, pgx.ErrNoRows) {
		return Version{}, missingVersion()
	}
	v.Design, v.DesignSystem, v.Variants, v.Sample, v.Schema, v.JSONSchema = design, system, variants, sample, schema, described
	return v, err
}

// Newest is the newest version of a template within a major version, or of all of them
// where `major` is 0: what an app is answered from.
func (s *Store) Newest(ctx context.Context, scope Scope, slug string, major int) (Published, error) {
	if !storable(slug) || major > 1<<30 {
		return Published{}, missingVersion()
	}
	var v Published
	var schema, described []byte
	err := s.pool.QueryRow(ctx,
		`select v.major, v.minor, v.schema, v.json_schema, v.html, v.body, v.subject, v.preview
		 from template_version v join template t on t.id = v.template_id
		 where t.workspace_id = $1 and t.slug = $2 and ($3 = 0 or v.major = $3)
		 order by v.major desc, v.minor desc limit 1`, scope.workspaceID, slug, major).
		Scan(&v.Major, &v.Minor, &schema, &described, &v.HTML, &v.Text, &v.Subject, &v.Preview)
	if errors.Is(err, pgx.ErrNoRows) {
		return Published{}, Refuse(404, "There is no published template of this name and version.")
	}
	v.Schema, v.JSONSchema = schema, described
	return v, err
}

type PublishedTemplate struct {
	Name, Title  string
	Major, Minor int
}

// PublishedTemplates lists what an app can ask for, each at its newest version.
func (s *Store) PublishedTemplates(ctx context.Context, scope Scope) ([]PublishedTemplate, error) {
	rows, err := s.pool.Query(ctx,
		`select distinct on (t.slug) t.slug, v.title, v.major, v.minor from template t join template_version v on v.template_id = t.id
		 where t.workspace_id = $1 order by t.slug, v.major desc, v.minor desc`, scope.workspaceID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[PublishedTemplate])
}
