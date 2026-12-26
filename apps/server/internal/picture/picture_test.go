package picture

import (
	"bytes"
	"encoding/binary"
	"errors"
	"hash/crc32"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"image/png"
	"runtime"
	"testing"
)

func encoded(t *testing.T, format string, width, height int) []byte {
	t.Helper()
	img := image.NewPaletted(image.Rect(0, 0, width, height), []color.Color{color.Black, color.White})
	var out bytes.Buffer
	var err error
	switch format {
	case "png":
		err = png.Encode(&out, img)
	case "jpeg":
		err = jpeg.Encode(&out, img, nil)
	case "gif":
		err = gif.Encode(&out, img, nil)
	}
	if err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func TestTakesTheThreeKinds(t *testing.T) {
	for _, format := range []string{"png", "jpeg", "gif"} {
		data := encoded(t, format, 7, 5)
		info, err := Inspect(data)
		if err != nil || info != (Info{"image/" + format, 7, 5}) {
			t.Errorf("%s: %+v, %v", format, info, err)
		}
		if _, err := Inspect(data[:len(data)/2]); !errors.Is(err, ErrNot) {
			t.Errorf("half a %s: %v", format, err)
		}
	}
}

func TestRefusesWhatIsNotAPicture(t *testing.T) {
	for _, data := range [][]byte{nil, []byte("hello"), []byte("<svg xmlns='http://www.w3.org/2000/svg'/>"), []byte("RIFF\x1a\x00\x00\x00WEBPVP8L")} {
		if _, err := Inspect(data); !errors.Is(err, ErrNot) {
			t.Errorf("%q: %v", data, err)
		}
	}
}

// A few bytes can say that they unpack into gigabytes. The size is refused from the header,
// without the memory for it being asked for.
func TestRefusesByTheHeaderBeforeUnpacking(t *testing.T) {
	data := encoded(t, "png", 7, 5)
	// The header: its name and 13 bytes, after the signature and its length.
	for _, size := range [][2]uint32{{40_000, 40_000}, {5001, 1}, {4500, 4500}} {
		claimed := bytes.Clone(data)
		binary.BigEndian.PutUint32(claimed[16:], size[0])
		binary.BigEndian.PutUint32(claimed[20:], size[1])
		binary.BigEndian.PutUint32(claimed[29:], crc32.ChecksumIEEE(claimed[12:29]))
		var before, after runtime.MemStats
		runtime.ReadMemStats(&before)
		if _, err := Inspect(claimed); !errors.Is(err, ErrTooLarge) {
			t.Errorf("%v: %v", size, err)
		}
		runtime.ReadMemStats(&after)
		if used := after.TotalAlloc - before.TotalAlloc; used > 1_000_000 {
			t.Errorf("%v: %d bytes were asked for", size, used)
		}
	}
}
