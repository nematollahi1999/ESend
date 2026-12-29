// Package limit counts how often something is tried. Kept in memory: it starts over when
// the server does, and each server counts for itself.
package limit

import (
	"sync"
	"time"
)

type Limiter struct {
	most   int
	window time.Duration
	now    func() time.Time

	mu    sync.Mutex
	seen  map[string][]time.Time
	swept time.Time
}

func New(most int, window time.Duration) *Limiter {
	return &Limiter{most: most, window: window, now: time.Now, seen: map[string][]time.Time{}, swept: time.Now()}
}

func (l *Limiter) recent(key string, now time.Time) []time.Time {
	times := l.seen[key]
	for len(times) > 0 && now.Sub(times[0]) >= l.window {
		times = times[1:]
	}
	return times
}

// Forget drops what has been counted for this key.
func (l *Limiter) Forget(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.seen, key)
}

// Allow says whether this key may try now, and counts the try if so.
func (l *Limiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	if now.Sub(l.swept) >= l.window {
		for each := range l.seen {
			if len(l.recent(each, now)) == 0 {
				delete(l.seen, each)
			}
		}
		l.swept = now
	}
	times := l.recent(key, now)
	if len(times) >= l.most {
		l.seen[key] = times
		return false
	}
	l.seen[key] = append(times, now)
	return true
}
