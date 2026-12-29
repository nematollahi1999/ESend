// Uploaded pictures, and the icons the app comes with.
package web

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/nematollahi1999/ESend/apps/server/internal/logx"
	"github.com/nematollahi1999/ESend/apps/server/internal/picture"
	"github.com/nematollahi1999/ESend/apps/server/internal/storage"
	"github.com/nematollahi1999/ESend/apps/server/internal/store"
)

var imageTypes = []string{"image/png", "image/jpeg", "image/gif"}

const notAPicture = "Upload a PNG, JPEG or GIF picture."

// How much of a file's name is kept.
const longestName = 100

type imageAnswer struct {
	ID     string `json:"id"`
	Ref    string `json:"ref"`
	URL    string `json:"url"`
	Name   string `json:"name"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
	Bytes  int    `json:"bytes"`
}

func (s *Server) answerFor(a store.Asset) imageAnswer {
	return imageAnswer{a.ID, "asset:" + a.ID, s.imageBases()["asset"] + a.ID, a.Name, a.Width, a.Height, a.Bytes}
}

func (s *Server) images(c *call) error {
	all, err := s.store.AssetsOf(c.ctx(), c.scope)
	if err != nil {
		return err
	}
	images := []imageAnswer{}
	for _, asset := range all {
		images = append(images, s.answerFor(asset))
	}
	return c.json(200, map[string]any{"images": images})
}

// A random id, written as the database writes one. It is all it takes to fetch the picture.
func newID() string {
	b := make([]byte, 16)
	rand.Read(b)
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
}

// The name a file is shown by: without folders or anything that cannot be seen.
func fileName(typed string) string {
	name := strings.ToValidUTF8(typed, "")
	name = name[strings.LastIndexAny(name, `/\`)+1:]
	name = strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) {
			return -1
		}
		return r
	}, name))
	if runes := []rune(name); len(runes) > longestName {
		// Cut before the ending, which says what kind of file it is.
		ending := []rune(path.Ext(name))
		if len(ending) > 8 {
			ending = nil
		}
		name = string(runes[:longestName-len(ending)]) + string(ending)
	}
	if name == "" {
		return "image"
	}
	return name
}

// Looks a picture over, and gives it back as it is to be kept: without what says where and
// when it was made.
func (s *Server) take(ctx context.Context, data []byte) ([]byte, picture.Info, error) {
	select {
	case s.looking <- struct{}{}:
	case <-ctx.Done():
		return nil, picture.Info{}, ctx.Err()
	}
	defer func() { <-s.looking }()
	kept, info, err := picture.Take(data)
	switch {
	case errors.Is(err, picture.ErrTooLarge):
		return nil, info, store.Refuse(413, "That picture has too many pixels. Make it smaller, then upload it again.")
	case err != nil:
		return nil, info, store.Refuse(400, notAPicture)
	}
	return kept, info, nil
}

func (s *Server) uploadImage(c *call) error {
	declared, _, _ := mime.ParseMediaType(c.r.Header.Get("Content-Type"))
	if !slices.Contains(imageTypes, declared) {
		return store.Refuse(400, notAPicture)
	}
	data, err := io.ReadAll(http.MaxBytesReader(c.w, c.r.Body, picture.Bytes))
	var large *http.MaxBytesError
	if errors.As(err, &large) {
		return store.Refuse(413, fmt.Sprintf("That picture is too large. The most is %d MB.", picture.Bytes/1_000_000))
	}
	if err != nil {
		return store.Refuse(400, "The picture could not be read.")
	}
	// What it is, is read from the file. What the sender called it counts for nothing.
	data, info, err := s.take(c.ctx(), data)
	if err != nil {
		return err
	}
	if err := s.store.RoomForImage(c.ctx(), c.scope, len(data)); err != nil {
		return err
	}
	image := store.Asset{ID: newID(), Name: fileName(c.r.URL.Query().Get("name")), Width: info.Width, Height: info.Height, Bytes: len(data)}
	if err := s.keep(context.WithoutCancel(c.ctx()), c.scope, image, info.Type, data); err != nil {
		return err
	}
	return c.json(201, s.answerFor(image))
}

// Stores the file and lists the picture, or neither. Its context must not end with the
// request: a file that is stored and not listed would count against no limit.
func (s *Server) keep(ctx context.Context, scope store.Scope, image store.Asset, contentType string, data []byte) error {
	// The file first, so that no picture is listed whose file is not there.
	err := s.files.Put(ctx, image.ID, contentType, data)
	if err == nil {
		err = s.store.AddImage(ctx, scope, image)
	}
	if err != nil {
		// Also after a failed Put, which can have been taken without an answer coming.
		if left := s.files.Delete(ctx, image.ID); left != nil {
			logx.Problem("removing a file that was not kept", left)
		}
	}
	return err
}

func (s *Server) deleteImage(c *call) error {
	id := c.r.PathValue("id")
	err := s.store.DeleteImage(c.ctx(), c.scope, id, func() error {
		return s.files.Delete(context.WithoutCancel(c.ctx()), id)
	})
	if err != nil {
		return err
	}
	return c.json(200, struct{}{})
}

func (c *call) send(contentType, caching string, data []byte) error {
	header := c.w.Header()
	header.Set("Content-Type", contentType)
	header.Set("Content-Length", strconv.Itoa(len(data)))
	header.Set("Cache-Control", caching)
	c.w.Write(data)
	return nil
}

// Serves a picture to whoever has its address. The id is checked before it reaches the
// storage, and nothing is served that is not one of the three kinds.
func (s *Server) image(c *call) error {
	missing := store.Refuse(404, "There is no such picture.")
	id := c.r.PathValue("id")
	if !store.IsID(id) {
		return missing
	}
	data, err := s.files.Get(c.ctx(), id)
	if errors.Is(err, storage.ErrMissing) {
		return missing
	}
	if err != nil {
		return err
	}
	kind := http.DetectContentType(data)
	if !slices.Contains(imageTypes, kind) {
		return missing
	}
	// What an id names never changes.
	return c.send(kind, "public, max-age=31536000, immutable", data)
}

// A store that anyone can read, at an address of its own.
type published interface {
	PublicBase() string
	Publish(ctx context.Context, name, contentType string, data []byte) error
}

// PublishIcons puts the built-in icons beside the uploaded pictures where the store has a
// public address, so that an email shows them without asking the app. Until all of them are
// there, emails name the app's own. Call it before serving.
func (s *Server) PublishIcons(ctx context.Context) error {
	store, ok := s.files.(published)
	if !ok || store.PublicBase() == "" {
		return nil
	}
	icons, err := files.ReadDir("icons")
	if err != nil {
		return err
	}
	for _, icon := range icons {
		data, err := files.ReadFile("icons/" + icon.Name())
		if err != nil {
			return err
		}
		if err := store.Publish(ctx, "icons/"+icon.Name(), "image/png", data); err != nil {
			return err
		}
	}
	s.icons = store.PublicBase() + "icons/"
	return nil
}

var iconFile = regexp.MustCompile(`^[a-z-]+\.png$`)

func (s *Server) icon(c *call) error {
	missing := store.Refuse(404, "There is no such icon.")
	name := c.r.PathValue("file")
	if !iconFile.MatchString(name) {
		return missing
	}
	data, err := files.ReadFile("icons/" + name)
	if err != nil {
		return missing
	}
	// Not for ever: a later version may draw them anew.
	return c.send("image/png", "public, max-age=2592000", data)
}
