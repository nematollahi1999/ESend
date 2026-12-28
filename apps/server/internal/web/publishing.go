// Publishing, going back and exports, as the builder asks for them. What a version's number
// is and what goes into it is the renderer's to say.
package web

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"

	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

func versionName(major, minor int) string { return fmt.Sprintf("%d.%d.0", major, minor) }

var versionWritten = regexp.MustCompile(`^([1-9]\d{0,8})\.(\d{1,9})\.0$`)

func versionNumber(written string) (major, minor int, err error) {
	parts := versionWritten.FindStringSubmatch(written)
	if parts == nil {
		return 0, 0, store.Refuse(404, "There is no such published version.")
	}
	major, _ = strconv.Atoi(parts[1])
	minor, _ = strconv.Atoi(parts[2])
	return major, minor, nil
}

// What the next number is worked out from, as the renderer is told it.
func before(latest *store.Latest) any {
	if latest == nil {
		return nil
	}
	return map[string]any{"major": latest.Major, "minor": latest.Minor, "schema": latest.Schema}
}

// Publishes the saved draft with the saved look.
func (s *Server) publish(c *call) error {
	if _, err := c.body(); err != nil {
		return err
	}
	name := c.r.PathValue("name")
	latest, err := s.store.LatestVersion(c.ctx(), c.scope, name)
	if err != nil {
		return err
	}
	design, sample, err := s.store.ReadTemplate(c.ctx(), c.scope, name)
	if err != nil {
		return err
	}
	look, err := s.store.LookOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	var made struct {
		Major, Minor int
		Title        string
		Schema       json.RawMessage
		JSONSchema   json.RawMessage
		HTML, Text   string
		Subject      string
		Preview      string
		DesignSystem json.RawMessage
		Images       []string
	}
	err = c.askInTurn("/publish", map[string]any{
		"designSystem": look.DesignSystem, "variants": look.Variants,
		"workspaceName": c.scope.Name, "imageBases": s.imageBases(),
		"name": name, "design": design, "sample": sample, "previous": before(latest),
	}, &made)
	if err != nil {
		return err
	}
	variants, err := json.Marshal(look.Variants)
	if err != nil {
		return err
	}
	version := store.Version{
		Published: store.Published{
			Major: made.Major, Minor: made.Minor, Schema: made.Schema, JSONSchema: made.JSONSchema,
			HTML: made.HTML, Text: made.Text, Subject: made.Subject, Preview: made.Preview,
		},
		Title: made.Title, Design: design, DesignSystem: made.DesignSystem, Variants: variants, Sample: sample,
	}
	if err := s.store.AddVersion(c.ctx(), c.scope, name, latest, version, made.Images); err != nil {
		return err
	}
	return c.json(201, map[string]string{"version": versionName(made.Major, made.Minor)})
}

func (s *Server) versions(c *call) error {
	all, err := s.store.VersionsOf(c.ctx(), c.scope, c.r.PathValue("name"))
	if err != nil {
		return err
	}
	type listed struct {
		Version     string `json:"version"`
		PublishedAt string `json:"publishedAt"`
		PublishedBy string `json:"publishedBy"`
	}
	versions := []listed{}
	for _, v := range all {
		versions = append(versions, listed{versionName(v.Major, v.Minor), v.At.UTC().Format("2006-01-02T15:04:05Z"), v.By})
	}
	return c.json(200, map[string]any{"versions": versions})
}

// Going back: what was published before, published again under a new number. It is copied,
// not made again, so that it is the same email.
func (s *Server) restore(c *call) error {
	if _, err := c.body(); err != nil {
		return err
	}
	name := c.r.PathValue("name")
	latest, err := s.store.LatestVersion(c.ctx(), c.scope, name)
	if err != nil {
		return err
	}
	major, minor, err := versionNumber(c.r.PathValue("version"))
	if err != nil {
		return err
	}
	old, err := s.store.ReadVersion(c.ctx(), c.scope, name, major, minor)
	if err != nil {
		return err
	}
	var next struct{ Major, Minor int }
	if err := c.askInTurn("/next-version", map[string]any{"previous": before(latest), "schema": old.Schema}, &next); err != nil {
		return err
	}
	old.Major, old.Minor = next.Major, next.Minor
	// Its pictures are still there: none that a published version shows can be deleted.
	if err := s.store.AddVersion(c.ctx(), c.scope, name, latest, old, nil); err != nil {
		return err
	}
	return c.json(201, map[string]string{"version": versionName(next.Major, next.Minor)})
}

// A published version as files. Without one named, the newest.
func (s *Server) export(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	name := c.r.PathValue("name")
	latest, err := s.store.LatestVersion(c.ctx(), c.scope, name)
	if err != nil {
		return err
	}
	var target, asked string
	// What is not text is no choice, and is answered as none.
	json.Unmarshal(wanted["target"], &target)
	json.Unmarshal(wanted["version"], &asked)
	if latest == nil {
		return store.Refuse(409, "Publish this template first: an export is of a published version.")
	}
	major, minor := latest.Major, latest.Minor
	if asked != "" {
		if major, minor, err = versionNumber(asked); err != nil {
			return err
		}
	}
	v, err := s.store.ReadVersion(c.ctx(), c.scope, name, major, minor)
	if err != nil {
		return err
	}
	var made struct {
		Files json.RawMessage `json:"files"`
		Notes json.RawMessage `json:"notes"`
	}
	err = c.askInTurn("/export", map[string]any{
		"name": name, "version": versionName(major, minor), "compiled": filling(v.Published),
		"sample": v.Sample, "target": target,
	}, &made)
	if err != nil {
		return err
	}
	return c.json(200, map[string]any{"version": versionName(major, minor), "files": made.Files, "notes": made.Notes})
}

// What filling needs of a published version, as the renderer is sent it.
func filling(v store.Published) map[string]any {
	return map[string]any{"html": v.HTML, "text": v.Text, "subject": v.Subject, "preview": v.Preview, "schema": v.Schema}
}
