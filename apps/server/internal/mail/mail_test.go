package mail

import (
	"bufio"
	"net"
	netmail "net/mail"
	"strings"
	"testing"
)

func TestSubjectCannotAddHeaders(t *testing.T) {
	from := &netmail.Address{Address: "app@example.com"}
	data, err := message(from, Letter{To: "me@example.com", Subject: "Hi\r\nBcc: them@example.com", HTML: "<p>a</p>", Text: "a"})
	if err != nil {
		t.Fatal(err)
	}
	read, err := netmail.ReadMessage(strings.NewReader(string(data)))
	if err != nil {
		t.Fatal(err)
	}
	if read.Header.Get("Bcc") != "" {
		t.Fatal("the subject added a header")
	}
}

func TestLongSubjectFitsALine(t *testing.T) {
	from := &netmail.Address{Address: "app@example.com"}
	data, err := message(from, Letter{To: "me@example.com", Subject: strings.Repeat("a", 5000), HTML: "<p>a</p>", Text: "a"})
	if err != nil {
		t.Fatal(err)
	}
	for _, line := range strings.Split(string(data), "\r\n") {
		if len(line) > 998 {
			t.Fatalf("a line of %d bytes", len(line))
		}
	}
}

// A mail server that takes the email and hangs up without answering the goodbye.
func server(t *testing.T, takes bool) (host, port string) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { listener.Close() })
	go func() {
		connection, err := listener.Accept()
		if err != nil {
			return
		}
		defer connection.Close()
		lines := bufio.NewReader(connection)
		say := func(line string) { connection.Write([]byte(line + "\r\n")) }
		say("220 here")
		inData := false
		for {
			line, err := lines.ReadString('\n')
			if err != nil {
				return
			}
			switch {
			case inData:
				if line == ".\r\n" {
					if takes {
						say("250 taken")
						return
					}
					say("554 no")
					inData = false
				}
			case strings.HasPrefix(line, "DATA"):
				say("354 go on")
				inData = true
			case strings.HasPrefix(line, "QUIT"):
				return
			default:
				say("250 ok")
			}
		}
	}()
	host, port, err = net.SplitHostPort(listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	return host, port
}

func TestDeliverSaysWhetherTheServerTookIt(t *testing.T) {
	for _, takes := range []bool{true, false} {
		host, port := server(t, takes)
		mailer := New(Config{Host: host, Port: port, From: "app@example.com"})
		err := mailer.Deliver(Letter{To: "me@example.com", Subject: "s", HTML: "<p>a</p>", Text: "a"})
		if takes && err != nil {
			t.Fatalf("it was taken, and Deliver says: %v", err)
		}
		if !takes && err == nil {
			t.Fatal("it was refused, and Deliver says nothing")
		}
	}
}
