// The API that apps call (PRD section 11). Requests fill published versions; nothing is
// ever compiled for them. What they send is never logged.
package web

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/nematollahi1999/ESend/apps/server/internal/limit"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

const (
	apiPath = "/api/v1/"
	// What one key may ask in a minute.
	callsAMinute = 600
)

// The workspace that the request's key opens.
func (c *call) openWithKey() error {
	key, found := strings.CutPrefix(c.r.Header.Get("Authorization"), "Bearer ")
	if !found {
		key = ""
	}
	scope, id, err := c.s.store.ScopeForKey(c.ctx(), key)
	if err != nil {
		return err
	}
	if c.s.config.RateLimit && !c.s.calls.Allow(id) {
		c.w.Header().Set("Retry-After", "60")
		return store.Refuse(http.StatusTooManyRequests, "Too many requests with this key. Wait a minute.")
	}
	c.scope = scope
	return nil
}

func (s *Server) apiTemplates(c *call) error {
	all, err := s.store.PublishedTemplates(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	type listed struct {
		Name    string `json:"name"`
		Title   string `json:"title"`
		Version string `json:"version"`
	}
	templates := []listed{}
	for _, t := range all {
		templates = append(templates, listed{t.Name, t.Title, versionName(t.Major, t.Minor)})
	}
	return c.json(200, map[string]any{"templates": templates})
}

func majorWritten(written string) (int, error) {
	major, err := strconv.Atoi(written)
	if err != nil || major < 1 {
		return 0, store.Refuse(400, `"version" is a major version, a whole number such as 1.`)
	}
	return major, nil
}

func (s *Server) apiSchema(c *call) error {
	major := 0
	if c.r.URL.Query().Has("version") {
		var err error
		if major, err = majorWritten(c.r.URL.Query().Get("version")); err != nil {
			return err
		}
	}
	v, err := s.store.Newest(c.ctx(), c.scope, c.r.PathValue("name"), major)
	if err != nil {
		return err
	}
	return c.json(200, v.JSONSchema)
}

func (s *Server) apiRender(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	major := 0
	if written, ok := wanted["version"]; ok && string(written) != "null" {
		if major, err = majorWritten(string(written)); err != nil {
			return err
		}
	}
	v, err := s.store.Newest(c.ctx(), c.scope, c.r.PathValue("name"), major)
	if err != nil {
		return err
	}
	data, ok := wanted["data"]
	if !ok {
		data = json.RawMessage(`{}`)
	}
	var drawn struct {
		Subject string          `json:"subject"`
		Preview string          `json:"preview"`
		HTML    string          `json:"html"`
		Text    string          `json:"text"`
		Issues  json.RawMessage `json:"issues"`
	}
	// One at a time for a workspace, so that one app cannot hold up everyone's.
	done, err := s.apiTurns.Take(c.ctx(), c.scope.Slug)
	if errors.Is(err, limit.ErrFull) {
		c.w.Header().Set("Retry-After", "1")
		return store.Refuse(http.StatusTooManyRequests, "Too many requests at once. Try again in a moment.")
	}
	if err != nil {
		return err
	}
	defer done()
	if err := s.render.Ask(context.WithoutCancel(c.ctx()), "/fill", map[string]any{"compiled": filling(v), "data": data}, &drawn); err != nil {
		return err
	}
	if drawn.Issues != nil {
		return c.json(http.StatusUnprocessableEntity, map[string]any{"error": "The data does not match the template's fields.", "issues": drawn.Issues})
	}
	return c.json(200, map[string]any{
		"subject": drawn.Subject, "preview": drawn.Preview, "html": drawn.HTML, "text": drawn.Text,
		"version": versionName(v.Major, v.Minor),
	})
}
