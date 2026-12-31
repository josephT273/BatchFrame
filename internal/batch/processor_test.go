package batch

import (
	"context"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"plateform/internal/imageproc"
)

func writeTestPNG(t *testing.T, path string, w, h int, c color.NRGBA) {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetNRGBA(x, y, c)
		}
	}
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, img); err != nil {
		t.Fatal(err)
	}
}

func TestBatchProcessorHandlesFailuresWithoutAborting(t *testing.T) {
	dir := t.TempDir()
	outDir := filepath.Join(dir, "out")
	tpl := filepath.Join(dir, "tpl.png")
	good1 := filepath.Join(dir, "photo1.png")
	bad := filepath.Join(dir, "corrupt.png")
	good2 := filepath.Join(dir, "photo2.png")

	writeTestPNG(t, tpl, 40, 40, color.NRGBA{R: 255, G: 0, B: 0, A: 128})
	writeTestPNG(t, good1, 200, 150, color.NRGBA{R: 20, G: 40, B: 80, A: 255})
	writeTestPNG(t, good2, 160, 240, color.NRGBA{R: 40, G: 80, B: 20, A: 255})
	if err := os.WriteFile(bad, []byte("invalid png"), 0o644); err != nil {
		t.Fatal(err)
	}

	summary, err := Process(context.Background(), Job{
		TemplatePath: tpl,
		SourcePaths:  []string{good1, bad, good2},
		OutputDir:    outDir,
		Prefix:       "",
		Suffix:       "_composed",
		ConflictMode: imageproc.ConflictRename,
		Concurrency:  2,
		Config: imageproc.CompositionConfig{
			Position:            imageproc.PositionBottomRight,
			ScalingMode:         imageproc.ScalingPercentage,
			ScalePercent:        25,
			MaintainAspectRatio: true,
			MarginX:             10,
			MarginY:             10,
		},
	}, nil)
	if err != nil {
		t.Fatalf("Process failed: %v", err)
	}

	if summary.Succeeded != 2 || summary.Failed != 1 {
		t.Fatalf("unexpected batch summary: %+v", summary)
	}

	// Verify dimensions of first output match source exactly
	decoded, err := imageproc.DecodeFile(filepath.Join(outDir, "photo1_composed.png"))
	if err != nil {
		t.Fatalf("failed decoding output: %v", err)
	}
	if decoded.Width != 200 || decoded.Height != 150 {
		t.Fatalf("output size = %dx%d, want 200x150", decoded.Width, decoded.Height)
	}
}
