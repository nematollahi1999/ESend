package web

import (
	"strings"
	"testing"
)

func TestKeepsAPathOnThisSite(t *testing.T) {
	for _, path := range []string{"/", "/w/acme", "/w/acme/members?tab=all", "/w/acme#top"} {
		if got := safeNext(path); got != path {
			t.Errorf("%q became %q", path, got)
		}
	}
}

func TestGoesToTheFrontPageInsteadOfElsewhere(t *testing.T) {
	for _, value := range []string{
		"", "w/acme", "https://example.com/", "javascript:alert(1)", "//example.com", "///example.com",
		`/\example.com`, `\\example.com`, "/\t/example.com", "/\n/example.com", "/.//example.com",
		"/..//example.com", "/%2e//example.com", "/%2F%2Fexample.com", "/%5cexample.com", "/" + strings.Repeat("a", 3000),
	} {
		if got := safeNext(value); got != "/" {
			t.Errorf("%q was kept as %q", value, got)
		}
	}
}
