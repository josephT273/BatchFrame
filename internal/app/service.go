package app

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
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

type ExportResult struct {
	OutputDirectory string `json:"outputDirectory"`
	Filename        string `json:"filename"`
	OutputPath      string `json:"outputPath"`
	Size            int64  `json:"size"`
	Skipped         bool   `json:"skipped"`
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

// ExportPNG writes a completed browser-composited PNG into the selected local directory.
func (s *CompositorService) ExportPNG(outputDirectory, filename, encodedPNG, conflictMode string) (ExportResult, error) {
	dir, err := resolveExportDirectory(outputDirectory)
	if err != nil {
		return ExportResult{}, err
	}
	if filename == "" || filepath.Base(filename) != filename || strings.ContainsAny(filename, `/\`) ||
		!strings.EqualFold(filepath.Ext(filename), ".png") {
		return ExportResult{}, fmt.Errorf("invalid PNG filename %q", filename)
	}

	mode := imageproc.ConflictMode(conflictMode)
	switch mode {
	case imageproc.ConflictRename, imageproc.ConflictOverwrite, imageproc.ConflictSkip:
	default:
		return ExportResult{}, fmt.Errorf("unsupported conflict mode %q", conflictMode)
	}

	data, err := base64.StdEncoding.DecodeString(encodedPNG)
	if err != nil {
		return ExportResult{}, fmt.Errorf("decode PNG data: %w", err)
	}
	if _, err := png.DecodeConfig(bytes.NewReader(data)); err != nil {
		return ExportResult{}, fmt.Errorf("validate PNG data: %w", err)
	}

	if err := os.MkdirAll(dir, 0o755); err != nil {
		return ExportResult{}, fmt.Errorf("create export directory %q: %w", dir, err)
	}
	outputPath, skipped, err := resolveExportPath(dir, filename, mode)
	if err != nil {
		return ExportResult{}, err
	}
	if skipped {
		return ExportResult{
			OutputDirectory: dir,
			Filename:        filepath.Base(outputPath),
			OutputPath:      outputPath,
			Skipped:         true,
		}, nil
	}

	if err := writeExportFile(outputPath, data, mode == imageproc.ConflictOverwrite); err != nil {
		return ExportResult{}, err
	}
	return ExportResult{
		OutputDirectory: dir,
		Filename:        filepath.Base(outputPath),
		OutputPath:      outputPath,
		Size:            int64(len(data)),
	}, nil
}

func resolveExportDirectory(path string) (string, error) {
	path = strings.TrimSpace(path)
	if path == "" {
		return "", fmt.Errorf("export directory is empty")
	}
	if path == "~" || strings.HasPrefix(path, "~/") || strings.HasPrefix(path, "~"+string(filepath.Separator)) {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", fmt.Errorf("resolve home directory: %w", err)
		}
		if path == "~" {
			path = home
		} else {
			path = filepath.Join(home, strings.TrimLeft(strings.TrimPrefix(path, "~"), `/\`))
		}
	}
	dir, err := filepath.Abs(path)
	if err != nil {
		return "", fmt.Errorf("resolve export directory: %w", err)
	}
	return dir, nil
}

func resolveExportPath(dir, filename string, mode imageproc.ConflictMode) (string, bool, error) {
	outputPath := filepath.Join(dir, filename)
	info, err := os.Stat(outputPath)
	if os.IsNotExist(err) {
		return outputPath, false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("check export destination %q: %w", outputPath, err)
	}
	if info.IsDir() {
		return "", false, fmt.Errorf("export destination %q is a directory", outputPath)
	}

	switch mode {
	case imageproc.ConflictSkip:
		return outputPath, true, nil
	case imageproc.ConflictOverwrite:
		return outputPath, false, nil
	case imageproc.ConflictRename:
		extension := filepath.Ext(filename)
		stem := strings.TrimSuffix(filename, extension)
		for suffix := 1; suffix < 10000; suffix++ {
			candidate := filepath.Join(dir, fmt.Sprintf("%s_%d%s", stem, suffix, extension))
			if _, err := os.Stat(candidate); os.IsNotExist(err) {
				return candidate, false, nil
			} else if err != nil {
				return "", false, fmt.Errorf("check export destination %q: %w", candidate, err)
			}
		}
		return "", false, fmt.Errorf("could not resolve a unique output filename for %q", filename)
	default:
		return "", false, fmt.Errorf("unsupported conflict mode %q", mode)
	}
}

func writeExportFile(outputPath string, data []byte, overwrite bool) error {
	file, err := os.CreateTemp(filepath.Dir(outputPath), ".plateform-export-*.tmp")
	if err != nil {
		return fmt.Errorf("create temporary export file: %w", err)
	}
	tempPath := file.Name()
	defer os.Remove(tempPath)

	if err := file.Chmod(0o644); err != nil {
		_ = file.Close()
		return fmt.Errorf("set export file permissions: %w", err)
	}
	if _, err := file.Write(data); err != nil {
		_ = file.Close()
		return fmt.Errorf("write export file: %w", err)
	}
	if err := file.Sync(); err != nil {
		_ = file.Close()
		return fmt.Errorf("sync export file: %w", err)
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close export file: %w", err)
	}
	if overwrite {
		if err := os.Rename(tempPath, outputPath); err == nil {
			return nil
		} else if replaceErr := replaceExportFile(tempPath, outputPath); replaceErr != nil {
			return fmt.Errorf("replace existing export %q: %v; %w", outputPath, err, replaceErr)
		}
		return nil
	}
	if err := os.Rename(tempPath, outputPath); err != nil {
		return fmt.Errorf("save export %q: %w", outputPath, err)
	}
	return nil
}

func replaceExportFile(tempPath, outputPath string) error {
	info, err := os.Stat(outputPath)
	if os.IsNotExist(err) {
		if err := os.Rename(tempPath, outputPath); err != nil {
			return fmt.Errorf("save export: %w", err)
		}
		return nil
	}
	if err != nil {
		return fmt.Errorf("inspect existing export: %w", err)
	}
	if info.IsDir() {
		return fmt.Errorf("destination is a directory")
	}

	backup, err := os.CreateTemp(filepath.Dir(outputPath), ".plateform-export-backup-*.tmp")
	if err != nil {
		return fmt.Errorf("prepare existing export backup: %w", err)
	}
	backupPath := backup.Name()
	if err := backup.Close(); err != nil {
		_ = os.Remove(backupPath)
		return fmt.Errorf("close existing export backup: %w", err)
	}
	if err := os.Remove(backupPath); err != nil {
		return fmt.Errorf("prepare existing export backup: %w", err)
	}
	if err := os.Rename(outputPath, backupPath); err != nil {
		return fmt.Errorf("preserve existing export: %w", err)
	}
	if err := os.Rename(tempPath, outputPath); err != nil {
		if restoreErr := os.Rename(backupPath, outputPath); restoreErr != nil {
			return fmt.Errorf("save export failed: %v; original is preserved at %q but could not be restored: %w", err, backupPath, restoreErr)
		}
		return fmt.Errorf("save export: %w", err)
	}
	if err := os.Remove(backupPath); err != nil {
		return fmt.Errorf("export saved but could not remove backup %q: %w", backupPath, err)
	}
	return nil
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
