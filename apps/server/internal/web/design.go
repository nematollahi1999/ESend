// The design system, its block styles and the saved sections. What is valid is for the
// renderer to say; what is whose is decided here.
package web

import (
	"encoding/json"

	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

// A saved section is at most this long, so that the list of them all can be sent.
const sectionLimit = 100_000

// Where the pictures that a design names are served.
func (s *Server) imageBases() map[string]string {
	return map[string]string{"asset": s.config.Origin + "/images/", "icon": s.config.Origin + "/icons/"}
}

func (s *Server) designSystem(c *call) error {
	look, err := s.store.LookOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	var whole struct {
		DesignSystem json.RawMessage `json:"designSystem"`
	}
	if err := c.askInTurn("/design-system", map[string]any{"name": c.scope.Name, "designSystem": look.DesignSystem}, &whole); err != nil {
		return err
	}
	return c.json(200, map[string]any{
		"name": c.scope.Name, "designSystem": whole.DesignSystem, "variants": look.Variants,
		"revision": look.Revision, "imageBases": s.imageBases(),
	})
}

func (s *Server) saveDesignSystem(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	var revision string
	if err := json.Unmarshal(wanted["revision"], &revision); err != nil {
		return store.Refuse(400, `"revision" must be text.`)
	}
	var checked struct {
		DesignSystem json.RawMessage   `json:"designSystem"`
		Variants     []json.RawMessage `json:"variants"`
		Images       []string          `json:"images"`
	}
	err = c.askInTurn("/design-system/check", map[string]any{
		"workspaceName": c.scope.Name, "designSystem": wanted["designSystem"], "variants": wanted["variants"],
	}, &checked)
	if err != nil {
		return err
	}
	styles := []store.Style{}
	for _, settings := range checked.Variants {
		var style struct {
			Block string `json:"block"`
			Name  string `json:"name"`
		}
		if err := json.Unmarshal(settings, &style); err != nil {
			return err
		}
		styles = append(styles, store.Style{Block: style.Block, Name: style.Name, Settings: settings})
	}
	next, err := s.store.SaveLook(c.ctx(), c.scope, revision, checked.DesignSystem, styles, checked.Images)
	if err != nil {
		return err
	}
	return c.json(200, map[string]string{"revision": next})
}

func (s *Server) sections(c *call) error {
	all, err := s.store.SectionsOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	if all == nil {
		all = []store.Section{}
	}
	return c.json(200, map[string]any{"sections": all})
}

func (s *Server) addSection(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	var typed string
	// What is not text is no name, and is said to be none.
	json.Unmarshal(wanted["name"], &typed)
	name, err := store.SectionName(typed)
	if err != nil {
		return err
	}
	var checked struct {
		Node   json.RawMessage `json:"node"`
		Fields json.RawMessage `json:"fields"`
		Sample json.RawMessage `json:"sample"`
		Images []string        `json:"images"`
	}
	err = c.askInTurn("/section", map[string]any{"node": wanted["node"], "fields": wanted["fields"], "sample": wanted["sample"]}, &checked)
	if err != nil {
		return err
	}
	if len(checked.Node)+len(checked.Fields)+len(checked.Sample) > sectionLimit {
		return store.Refuse(413, "This section is too large to save.")
	}
	id, err := s.store.AddSection(c.ctx(), c.scope, store.Section{Name: name, Node: checked.Node, Fields: checked.Fields, Sample: checked.Sample}, checked.Images)
	if err != nil {
		return err
	}
	return c.json(201, map[string]string{"id": id})
}

func (s *Server) deleteSection(c *call) error {
	if err := s.store.DeleteSection(c.ctx(), c.scope, c.r.PathValue("id")); err != nil {
		return err
	}
	return c.json(200, struct{}{})
}
