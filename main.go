package main

import (
	"embed"
	"log"

	"github.com/wailsapp/wails/v3/pkg/application"

	appservice "plateform/internal/app"
)

//go:embed all:dist
var assets embed.FS

func main() {
	compositorService, err := appservice.NewCompositorService()
	if err != nil {
		log.Fatalf("failed to initialize compositor service: %v", err)
	}

	app := application.New(application.Options{
		Name:        "Plateform",
		Description: "Cross-platform batch image compositor for transparent PNG templates.",
		Services: []application.Service{
			application.NewService(compositorService),
		},
		Assets: application.AssetOptions{
			Handler: application.BundledAssetFileServer(assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	compositorService.AttachApp(app)

	app.NewWebviewWindowWithOptions(application.WebviewWindowOptions{
		Title:            "Plateform — Batch Image Compositor",
		Width:            1400,
		Height:           880,
		MinWidth:         1024,
		MinHeight:        680,
		BackgroundColour: application.NewRGB(245, 246, 248),
		URL:              "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
