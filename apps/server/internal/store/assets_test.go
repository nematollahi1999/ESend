package store_test

// Images have no address yet (uploading is Milestone 3), so that one workspace's cannot be
// read by another is tested here, against a database.
//
// It needs the database of `docker compose up -d`. It writes only to one named for tests,
// puts its own rows in and takes them out again, and empties nothing.

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"net/url"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nematollahi1999/ESend/apps/server/internal/db"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

var forTests = regexp.MustCompile(`(_test|_test_\w+)$`)

func database(t *testing.T) *pgxpool.Pool {
	t.Helper()
	address := os.Getenv("TEST_DATABASE_URL")
	if address == "" {
		address = "postgres://mail:mail@127.0.0.1:5439/mail_test"
	}
	parsed, err := url.Parse(address)
	if err != nil || !forTests.MatchString(strings.TrimPrefix(parsed.Path, "/")) {
		t.Fatal("TEST_DATABASE_URL must name a database that is kept for tests")
	}
	pool, err := db.Open(context.Background(), address)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	// Not skipped when there is none: a check that does not run proves nothing.
	if err := db.Migrate(context.Background(), pool); err != nil {
		t.Fatalf("the test database does not answer (docker compose up -d): %v", err)
	}
	return pool
}

func random() string {
	raw := make([]byte, 6)
	rand.Read(raw)
	return hex.EncodeToString(raw)
}

type fixture struct {
	t    *testing.T
	pool *pgxpool.Pool
}

// Puts in one row and gives its id. The row is removed when the test ends.
func (f fixture) row(table, insert string, values ...any) string {
	f.t.Helper()
	var id string
	if err := f.pool.QueryRow(context.Background(), insert+" returning id", values...).Scan(&id); err != nil {
		f.t.Fatal(err)
	}
	f.t.Cleanup(func() {
		if _, err := f.pool.Exec(context.Background(), `delete from "`+table+`" where id = $1`, id); err != nil {
			f.t.Error(err)
		}
	})
	return id
}

func (f fixture) user() string {
	return f.row("user", `insert into "user" (name, email, email_verified) values ('A person', $1, true)`, random()+"@example.com")
}

func (f fixture) workspace(status string) (id, slug string) {
	slug = "assets-" + random()
	return f.row("workspace", `insert into workspace (slug, name, status) values ($1, 'Assets', $2)`, slug, status), slug
}

func (f fixture) member(workspace string, user any, role string) {
	f.row("member", `insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, $4)`, workspace, user, random()+"@example.com", role)
}

func (f fixture) asset(workspace, name string) string {
	return f.row("asset", `insert into asset (workspace_id, url, width, height, alt) values ($1, $2, 1, 1, $3)`, workspace, "https://example.com/"+name+".png", name)
}

func alts(assets []store.Asset) []string {
	names := []string{}
	for _, a := range assets {
		names = append(names, a.Alt)
	}
	slices.Sort(names)
	return names
}

func notFound(t *testing.T, what string, err error) {
	t.Helper()
	var refused *store.Refused
	if !errors.As(err, &refused) || refused.Status != 404 || refused.Message != "There is no such workspace." {
		t.Errorf("%s: got %v, want the answer of a workspace that is not there", what, err)
	}
}

func TestImagesOfAWorkspaceAreItsOwn(t *testing.T) {
	ctx := context.Background()
	f := fixture{t, database(t)}
	s := store.New(f.pool)

	owner, editor, other, waiting := f.user(), f.user(), f.user(), f.user()
	mine, mySlug := f.workspace("active")
	theirs, theirSlug := f.workspace("active")
	closed, closedSlug := f.workspace("closed")
	f.member(mine, owner, "owner")
	f.member(mine, editor, "editor")
	f.member(theirs, other, "owner")
	f.member(closed, owner, "owner")
	// Added by address, and not yet claimed by that account.
	f.member(mine, nil, "owner")
	f.asset(mine, "mine-1")
	f.asset(mine, "mine-2")
	f.asset(theirs, "theirs")
	f.asset(closed, "closed")

	for _, c := range []struct {
		who, user, slug string
		role            store.Role
		want            []string
	}{
		{"the owner", owner, mySlug, store.Owner, []string{"mine-1", "mine-2"}},
		{"an editor", editor, mySlug, store.Editor, []string{"mine-1", "mine-2"}},
		{"the other account", other, theirSlug, store.Owner, []string{"theirs"}},
	} {
		scope, err := s.ScopeFor(ctx, c.user, c.slug)
		if err != nil {
			t.Fatalf("%s: %v", c.who, err)
		}
		if scope.Role != c.role || scope.Slug != c.slug {
			t.Errorf("%s: a scope of %s as %s", c.who, scope.Slug, scope.Role)
		}
		assets, err := s.AssetsOf(ctx, scope)
		if err != nil {
			t.Fatalf("%s: %v", c.who, err)
		}
		if got := alts(assets); !slices.Equal(got, c.want) {
			t.Errorf("%s sees %v, want %v", c.who, got, c.want)
		}
	}

	for _, c := range []struct{ what, user, slug string }{
		{"another account's workspace", other, mySlug},
		{"the other way round", owner, theirSlug},
		{"an editor, elsewhere", editor, theirSlug},
		{"someone added by an address that is not claimed", waiting, mySlug},
		{"a workspace that is not active", owner, closedSlug},
		{"a workspace that is not there", owner, "assets-none"},
		{"no name", owner, ""},
	} {
		scope, err := s.ScopeFor(ctx, c.user, c.slug)
		notFound(t, c.what, err)
		// A scope that was refused reads nothing, even if a caller went on with it.
		if assets, _ := s.AssetsOf(ctx, scope); len(assets) != 0 {
			t.Errorf("%s: a refused scope reads %v", c.what, alts(assets))
		}
	}
}

// The person may leave while the file is being removed. The picture must not stay listed
// with its file gone.
func TestADeleteIsFinishedWhenWhoAskedHasLeft(t *testing.T) {
	f := fixture{t, database(t)}
	s := store.New(f.pool)
	owner := f.user()
	workspace, slug := f.workspace("active")
	f.member(workspace, owner, "owner")
	id := f.asset(workspace, "leaving")
	scope, err := s.ScopeFor(context.Background(), owner, slug)
	if err != nil {
		t.Fatal(err)
	}

	ctx, leave := context.WithCancel(context.Background())
	defer leave()
	removed := false
	err = s.DeleteImage(ctx, scope, id, func() error {
		leave()
		removed = true
		return nil
	})
	if err != nil || !removed {
		t.Errorf("removed %v, %v", removed, err)
	}
	if left, _ := s.AssetsOf(context.Background(), scope); len(left) != 0 {
		t.Errorf("still listed: %v", alts(left))
	}
}
