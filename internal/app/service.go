package app

import (
	"context"
	"encoding/base64"
	"fmt"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"

	"plateform/internal/batch"
	"plateform/internal/imageproc"
	"plateform/internal/settings"
	"plateform/internal/templates"
)

// PreviewResult contains the real Go-composited PNG preview and exact placement metrics.
type PreviewResult struct {
	DataURL   string                  `json:"dataUrl"`
	Placement imageproc.PlacementRect `json:"placement"`
}

// CompositorService is bound to the Wails 3 frontend via application.NewService.
type CompositorService struct {
	app       *application.App
	templates *templates.Store
	settings  *settings.Store

	cancelMu sync.Mutex
	cancelFn context.CancelFunc
}

func NewCompositorService() (*CompositorService, error) {
	tplDir, err := templates.DefaultDir()
	if err != nil {
		return nil, err
	}
	tplStore, err := templates.NewStore(tplDir)
	if err != nil {
		return nil, err
	}
	cfgStore, err := settings.NewStore(tplDir)
	if err != nil {
		return nil, err
	}
	return &CompositorService{
		templates: tplStore,
		settings:  cfgStore,
	}, nil
}

func (s *CompositorService) AttachApp(app *application.App) {
	s.app = app
}

func (s *CompositorService) ListTemplates() []templates.Template {
	return s.templates.List()
}

func (s *CompositorService) ImportTemplate(srcPath, name, category string) (templates.Template, error) {
	return s.templates.Import(srcPath, name, category)
}

func (s *CompositorService) DeleteTemplate(id string) error {
	return s.templates.Delete(id)
}

func (s *CompositorService) GetSettings() settings.Settings {
	return s.settings.Get()
}

func (s *CompositorService) SaveSettings(next settings.Settings) error {
	return s.settings.Save(next)
}

// PickTemplateFile opens a native Wails 3 PNG file picker dialog.
func (s *CompositorService) PickTemplateFile() (string, error) {
	if s.app == nil {
		return "", fmt.Errorf("application context unavailable")
	}
	return application.OpenFileDialog().
		SetTitle("Import Transparent PNG Template").
		AddFilter("PNG Templates", "*.png").
		PromptForSingleSelection()
}

// PickPhotographs opens a native Wails 3 multi-file picker dialog.
func (s *CompositorService) PickPhotographs() ([]string, error) {
	if s.app == nil {
		return nil, fmt.Errorf("application context unavailable")
	}
	return application.OpenFileDialog().
		SetTitle("Import Photographs").
		AddFilter("Images", "*.png;*.jpg;*.jpeg;*.gif;*.webp;*.bmp;*.tif;*.tiff").
		AddFilter("All files", "*").
		PromptForMultipleSelection()
}

// PickOutputDirectory prompts the user for the batch export directory.
func (s *CompositorService) PickOutputDirectory() (string, error) {
	if s.app == nil {
		return "", fmt.Errorf("application context unavailable")
	}
	return application.OpenFileDialog().
		SetTitle("Select Output Directory").
		CanChooseDirectories(true).
		CanChooseFiles(false).
		PromptForSingleSelection()
}

// RenderPreview runs the real Go alpha compositor and returns a PNG data URL.
func (s *CompositorService) RenderPreview(photoPath, templateID string, cfg imageproc.CompositionConfig) (PreviewResult, error) {
	tplPath, err := s.templates.GetPath(templateID)
	if err != nil {
		return PreviewResult{}, err
	}
	photo, err := imageproc.DecodeFile(photoPath)
	if err != nil {
		return PreviewResult{}, err
	}
	tpl, _, _, err := imageproc.LoadTemplatePNG(tplPath)
	if err != nil {
		return PreviewResult{}, err
	}
	composed, placement, err := imageproc.Compose(photo.Image, tpl, cfg)
	if err != nil {
		return PreviewResult{}, err
	}
	pngBytes, err := imageproc.EncodePNGToBytes(composed)
	if err != nil {
		return PreviewResult{}, err
	}
	return PreviewResult{
		DataURL:   "data:image/png;base64," + base64.StdEncoding.EncodeToString(pngBytes),
		Placement: placement,
	}, nil
}

// RunBatch executes a cancellable batch composition job and emits live progress events via Wails 3.
func (s *CompositorService) RunBatch(job batch.Job, templateID string) (batch.Summary, error) {
	tplPath, err := s.templates.GetPath(templateID)
	if err != nil {
		return batch.Summary{}, err
	}
	job.TemplatePath = tplPath

	ctx, cancel := context.WithCancel(context.Background())
	s.cancelMu.Lock()
	s.cancelFn = cancel
	s.cancelMu.Unlock()

	defer func() {
		s.cancelMu.Lock()
		s.cancelFn = nil
		s.cancelMu.Unlock()
	}()

	return batch.Process(ctx, job, func(p batch.Progress) {
		if s.app != nil {
			s.app.EmitEvent("batch:progress", p)
		}
	})
}

// CancelBatch cancels the currently running batch operation.
func (s *CompositorService) CancelBatch() {
	s.cancelMu.Lock()
	defer s.cancelMu.Unlock()
	if s.cancelFn != nil {
		s.cancelFn()
	}
}
