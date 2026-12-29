package limit

import (
	"fmt"
	"testing"
	"time"
)

func clocked(n *Notes) func(time.Duration) {
	at := time.Unix(1_000_000, 0)
	for _, l := range []*Limiter{n.workspace, n.to, n.from} {
		l.now = func() time.Time { return at }
		l.swept = at
	}
	return func(passed time.Duration) { at = at.Add(passed) }
}

func TestANoteIsWrittenOnceADayAboutOneWorkspace(t *testing.T) {
	n := NewNotes()
	pass := clocked(n)
	if !n.May("a", "x@example.com", "w") {
		t.Fatal("the first note must go")
	}
	pass(day - time.Millisecond)
	if n.May("a", "x@example.com", "w") {
		t.Fatal("not again within a day")
	}
	pass(time.Millisecond)
	if !n.May("a", "x@example.com", "w") {
		t.Fatal("again after a day")
	}
}

func TestOneAddressGetsFiveNotesADayWhoeverAddsIt(t *testing.T) {
	n := NewNotes()
	clocked(n)
	for i := range 7 {
		if got, want := n.May(fmt.Sprint("p", i), "x@example.com", fmt.Sprint("w", i)), i < 5; got != want {
			t.Fatalf("note %d: %v", i, got)
		}
	}
}

func TestOnePersonCausesFiftyNotesADay(t *testing.T) {
	n := NewNotes()
	pass := clocked(n)
	note := func(from string, i int) bool { return n.May(from, fmt.Sprintf("x%d@example.com", i), "w") }
	for i := range 50 {
		if !note("a", i) {
			t.Fatalf("note %d must go", i)
		}
	}
	if note("a", 50) {
		t.Fatal("no 51st")
	}
	if !note("b", 50) {
		t.Fatal("another person's note goes")
	}
	pass(day)
	if !note("a", 51) {
		t.Fatal("again after a day")
	}
}

func TestTheLimitOnTries(t *testing.T) {
	l := New(3, 10*time.Second)
	got := []bool{l.Allow("a"), l.Allow("a"), l.Allow("a"), l.Allow("a"), l.Allow("b")}
	if fmt.Sprint(got) != "[true true true false true]" {
		t.Fatal(got)
	}
}

func TestForgettingAKeyStartsItOverAndLeavesTheOthers(t *testing.T) {
	l := New(2, time.Minute)
	for _, key := range []string{"a", "a", "b", "b"} {
		l.Allow(key)
	}
	l.Forget("a")
	l.Forget("never seen")
	if !l.Allow("a") || !l.Allow("a") || l.Allow("a") || l.Allow("b") {
		t.Fatal("a starts over and b does not")
	}
}
