package app

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"
)

func encodedPNG(t *testing.T, c color.NRGBA) string {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, 3, 2))
	for y := 0; y < 2; y++ {
		for x := 0; x < 3; x++ {
			img.SetNRGBA(x, y, c)
		}
	}
	var data bytes.Buffer
	if err := png.Encode(&data, img); err != nil {
		t.Fatal(err)
	}
	return base64.StdEncoding.EncodeToString(data.Bytes())
}

func TestExportPNGWritesToDirectoryAndResolvesCollisions(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "new", "nested", "exports")
	service := &CompositorService{}
	blue := encodedPNG(t, color.NRGBA{B: 255, A: 255})

	first, err := service.ExportPNG(dir, "photo.png", blue, "rename")
	if err != nil {
		t.Fatal(err)
	}
	if first.Filename != "photo.png" || first.OutputDirectory != dir || first.Size == 0 {
		t.Fatalf("unexpected export result: %+v", first)
	}
	if _, err := os.Stat(filepath.Join(dir, "photo.png")); err != nil {
		t.Fatalf("PNG was not written to the selected directory: %v", err)
	}
	if info, err := os.Stat(dir); err != nil || !info.IsDir() {
		t.Fatalf("export directory was not created: info=%v err=%v", info, err)
	}

	renamed, err := service.ExportPNG(dir, "photo.png", blue, "rename")
	if err != nil {
		t.Fatal(err)
	}
	if renamed.Filename != "photo_1.png" {
		t.Fatalf("renamed export = %q, want photo_1.png", renamed.Filename)
	}

	skipped, err := service.ExportPNG(dir, "photo.png", blue, "skip")
	if err != nil {
		t.Fatal(err)
	}
	if !skipped.Skipped {
		t.Fatalf("expected existing export to be skipped: %+v", skipped)
	}

	red := encodedPNG(t, color.NRGBA{R: 255, A: 255})
	overwritten, err := service.ExportPNG(dir, "photo.png", red, "overwrite")
	if err != nil {
		t.Fatal(err)
	}
	file, err := os.Open(overwritten.OutputPath)
	if err != nil {
		t.Fatal(err)
	}
	img, err := png.Decode(file)
	_ = file.Close()
	if err != nil {
		t.Fatal(err)
	}
	if got := color.NRGBAModel.Convert(img.At(0, 0)).(color.NRGBA); got.R != 255 || got.B != 0 {
		t.Fatalf("overwrite did not replace the image: %+v", got)
	}
}

func TestExportPNGRejectsInvalidNamesAndData(t *testing.T) {
	service := &CompositorService{}
	for _, testCase := range []struct {
		filename string
		data     string
	}{
		{filename: "../escape.png", data: encodedPNG(t, color.NRGBA{A: 255})},
		{filename: "photo.png", data: "not-base64"},
	} {
		if _, err := service.ExportPNG(t.TempDir(), testCase.filename, testCase.data, "rename"); err == nil {
			t.Errorf("ExportPNG(%q) unexpectedly succeeded", testCase.filename)
		}
	}
}
