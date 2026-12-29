package web

import (
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/nematollahi1999/ESend/apps/server/internal/auth"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

const (
	maxName = 100
	tooMany = "Too many tries. Wait a minute, then try again."
	wrong   = "The email address or password is not right."
	guessed = "Too many tries for this address. Wait 15 minutes, or set a new password with the link below."
)

// Whether this address has tried this too often.
func (c *call) tired(what string) bool {
	return c.s.config.RateLimit && !c.s.tries.Allow(what+" "+c.s.clientAddress(c.r))
}

func emailField(value, problem string) Field {
	return Field{Label: "Email address", Name: "email", Type: "email", Autocomplete: "email", Required: true, Value: value, Error: problem}
}

func emailProblem(email string) string {
	if store.Address(email) == "" {
		return "Enter an email address, such as name@example.com."
	}
	return ""
}

// Longer than the work of finding an account and writing it a link takes.
const answerAfter = 150 * time.Millisecond

// With an account and without, there is different work to do, and the few milliseconds
// between them can be measured. So neither is answered before the same moment.
func (c *call) evenly(since time.Time) {
	select {
	case <-time.After(time.Until(since.Add(answerAfter))):
	case <-c.ctx().Done():
	}
}

// The part of an address that says where to go on to, or nothing for the front page.
func onward(next string) string {
	if next == "/" {
		return ""
	}
	return "?next=" + url.QueryEscape(next)
}

type signUpData struct {
	Next, Onward, Problem string
	Name, Email           Field
	Sent                  string
}

func (c *call) signUpView(status int, name, email, next string, problems [2]string, problem, sent string) error {
	title := "Create an account · Email templates"
	if sent != "" {
		title = "Check your email · Email templates"
	}
	return c.page(status, "sign-up", title, signUpData{
		Next: next, Onward: onward(next), Problem: problem, Sent: sent,
		Name:  Field{Label: "Your name", Name: "name", Type: "text", Autocomplete: "name", Required: true, MaxLength: maxName, Value: name, Error: problems[0]},
		Email: emailField(email, problems[1]),
	})
}

func (s *Server) signUpPage(c *call) error {
	if c.user != nil {
		return c.redirect("/")
	}
	return c.signUpView(200, "", "", safeNext(c.r.URL.Query().Get("next")), [2]string{}, "", "")
}

func (s *Server) signUp(c *call) error {
	if c.user != nil {
		return c.redirect("/")
	}
	field, err := c.form()
	if err != nil {
		return err
	}
	name := strings.TrimSpace(field("name"))
	email := strings.ToLower(strings.TrimSpace(field("email")))
	next := safeNext(field("next"))
	if c.tired("sign-up") {
		return c.signUpView(429, name, email, next, [2]string{}, tooMany, "")
	}
	var problems [2]string
	switch {
	case name == "" || !utf8.ValidString(name) || strings.ContainsRune(name, 0):
		problems[0] = "Enter your name."
	case utf8.RuneCountInString(name) > maxName:
		problems[0] = "Use at most " + strconv.Itoa(maxName) + " characters."
	}
	problems[1] = emailProblem(email)
	if problems != [2]string{} {
		return c.signUpView(400, name, email, next, problems, "", "")
	}
	// A taken address gets the same answer as a new one, and no sooner.
	start := time.Now()
	if err := s.auth.SignUp(c.ctx(), name, email, next); err != nil {
		return err
	}
	c.evenly(start)
	return c.signUpView(200, name, email, next, [2]string{}, "", email)
}

type signInData struct {
	Next, Onward, Problem string
	PasswordSet           bool
	Email, Password       Field
}

func (c *call) signInView(status int, email, next string, problems [2]string, problem string, passwordSet bool) error {
	return c.page(status, "sign-in", "Sign in · Email templates", signInData{
		Next: next, Onward: onward(next), Problem: problem, PasswordSet: passwordSet,
		Email:    emailField(email, problems[0]),
		Password: Field{Label: "Password", Name: "password", Type: "password", Autocomplete: "current-password", Required: true, Error: problems[1]},
	})
}

func (s *Server) signInPage(c *call) error {
	query := c.r.URL.Query()
	next := safeNext(query.Get("next"))
	if c.user != nil {
		return c.redirect(next)
	}
	return c.signInView(200, "", next, [2]string{}, "", query.Get("reset") == "done")
}

func (s *Server) signIn(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	next := safeNext(field("next"))
	if c.user != nil {
		return c.redirect(next)
	}
	email := strings.ToLower(strings.TrimSpace(field("email")))
	password := field("password")
	if c.tired("sign-in") {
		return c.signInView(429, email, next, [2]string{}, tooMany, false)
	}
	problems := [2]string{emailProblem(email), ""}
	if password == "" {
		problems[1] = "Enter your password."
	}
	if problems != [2]string{} {
		return c.signInView(400, email, next, problems, "", false)
	}
	// Counted before the password is looked at, so that guesses sent at once cannot slip
	// past, and counted the same for an address that has no account, which tells nobody
	// whether it has one. Signing in starts the count over.
	if c.s.config.RateLimit && !c.s.guesses.Allow(email) {
		return c.signInView(429, email, next, [2]string{}, guessed, false)
	}
	token := ""
	// No stored password is longer than this, so there is nothing to work out.
	if utf8.RuneCountInString(password) <= auth.MaxPassword {
		if token, err = s.auth.SignIn(c.ctx(), email, password); err != nil {
			return err
		}
	}
	if token == "" {
		return c.signInView(401, email, next, [2]string{}, wrong, false)
	}
	s.guesses.Forget(email)
	s.setSession(c.w, token)
	return c.redirect(next)
}

func (s *Server) signOut(c *call) error {
	if cookie, err := c.r.Cookie(sessionCookie); err == nil {
		if err := s.auth.EndSession(c.ctx(), cookie.Value); err != nil {
			return err
		}
	}
	s.setSession(c.w, "")
	return c.redirect("/sign-in")
}

type forgotData struct {
	Sent, Problem string
	Email         Field
}

func (c *call) forgotView(status int, email, fieldProblem, problem, sent string) error {
	title := "Forgotten password · Email templates"
	if sent != "" {
		title = "Check your email · Email templates"
	}
	return c.page(status, "forgot-password", title, forgotData{Sent: sent, Problem: problem, Email: emailField(email, fieldProblem)})
}

func (s *Server) forgotPage(c *call) error { return c.forgotView(200, "", "", "", "") }

func (s *Server) forgot(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	email := strings.ToLower(strings.TrimSpace(field("email")))
	if c.tired("forgot-password") {
		return c.forgotView(429, email, "", tooMany, "")
	}
	if problem := emailProblem(email); problem != "" {
		return c.forgotView(400, email, problem, "", "")
	}
	// The same answer whether or not there is an account, and no sooner.
	start := time.Now()
	if err := s.auth.SendLink(c.ctx(), email, "/"); err != nil {
		return err
	}
	c.evenly(start)
	return c.forgotView(200, email, "", "", email)
}

type resetData struct {
	Token, Problem, Heading string
	First                   bool
	Password                Field
}

// An empty token draws the page of a link that is no good.
func (c *call) resetView(status int, token string, first bool, fieldProblem, problem string) error {
	data := resetData{Token: token, Problem: problem, First: first, Heading: "Set a new password"}
	data.Password = Field{Label: "New password", Name: "password", Type: "password", Autocomplete: "new-password", Required: true,
		MinLength: auth.MinPassword, Error: fieldProblem, Hint: "At least 10 characters. You will be signed out everywhere."}
	if first {
		data.Heading, data.Password.Label, data.Password.Hint = "Choose your password", "Password", "At least 10 characters."
	}
	return c.page(status, "reset-password", data.Heading+" · Email templates", data)
}

func (s *Server) resetPage(c *call) error {
	token := c.r.URL.Query().Get("token")
	verified, usable, err := s.auth.LinkOwner(c.ctx(), token)
	if err != nil {
		return err
	}
	if !usable {
		return c.resetView(200, "", false, "", "")
	}
	// However the link was asked for, someone who has not confirmed is choosing their first.
	return c.resetView(200, token, !verified, "", "")
}

func (s *Server) reset(c *call) error {
	field, err := c.form()
	if err != nil {
		return err
	}
	token, password := field("token"), field("password")
	verified, usable, err := s.auth.LinkOwner(c.ctx(), token)
	if err != nil {
		return err
	}
	if !usable {
		return c.resetView(400, "", false, "", "")
	}
	if c.tired("reset-password") {
		return c.resetView(429, token, !verified, "", tooMany)
	}
	if problem := auth.PasswordProblem(password); problem != "" {
		return c.resetView(400, token, !verified, problem, "")
	}
	chosen, err := s.auth.ChoosePassword(c.ctx(), token, password)
	if err != nil {
		return err
	}
	if chosen == nil {
		return c.resetView(400, "", false, "", "")
	}
	// Only the reader of the mailbox gets this far, so others' guesses no longer hold them out.
	s.guesses.Forget(chosen.Email)
	if chosen.WasVerified {
		return c.redirect("/sign-in?reset=done")
	}
	// A new account was asked for moments ago: its person goes straight in.
	session, err := s.auth.NewSession(c.ctx(), chosen.UserID)
	if err != nil {
		return err
	}
	s.setSession(c.w, session)
	return c.redirect(safeNext(c.r.URL.Query().Get("next")))
}
