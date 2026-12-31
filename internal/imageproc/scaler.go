package imageproc

import (
	"errors"
	"image"
	"math"

	xdraw "golang.org/x/image/draw"
)

// CalculateScaledSize determines target template width and height based on scaling mode.
func CalculateScaledSize(photoW, photoH, tplW, tplH int, cfg CompositionConfig) (int, int, error) {
	if photoW <= 0 || photoH <= 0 || tplW <= 0 || tplH <= 0 {
		return 0, 0, errors.New("photograph and template dimensions must be positive")
	}

	aspect := float64(tplW) / float64(tplH)
	var targetW, targetH int

	switch cfg.ScalingMode {
	case ScalingAutoFit:
		availW := math.Max(1, float64(photoW-cfg.MarginX*2))
		availH := math.Max(1, float64(photoH-cfg.MarginY*2))
		scale := math.Min(availW/float64(tplW), availH/float64(tplH))
		targetW = int(math.Round(float64(tplW) * scale))
		targetH = int(math.Round(float64(tplH) * scale))

	case ScalingPercentage:
		rawW := float64(photoW) * (cfg.ScalePercent / 100.0)
		targetW = int(math.Round(rawW))
		if cfg.MaintainAspectRatio {
			targetH = int(math.Round(rawW / aspect))
		} else {
			targetH = int(math.Round(float64(tplH) * (cfg.ScalePercent / 100.0)))
		}

	case ScalingExact:
		reqW := cfg.ExactWidth
		reqH := cfg.ExactHeight
		if cfg.MaintainAspectRatio {
			scale := math.Min(float64(reqW)/float64(tplW), float64(reqH)/float64(tplH))
			targetW = int(math.Round(float64(tplW) * scale))
			targetH = int(math.Round(float64(tplH) * scale))
		} else {
			targetW = reqW
			targetH = reqH
		}

	default:
		return 0, 0, errors.New("unsupported scaling mode")
	}

	if targetW < 1 {
		targetW = 1
	}
	if targetH < 1 {
		targetH = 1
	}
	return targetW, targetH, nil
}

// ScaleImage resamples the transparent PNG template without altering the source photograph.
func ScaleImage(src image.Image, targetW, targetH int) *image.NRGBA {
	srcBounds := src.Bounds()
	if srcBounds.Dx() == targetW && srcBounds.Dy() == targetH {
		dst := image.NewNRGBA(image.Rect(0, 0, targetW, targetH))
		xdraw.Draw(dst, dst.Bounds(), src, srcBounds.Min, xdraw.Src)
		return dst
	}

	dst := image.NewNRGBA(image.Rect(0, 0, targetW, targetH))
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, srcBounds, xdraw.Src, nil)
	return dst
}
