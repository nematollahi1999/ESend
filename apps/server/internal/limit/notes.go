package limit

import (
	"sync"
	"time"
)

const day = 24 * time.Hour

// Notes limits how often the app writes to someone that they were added to a workspace, so
// that adding, removing and adding again cannot flood an address.
type Notes struct {
	mu        sync.Mutex
	workspace *Limiter
	to        *Limiter
	from      *Limiter
}

func NewNotes() *Notes {
	return &Notes{workspace: New(1, day), to: New(5, day), from: New(50, day)}
}

// May says whether a note from this person to this address about this workspace may go
// now, and counts it if so.
func (n *Notes) May(from, to, workspace string) bool {
	n.mu.Lock()
	defer n.mu.Unlock()
	counts := []struct {
		limiter *Limiter
		key     string
	}{{n.workspace, workspace + " " + to}, {n.to, to}, {n.from, from}}
	// All are asked before any is counted: a note that does not go uses up nothing.
	for _, c := range counts {
		c.limiter.mu.Lock()
		full := len(c.limiter.recent(c.key, c.limiter.now())) >= c.limiter.most
		c.limiter.mu.Unlock()
		if full {
			return false
		}
	}
	for _, c := range counts {
		c.limiter.Allow(c.key)
	}
	return true
}
