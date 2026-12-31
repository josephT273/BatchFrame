package imageproc

import (
	"fmt"
	"math"
)

// CalculatePosition computes the (x, y) origin for placing a template over a photograph.
func CalculatePosition(photoW, photoH, tplW, tplH int, cfg CompositionConfig) (int, int, error) {
	var x, y float64
	mx := float64(cfg.MarginX)
	my := float64(cfg.MarginY)

	switch cfg.Position {
	case PositionTopLeft:
		x, y = mx, my
	case PositionTopCenter:
		x, y = float64(photoW-tplW)/2, my
	case PositionTopRight:
		x, y = float64(photoW-tplW)-mx, my
	case PositionCenterLeft:
		x, y = mx, float64(photoH-tplH)/2
	case PositionCenter:
		x, y = float64(photoW-tplW)/2, float64(photoH-tplH)/2
	case PositionCenterRight:
		x, y = float64(photoW-tplW)-mx, float64(photoH-tplH)/2
	case PositionBottomLeft:
		x, y = mx, float64(photoH-tplH)-my
	case PositionBottomCenter:
		x, y = float64(photoW-tplW)/2, float64(photoH-tplH)-my
	case PositionBottomRight:
		x, y = float64(photoW-tplW)-mx, float64(photoH-tplH)-my
	default:
		return 0, 0, fmt.Errorf("unsupported position preset: %q", cfg.Position)
	}

	return int(math.Round(x)) + cfg.OffsetX, int(math.Round(y)) + cfg.OffsetY, nil
}
