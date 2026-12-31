package imageproc

import (
	"image"
	"image/color"
	"image/gif"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/image/bmp"
	"golang.org/x/image/tiff"
)

func solidImage(w, h int, c color.NRGBA) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetNRGBA(x, y, c)
		}
	}
	return img
}

func TestCalculatePositionAllPresets(t *testing.T) {
	cases := map[PositionPreset][2]int{
		PositionTopLeft:      {20, 30},
		PositionTopCenter:    {400, 30},
		PositionTopRight:     {780, 30},
		PositionCenterLeft:   {20, 350},
		PositionCenter:       {400, 350},
		PositionCenterRight:  {780, 350},
		PositionBottomLeft:   {20, 670},
		PositionBottomCenter: {400, 670},
		PositionBottomRight:  {780, 670},
	}

	for preset, want := range cases {
		cfg := CompositionConfig{
			Position:     preset,
			ScalingMode:  ScalingPercentage,
			ScalePercent: 20,
			MarginX:      20,
			MarginY:      30,
		}
		x, y, err := CalculatePosition(1000, 800, 200, 100, cfg)
		if err != nil {
			t.Fatalf("preset %s failed: %v", preset, err)
		}
		if x != want[0] || y != want[1] {
			t.Errorf("preset %s = (%d, %d), want (%d, %d)", preset, x, y, want[0], want[1])
		}
	}
}

func TestScalingModesAndAspectRatio(t *testing.T) {
	// Percentage relative to photograph width
	w, h, err := CalculateScaledSize(2000, 1000, 400, 100, CompositionConfig{
		ScalingMode:         ScalingPercentage,
		ScalePercent:        25,
		MaintainAspectRatio: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if w != 500 || h != 125 {
		t.Fatalf("percentage scaling = %dx%d, want 500x125", w, h)
	}

	// Exact pixels with aspect ratio locked
	w, h, err = CalculateScaledSize(1000, 1000, 400, 200, CompositionConfig{
		ScalingMode:         ScalingExact,
		ExactWidth:          200,
		ExactHeight:         200,
		MaintainAspectRatio: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if w != 200 || h != 100 {
		t.Fatalf("exact locked scaling = %dx%d, want 200x100", w, h)
	}

	// Exact pixels unlocked
	w, h, err = CalculateScaledSize(1000, 1000, 400, 200, CompositionConfig{
		ScalingMode:         ScalingExact,
		ExactWidth:          200,
		ExactHeight:         200,
		MaintainAspectRatio: false,
	})
	if err != nil {
		t.Fatal(err)
	}
	if w != 200 || h != 200 {
		t.Fatalf("exact unlocked scaling = %dx%d, want 200x200", w, h)
	}
}

func TestTransparentPNGCompositingPixels(t *testing.T) {
	photo := solidImage(100, 80, color.NRGBA{R: 0, G: 0, B: 200, A: 255})
	tpl := image.NewNRGBA(image.Rect(0, 0, 20, 20))
	// Left half fully transparent, right half 50% red
	for y := 0; y < 20; y++ {
		for x := 10; x < 20; x++ {
			tpl.SetNRGBA(x, y, color.NRGBA{R: 255, G: 0, B: 0, A: 128})
		}
	}

	cfg := CompositionConfig{
		Position:            PositionTopLeft,
		ScalingMode:         ScalingExact,
		ExactWidth:          20,
		ExactHeight:         20,
		MaintainAspectRatio: true,
		MarginX:             0,
		MarginY:             0,
	}

	out, placement, err := Compose(photo, tpl, cfg)
	if err != nil {
		t.Fatal(err)
	}

	if out.Bounds().Dx() != 100 || out.Bounds().Dy() != 80 {
		t.Fatalf("output dimensions = %dx%d, want 100x80", out.Bounds().Dx(), out.Bounds().Dy())
	}
	if placement.PhotoWidth != 100 || placement.PhotoHeight != 80 {
		t.Fatalf("placement photo dimensions mismatch: %+v", placement)
	}

	// Transparent pixel region stays pure blue
	pxUnchanged := out.NRGBAAt(2, 2)
	if pxUnchanged.R != 0 || pxUnchanged.G != 0 || pxUnchanged.B != 200 || pxUnchanged.A != 255 {
		t.Fatalf("transparent pixel altered: got %+v", pxUnchanged)
	}

	// Semi-transparent red over blue blends cleanly
	pxBlended := out.NRGBAAt(15, 10)
	if math.Abs(float64(pxBlended.R)-128) > 2 || math.Abs(float64(pxBlended.B)-100) > 2 || pxBlended.A != 255 {
		t.Fatalf("alpha blend mismatch: got %+v", pxBlended)
	}
}

func TestPNGExportAndInvalidImageHandling(t *testing.T) {
	dir := t.TempDir()
	outPath := filepath.Join(dir, "export.png")
	src := solidImage(64, 48, color.NRGBA{R: 24, G: 96, B: 180, A: 255})

	size, err := WritePNGFile(outPath, src)
	if err != nil || size <= 0 {
		t.Fatalf("WritePNGFile failed: size=%d err=%v", size, err)
	}

	f, err := os.Open(outPath)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	decoded, err := png.Decode(f)
	if err != nil {
		t.Fatalf("decode exported PNG failed: %v", err)
	}
	if decoded.Bounds().Dx() != 64 || decoded.Bounds().Dy() != 48 {
		t.Fatalf("exported PNG size = %dx%d, want 64x48", decoded.Bounds().Dx(), decoded.Bounds().Dy())
	}

	badPath := filepath.Join(dir, "corrupt.jpg")
	if err := os.WriteFile(badPath, []byte("not an image"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := DecodeFile(badPath); err == nil {
		t.Fatal("expected error decoding invalid image")
	}

	nonPNG := filepath.Join(dir, "template.jpg")
	if err := os.WriteFile(nonPNG, []byte("fake"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, _, _, err := LoadTemplatePNG(nonPNG); err == nil {
		t.Fatal("expected error loading non-PNG template")
	}
}

func TestDecodeCommonImageFormats(t *testing.T) {
	dir := t.TempDir()
	src := solidImage(8, 6, color.NRGBA{R: 30, G: 90, B: 150, A: 255})
	encoders := []struct {
		name   string
		format string
		encode func(*os.File) error
	}{
		{
			name:   "sample.gif",
			format: "gif",
			encode: func(file *os.File) error { return gif.Encode(file, src, nil) },
		},
		{
			name:   "sample.bmp",
			format: "bmp",
			encode: func(file *os.File) error { return bmp.Encode(file, src) },
		},
		{
			name:   "sample.tiff",
			format: "tiff",
			encode: func(file *os.File) error { return tiff.Encode(file, src, nil) },
		},
	}

	for _, testCase := range encoders {
		t.Run(testCase.format, func(t *testing.T) {
			path := filepath.Join(dir, testCase.name)
			file, err := os.Create(path)
			if err != nil {
				t.Fatal(err)
			}
			if err := testCase.encode(file); err != nil {
				file.Close()
				t.Fatal(err)
			}
			if err := file.Close(); err != nil {
				t.Fatal(err)
			}

			decoded, err := DecodeFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if decoded.Format != testCase.format || decoded.Width != 8 || decoded.Height != 6 {
				t.Fatalf("decoded = %s %dx%d, want %s 8x6", decoded.Format, decoded.Width, decoded.Height, testCase.format)
			}
		})
	}
}

func TestResolveOutputPathCollisionHandling(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "photo.jpg")
	_ = os.WriteFile(src, []byte("src"), 0o644)
	existing := filepath.Join(dir, "photo_composed.png")
	_ = os.WriteFile(existing, []byte("existing"), 0o644)

	p, skipped, err := ResolveOutputPath(src, dir, "", "_composed", ConflictRename)
	if err != nil || skipped || filepath.Base(p) != "photo_composed_1.png" {
		t.Fatalf("rename collision = (%s, %v, %v)", p, skipped, err)
	}

	_, skipped, err = ResolveOutputPath(src, dir, "", "_composed", ConflictSkip)
	if err != nil || !skipped {
		t.Fatalf("skip collision = (skipped=%v, err=%v)", skipped, err)
	}

	p, skipped, err = ResolveOutputPath(src, dir, "", "_composed", ConflictOverwrite)
	if err != nil || skipped || filepath.Base(p) != "photo_composed.png" {
		t.Fatalf("overwrite collision = (%s, %v, %v)", p, skipped, err)
	}
}
