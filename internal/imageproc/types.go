package imageproc

import (
	"errors"
	"fmt"
	"math"
)

// PositionPreset specifies one of the nine anchor points on a photograph.
type PositionPreset string

const (
	PositionTopLeft      PositionPreset = "top-left"
	PositionTopCenter    PositionPreset = "top-center"
	PositionTopRight     PositionPreset = "top-right"
	PositionCenterLeft   PositionPreset = "center-left"
	PositionCenter       PositionPreset = "center"
	PositionCenterRight  PositionPreset = "center-right"
	PositionBottomLeft   PositionPreset = "bottom-left"
	PositionBottomCenter PositionPreset = "bottom-center"
	PositionBottomRight  PositionPreset = "bottom-right"
)

// ScalingMode defines how the PNG template is sized relative to each photograph.
type ScalingMode string

const (
	ScalingAutoFit    ScalingMode = "auto-fit"
	ScalingPercentage ScalingMode = "percentage"
	ScalingExact      ScalingMode = "exact"
)

// CompositionConfig holds shared placement and scaling settings applied to a batch.
type CompositionConfig struct {
	Position            PositionPreset `json:"position"`
	ScalingMode         ScalingMode    `json:"scalingMode"`
	ScalePercent        float64        `json:"scalePercent"`
	ExactWidth          int            `json:"exactWidth"`
	ExactHeight         int            `json:"exactHeight"`
	MaintainAspectRatio bool           `json:"maintainAspectRatio"`
	OffsetX             int            `json:"offsetX"`
	OffsetY             int            `json:"offsetY"`
	MarginX             int            `json:"marginX"`
	MarginY             int            `json:"marginY"`
}

// PlacementRect describes the computed template bounds on top of the untouched source photograph.
type PlacementRect struct {
	X           int `json:"x"`
	Y           int `json:"y"`
	Width       int `json:"width"`
	Height      int `json:"height"`
	PhotoWidth  int `json:"photoWidth"`
	PhotoHeight int `json:"photoHeight"`
}

// Validate checks composition settings before preview or batch execution.
func (c CompositionConfig) Validate() error {
	switch c.Position {
	case PositionTopLeft, PositionTopCenter, PositionTopRight,
		PositionCenterLeft, PositionCenter, PositionCenterRight,
		PositionBottomLeft, PositionBottomCenter, PositionBottomRight:
	default:
		return fmt.Errorf("unsupported position preset: %q", c.Position)
	}

	switch c.ScalingMode {
	case ScalingAutoFit:
	case ScalingPercentage:
		if math.IsNaN(c.ScalePercent) || math.IsInf(c.ScalePercent, 0) || c.ScalePercent <= 0 || c.ScalePercent > 500 {
			return errors.New("scale percentage must be between 1 and 500")
		}
	case ScalingExact:
		if c.ExactWidth < 1 || c.ExactWidth > 16000 {
			return errors.New("exact width must be between 1 and 16000 pixels")
		}
		if c.ExactHeight < 1 || c.ExactHeight > 16000 {
			return errors.New("exact height must be between 1 and 16000 pixels")
		}
	default:
		return fmt.Errorf("unsupported scaling mode: %q", c.ScalingMode)
	}

	if c.MarginX < 0 || c.MarginY < 0 {
		return errors.New("margins must be non-negative")
	}
	if math.Abs(float64(c.OffsetX)) > 20000 || math.Abs(float64(c.OffsetY)) > 20000 {
		return errors.New("offsets are out of supported range")
	}
	return nil
}
