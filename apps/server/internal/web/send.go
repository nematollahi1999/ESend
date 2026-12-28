// "Send test": the email in the editor, filled with its sample data, to the person who
// asked for it. The request names no recipient: the only address there is here is the one
// the signed-in account has confirmed.
package web

import (
	"net/http"

	"github.com/nematollahi1999/ESend/apps/server/internal/logx"
	"github.com/nematollahi1999/ESend/apps/server/internal/mail"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

func (s *Server) sendTest(c *call) error {
	wanted, err := c.body()
	if err != nil {
		return err
	}
	// What is sent is drawn with the saved design system, not with one the request brings.
	look, err := s.store.LookOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	var drawn struct {
		Subject string   `json:"subject"`
		HTML    string   `json:"html"`
		Text    string   `json:"text"`
		Images  []string `json:"images"`
	}
	err = c.askInTurn("/email", map[string]any{
		"designSystem": look.DesignSystem, "variants": look.Variants,
		"workspaceName": c.scope.Name, "imageBases": s.imageBases(),
		"name": wanted["name"], "design": wanted["design"], "sample": wanted["sample"],
	}, &drawn)
	if err != nil {
		return err
	}
	if err := s.store.OwnImages(c.ctx(), c.scope, drawn.Images); err != nil {
		return err
	}
	if s.config.RateLimit && !s.sends.Allow(c.user.ID) {
		return store.Refuse(http.StatusTooManyRequests, "That is many test emails. Wait some minutes, then try again.")
	}
	err = s.mail.Deliver(mail.Letter{To: c.user.Email, Subject: "[Test] " + drawn.Subject, HTML: drawn.HTML, Text: drawn.Text})
	if err != nil {
		logx.Problem("sending a test email", err)
		return store.Refuse(http.StatusBadGateway, "The test email could not be sent. Check the mail server settings.")
	}
	return c.json(200, map[string]string{"to": c.user.Email})
}
