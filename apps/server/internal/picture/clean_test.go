package picture

import (
	"bytes"
	"encoding/binary"
	"errors"
	"hash/crc32"
	"image"
	"testing"
)

// What a phone or an editor writes into a picture, standing for a place and a time.
const secret = "51.5074N-0.1278W-2026:12:29"

// A JPEG segment: its marker, its length and what it holds.
func segment(marker byte, held string) []byte {
	out := []byte{0xff, marker, 0, 0}
	binary.BigEndian.PutUint16(out[2:], uint16(len(held)+2))
	return append(out, held...)
}

// The camera's notes, with which way up the picture is and then a place.
func exif(orientation byte) []byte {
	return segment(0xe1, "Exif\x00\x00II*\x00\x08\x00\x00\x00\x01\x00"+
		"\x12\x01\x03\x00\x01\x00\x00\x00"+string([]byte{orientation})+"\x00\x00\x00\x00\x00\x00\x00"+secret)
}

// The segments just after the first marker, and `after` the end of the picture.
func jpegWith(t *testing.T, after string, segments ...[]byte) []byte {
	plain := encoded(t, "jpeg", 7, 5)
	out := bytes.Clone(plain[:2])
	for _, one := range segments {
		out = append(out, one...)
	}
	return append(append(out, plain[2:]...), after...)
}

func chunk(name, held string) []byte {
	out := binary.BigEndian.AppendUint32(nil, uint32(len(held)))
	out = append(out, name...)
	out = append(out, held...)
	return binary.BigEndian.AppendUint32(out, crc32.ChecksumIEEE(out[4:]))
}

// Chunks after the header, which is 33 bytes with the signature, and `after` the end.
func pngWith(t *testing.T, after string, chunks ...[]byte) []byte {
	plain := encoded(t, "png", 7, 5)
	out := bytes.Clone(plain[:33])
	for _, one := range chunks {
		out = append(out, one...)
	}
	return append(append(out, plain[33:]...), after...)
}

// A GIF extension: its label and its blocks.
func extension(label byte, blocks ...string) []byte {
	out := []byte{0x21, label}
	for _, one := range blocks {
		out = append(append(out, byte(len(one))), one...)
	}
	return append(out, 0)
}

// Extensions after the header and the colours of the whole picture, and `after` the end.
func gifWith(t *testing.T, after string, extensions ...[]byte) []byte {
	plain := encoded(t, "gif", 7, 5)
	start := 13
	if plain[10]&0x80 != 0 {
		start += 3 << (plain[10]&7 + 1)
	}
	out := bytes.Clone(plain[:start])
	for _, one := range extensions {
		out = append(out, one...)
	}
	return append(append(out, plain[start:]...), after...)
}

func same(t *testing.T, a, b []byte) bool {
	t.Helper()
	first, _, err := image.Decode(bytes.NewReader(a))
	if err != nil {
		t.Fatal(err)
	}
	second, _, err := image.Decode(bytes.NewReader(b))
	if err != nil {
		t.Fatal(err)
	}
	if first.Bounds() != second.Bounds() {
		return false
	}
	for y := range first.Bounds().Dy() {
		for x := range first.Bounds().Dx() {
			r, g, b, a := first.At(x, y).RGBA()
			r2, g2, b2, a2 := second.At(x, y).RGBA()
			if r != r2 || g != g2 || b != b2 || a != a2 {
				return false
			}
		}
	}
	return true
}

func TestTakesOutWhereAndWhen(t *testing.T) {
	for name, given := range map[string][]byte{
		"a JPEG's notes": jpegWith(t, "", exif(1), segment(0xe1, "http://ns.adobe.com/xap/1.0/\x00"+secret),
			segment(0xed, "Photoshop 3.0\x00"+secret), segment(0xfe, secret), segment(0xe2, "MPF\x00"+secret),
			segment(0xe0, "JFXX\x00"+secret)),
		// A motion photo is a JPEG with a film after it, which says where it was taken too.
		"what follows a JPEG":      jpegWith(t, "ftypmp42"+secret),
		"a second picture after":   jpegWith(t, string(jpegWith(t, "", exif(1)))),
		"a PNG's notes":            pngWith(t, "", chunk("eXIf", secret), chunk("tEXt", "Comment\x00"+secret), chunk("zTXt", secret), chunk("iTXt", secret), chunk("tIME", secret), chunk("prVt", secret)),
		"what follows a PNG":       pngWith(t, secret),
		"a GIF's notes":            gifWith(t, "", extension(0xfe, secret), extension(0xff, "XMP DataXMP", secret), extension(0x01, "\x00\x00\x00\x00\x07\x00\x05\x00\x08\x08\x00\x01", secret)),
		"what follows a GIF's end": gifWith(t, secret),
	} {
		taken, info, err := Take(given)
		if err != nil {
			t.Errorf("%s: %v", name, err)
			continue
		}
		if bytes.Contains(taken, []byte(secret)) {
			t.Errorf("%s: it is still there", name)
		}
		if info.Width != 7 || info.Height != 5 || !same(t, given, taken) {
			t.Errorf("%s: the picture is not as it was: %+v", name, info)
		}
	}
}

// What changes how a picture looks stays.
func TestKeepsWhatShows(t *testing.T) {
	for name, given := range map[string][]byte{
		"a JPEG": jpegWith(t, "", segment(0xe0, "JFIF\x00\x01\x02\x00\x00\x01\x00\x01\x00\x00"), segment(0xe2, "ICC_PROFILE\x00\x01\x01colours"), segment(0xee, "Adobe\x00d\x00\x00\x00\x00\x00")),
		"a PNG":  pngWith(t, "", chunk("gAMA", "\x00\x00\xb1\x8f"), chunk("pHYs", "\x00\x00\x0b\x13\x00\x00\x0b\x13\x01")),
		"a GIF":  gifWith(t, "", extension(0xff, "NETSCAPE2.0", "\x01\x00\x00"), extension(0xff, "ICCRGBG1012", "colours"), extension(0xf9, "\x04\x0a\x00\x00")),
	} {
		taken, _, err := Take(given)
		if err != nil || !bytes.Equal(taken, given) {
			t.Errorf("%s: %d bytes of %d, %v", name, len(taken), len(given), err)
		}
	}
}

// A phone turns a photo by writing which way up it is, not by turning its dots. That note
// stays, alone, and the size is the size the picture shows at.
func TestKeepsWhichWayUp(t *testing.T) {
	for orientation, size := range map[byte][2]int{1: {7, 5}, 3: {7, 5}, 6: {5, 7}, 8: {5, 7}} {
		taken, info, err := Take(jpegWith(t, "", exif(orientation)))
		if err != nil {
			t.Fatal(err)
		}
		if info.Width != size[0] || info.Height != size[1] {
			t.Errorf("orientation %d: %d by %d", orientation, info.Width, info.Height)
		}
		if bytes.Contains(taken, []byte(secret)) || bytes.Contains(taken, []byte("Exif")) != (orientation != 1) {
			t.Errorf("orientation %d: %q", orientation, taken[:40])
		}
		// Taken again, nothing changes: what is written is what is read.
		again, second, err := Take(taken)
		if err != nil || second != info || !bytes.Equal(again, taken) {
			t.Errorf("orientation %d, taken again: %+v, %v", orientation, second, err)
		}
	}
}

// No file, however it is cut or changed, stops the program: it is taken or refused.
func TestSurvivesAnyFile(t *testing.T) {
	for _, whole := range [][]byte{jpegWith(t, "x", exif(6)), pngWith(t, "x", chunk("tEXt", secret)), gifWith(t, "x", extension(0xfe, secret))} {
		for end := range len(whole) {
			Take(whole[:end])
		}
		for at := range len(whole) {
			changed := bytes.Clone(whole)
			changed[at] ^= 0xff
			Take(changed)
		}
	}
	if _, _, err := Take([]byte("hello")); !errors.Is(err, ErrNot) {
		t.Error(err)
	}
}
