package web

import (
	"net/url"
	"strings"
	"unicode"
)

// Where a person may be sent on to: a path of this site and nowhere else.
//
// The app's own addresses have no dots as segments and no encoded slashes, so anything
// that has them is refused rather than worked out as a browser would.
func safeNext(value string) string {
	// A browser takes `//name` as another site, and `/\name` as the same thing.
	if len(value) > 2000 || !strings.HasPrefix(value, "/") || strings.HasPrefix(value, "//") ||
		strings.Contains(value, `\`) || strings.ContainsFunc(value, unicode.IsControl) {
		return "/"
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme != "" || parsed.Host != "" {
		return "/"
	}
	path := strings.ToLower(parsed.EscapedPath())
	if strings.Contains(path, "%2f") || strings.Contains(path, "%5c") {
		return "/"
	}
	for _, segment := range strings.Split(strings.ReplaceAll(path, "%2e", "."), "/") {
		if segment == "." || segment == ".." {
			return "/"
		}
	}
	return value
}
