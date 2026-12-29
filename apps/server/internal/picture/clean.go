package picture

// A photo says where and when it was taken and with what, and an editor writes its own
// notes. Whoever gets an email with the picture could read them, so they are taken out
// before it is kept. Nothing is drawn again: what shows is as it was.
//
// Only what is known to change how a picture looks is kept, so that a kind of note that is
// not thought of here goes too. So does whatever follows the end of the picture, such as
// the film of a motion photo.

import (
	"bytes"
	"encoding/binary"
	"slices"
)

// Take says what a picture is, and gives it back without its notes.
func Take(data []byte) ([]byte, Info, error) {
	var clean []byte
	var turned int
	ok := false
	switch {
	case bytes.HasPrefix(data, []byte("\xff\xd8")):
		clean, turned, ok = cleanJPEG(data)
	case bytes.HasPrefix(data, []byte("\x89PNG\r\n\x1a\n")):
		clean, ok = cleanPNG(data)
	case bytes.HasPrefix(data, []byte("GIF87a")), bytes.HasPrefix(data, []byte("GIF89a")):
		clean, ok = cleanGIF(data)
	}
	if !ok {
		return nil, Info{}, ErrNot
	}
	// What is kept is what is looked through: that it is a picture, and of what size.
	info, err := Inspect(clean)
	if err != nil {
		return nil, Info{}, err
	}
	// From 5 on, the picture shows lying on its side.
	if turned >= 5 {
		info.Width, info.Height = info.Height, info.Width
	}
	return clean, info, nil
}

// The segments of a JPEG that change how it looks, by marker, and what each begins with.
var jpegKept = map[byte]string{0xe0: "JFIF\x00", 0xe2: "ICC_PROFILE\x00", 0xee: "Adobe"}

// cleanJPEG also says which way up the picture is, from 1 to 8, or 0 when it does not say.
func cleanJPEG(data []byte) (clean []byte, turned int, ok bool) {
	out := []byte{0xff, 0xd8}
	// Where the note of which way up goes: the start, or after the JFIF segment there.
	note := len(out)
	for at := 2; ; {
		// A marker is 0xFF and a byte. Fill bytes and strays before it are left out.
		for at < len(data) && data[at] != 0xff {
			at++
		}
		for at < len(data) && data[at] == 0xff {
			at++
		}
		if at >= len(data) {
			return nil, 0, false
		}
		marker := data[at]
		at++
		switch {
		case marker == 0xd9:
			if turned > 1 {
				out = slices.Insert(out, note, orientation(turned)...)
			}
			return append(out, 0xff, marker), turned, true
		case marker == 0x00:
			continue
		case marker == 0x01 || marker >= 0xd0 && marker <= 0xd7:
			out = append(out, 0xff, marker)
			continue
		case marker == 0xd8 || at+2 > len(data):
			return nil, 0, false
		}
		length := int(binary.BigEndian.Uint16(data[at:]))
		if length < 2 || at+length > len(data) {
			return nil, 0, false
		}
		held := data[at+2 : at+length]
		// Application segments, their extensions and comments.
		keep := !(marker >= 0xe0 && marker <= 0xfe)
		if start, known := jpegKept[marker]; known && bytes.HasPrefix(held, []byte(start)) {
			keep = true
		}
		if marker == 0xe1 && turned == 0 {
			turned = turnedOf(held)
		}
		if keep {
			first := len(out) == 2
			out = append(append(out, 0xff, marker), data[at:at+length]...)
			if first && marker == 0xe0 {
				note = len(out)
			}
		}
		at += length
		if marker != 0xda {
			continue
		}
		// The dots of the picture follow, up to the next marker that is not part of them.
		end := at
		for {
			found := bytes.IndexByte(data[end:], 0xff)
			if found < 0 || end+found+1 >= len(data) {
				return nil, 0, false
			}
			end += found
			switch next := data[end+1]; {
			case next == 0x00 || next >= 0xd0 && next <= 0xd7:
				end += 2
				continue
			case next == 0xff:
				end++
				continue
			}
			break
		}
		out = append(out, data[at:end]...)
		at = end
	}
}

// turnedOf reads which way up from an Exif segment, or gives 0.
func turnedOf(held []byte) int {
	tiff, found := bytes.CutPrefix(held, []byte("Exif\x00\x00"))
	if !found || len(tiff) < 8 {
		return 0
	}
	var order binary.ByteOrder = binary.LittleEndian
	switch string(tiff[:2]) {
	case "II":
	case "MM":
		order = binary.BigEndian
	default:
		return 0
	}
	at := int(order.Uint32(tiff[4:]))
	if order.Uint16(tiff[2:]) != 42 || at < 8 || at > len(tiff)-2 {
		return 0
	}
	entries := int(order.Uint16(tiff[at:]))
	for at += 2; entries > 0 && at+12 <= len(tiff); entries, at = entries-1, at+12 {
		// Tag 0x0112, a single short number.
		if order.Uint16(tiff[at:]) == 0x0112 && order.Uint16(tiff[at+2:]) == 3 && order.Uint32(tiff[at+4:]) == 1 {
			if value := int(order.Uint16(tiff[at+8:])); value >= 1 && value <= 8 {
				return value
			}
		}
	}
	return 0
}

// orientation is an Exif segment that says which way up and nothing else.
func orientation(turned int) []byte {
	return []byte("\xff\xe1\x00\x22Exif\x00\x00MM\x00\x2a\x00\x00\x00\x08" +
		"\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01\x00" + string([]byte{byte(turned)}) + "\x00\x00" +
		"\x00\x00\x00\x00")
}

// The chunks that are not part of the picture itself and change how it looks. The others
// that may be left out, such as text and times, are.
var pngKept = []string{"tRNS", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "bKGD", "pHYs", "sPLT", "hIST", "cICP", "mDCv", "cLLi", "acTL", "fcTL", "fdAT"}

func cleanPNG(data []byte) ([]byte, bool) {
	out := bytes.Clone(data[:8])
	for at := 8; at+12 <= len(data); {
		length := binary.BigEndian.Uint32(data[at:])
		if uint64(length) > uint64(len(data)-at-12) {
			return nil, false
		}
		end := at + 12 + int(length)
		name := string(data[at+4 : at+8])
		// A capital first letter marks a chunk that the picture cannot be read without.
		if name[0] >= 'A' && name[0] <= 'Z' || slices.Contains(pngKept, name) {
			out = append(out, data[at:end]...)
		}
		if name == "IEND" {
			return out, true
		}
		at = end
	}
	return nil, false
}

// Extensions of a GIF that play it: how often it repeats, and its colours.
var gifKept = []string{"NETSCAPE2.0", "ANIMEXTS1.0", "ICCRGBG1012"}

func cleanGIF(data []byte) ([]byte, bool) {
	// The header, the size, and the colours of the whole picture if it has them.
	at := 13
	if len(data) < at {
		return nil, false
	}
	if data[10]&0x80 != 0 {
		at += 3 << (data[10]&7 + 1)
	}
	if at > len(data) {
		return nil, false
	}
	out := bytes.Clone(data[:at])
	// Blocks of data, each led by its length, up to an empty one.
	after := func(from int) (int, bool) {
		for from < len(data) {
			length := int(data[from])
			from += 1 + length
			if length == 0 {
				return from, true
			}
		}
		return 0, false
	}
	pictures := 0
	for at < len(data) {
		switch data[at] {
		case 0x3b:
			return append(out, 0x3b), true
		case 0x2c:
			if at+10 > len(data) {
				return nil, false
			}
			start := at + 10
			if packed := data[at+9]; packed&0x80 != 0 {
				start += 3 << (packed&7 + 1)
			}
			// One byte says how the dots are packed, then they come.
			end, ok := after(start + 1)
			if !ok {
				return nil, false
			}
			out = append(out, data[at:end]...)
			at = end
			pictures++
		case 0x21:
			if at+3 > len(data) {
				return nil, false
			}
			end, ok := after(at + 2)
			if !ok {
				return nil, false
			}
			keep := data[at+1] == 0xf9
			if data[at+1] == 0xff && data[at+2] == 11 && at+14 <= len(data) {
				keep = slices.Contains(gifKept, string(data[at+3:at+14]))
			}
			if keep {
				out = append(out, data[at:end]...)
			}
			at = end
		default:
			return nil, false
		}
	}
	// Some files end without saying so.
	if pictures == 0 {
		return nil, false
	}
	return append(out, 0x3b), true
}
