package web

import (
	"net/http/httptest"
	"testing"

	"github.com/nematollahi1999/ESend/apps/server/internal/config"
)

// The limit on tries is by address. An IPv6 visitor has a whole network of them, so it is
// the network that is counted.
func TestClientAddressCountsAnIPv6NetworkAsOne(t *testing.T) {
	address := func(proxy, remote, forwarded string) string {
		s := &Server{config: config.Config{ProxyHeader: proxy}}
		r := httptest.NewRequest("POST", "/sign-in", nil)
		r.RemoteAddr = remote
		if forwarded != "" {
			r.Header.Set("X-Forwarded-For", forwarded)
		}
		return s.clientAddress(r)
	}
	same := [][2]string{
		{address("", "[2001:db8:1:2::1]:5000", ""), address("", "[2001:db8:1:2:ffff:ffff:ffff:ffff]:6000", "")},
		{address("X-Forwarded-For", "127.0.0.1:1", "2001:db8:1:2::1"), address("X-Forwarded-For", "127.0.0.1:1", "203.0.113.9, 2001:DB8:1:2::99")},
		{address("", "[::ffff:203.0.113.5]:1", ""), address("", "203.0.113.5:2", "")},
	}
	for i, pair := range same {
		if pair[0] != pair[1] {
			t.Errorf("case %d: %q and %q count apart", i, pair[0], pair[1])
		}
	}
	different := [][2]string{
		{address("", "[2001:db8:1:2::1]:1", ""), address("", "[2001:db8:1:3::1]:1", "")},
		{address("", "203.0.113.5:1", ""), address("", "203.0.113.6:1", "")},
		{address("", "[::ffff:203.0.113.5]:1", ""), address("", "[::ffff:203.0.113.6]:1", "")},
	}
	for i, pair := range different {
		if pair[0] == pair[1] {
			t.Errorf("case %d: both count as %q", i, pair[0])
		}
	}
}
