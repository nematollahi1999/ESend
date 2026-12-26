package limit

import (
	"context"
	"errors"
	"sync"
)

// ErrFull means that a key has as many waiting for its turn as may wait.
var ErrFull = errors.New("too many are waiting for a turn")

// Turns lets each key do one thing at a time, with a few more waiting.
type Turns struct {
	most int

	mu   sync.Mutex
	held map[string]*line
}

type line struct {
	turn chan struct{}
	// The one whose turn it is, and those who wait.
	in int
}

// NewTurns holds at most this many of one key, the one at work among them.
func NewTurns(most int) *Turns { return &Turns{most: most, held: map[string]*line{}} }

// Take waits for the key's turn. The turn is given back by calling `done`.
func (t *Turns) Take(ctx context.Context, key string) (done func(), err error) {
	t.mu.Lock()
	l := t.held[key]
	if l == nil {
		l = &line{turn: make(chan struct{}, 1)}
		t.held[key] = l
	}
	if l.in >= t.most {
		t.mu.Unlock()
		return nil, ErrFull
	}
	l.in++
	t.mu.Unlock()

	leave := func() {
		t.mu.Lock()
		defer t.mu.Unlock()
		if l.in--; l.in == 0 {
			delete(t.held, key)
		}
	}
	select {
	case l.turn <- struct{}{}:
		return func() {
			<-l.turn
			leave()
		}, nil
	case <-ctx.Done():
		leave()
		return nil, ctx.Err()
	}
}
