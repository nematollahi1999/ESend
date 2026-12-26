// Package config holds what the server is started with. Secrets come only from the
// environment: never write them into a committed file or a log.
package config

import (
	"fmt"
	"net/url"
	"os"
	"strings"

	"github.com/nematollahi1999/ESend/apps/server/internal/mail"
	"github.com/nematollahi1999/ESend/apps/server/internal/storage"
)

type Config struct {
	DatabaseURL string
	// Where people open the app, as a browser writes an origin: links in emails and the
	// check of where a request came from use it.
	Origin string
	Host   string
	Port   string
	// The private renderer. It must not be reachable from outside.
	RendererURL string
	// The builder's script and styles, as `pnpm build` leaves them.
	BuilderDir string
	// The header a trusted proxy writes the visitor's address into. Empty without a proxy.
	ProxyHeader string
	// Off only for the tests, which sign many accounts up from one address.
	RateLimit bool
	SMTP      mail.Config
	// Where uploaded pictures are kept.
	Images storage.Config
}

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}

// Database is what `migrate` needs, and no more.
func Database() (string, error) {
	if value := os.Getenv("DATABASE_URL"); value != "" {
		return value, nil
	}
	return "", fmt.Errorf("set DATABASE_URL. See apps/server/.env.example")
}

func Load() (Config, error) {
	c := Config{
		DatabaseURL: os.Getenv("DATABASE_URL"),
		Host:        env("HOST", "127.0.0.1"),
		Port:        env("PORT", "3040"),
		RendererURL: strings.TrimRight(env("RENDERER_URL", "http://127.0.0.1:3041"), "/"),
		BuilderDir:  env("BUILDER_DIR", "../web/dist/builder"),
		ProxyHeader: os.Getenv("TRUSTED_PROXY_HEADER"),
		RateLimit:   os.Getenv("RATE_LIMIT") != "off",
		SMTP: mail.Config{
			Host:     env("SMTP_HOST", "127.0.0.1"),
			Port:     env("SMTP_PORT", "1125"),
			Secure:   os.Getenv("SMTP_SECURE") == "true",
			User:     os.Getenv("SMTP_USER"),
			Password: os.Getenv("SMTP_PASSWORD"),
			From:     env("MAIL_FROM", "Email templates <templates@localhost>"),
		},
		Images: storage.Config{
			Dir: env("IMAGE_DIR", "data/images"),
			S3: storage.S3Config{
				Endpoint:  os.Getenv("S3_ENDPOINT"),
				Bucket:    os.Getenv("S3_BUCKET"),
				Region:    env("S3_REGION", "us-east-1"),
				KeyID:     os.Getenv("S3_ACCESS_KEY_ID"),
				Secret:    os.Getenv("S3_SECRET_ACCESS_KEY"),
				Prefix:    os.Getenv("S3_PREFIX"),
				PublicURL: os.Getenv("S3_PUBLIC_URL"),
			},
		},
	}
	var missing []string
	if c.Images.S3.Bucket != "" {
		for _, name := range []string{"S3_ENDPOINT", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"} {
			if os.Getenv(name) == "" {
				missing = append(missing, name)
			}
		}
	}
	if c.DatabaseURL == "" {
		missing = append(missing, "DATABASE_URL")
	}
	origin, err := url.Parse(os.Getenv("ORIGIN"))
	if err != nil || origin.Host == "" || (origin.Scheme != "http" && origin.Scheme != "https") {
		missing = append(missing, "ORIGIN (such as http://localhost:3040)")
	} else {
		c.Origin = origin.Scheme + "://" + origin.Host
	}
	if len(missing) > 0 {
		return c, fmt.Errorf("set %s. See apps/server/.env.example", strings.Join(missing, ", "))
	}
	return c, nil
}
