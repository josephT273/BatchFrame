package imageproc

import (
	"image"
	"image/draw"
)

// Compose overlays a transparent PNG template onto a source photograph using
// Porter-Duff source-over alpha compositing. The source photograph's decoded
// dimensions and aspect ratio are always strictly preserved.
func Compose(photo, template image.Image, cfg CompositionConfig) (*image.NRGBA, PlacementRect, error) {
	if err := cfg.Validate(); err != nil {
		return nil, PlacementRect{}, err
	}

	pb := photo.Bounds()
	tb := template.Bounds()
	photoW, photoH := pb.Dx(), pb.Dy()
	tplW, tplH := tb.Dx(), tb.Dy()

	scaledW, scaledH, err := CalculateScaledSize(photoW, photoH, tplW, tplH, cfg)
	if err != nil {
		return nil, PlacementRect{}, err
	}

	posX, posY, err := CalculatePosition(photoW, photoH, scaledW, scaledH, cfg)
	if err != nil {
		return nil, PlacementRect{}, err
	}

	canvas := image.NewNRGBA(image.Rect(0, 0, photoW, photoH))
	draw.Draw(canvas, canvas.Bounds(), photo, pb.Min, draw.Src)

	scaledTemplate := ScaleImage(template, scaledW, scaledH)
	targetRect := image.Rect(posX, posY, posX+scaledW, posY+scaledH)
	draw.Draw(canvas, targetRect, scaledTemplate, image.Point{}, draw.Over)

	placement := PlacementRect{
		X:           posX,
		Y:           posY,
		Width:       scaledW,
		Height:      scaledH,
		PhotoWidth:  photoW,
		PhotoHeight: photoH,
	}

	return canvas, placement, nil
}
