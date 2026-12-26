package web

// An upload whose sender leaves, or whose storage fails, leaves no file that nothing lists:
// such a file would count against no limit. It needs the database of `docker compose up -d`,
// as the store's tests do, and writes only to one named for tests.

import (
	"bytes"
	"context"
	"crypto/rand"
	"errors"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/nematollahi1999/ESend/apps/server/internal/config"
	"github.com/nematollahi1999/ESend/apps/server/internal/db"
	"github.com/nematollahi1999/ESend/apps/server/internal/storage"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

// Keeps files in memory, and does something just after it has taken one.
type takes struct {
	files map[string][]byte
	after func() error
}

func (s *takes) Put(ctx context.Context, key, _ string, data []byte) error {
	if ctx.Err() != nil {
		return ctx.Err()
	}
	s.files[key] = data
	if err := s.after(); err != nil {
		return err
	}
	// As a request over the network would, where its context ends before the answer.
	return ctx.Err()
}
func (s *takes) Get(_ context.Context, key string) ([]byte, error) {
	if data, ok := s.files[key]; ok {
		return data, nil
	}
	return nil, storage.ErrMissing
}
func (s *takes) Delete(ctx context.Context, key string) error {
	if ctx.Err() != nil {
		return ctx.Err()
	}
	delete(s.files, key)
	return nil
}

func TestAnUploadLeavesNoFileThatIsNotListed(t *testing.T) {
	address := os.Getenv("TEST_DATABASE_URL")
	if address == "" {
		address = "postgres://mail:mail@127.0.0.1:5439/mail_test"
	}
	parsed, err := url.Parse(address)
	if err != nil || !strings.Contains(parsed.Path, "_test") {
		t.Fatal("TEST_DATABASE_URL must name a database that is kept for tests")
	}
	background := context.Background()
	pool, err := db.Open(background, address)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := db.Migrate(background, pool); err != nil {
		t.Fatalf("the test database does not answer (docker compose up -d): %v", err)
	}
	name := "upload-" + strings.ToLower(rand.Text())
	var user, workspace string
	if err := pool.QueryRow(background, `insert into "user" (name, email, email_verified) values ('A person', $1, true) returning id`, name+"@example.com").Scan(&user); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(background, `insert into workspace (slug, name) values ($1, 'Uploads') returning id`, name).Scan(&workspace); err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(background, `delete from "user" where id = $1`, user)
	defer pool.Exec(background, `delete from workspace where id = $1`, workspace)
	if _, err := pool.Exec(background, `insert into member (workspace_id, user_id, email, role) values ($1, $2, $3, 'owner')`, workspace, user, name+"@example.com"); err != nil {
		t.Fatal(err)
	}
	data := store.New(pool)
	scope, err := data.ScopeFor(background, user, name)
	if err != nil {
		t.Fatal(err)
	}
	var picture bytes.Buffer
	if err := png.Encode(&picture, image.NewGray(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}

	// One storage for both, as the workspace's list is one.
	files := &takes{files: map[string][]byte{}}
	for what, after := range map[string]func(leave context.CancelFunc) error{
		"the sender leaves":                  func(leave context.CancelFunc) error { leave(); return nil },
		"the storage fails, having taken it": func(context.CancelFunc) error { return errors.New("no answer") },
	} {
		ctx, leave := context.WithCancel(background)
		files.after = func() error { return after(leave) }
		server := New(config.Config{Origin: "http://localhost"}, nil, data, nil, nil, files)
		request := httptest.NewRequestWithContext(ctx, http.MethodPost, "/api/images?name=a.png", bytes.NewReader(picture.Bytes()))
		request.Header.Set("Content-Type", "image/png")
		server.uploadImage(&call{s: server, w: httptest.NewRecorder(), r: request, scope: scope})
		leave()

		listed, err := data.AssetsOf(background, scope)
		if err != nil {
			t.Fatal(err)
		}
		for key := range files.files {
			found := false
			for _, asset := range listed {
				found = found || asset.ID == key
			}
			if !found {
				t.Errorf("%s: a file is left that nothing lists", what)
			}
		}
		for _, asset := range listed {
			if _, kept := files.files[asset.ID]; !kept {
				t.Errorf("%s: a picture is listed whose file is not there", what)
			}
		}
	}
}
