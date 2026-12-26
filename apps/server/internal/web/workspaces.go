package web

import (
	"encoding/json"
	"errors"
	"regexp"

	"github.com/nematollahi1999/ESend/apps/server/internal/mail"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

type homeData struct {
	Workspaces    []store.Workspace
	Name, Problem string
}

func (c *call) homeView(status int, name, problem string) error {
	if c.user == nil {
		return c.page(status, "home", "Email templates", homeData{})
	}
	all, err := c.s.store.WorkspacesOf(c.ctx(), c.user.ID)
	if err != nil {
		return err
	}
	return c.page(status, "home", "Your workspaces", homeData{all, name, problem})
}

func (s *Server) home(c *call) error { return c.homeView(200, "", "") }

func (s *Server) createWorkspace(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	typed := field("name")
	var slug string
	err = func() error {
		name, err := store.WorkspaceName(typed)
		if err != nil {
			return err
		}
		// The plain design system, with the workspace's name as its brand.
		var plain struct {
			DesignSystem json.RawMessage `json:"designSystem"`
		}
		if err := s.render.Ask(c.ctx(), "/design-system", map[string]string{"name": name}, &plain); err != nil {
			return err
		}
		slug, err = s.store.CreateWorkspace(c.ctx(), c.user.ID, c.user.Email, name, plain.DesignSystem)
		return err
	}()
	var refused *store.Refused
	if errors.As(err, &refused) {
		return c.homeView(refused.Status, typed, refused.Message)
	}
	if err != nil {
		return err
	}
	// On to setting up its look. A redirect also means that loading the page again does not
	// make a second one.
	return c.redirect("/builder#/" + slug + "/~setup")
}

type membersData struct {
	Workspace   store.Scope
	Members     []store.Member
	Done        string
	Message     string
	Adding      bool
	Email, Role string
	// The member a problem is about, and whether it has no row to be said in.
	About     string
	Elsewhere bool
}

func (c *call) membersView(status int, data membersData) error {
	members, err := c.s.store.MembersOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	data.Workspace, data.Members = c.scope, members
	data.Elsewhere = data.About != ""
	for _, member := range members {
		if member.ID == data.About {
			data.Elsewhere = false
		}
	}
	return c.page(status, "members", "Members of "+c.scope.Name, data)
}

func (s *Server) members(c *call) error { return c.membersView(200, membersData{}) }

var breaks = regexp.MustCompile(`[\p{Cc}\p{Zl}\p{Zp}]+`)

// The note to someone who was added. It is the same whether or not the address has an
// account, and the owner is not told whether it was sent.
func (c *call) tellAdded(to string) {
	if !c.s.notes.May(c.user.ID, to, c.scope.Slug) {
		return
	}
	// On one line, so that a name cannot write paragraphs of its own into the email.
	name := breaks.ReplaceAllString(c.scope.Name, " ")
	c.s.mail.Send(mail.Note{
		To:      to,
		Subject: "You were added to a workspace",
		// By their confirmed address: a name can be any text.
		Text: []string{c.user.Email + ` added you to the workspace "` + name + `".`, "To open it, sign in with this email address, or sign up with it."},
		Link: &mail.Link{Label: "Open the site", URL: c.s.config.Origin},
	})
}

func (s *Server) addMember(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	typed, role := field("email"), field("role")
	email, added, err := s.store.AddMember(c.ctx(), c.scope, typed, role)
	var refused *store.Refused
	if errors.As(err, &refused) {
		return c.membersView(refused.Status, membersData{Adding: true, Email: typed, Role: role, Message: refused.Message})
	}
	if err != nil {
		return err
	}
	if !added {
		return c.membersView(200, membersData{Done: email + " is already a member."})
	}
	c.tellAdded(email)
	return c.membersView(200, membersData{Done: "Added " + email + "."})
}

// Changes or removes one member, and says how it went.
func (s *Server) changeMember(c *call, apply func(id string) error, done func(email string) string, leaves func(you bool) bool) error {
	id := c.r.PostForm.Get("id")
	before, err := s.store.MembersOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	var found store.Member
	for _, member := range before {
		if member.ID == id {
			found = member
		}
	}
	err = apply(id)
	var refused *store.Refused
	if errors.As(err, &refused) {
		return c.membersView(refused.Status, membersData{About: id, Message: refused.Message})
	}
	if err != nil {
		return err
	}
	// Someone who is no longer an owner may not see this page.
	if leaves(found.You) {
		return c.redirect("/")
	}
	email := found.Email
	if email == "" {
		email = "the member"
	}
	return c.membersView(200, membersData{Done: done(email)})
}

func (s *Server) setRole(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	role := field("role")
	return s.changeMember(c,
		func(id string) error { return s.store.SetRole(c.ctx(), c.scope, id, role) },
		func(email string) string { return "Saved the role of " + email + "." },
		func(you bool) bool { return you && role != string(store.Owner) })
}

func (s *Server) removeMember(c *call) error {
	if _, err := c.form(); err != nil {
		return err
	}
	return s.changeMember(c,
		func(id string) error { return s.store.RemoveMember(c.ctx(), c.scope, id) },
		func(email string) string { return "Removed " + email + "." },
		func(you bool) bool { return you })
}
