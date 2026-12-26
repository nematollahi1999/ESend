package logx

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

// A database's error says which values it was about. None of that may reach the log.
func TestProblemWritesTheKindOfAnErrorAndNeverWhatItSays(t *testing.T) {
	var written bytes.Buffer
	log.SetOutput(&written)
	defer log.SetOutput(os.Stderr)

	database := &pgconn.PgError{
		Code:    "23505",
		Message: `duplicate key value violates unique constraint "user_email_key"`,
		Detail:  "Key (email)=(private@example.com) already exists.",
		Where:   "private-token",
	}
	for _, err := range []error{database, fmt.Errorf("adding private@example.com: %w", database), errors.New("private words")} {
		Problem("a request", err)
	}
	if got := written.String(); strings.Contains(got, "private") || !strings.Contains(got, "23505") {
		t.Errorf("the log says:\n%s", got)
	}
}
