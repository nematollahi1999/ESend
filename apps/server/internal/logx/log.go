// Package logx writes what may be in the application log. Never template data, addresses,
// passwords, tokens or keys. A database error carries the values of its query in its
// message, so no error's message is written: only its kind and where it was met.
package logx

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"path/filepath"
	"runtime"

	"github.com/jackc/pgx/v5/pgconn"
)

// Problem logs a fault and returns an id that can be quoted to find it.
func Problem(doing string, err error) string {
	raw := make([]byte, 4)
	rand.Read(raw)
	id := hex.EncodeToString(raw)

	inner := err
	for next := errors.Unwrap(inner); next != nil; next = errors.Unwrap(inner) {
		inner = next
	}
	kind := fmt.Sprintf("%T", inner)
	var database *pgconn.PgError
	if errors.As(err, &database) {
		kind += " " + database.Code
	}
	_, file, line, _ := runtime.Caller(1)
	log.Printf("[%s] %s: %s at %s:%d", id, doing, kind, filepath.Base(file), line)
	return id
}
