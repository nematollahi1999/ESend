// The server of the email template platform.
//
//	server          serve the app
//	server migrate  bring the database up to date
//	server routes   print the routes and who may reach each
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/nematollahi1999/ESend/apps/server/internal/auth"
	"github.com/nematollahi1999/ESend/apps/server/internal/config"
	"github.com/nematollahi1999/ESend/apps/server/internal/db"
	"github.com/nematollahi1999/ESend/apps/server/internal/logx"
	"github.com/nematollahi1999/ESend/apps/server/internal/mail"
	"github.com/nematollahi1999/ESend/apps/server/internal/render"
	"github.com/nematollahi1999/ESend/apps/server/internal/storage"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
	"github.com/nematollahi1999/ESend/apps/server/internal/web"
)

func main() {
	command := "serve"
	if len(os.Args) > 1 {
		command = os.Args[1]
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	var err error
	switch command {
	case "serve":
		err = serve(ctx)
	case "migrate":
		err = migrate(ctx)
	case "routes":
		err = json.NewEncoder(os.Stdout).Encode((&web.Server{}).Routes())
	default:
		err = fmt.Errorf("there is no command %q. Use serve, migrate or routes", command)
	}
	if err != nil {
		log.Fatal(err)
	}
}

func migrate(ctx context.Context) error {
	url, err := config.Database()
	if err != nil {
		return err
	}
	pool, err := db.Open(ctx, url)
	if err != nil {
		return errors.New("DATABASE_URL is not an address of a database")
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool); err != nil {
		// Said to whoever runs the command, not written to the application log.
		return fmt.Errorf("the database could not be brought up to date: %w", err)
	}
	return nil
}

func serve(ctx context.Context) error {
	c, err := config.Load()
	if err != nil {
		return err
	}
	pool, err := db.Open(ctx, c.DatabaseURL)
	if err != nil {
		return errors.New("DATABASE_URL is not an address of a database")
	}
	defer pool.Close()
	if err := pool.Ping(ctx); err != nil {
		return errors.New("the database does not answer. Is it running? See apps/server/.env.example")
	}

	images, err := storage.Open(c.Images)
	if err != nil {
		return err
	}

	mailer := mail.New(c.SMTP)
	accounts := auth.New(pool, mailer, c.Origin)
	app := web.New(c, accounts, store.New(pool), render.New(c.RendererURL), mailer, images)
	publishing, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	if err := app.PublishIcons(publishing); err != nil {
		logx.Problem("publishing the built-in icons, which emails will ask the app for", err)
	}

	go func() {
		for {
			if err := accounts.Sweep(ctx); err != nil && ctx.Err() == nil {
				logx.Problem("removing what is past its time", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(time.Hour):
			}
		}
	}()

	listener, err := net.Listen("tcp", net.JoinHostPort(c.Host, c.Port))
	if err != nil {
		return err
	}
	server := &http.Server{
		Handler:           app.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
	go func() {
		<-ctx.Done()
		ending, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		server.Shutdown(ending)
	}()
	fmt.Printf("Listening on http://%s\n", listener.Addr())
	if err := server.Serve(listener); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
