package web

import (
	"bytes"
	"html/template"
	"net/http"

	"github.com/nematollahi1999/ESend/apps/server/internal/auth"
	"github.com/nematollahi1999/ESend/apps/server/internal/logx"
)

var pages = func() map[string]*template.Template {
	all := map[string]*template.Template{}
	for _, name := range []string{"error", "home", "members", "keys", "sign-up", "sign-in", "forgot-password", "reset-password"} {
		all[name] = template.Must(template.ParseFS(files, "pages/layout.html", "pages/"+name+".html"))
	}
	return all
}()

type view struct {
	Title  string
	Person *auth.User
	D      any
}

// Field is one labelled input of a form, with its hint and what is wrong with it beside it.
type Field struct {
	Label, Name, Type, Autocomplete, Value, Hint, Error string
	Required                                            bool
	MaxLength, MinLength                                int
}

// Describedby names the paragraphs that are about an input.
func (f Field) Describedby() string {
	ids := ""
	if f.Hint != "" {
		ids = f.Name + "-hint"
	}
	if f.Error != "" {
		if ids != "" {
			ids += " "
		}
		ids += f.Name + "-error"
	}
	return ids
}

func (c *call) page(status int, name, title string, data any) error {
	var out bytes.Buffer
	if err := pages[name].ExecuteTemplate(&out, "layout", view{title, c.user, data}); err != nil {
		logx.Problem("drawing a page", err)
		http.Error(c.w, "Something went wrong on our side.", http.StatusInternalServerError)
		return nil
	}
	c.w.Header().Set("Content-Type", "text/html; charset=utf-8")
	c.w.WriteHeader(status)
	c.w.Write(out.Bytes())
	return nil
}

// Forms are small: nothing typed into them is long.
const formLimit = 64 << 10

func (c *call) form() (func(string) string, error) {
	c.r.Body = http.MaxBytesReader(c.w, c.r.Body, formLimit)
	if err := c.r.ParseForm(); err != nil {
		return nil, tooLargeOr(err, "The form could not be read.")
	}
	return c.r.PostForm.Get, nil
}

func (c *call) redirect(to string) error {
	http.Redirect(c.w, c.r, to, http.StatusSeeOther)
	return nil
}

func (s *Server) stylesheet(w http.ResponseWriter, r *http.Request) {
	css, err := files.ReadFile("static/web.css")
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "text/css; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Write(css)
}
