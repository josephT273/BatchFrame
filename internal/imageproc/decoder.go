package imageproc

import (
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"os"

	_ "golang.org/x/image/bmp"
	_ "golang.org/x/image/tiff"
	_ "golang.org/x/image/webp"
)

// DecodedImage wraps a decoded photograph together with its source format and pixel dimensions.
type DecodedImage struct {
	Image  image.Image
	Format string
	Width  int
	Height int
}

// DecodeFile reads and decodes a source photograph without altering or cropping its dimensions.
// JPEG inputs are decoded as-is; exporting to PNG does not restore information already lost in JPEG compression.
func DecodeFile(path string) (*DecodedImage, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open image %q: %w", path, err)
	}
	defer file.Close()

	img, format, err := image.Decode(file)
	if err != nil {
		return nil, fmt.Errorf("decode image %q: %w", path, err)
	}

	bounds := img.Bounds()
	w, h := bounds.Dx(), bounds.Dy()
	if w <= 0 || h <= 0 {
		return nil, fmt.Errorf("invalid image dimensions %dx%d in %q", w, h, path)
	}

	return &DecodedImage{
		Image:  img,
		Format: format,
		Width:  w,
		Height: h,
	}, nil
}
