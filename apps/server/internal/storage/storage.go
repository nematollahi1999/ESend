// Package storage keeps the files of uploaded pictures: in a folder on this computer, or in
// a bucket of any S3-compatible store.
package storage

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
)

// ErrMissing means there is no file under this key.
var ErrMissing = errors.New("there is no such file")

// The most that is read back of one file. Uploads are far smaller.
const mostRead = 10_000_000

// Storage holds files under keys, which are plain names.
type Storage interface {
	Put(ctx context.Context, key, contentType string, data []byte) error
	Get(ctx context.Context, key string) ([]byte, error)
	// Delete succeeds where there is nothing to delete.
	Delete(ctx context.Context, key string) error
}

// Config says which of the two it is: S3 where a bucket is named, else the folder.
type Config struct {
	Dir string
	S3  S3Config
}

func Open(c Config) (Storage, error) {
	if c.S3.Bucket != "" {
		return NewS3(c.S3)
	}
	if c.S3.PublicURL != "" {
		return nil, errors.New("S3_PUBLIC_URL needs S3_BUCKET")
	}
	if err := os.MkdirAll(c.Dir, 0o750); err != nil {
		return nil, errors.New("IMAGE_DIR is not a folder that can be made")
	}
	return Folder(c.Dir), nil
}

// So that no key can name a file outside the folder, or a part of an address.
var plainName = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]*$`)

func checked(key string) error {
	if !plainName.MatchString(key) {
		return ErrMissing
	}
	return nil
}

// Folder keeps the files in one folder.
type Folder string

func (f Folder) Put(_ context.Context, key, _ string, data []byte) error {
	if err := checked(key); err != nil {
		return err
	}
	// Written beside, then renamed, so that half a file is never served.
	part, err := os.CreateTemp(string(f), ".upload-*")
	if err != nil {
		return err
	}
	defer os.Remove(part.Name())
	_, err = part.Write(data)
	if err = errors.Join(err, part.Close()); err != nil {
		return err
	}
	return os.Rename(part.Name(), filepath.Join(string(f), key))
}

func (f Folder) Get(_ context.Context, key string) ([]byte, error) {
	if err := checked(key); err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(string(f), key))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, ErrMissing
	}
	return data, err
}

func (f Folder) Delete(_ context.Context, key string) error {
	if err := checked(key); err != nil {
		return err
	}
	err := os.Remove(filepath.Join(string(f), key))
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	return err
}
