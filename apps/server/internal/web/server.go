// Package web is the public face of the app: its routes, who may reach each of them, and
// what it answers.
package web

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"

	"github.com/nematollahi1999/ESend/apps/server/internal/auth"
	"github.com/nematollahi1999/ESend/apps/server/internal/config"
	"github.com/nematollahi1999/ESend/apps/server/internal/limit"
	"github.com/nematollahi1999/ESend/apps/server/internal/logx"
	"github.com/nematollahi1999/ESend/apps/server/internal/mail"
	"github.com/nematollahi1999/ESend/apps/server/internal/render"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

//go:embed pages/*.html static/web.css
var files embed.FS

type Server struct {
	config config.Config
	auth   *auth.Service
	store  *store.Store
	render *render.Client
	mail   *mail.Mailer
	tries  *limit.Limiter
	notes  *limit.Notes
	// Whose turn it is at the renderer, by account.
	turns *limit.Turns
}

func New(c config.Config, a *auth.Service, s *store.Store, r *render.Client, m *mail.Mailer) *Server {
	return &Server{config: c, auth: a, store: s, render: r, mail: m, tries: limit.New(3, 10*time.Second), notes: limit.NewNotes(), turns: limit.NewTurns(8)}
}

// Who may reach a route.
type Access string

const (
	Public   Access = "public"
	SignedIn Access = "signed-in"
	// Member routes are about one workspace, which the caller belongs to.
	Member Access = "member"
	Owner  Access = "owner"
)

type handler func(*call) error

// Route is one thing the server answers. There is no other way to add one, so that the
// table says all there is, and who may reach it.
type Route struct {
	Method string `json:"method"`
	Path   string `json:"path"`
	Access Access `json:"access"`
	// Without a workspace in the address, this one takes the person's first.
	firstWorkspace bool
	handle         handler
}

func (s *Server) Routes() []Route {
	return []Route{
		{Method: "GET", Path: "/{$}", Access: Public, handle: s.home},
		{Method: "GET", Path: "/sign-up", Access: Public, handle: s.signUpPage},
		{Method: "POST", Path: "/sign-up", Access: Public, handle: s.signUp},
		{Method: "GET", Path: "/sign-in", Access: Public, handle: s.signInPage},
		{Method: "POST", Path: "/sign-in", Access: Public, handle: s.signIn},
		{Method: "POST", Path: "/sign-out", Access: Public, handle: s.signOut},
		{Method: "GET", Path: "/forgot-password", Access: Public, handle: s.forgotPage},
		{Method: "POST", Path: "/forgot-password", Access: Public, handle: s.forgot},
		{Method: "GET", Path: "/reset-password", Access: Public, handle: s.resetPage},
		{Method: "POST", Path: "/reset-password", Access: Public, handle: s.reset},

		{Method: "POST", Path: "/workspaces", Access: SignedIn, handle: s.createWorkspace},
		{Method: "GET", Path: "/w/{slug}/members", Access: Owner, handle: s.members},
		{Method: "POST", Path: "/w/{slug}/members", Access: Owner, handle: s.addMember},
		{Method: "POST", Path: "/w/{slug}/members/role", Access: Owner, handle: s.setRole},
		{Method: "POST", Path: "/w/{slug}/members/remove", Access: Owner, handle: s.removeMember},

		{Method: "GET", Path: "/builder", Access: SignedIn, handle: s.builder},
		{Method: "GET", Path: "/api/session", Access: Public, handle: s.session},
		{Method: "GET", Path: "/api/templates", Access: Member, firstWorkspace: true, handle: s.templates},
		{Method: "POST", Path: "/api/designs", Access: Member, handle: s.newDesign},
		{Method: "GET", Path: "/api/designs/{name}", Access: Member, handle: s.openDesign},
		{Method: "PUT", Path: "/api/designs/{name}", Access: Member, handle: s.saveDesign},
		{Method: "POST", Path: "/api/render", Access: Member, handle: s.renderDraft},
	}
}

// One request, and what is known about who sent it.
type call struct {
	s     *Server
	w     http.ResponseWriter
	r     *http.Request
	user  *auth.User
	scope store.Scope
}

type userKey struct{}

func (c *call) ctx() context.Context { return c.r.Context() }
func (c *call) isAPI() bool          { return strings.HasPrefix(c.r.URL.Path, "/api/") }

func (c *call) json(status int, value any) error {
	c.w.Header().Set("Content-Type", "application/json; charset=utf-8")
	c.w.WriteHeader(status)
	return json.NewEncoder(c.w).Encode(value)
}

// What a person is told when something cannot be done. Only messages written to be shown
// are sent; anything else is logged under an id and the id is sent.
func (c *call) fail(err error) {
	var refused *store.Refused
	status, message, id := http.StatusInternalServerError, "Something went wrong on our side.", ""
	switch {
	case errors.As(err, &refused):
		status, message = refused.Status, refused.Message
	case errors.Is(err, render.ErrAway):
		status, message = http.StatusServiceUnavailable, "The email renderer is not answering. Try again."
		logx.Problem("asking the renderer", err)
	case errors.Is(err, context.Canceled):
		return
	default:
		id = logx.Problem("a request", err)
	}
	if c.isAPI() {
		if id != "" {
			message = "Something went wrong on our side (" + id + ")."
		}
		c.json(status, map[string]string{"error": message})
		return
	}
	c.page(status, "error", message, struct{ Message, ID string }{message, id})
}

func (s *Server) serve(route Route) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c := &call{s: s, w: w, r: r}
		c.user, _ = r.Context().Value(userKey{}).(*auth.User)
		if err := func() error {
			if route.Access != Public && c.user == nil {
				if c.isAPI() {
					return store.Refuse(http.StatusUnauthorized, "Sign in again.")
				}
				http.Redirect(w, r, "/sign-in", http.StatusSeeOther)
				return nil
			}
			if route.Access == Member || route.Access == Owner {
				slug := r.PathValue("slug")
				if slug == "" {
					slug = r.URL.Query().Get("workspace")
				}
				if route.firstWorkspace && !r.URL.Query().Has("workspace") {
					all, err := s.store.WorkspacesOf(c.ctx(), c.user.ID)
					if err != nil {
						return err
					}
					if len(all) == 0 {
						return store.Refuse(404, "You have no workspaces yet. Make one on the dashboard.")
					}
					slug = all[0].Slug
				}
				var err error
				if c.scope, err = s.store.ScopeFor(c.ctx(), c.user.ID, slug); err != nil {
					return err
				}
				if route.Access == Owner {
					if err := c.scope.RequireOwner(); err != nil {
						return err
					}
				}
			}
			return route.handle(c)
		}(); err != nil {
			c.fail(err)
		}
	}
}

const sessionCookie = "session"

func (s *Server) setSession(w http.ResponseWriter, token string) {
	cookie := &http.Cookie{
		Name: sessionCookie, Value: token, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode,
		Secure: strings.HasPrefix(s.config.Origin, "https:"), MaxAge: int(auth.SessionLife.Seconds()),
	}
	if token == "" {
		cookie.MaxAge = -1
	}
	http.SetCookie(w, cookie)
}

// The address a request came from, for the limit on tries. Nothing a visitor says about
// itself is believed: only what a proxy that was named in the settings appended.
func (s *Server) clientAddress(r *http.Request) string {
	if s.config.ProxyHeader != "" {
		values := strings.Split(strings.Join(r.Header.Values(s.config.ProxyHeader), ","), ",")
		if last := strings.TrimSpace(values[len(values)-1]); last != "" {
			return counted(last)
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return counted(host)
}

// One visitor has a whole network of IPv6 addresses, and could try from a new one each
// time. So it is the network, the first 64 bits, that is counted.
func counted(address string) string {
	parsed, err := netip.ParseAddr(address)
	if err != nil {
		return address
	}
	parsed = parsed.Unmap()
	if parsed.Is4() {
		return parsed.String()
	}
	network, _ := parsed.Prefix(64)
	return network.String()
}

const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; " +
	"frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

// Handler is the whole server.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	for _, route := range s.Routes() {
		mux.HandleFunc(route.Method+" "+route.Path, s.serve(route))
	}
	mux.HandleFunc("GET /assets/web.css", s.stylesheet)
	mux.HandleFunc("GET /builder/{file}", s.builderFile)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		c := &call{s: s, w: w, r: r}
		c.user, _ = r.Context().Value(userKey{}).(*auth.User)
		c.fail(store.Refuse(404, "There is no such page."))
	})

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := w.Header()
		header.Set("Content-Security-Policy", policy)
		header.Set("X-Content-Type-Options", "nosniff")
		header.Set("X-Frame-Options", "DENY")
		// `no-referrer` would make a browser send `Origin: null` with the forms.
		header.Set("Referrer-Policy", "same-origin")
		header.Set("Cache-Control", "no-store")

		c := &call{s: s, w: w, r: r}
		defer func() {
			if found := recover(); found != nil {
				if found == http.ErrAbortHandler {
					panic(found)
				}
				c.fail(errors.New("panic"))
			}
		}()

		// The files of the app itself are the same for everyone.
		if r.URL.Path == "/assets/web.css" || strings.HasPrefix(r.URL.Path, "/builder/") {
			mux.ServeHTTP(w, r)
			return
		}
		// Whatever changes something must come from a page of this app and no other.
		if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Header.Get("Origin") != s.config.Origin {
			c.fail(store.Refuse(403, "This request came from another page."))
			return
		}
		if cookie, err := r.Cookie(sessionCookie); err == nil && cookie.Value != "" {
			user, renewed, err := s.auth.Session(r.Context(), cookie.Value)
			if err == nil && user != nil && user.EmailVerified {
				err = s.store.Claim(r.Context(), user.ID, user.Email)
				if renewed {
					s.setSession(w, cookie.Value)
				}
				r = r.WithContext(context.WithValue(r.Context(), userKey{}, user))
			}
			if err != nil {
				c.fail(err)
				return
			}
		}
		mux.ServeHTTP(w, r)
	})
}
