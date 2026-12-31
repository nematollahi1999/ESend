// The builder's addresses. They answer with the same shapes as the command line's server,
// with a workspace's slug where that one has a folder's name.
package web

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/nematollahi1999/ESend/apps/server/internal/limit"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

// A request of the builder is at most this long.
const bodyLimit = 1_000_000

func tooLargeOr(err error, message string) error {
	var large *http.MaxBytesError
	if errors.As(err, &large) {
		return store.Refuse(413, "That is too large.")
	}
	return store.Refuse(400, message)
}

// The body of a request that changes something: a JSON object, its values left as they are.
func (c *call) body() (map[string]json.RawMessage, error) {
	if !strings.HasPrefix(c.r.Header.Get("Content-Type"), "application/json") {
		return nil, store.Refuse(415, "Send JSON.")
	}
	raw, err := io.ReadAll(http.MaxBytesReader(c.w, c.r.Body, bodyLimit))
	if err != nil {
		return nil, tooLargeOr(err, "The request could not be read.")
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil || object == nil {
		if json.Valid(raw) {
			return nil, store.Refuse(400, "Send a JSON object.")
		}
		return nil, store.Refuse(400, "The request is not valid JSON.")
	}
	return object, nil
}

// Asks the renderer to work on a design. It draws everyone's on one thread, so one account
// has one such question there at a time and cannot fill the queue in front of the others.
func (c *call) askInTurn(path string, question, answer any) error {
	done, err := c.s.turns.Take(c.ctx(), c.user.ID)
	if errors.Is(err, limit.ErrFull) {
		return store.Refuse(429, "Too much at once. Wait a moment, then try again.")
	}
	if err != nil {
		return err
	}
	defer done()
	// The renderer goes on with a question whose asker has left, so the turn is held until
	// it answers, or until the client gives up on it.
	return c.s.render.Ask(context.WithoutCancel(c.ctx()), path, question, answer)
}

func (s *Server) session(c *call) error {
	if c.user == nil {
		return c.json(200, nil)
	}
	return c.json(200, map[string]any{"user": c.user})
}

type named struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type listed struct {
	Name    string `json:"name"`
	Visual  bool   `json:"visual"`
	Shared  bool   `json:"shared"`
	Subject string `json:"subject"`
	Updated string `json:"updated"`
}

func (s *Server) templates(c *call) error {
	all, err := s.store.WorkspacesOf(c.ctx(), c.user.ID)
	if err != nil {
		return err
	}
	workspaces := []named{}
	for _, w := range all {
		workspaces = append(workspaces, named{w.Slug, w.Name})
	}
	saved, err := s.store.TemplatesOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	templates := []listed{}
	for _, t := range saved {
		templates = append(templates, listed{t.Name, true, false, t.Subject, t.Updated.UTC().Format("2006-01-02T15:04:05.000Z")})
	}
	// A workspace has nowhere to keep starting points of its own yet.
	var starters struct {
		Starters json.RawMessage `json:"starters"`
	}
	if err := s.render.Ask(c.ctx(), "/starters", struct{}{}, &starters); err != nil {
		return err
	}
	return c.json(200, map[string]any{
		"workspace": named{c.scope.Slug, c.scope.Name}, "workspaces": workspaces,
		"templates": templates, "starters": starters.Starters,
	})
}

// What the renderer gives back of a design it has checked.
type checked struct {
	Name    string          `json:"name"`
	Title   string          `json:"title"`
	Subject string          `json:"subject"`
	Design  json.RawMessage `json:"design"`
	Sample  json.RawMessage `json:"sample"`
	Images  []string        `json:"images"`
}

func (c checked) design() store.Design {
	return store.Design{Title: c.Title, Subject: c.Subject, JSON: c.Design, Images: c.Images}
}

func (s *Server) newDesign(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	var made checked
	if err := s.render.Ask(c.ctx(), "/new", map[string]any{"name": wanted["name"], "starter": wanted["starter"]}, &made); err != nil {
		return err
	}
	if err := s.store.CreateTemplate(c.ctx(), c.scope, made.Name, made.design(), made.Sample); err != nil {
		return err
	}
	return c.json(201, map[string]string{"name": made.Name})
}

func (s *Server) openDesign(c *call) error {
	design, sample, err := s.store.ReadTemplate(c.ctx(), c.scope, c.r.PathValue("name"))
	if err != nil {
		return err
	}
	var opened checked
	if err := c.askInTurn("/open", map[string]any{"design": design}, &opened); err != nil {
		return err
	}
	fields, err := s.store.MergeFieldsOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	look, err := s.store.LookOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	return c.json(200, map[string]any{"design": opened.Design, "sample": sample, "mergeFields": fields, "variants": look.Variants})
}

func (s *Server) saveDesign(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	var saved checked
	if err := c.askInTurn("/check", map[string]any{"design": wanted["design"], "sample": wanted["sample"]}, &saved); err != nil {
		return err
	}
	if err := s.store.SaveTemplate(c.ctx(), c.scope, c.r.PathValue("name"), saved.design(), wanted["sample"]); err != nil {
		return err
	}
	return c.json(200, map[string]bool{"saved": true})
}

// Draws a design that may not be saved, with the saved design system and styles or with
// ones that are not saved either.
func (s *Server) renderDraft(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	look, err := s.store.LookOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	given := func(key string, stored json.RawMessage) json.RawMessage {
		if value, ok := wanted[key]; ok && string(value) != "null" {
			return value
		}
		return stored
	}
	var drawn map[string]json.RawMessage
	err = c.askInTurn("/render", map[string]any{
		"designSystem": given("designSystem", look.DesignSystem), "variants": given("variants", look.Variants),
		"workspaceName": c.scope.Name, "imageBases": s.imageBases(),
		"name": wanted["name"], "design": wanted["design"], "sample": wanted["sample"],
	}, &drawn)
	if err != nil {
		return err
	}
	// The pictures that were drawn. None of another workspace is shown to this one.
	var images []string
	if err := json.Unmarshal(drawn["images"], &images); err != nil {
		return err
	}
	if err := s.store.OwnImages(c.ctx(), c.scope, images); err != nil {
		return err
	}
	delete(drawn, "images")
	return c.json(200, drawn)
}

const builderPage = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Email builder</title>
<link rel="stylesheet" href="/builder/app.css">
</head>
<body>
<div id="app"></div>
<noscript><p>The email builder needs JavaScript.</p></noscript>
<script type="module" src="/builder/app.js"></script>
</body>
</html>
`

func (s *Server) builder(c *call) error {
	c.w.Header().Set("Content-Type", "text/html; charset=utf-8")
	io.WriteString(c.w, builderPage)
	return nil
}

// The name of a font the builder's build copies in. It has no dot or slash before the
// ending, so it cannot name a file anywhere else.
var fontName = regexp.MustCompile(`^[a-z0-9-]+\.woff2$`)

// Only the script, the stylesheet and the fonts of the built builder are ever served.
func (s *Server) builderFile(w http.ResponseWriter, r *http.Request) {
	file := r.PathValue("file")
	switch {
	case fontName.MatchString(file):
		// Not every system knows the type, and a browser is told not to guess.
		w.Header().Set("Content-Type", "font/woff2")
	case file != "app.js" && file != "app.css":
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "no-cache")
	http.ServeFile(w, r, filepath.Join(s.config.BuilderDir, file))
}
