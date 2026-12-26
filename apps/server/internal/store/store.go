// Package store is every query of a workspace's data.
//
// Who may reach what: every query of a workspace's data takes a Scope, and the only way to
// get one is to be a member of that workspace.
package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Refused is a request that cannot be done, with a message that is written to be shown.
type Refused struct {
	Status  int
	Message string
}

func (r *Refused) Error() string { return r.Message }

func Refuse(status int, message string) error { return &Refused{status, message} }

type Role string

const (
	Owner  Role = "owner"
	Editor Role = "editor"
)

type Scope struct {
	workspaceID string
	UserID      string
	Role        Role
	Slug        string
	Name        string
}

type Store struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Store { return &Store{pool} }

// ScopeFor answers the same for a workspace that is not there and one that is someone else's.
func (s *Store) ScopeFor(ctx context.Context, userID, slug string) (Scope, error) {
	scope := Scope{UserID: userID}
	err := s.pool.QueryRow(ctx,
		`select w.id, m.role, w.slug, w.name from member m join workspace w on w.id = m.workspace_id
		 where m.user_id = $1 and w.slug = $2 and w.status = 'active'`, userID, slug).
		Scan(&scope.workspaceID, &scope.Role, &scope.Slug, &scope.Name)
	if errors.Is(err, pgx.ErrNoRows) {
		return Scope{}, Refuse(404, "There is no such workspace.")
	}
	return scope, err
}

func (s Scope) RequireOwner() error {
	if s.Role != Owner {
		return Refuse(403, "Only an owner of the workspace can do this.")
	}
	return nil
}
