package imageproc

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
)

// LoadTemplatePNG decodes and validates a transparent PNG overlay template.
func LoadTemplatePNG(path string) (image.Image, int, int, error) {
	if !strings.EqualFold(filepath.Ext(path), ".png") {
		return nil, 0, 0, fmt.Errorf("template %q must have a .png extension", filepath.Base(path))
	}

	file, err := os.Open(path)
	if err != nil {
		return nil, 0, 0, fmt.Errorf("open template %q: %w", path, err)
	}
	defer file.Close()

	img, err := png.Decode(file)
	if err != nil {
		return nil, 0, 0, fmt.Errorf("decode PNG template %q: %w", path, err)
	}

	b := img.Bounds()
	if b.Dx() <= 0 || b.Dy() <= 0 {
		return nil, 0, 0, fmt.Errorf("invalid template dimensions %dx%d", b.Dx(), b.Dy())
	}

	return img, b.Dx(), b.Dy(), nil
}
