// Package mail sends the app's own emails: confirm an address, set a new password, added
// to a workspace. Locally they go to Mailpit. Nothing about them is logged but that
// sending failed.
package mail

import (
	"bytes"
	"crypto/rand"
	"crypto/tls"
	"encoding/hex"
	"html"
	"mime"
	"mime/multipart"
	"mime/quotedprintable"
	"net"
	netmail "net/mail"
	"net/smtp"
	"net/textproto"
	"strings"
	"time"

	"github.com/nematollahi1999/ESend/apps/server/internal/logx"
)

type Config struct {
	Host, Port string
	// TLS from the first byte (usually port 465). Otherwise STARTTLS is used where offered.
	Secure         bool
	User, Password string
	From           string
}

type Link struct{ Label, URL string }

type Note struct {
	To, Subject string
	// Paragraphs.
	Text []string
	Link *Link
}

// Letter is an email whose HTML and text are already written.
type Letter struct{ To, Subject, HTML, Text string }

type Mailer struct{ config Config }

func New(config Config) *Mailer { return &Mailer{config} }

// Send sends without being waited for, so that the time an answer takes does not say
// whether an account exists.
func (m *Mailer) Send(note Note) {
	go func() {
		if err := m.Deliver(written(note)); err != nil {
			logx.Problem("sending an email", err)
		}
	}()
}

// The HTML and the text of one of the app's own emails.
func written(note Note) Letter {
	plain := append([]string{}, note.Text...)
	var marked []string
	for _, line := range note.Text {
		marked = append(marked, "<p>"+html.EscapeString(line)+"</p>")
	}
	if note.Link != nil {
		plain = append(plain, note.Link.Label+": "+note.Link.URL)
		marked = append(marked, `<p><a href="`+html.EscapeString(note.Link.URL)+`">`+html.EscapeString(note.Link.Label)+"</a></p>")
	}
	return Letter{To: note.To, Subject: note.Subject, HTML: strings.Join(marked, "\r\n"), Text: strings.Join(plain, "\r\n\r\n")}
}

func message(from *netmail.Address, letter Letter) ([]byte, error) {
	var body bytes.Buffer
	parts := multipart.NewWriter(&body)
	for _, part := range []struct{ kind, text string }{
		{"text/plain", letter.Text},
		{"text/html", letter.HTML},
	} {
		w, err := parts.CreatePart(textproto.MIMEHeader{
			"Content-Type":              {part.kind + "; charset=utf-8"},
			"Content-Transfer-Encoding": {"quoted-printable"},
		})
		if err != nil {
			return nil, err
		}
		encoded := quotedprintable.NewWriter(w)
		if _, err := encoded.Write([]byte(part.text)); err != nil {
			return nil, err
		}
		if err := encoded.Close(); err != nil {
			return nil, err
		}
	}
	if err := parts.Close(); err != nil {
		return nil, err
	}

	id := make([]byte, 16)
	rand.Read(id)
	_, domain, _ := strings.Cut(from.Address, "@")
	var out bytes.Buffer
	for _, header := range [][2]string{
		{"From", from.String()},
		{"To", (&netmail.Address{Address: letter.To}).String()},
		// Anything that could end the line, a line break among it, makes this encode.
		{"Subject", mime.QEncoding.Encode("utf-8", short(letter.Subject))},
		{"Date", time.Now().Format(time.RFC1123Z)},
		{"Message-ID", "<" + hex.EncodeToString(id) + "@" + domain + ">"},
		{"MIME-Version", "1.0"},
		{"Content-Type", `multipart/alternative; boundary="` + parts.Boundary() + `"`},
	} {
		out.WriteString(header[0] + ": " + header[1] + "\r\n")
	}
	out.WriteString("\r\n")
	out.Write(body.Bytes())
	return out.Bytes(), nil
}

// A subject that is all on one line may be no longer than a mail server takes.
func short(subject string) string {
	if runes := []rune(subject); len(runes) > 250 {
		return string(runes[:250])
	}
	return subject
}

// Deliver sends and waits, and says when the mail server did not take the email. What it
// returns can quote the server's reply, which can hold the address: never show it or log it.
func (m *Mailer) Deliver(letter Letter) error {
	from, err := netmail.ParseAddress(m.config.From)
	if err != nil {
		return err
	}
	data, err := message(from, letter)
	if err != nil {
		return err
	}
	address := net.JoinHostPort(m.config.Host, m.config.Port)
	dialer := &net.Dialer{Timeout: 10 * time.Second}
	secure := &tls.Config{ServerName: m.config.Host, MinVersion: tls.VersionTLS12}

	var connection net.Conn
	if m.config.Secure {
		connection, err = tls.DialWithDialer(dialer, "tcp", address, secure)
	} else {
		connection, err = dialer.Dial("tcp", address)
	}
	if err != nil {
		return err
	}
	defer connection.Close()
	connection.SetDeadline(time.Now().Add(30 * time.Second))
	client, err := smtp.NewClient(connection, m.config.Host)
	if err != nil {
		return err
	}
	if offered, _ := client.Extension("STARTTLS"); offered && !m.config.Secure {
		if err := client.StartTLS(secure); err != nil {
			return err
		}
	}
	if m.config.User != "" {
		// This refuses to send the password over a connection that is not encrypted.
		if err := client.Auth(smtp.PlainAuth("", m.config.User, m.config.Password, m.config.Host)); err != nil {
			return err
		}
	}
	if err := client.Mail(from.Address); err != nil {
		return err
	}
	if err := client.Rcpt(letter.To); err != nil {
		return err
	}
	w, err := client.Data()
	if err != nil {
		return err
	}
	if _, err := w.Write(data); err != nil {
		return err
	}
	if err := w.Close(); err != nil {
		return err
	}
	// The server has the email now. That saying goodbye fails does not take it back.
	client.Quit()
	return nil
}
