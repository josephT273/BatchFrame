package imageproc

import (
	"bytes"
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
)

// ConflictMode controls how filename collisions are resolved during export.
type ConflictMode string

const (
	ConflictRename    ConflictMode = "rename"
	ConflictOverwrite ConflictMode = "overwrite"
	ConflictSkip      ConflictMode = "skip"
)

// EncodePNGToBytes encodes an image as a lossless PNG byte slice.
func EncodePNGToBytes(img image.Image) ([]byte, error) {
	var buf bytes.Buffer
	enc := png.Encoder{CompressionLevel: png.DefaultCompression}
	if err := enc.Encode(&buf, img); err != nil {
		return nil, fmt.Errorf("encode PNG: %w", err)
	}
	return buf.Bytes(), nil
}

// WritePNGFile writes a PNG image atomically via a temp file in the destination directory.
func WritePNGFile(outputPath string, img image.Image) (int64, error) {
	if err := os.MkdirAll(filepath.Dir(outputPath), 0o755); err != nil {
		return 0, fmt.Errorf("create output directory: %w", err)
	}

	tmpPath := outputPath + ".tmp"
	f, err := os.Create(tmpPath)
	if err != nil {
		return 0, fmt.Errorf("create temporary file: %w", err)
	}

	enc := png.Encoder{CompressionLevel: png.DefaultCompression}
	if err := enc.Encode(f, img); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return 0, fmt.Errorf("encode PNG file %q: %w", outputPath, err)
	}

	if err := f.Sync(); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return 0, err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return 0, err
	}

	if err := os.Rename(tmpPath, outputPath); err != nil {
		_ = os.Remove(tmpPath)
		return 0, fmt.Errorf("finalize output file %q: %w", outputPath, err)
	}

	info, err := os.Stat(outputPath)
	if err != nil {
		return 0, err
	}
	return info.Size(), nil
}

// ResolveOutputPath generates a .png destination path, protects against overwriting
// the source photograph, and handles filename collisions explicitly.
func ResolveOutputPath(sourcePath, outputDir, prefix, suffix string, mode ConflictMode) (string, bool, error) {
	base := strings.TrimSuffix(filepath.Base(sourcePath), filepath.Ext(sourcePath))
	candidate := filepath.Join(outputDir, prefix+base+suffix+".png")

	absSrc, err := filepath.Abs(sourcePath)
	if err != nil {
		return "", false, err
	}
	absCandidate, err := filepath.Abs(candidate)
	if err != nil {
		return "", false, err
	}
	if strings.EqualFold(absSrc, absCandidate) {
		candidate = filepath.Join(outputDir, prefix+base+suffix+"_composed.png")
		absCandidate, _ = filepath.Abs(candidate)
	}

	if _, statErr := os.Stat(absCandidate); os.IsNotExist(statErr) {
		return absCandidate, false, nil
	}

	switch mode {
	case ConflictSkip:
		return absCandidate, true, nil
	case ConflictOverwrite:
		return absCandidate, false, nil
	case ConflictRename, "":
		for i := 1; i < 10000; i++ {
			next := filepath.Join(outputDir, fmt.Sprintf("%s%s%s_%d.png", prefix, base, suffix, i))
			if _, statErr := os.Stat(next); os.IsNotExist(statErr) {
				return next, false, nil
			}
		}
		return "", false, fmt.Errorf("could not resolve unique filename for %q", sourcePath)
	default:
		return "", false, fmt.Errorf("unknown conflict mode: %q", mode)
	}
}
