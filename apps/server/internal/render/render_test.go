package render

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"testing"
)

// A renderer that has been busy for some seconds closes the connections it was keeping,
// with a question already on its way down one. So a question never goes down a connection
// that another went before: this renderer answers the first on each and drops the next.
func TestEachQuestionHasAConnectionOfItsOwn(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	go func() {
		for {
			connection, err := listener.Accept()
			if err != nil {
				return
			}
			go func() {
				defer connection.Close()
				reader := bufio.NewReader(connection)
				request, err := http.ReadRequest(reader)
				if err != nil {
					return
				}
				io.Copy(io.Discard, request.Body)
				io.WriteString(connection, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{}")
				// The next question on this one is read and not answered.
				http.ReadRequest(reader)
			}()
		}
	}()
	client := New("http://" + listener.Addr().String())
	for i := range 3 {
		var answer json.RawMessage
		if err := client.Ask(context.Background(), "/starters", struct{}{}, &answer); err != nil {
			t.Fatalf("question %d: %v", i+1, err)
		}
	}
}
