// Package auth is sign-up, sign-in and sessions, with an email address and a password.
//
// The password is chosen from a link in an email, never on sign-up. Otherwise anyone could
// sign up with someone else's address and a password of their own, and have that account
// once its real owner confirmed it, with every workspace the owner is added to.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/url"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nematollahi1999/ESend/apps/server/internal/limit"
	"github.com/nematollahi1999/ESend/apps/server/internal/mail"
)

const (
	MinPassword = 10
	MaxPassword = 128
	linkLife    = time.Hour
	// Links that one address is sent in that time.
	linksEach   = 5
	SessionLife = 7 * 24 * time.Hour
)

type User struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	Name          string `json:"name"`
	EmailVerified bool   `json:"emailVerified"`
}

type Service struct {
	pool   *pgxpool.Pool
	mail   *mail.Mailer
	origin string
	// How often an address is written to. Anyone can ask for a link to any address, so
	// this is what keeps a stranger from filling someone's mailbox.
	links *limit.Limiter
}

func New(pool *pgxpool.Pool, mailer *mail.Mailer, origin string) *Service {
	// Not longer than a link lasts: who is refused one has one that still works.
	return &Service{pool, mailer, origin, limit.New(linksEach, linkLife)}
}

// PasswordProblem says what is wrong with a new password, or nothing.
func PasswordProblem(password string) string {
	switch n := utf8.RuneCountInString(password); {
	case n < MinPassword:
		return "Use at least 10 characters."
	case n > MaxPassword:
		return "Use at most 128 characters."
	}
	return ""
}

func random() string {
	raw := make([]byte, 32)
	rand.Read(raw)
	return base64.RawURLEncoding.EncodeToString(raw)
}

func digest(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// SignUp makes an account without a password and writes to the address. An address that is
// taken gets no word of it to the person asking: one that is not yet confirmed is written
// to again, and nothing about it changes.
func (s *Service) SignUp(ctx context.Context, name, email, next string) error {
	if _, err := s.pool.Exec(ctx, `insert into "user" (name, email) values ($1, $2) on conflict (email) do nothing`, name, email); err != nil {
		return err
	}
	var id string
	var verified bool
	if err := s.pool.QueryRow(ctx, `select id, email_verified from "user" where email = $1`, email).Scan(&id, &verified); err != nil {
		return err
	}
	if verified {
		return nil
	}
	return s.writeLink(ctx, id, email, false, next)
}

// SendLink writes a link on which to choose a password, if the address has an account.
func (s *Service) SendLink(ctx context.Context, email, next string) error {
	var id string
	var verified bool
	err := s.pool.QueryRow(ctx, `select id, email_verified from "user" where email = $1`, email).Scan(&id, &verified)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return s.writeLink(ctx, id, email, verified, next)
}

func (s *Service) writeLink(ctx context.Context, userID, email string, verified bool, next string) error {
	// Said to nobody: the answer is the same as when a link is sent.
	if !s.links.Allow(email) {
		return nil
	}
	token := random()
	if _, err := s.pool.Exec(ctx, `insert into email_token (token_hash, user_id, expires_at) values ($1, $2, $3)`,
		digest(token), userID, time.Now().Add(linkLife)); err != nil {
		return err
	}
	query := url.Values{"token": {token}}
	if next != "" && next != "/" {
		query.Set("next", next)
	}
	address := s.origin + "/reset-password?" + query.Encode()
	note := mail.Note{
		To:      email,
		Subject: "Set a new password",
		Text:    []string{"Someone asked to set a new password for your account. If it was not you, ignore this email."},
		Link:    &mail.Link{Label: "Set a new password", URL: address},
	}
	if !verified {
		note.Subject = "Confirm your email address"
		note.Text = []string{"Choose a password to confirm your address and start using your account. If you did not sign up, ignore this email."}
		note.Link.Label = "Choose a password"
	}
	s.mail.Send(note)
	return nil
}

// LinkOwner says whether a link can still be used, and whether whose it is has confirmed.
// It does not use the link up: opening an email's link changes nothing.
func (s *Service) LinkOwner(ctx context.Context, token string) (verified, usable bool, err error) {
	err = s.pool.QueryRow(ctx,
		`select u.email_verified from email_token t join "user" u on u.id = t.user_id where t.token_hash = $1 and t.expires_at > now()`,
		digest(token)).Scan(&verified)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, false, nil
	}
	return verified, err == nil, err
}

type Chosen struct {
	UserID, Email string
	// Whether the address was already confirmed before this link was used.
	WasVerified bool
}

// ChoosePassword uses a link up. Only the reader of the mailbox has one, so this is also
// what confirms the address. It ends every session and every other link of the account.
func (s *Service) ChoosePassword(ctx context.Context, token, password string) (*Chosen, error) {
	hash := hashPassword(password)
	var chosen *Chosen
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var found Chosen
		// Deleting is what takes the link: of two requests at once, one finds nothing.
		err := tx.QueryRow(ctx, `delete from email_token where token_hash = $1 and expires_at > now() returning user_id`,
			digest(token)).Scan(&found.UserID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if err := tx.QueryRow(ctx, `select email, email_verified from "user" where id = $1 for update`, found.UserID).Scan(&found.Email, &found.WasVerified); err != nil {
			return err
		}
		for _, statement := range []string{
			`delete from session where user_id = $1`,
			`delete from email_token where user_id = $1`,
		} {
			if _, err := tx.Exec(ctx, statement, found.UserID); err != nil {
				return err
			}
		}
		if _, err := tx.Exec(ctx, `update "user" set password_hash = $2, email_verified = true where id = $1`, found.UserID, hash); err != nil {
			return err
		}
		chosen = &found
		return nil
	})
	return chosen, err
}

// SignIn gives a session for the right password of a confirmed account, or nothing.
func (s *Service) SignIn(ctx context.Context, email, password string) (string, error) {
	var id string
	var hash *string
	var verified bool
	err := s.pool.QueryRow(ctx, `select id, password_hash, email_verified from "user" where email = $1`, email).Scan(&id, &hash, &verified)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return "", err
	}
	stored := nobody
	if hash != nil {
		stored = *hash
	}
	if right := matches(stored, password); !right || hash == nil || !verified {
		return "", nil
	}
	// Checking took a while, and the password may have been changed meanwhile, which ends
	// every session. So one is made only while the hash that was checked is still there:
	// the lock waits for a change that is under way, and holds off the next.
	token := random()
	tag, err := s.pool.Exec(ctx,
		`insert into session (token_hash, user_id, expires_at)
		 select $1, id, $2 from "user" where id = $3 and password_hash = $4 for share`,
		digest(token), time.Now().Add(SessionLife), id, stored)
	if err != nil || tag.RowsAffected() == 0 {
		return "", err
	}
	return token, nil
}

func (s *Service) NewSession(ctx context.Context, userID string) (string, error) {
	token := random()
	_, err := s.pool.Exec(ctx, `insert into session (token_hash, user_id, expires_at) values ($1, $2, $3)`,
		digest(token), userID, time.Now().Add(SessionLife))
	return token, err
}

// Session is who a cookie belongs to, or nil. One in use is made to last longer.
func (s *Service) Session(ctx context.Context, token string) (*User, bool, error) {
	var user User
	var expires time.Time
	err := s.pool.QueryRow(ctx,
		`select u.id, u.email, u.name, u.email_verified, s.expires_at from session s join "user" u on u.id = s.user_id
		 where s.token_hash = $1 and s.expires_at > now()`, digest(token)).
		Scan(&user.ID, &user.Email, &user.Name, &user.EmailVerified, &expires)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	// Once a day at most.
	renewed := time.Until(expires) < SessionLife-24*time.Hour
	if renewed {
		if _, err := s.pool.Exec(ctx, `update session set expires_at = $2 where token_hash = $1`, digest(token), time.Now().Add(SessionLife)); err != nil {
			return nil, false, err
		}
	}
	return &user, renewed, nil
}

func (s *Service) EndSession(ctx context.Context, token string) error {
	_, err := s.pool.Exec(ctx, `delete from session where token_hash = $1`, digest(token))
	return err
}

// Sweep removes sessions and links that are past their time.
func (s *Service) Sweep(ctx context.Context) error {
	if _, err := s.pool.Exec(ctx, `delete from session where expires_at <= now()`); err != nil {
		return err
	}
	_, err := s.pool.Exec(ctx, `delete from email_token where expires_at <= now()`)
	return err
}
