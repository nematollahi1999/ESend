// Package picture says whether an upload is a picture that emails can show, and how large.
package picture

import (
	"bytes"
	"errors"
	"image"
	// The three kinds that every email client shows. No SVG, which can hold a script, and no
	// WebP, which classic Outlook cannot read.
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
)

// Bytes is the largest file that is taken: IMAGE_BYTES of the builder.
const Bytes = 2_000_000

// The most on a side and in all. Looking through a picture takes memory for each pixel,
// however small its file.
const (
	mostSide   = 5000
	mostPixels = 16_000_000
)

var (
	ErrNot      = errors.New("this is not a PNG, JPEG or GIF picture")
	ErrTooLarge = errors.New("this picture has too many pixels")
)

type Info struct {
	// As a Content-Type.
	Type          string
	Width, Height int
}

// Inspect goes by what the file holds. Its size is read from its header, and only a
// picture of a size that is taken is then read through: of a GIF, its first frame.
func Inspect(data []byte) (Info, error) {
	header, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "png" && format != "jpeg" && format != "gif") || header.Width < 1 || header.Height < 1 {
		return Info{}, ErrNot
	}
	if header.Width > mostSide || header.Height > mostSide || header.Width*header.Height > mostPixels {
		return Info{}, ErrTooLarge
	}
	if _, _, err := image.Decode(bytes.NewReader(data)); err != nil {
		return Info{}, ErrNot
	}
	return Info{"image/" + format, header.Width, header.Height}, nil
}
