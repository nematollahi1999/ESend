// The three requests the app needs of an S3-compatible store, signed with AWS Signature
// Version 4. Addresses are written path style, `<endpoint>/<bucket>/<key>`, which AWS and
// the stores that speak its language all take.
package storage

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
)

type S3Config struct {
	// Such as https://s3.eu-central-1.amazonaws.com.
	Endpoint string
	Bucket   string
	Region   string
	KeyID    string
	Secret   string
}

type S3 struct {
	config S3Config
	http   *http.Client
}

// StatusError is an answer of the store that was not expected. It holds no key and no name.
type StatusError struct{ Status int }

func (e *StatusError) Error() string { return fmt.Sprintf("the image store answered %d", e.Status) }

func NewS3(c S3Config) (*S3, error) {
	c.Endpoint = strings.TrimRight(c.Endpoint, "/")
	address, err := url.Parse(c.Endpoint)
	if err != nil || address.Host == "" || (address.Scheme != "http" && address.Scheme != "https") {
		return nil, errors.New("S3_ENDPOINT is not an address, such as https://s3.eu-central-1.amazonaws.com")
	}
	return &S3{c, &http.Client{
		Timeout: 30 * time.Second,
		// A signed request is for the address it was signed for, and no other.
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}, nil
}

func (s *S3) do(ctx context.Context, method, key, contentType string, data []byte) (*http.Response, error) {
	if err := checked(key); err != nil {
		return nil, err
	}
	request, err := http.NewRequestWithContext(ctx, method, s.config.Endpoint+"/"+s.config.Bucket+"/"+key, bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	if contentType != "" {
		request.Header.Set("Content-Type", contentType)
	}
	sign(request, hashed(data), s.config, time.Now())
	return s.http.Do(request)
}

// Whether the answer is one that means it was done.
func done(response *http.Response) error {
	defer response.Body.Close()
	io.Copy(io.Discard, io.LimitReader(response.Body, 64<<10))
	if response.StatusCode/100 != 2 {
		return &StatusError{response.StatusCode}
	}
	return nil
}

func (s *S3) Put(ctx context.Context, key, contentType string, data []byte) error {
	response, err := s.do(ctx, http.MethodPut, key, contentType, data)
	if err != nil {
		return err
	}
	return done(response)
}

// Get tells a missing file by the status 404. AWS answers 403 instead to a key that may not
// list the bucket, so the key needs that permission as well.
func (s *S3) Get(ctx context.Context, key string) ([]byte, error) {
	response, err := s.do(ctx, http.MethodGet, key, "", nil)
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusOK {
		if err := done(response); response.StatusCode != http.StatusNotFound {
			return nil, err
		}
		return nil, ErrMissing
	}
	defer response.Body.Close()
	return io.ReadAll(io.LimitReader(response.Body, mostRead))
}

func (s *S3) Delete(ctx context.Context, key string) error {
	response, err := s.do(ctx, http.MethodDelete, key, "", nil)
	if err != nil {
		return err
	}
	if response.StatusCode == http.StatusNotFound {
		response.Body.Close()
		return nil
	}
	return done(response)
}

func hashed(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func keyed(key []byte, text string) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(text))
	return mac.Sum(nil)
}

// As S3 writes a path: everything but these and the slashes as %XX.
func encodedPath(path string) string {
	var out strings.Builder
	for _, b := range []byte(path) {
		if b == '/' || b == '-' || b == '.' || b == '_' || b == '~' ||
			(b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9') {
			out.WriteByte(b)
		} else {
			fmt.Fprintf(&out, "%%%02X", b)
		}
	}
	return out.String()
}

// sign adds the date, the hash of the body and the signature over them, the address and the
// headers the request has by now.
func sign(r *http.Request, bodyHash string, c S3Config, at time.Time) {
	stamp := at.UTC().Format("20060102T150405Z")
	day := stamp[:8]
	r.Header.Set("X-Amz-Date", stamp)
	r.Header.Set("X-Amz-Content-Sha256", bodyHash)

	host := r.Host
	if host == "" {
		host = r.URL.Host
	}
	headers := map[string]string{"host": host}
	for name, values := range r.Header {
		headers[strings.ToLower(name)] = strings.TrimSpace(strings.Join(values, ","))
	}
	names := make([]string, 0, len(headers))
	for name := range headers {
		names = append(names, name)
	}
	slices.Sort(names)
	var canonical strings.Builder
	for _, name := range names {
		canonical.WriteString(name + ":" + headers[name] + "\n")
	}
	signed := strings.Join(names, ";")

	// The address is sent as it was signed.
	path := encodedPath(r.URL.Path)
	r.URL.RawPath = path
	request := strings.Join([]string{
		r.Method, path, strings.ReplaceAll(r.URL.Query().Encode(), "+", "%20"), canonical.String(), signed, bodyHash,
	}, "\n")

	scope := day + "/" + c.Region + "/s3/aws4_request"
	toSign := strings.Join([]string{"AWS4-HMAC-SHA256", stamp, scope, hashed([]byte(request))}, "\n")
	key := []byte("AWS4" + c.Secret)
	for _, part := range []string{day, c.Region, "s3", "aws4_request"} {
		key = keyed(key, part)
	}
	r.Header.Set("Authorization", "AWS4-HMAC-SHA256 Credential="+c.KeyID+"/"+scope+
		",SignedHeaders="+signed+",Signature="+hex.EncodeToString(keyed(key, toSign)))
}
