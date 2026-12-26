// Package render asks the private renderer, which is the email engine in Node. It has no
// database and no secrets, and every rule about designs lives there and in `packages/`.
package render

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

// ErrAway means the renderer did not answer as it should.
var ErrAway = errors.New("the renderer did not answer")

type Client struct {
	base string
	http *http.Client
}

func New(base string) *Client {
	// A connection for each question. The renderer draws on one thread, and after some
	// seconds of that it closes the connections it was keeping, with another person's
	// question perhaps already on its way down one. They are on this computer: cheap.
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.DisableKeepAlives = true
	return &Client{base: base, http: &http.Client{Timeout: 15 * time.Second, Transport: transport}}
}

// Ask sends one question. What the renderer refuses, with words written to be shown,
// comes back as a store.Refused.
func (c *Client) Ask(ctx context.Context, path string, question, answer any) error {
	body, err := json.Marshal(question)
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := c.http.Do(request)
	if err != nil {
		return fmt.Errorf("%w: %w", ErrAway, err)
	}
	defer response.Body.Close()
	decoder := json.NewDecoder(io.LimitReader(response.Body, 20<<20))
	if response.StatusCode == http.StatusOK {
		if err := decoder.Decode(answer); err != nil {
			return fmt.Errorf("%w: %w", ErrAway, err)
		}
		return nil
	}
	var refusal struct {
		Error string `json:"error"`
	}
	if response.StatusCode < 500 && decoder.Decode(&refusal) == nil && refusal.Error != "" {
		return store.Refuse(response.StatusCode, refusal.Error)
	}
	return ErrAway
}
