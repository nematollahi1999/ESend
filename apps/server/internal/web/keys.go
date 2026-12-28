// The page where an owner makes and revokes the keys of a workspace.
package web

import (
	"errors"

	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

type keysData struct {
	Workspace store.Scope
	Keys      []store.Key
	// A key just made. This answer is the only place it is ever shown.
	Made, Done, Message, Name string
	Origin                    string
}

func (c *call) keysView(status int, data keysData) error {
	keys, err := c.s.store.KeysOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	data.Workspace, data.Keys, data.Origin = c.scope, keys, c.s.config.Origin
	return c.page(status, "keys", "API keys of "+c.scope.Name, data)
}

func (s *Server) keys(c *call) error { return c.keysView(200, keysData{}) }

func (s *Server) addKey(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	typed := field("name")
	key, err := s.store.AddKey(c.ctx(), c.scope, typed)
	var refused *store.Refused
	if errors.As(err, &refused) {
		return c.keysView(refused.Status, keysData{Name: typed, Message: refused.Message})
	}
	if err != nil {
		return err
	}
	return c.keysView(200, keysData{Made: key})
}

func (s *Server) revokeKey(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	if err := s.store.RevokeKey(c.ctx(), c.scope, field("id")); err != nil {
		return err
	}
	return c.keysView(200, keysData{Done: "Revoked the key."})
}
