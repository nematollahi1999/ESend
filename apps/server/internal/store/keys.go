package store

// The keys that apps call the API with. A key is 32 random bytes, so a fast hash of it is
// enough: there is nothing to guess.

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

const (
	keyPrefix = "esk_"
	// How much of a key is kept to tell it from others.
	shownOfKey = 9
	// How many working keys a workspace may have.
	mostKeys = 20
)

type Key struct {
	ID, Name, First string
	Created         time.Time
	LastUsed        *time.Time
	Revoked         *time.Time
}

func (s *Store) KeysOf(ctx context.Context, scope Scope) ([]Key, error) {
	rows, err := s.pool.Query(ctx,
		`select id, name, first, created_at, last_used_at, revoked_at from api_key where workspace_id = $1
		 order by revoked_at is not null, created_at desc, id limit 100`, scope.workspaceID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Key])
}

// AddKey makes a key and gives it back: the one time it is whole.
func (s *Store) AddKey(ctx context.Context, scope Scope, name string) (string, error) {
	name = strings.TrimSpace(name)
	if !storable(name) || name == "" || utf8.RuneCountInString(name) > 60 {
		return "", Refuse(400, "Name the key, in at most 60 characters.")
	}
	random := make([]byte, 32)
	rand.Read(random)
	key := keyPrefix + base64.RawURLEncoding.EncodeToString(random)
	hash := sha256.Sum256([]byte(key))
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if err := lock(ctx, tx, scope); err != nil {
			return err
		}
		var held int
		if err := tx.QueryRow(ctx, `select count(*) from api_key where workspace_id = $1 and revoked_at is null`, scope.workspaceID).Scan(&held); err != nil {
			return err
		}
		if held >= mostKeys {
			return Refuse(409, "A workspace can have 20 working keys. Revoke one first.")
		}
		_, err := tx.Exec(ctx, `insert into api_key (workspace_id, name, first, hash) values ($1, $2, $3, $4)`,
			scope.workspaceID, name, key[:shownOfKey], hash[:])
		return err
	})
	if err != nil {
		return "", err
	}
	return key, nil
}

func (s *Store) RevokeKey(ctx context.Context, scope Scope, id string) error {
	missing := Refuse(404, "There is no such key.")
	if !IsID(id) {
		return missing
	}
	tag, err := s.pool.Exec(ctx, `update api_key set revoked_at = coalesce(revoked_at, now()) where workspace_id = $1 and id = $2`, scope.workspaceID, id)
	if err == nil && tag.RowsAffected() == 0 {
		return missing
	}
	return err
}

// ScopeForKey is the workspace a key opens, and the key's id. The scope has no person.
func (s *Store) ScopeForKey(ctx context.Context, key string) (Scope, string, error) {
	wrong := Refuse(401, "The API key is missing, wrong or revoked.")
	if !strings.HasPrefix(key, keyPrefix) || len(key) > 100 {
		return Scope{}, "", wrong
	}
	hash := sha256.Sum256([]byte(key))
	var scope Scope
	var id string
	var stale bool
	err := s.pool.QueryRow(ctx,
		`select w.id, w.slug, w.name, k.id, coalesce(k.last_used_at < now() - interval '1 minute', true)
		 from api_key k join workspace w on w.id = k.workspace_id
		 where k.hash = $1 and k.revoked_at is null and w.status = 'active'`, hash[:]).
		Scan(&scope.workspaceID, &scope.Slug, &scope.Name, &id, &stale)
	if errors.Is(err, pgx.ErrNoRows) {
		return Scope{}, "", wrong
	}
	// Written at most once a minute, not for every request.
	if err == nil && stale {
		_, err = s.pool.Exec(ctx, `update api_key set last_used_at = now() where id = $1`, id)
	}
	return scope, id, err
}
