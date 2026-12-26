package storage

import (
	"bytes"
	"cmp"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

// The examples of AWS's page "Signature Calculations for the Authorization Header", with the
// signatures it says they have.
func TestSignsAsAWSPublishes(t *testing.T) {
	config := S3Config{Region: "us-east-1", KeyID: "AKIAIOSFODNN7EXAMPLE", Secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"}
	at := time.Date(2013, 5, 24, 0, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		method, address, body string
		headers               map[string]string
		signature             string
	}{
		{"GET", "https://examplebucket.s3.amazonaws.com/test.txt", "", map[string]string{"Range": "bytes=0-9"},
			"f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"},
		{"PUT", "https://examplebucket.s3.amazonaws.com/test$file.text", "Welcome to Amazon S3.",
			map[string]string{"Date": "Fri, 24 May 2013 00:00:00 GMT", "X-Amz-Storage-Class": "REDUCED_REDUNDANCY"},
			"98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd"},
		{"GET", "https://examplebucket.s3.amazonaws.com/?lifecycle", "", nil,
			"fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543"},
	} {
		request, err := http.NewRequest(c.method, c.address, strings.NewReader(c.body))
		if err != nil {
			t.Fatal(err)
		}
		for name, value := range c.headers {
			request.Header.Set(name, value)
		}
		sign(request, hashed([]byte(c.body)), config, at)
		if got := request.Header.Get("Authorization"); !strings.HasSuffix(got, "Signature="+c.signature) {
			t.Errorf("%s %s: %s", c.method, c.address, got)
		}
	}
}

func random() string {
	raw := make([]byte, 8)
	rand.Read(raw)
	return hex.EncodeToString(raw)
}

// What every kind of storage does.
func keeps(t *testing.T, s Storage) {
	t.Helper()
	ctx := context.Background()
	key, data := "test-"+random(), []byte("\x89PNG\r\n\x1a\n and some bytes \x00\xff")
	if _, err := s.Get(ctx, key); !errors.Is(err, ErrMissing) {
		t.Fatalf("before it is put: %v", err)
	}
	if err := s.Put(ctx, key, "image/png", data); err != nil {
		t.Fatal(err)
	}
	got, err := s.Get(ctx, key)
	if err != nil || !bytes.Equal(got, data) {
		t.Fatalf("read back %d bytes, %v", len(got), err)
	}
	if err := s.Delete(ctx, key); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Get(ctx, key); !errors.Is(err, ErrMissing) {
		t.Fatalf("after it is deleted: %v", err)
	}
	if err := s.Delete(ctx, key); err != nil {
		t.Fatalf("deleting what is not there: %v", err)
	}
	for _, key := range []string{"", ".", "..", "../x", "a/b", "a?b", ".hidden"} {
		if err := s.Put(ctx, key, "image/png", data); err == nil {
			t.Errorf("%q was taken as a key", key)
		}
		if _, err := s.Get(ctx, key); err == nil {
			t.Errorf("%q was read", key)
		}
	}
}

func TestFolderKeepsFiles(t *testing.T) {
	dir := t.TempDir() + "/made"
	s, err := Open(Config{Dir: dir})
	if err != nil {
		t.Fatal(err)
	}
	keeps(t, s)
	if left, _ := os.ReadDir(dir); len(left) != 0 {
		t.Errorf("%d files are left", len(left))
	}
}

// Against a real store, where one is named: TEST_S3_ENDPOINT, TEST_S3_BUCKET (which
// exists), TEST_S3_ACCESS_KEY_ID and TEST_S3_SECRET_ACCESS_KEY, and if wanted
// TEST_S3_REGION and TEST_S3_PREFIX. It must check signatures.
func TestS3KeepsFiles(t *testing.T) {
	config := S3Config{
		Endpoint: os.Getenv("TEST_S3_ENDPOINT"), Bucket: os.Getenv("TEST_S3_BUCKET"), Region: cmp.Or(os.Getenv("TEST_S3_REGION"), "us-east-1"),
		Prefix: os.Getenv("TEST_S3_PREFIX"),
		KeyID:  os.Getenv("TEST_S3_ACCESS_KEY_ID"), Secret: os.Getenv("TEST_S3_SECRET_ACCESS_KEY"),
	}
	if config.Endpoint == "" {
		t.Skip("set TEST_S3_ENDPOINT to try an S3-compatible store")
	}
	s, err := Open(Config{S3: config})
	if err != nil {
		t.Fatal(err)
	}
	keeps(t, s)

	config.Secret += "-wrong"
	wrong, err := NewS3(config)
	if err != nil {
		t.Fatal(err)
	}
	var status *StatusError
	if err := wrong.Put(context.Background(), "test-"+random(), "image/png", []byte("x")); !errors.As(err, &status) || status.Status != 403 {
		t.Errorf("a wrong secret: %v", err)
	}
	if _, err := wrong.Get(context.Background(), "test-"+random()); !errors.As(err, &status) || status.Status != 403 {
		t.Errorf("a wrong secret reads: %v", err)
	}
}
