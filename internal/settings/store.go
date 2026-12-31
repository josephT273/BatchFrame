package settings

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"

	"plateform/internal/imageproc"
)

// Settings holds persisted application preferences.
type Settings struct {
	DefaultExportDir    string                   `json:"defaultExportDir"`
	TemplateStorageDir  string                   `json:"templateStorageDir"`
	DefaultScalingMode  imageproc.ScalingMode    `json:"defaultScalingMode"`
	DefaultScalePercent float64                  `json:"defaultScalePercent"`
	DefaultPosition     imageproc.PositionPreset `json:"defaultPosition"`
	DefaultMarginX      int                      `json:"defaultMarginX"`
	DefaultMarginY      int                      `json:"defaultMarginY"`
	FilenamePrefix      string                   `json:"filenamePrefix"`
	FilenameSuffix      string                   `json:"filenameSuffix"`
	ConflictMode        imageproc.ConflictMode   `json:"conflictMode"`
	Concurrency         int                      `json:"concurrency"`
}

// DefaultSettings returns safe initial desktop defaults.
func DefaultSettings(templateDir string) Settings {
	home, _ := os.UserHomeDir()
	return Settings{
		DefaultExportDir:    filepath.Join(home, "Pictures", "Plateform Exports"),
		TemplateStorageDir:  templateDir,
		DefaultScalingMode:  imageproc.ScalingPercentage,
		DefaultScalePercent: 100,
		DefaultPosition:     imageproc.PositionBottomCenter,
		DefaultMarginX:      0,
		DefaultMarginY:      0,
		FilenamePrefix:      "",
		FilenameSuffix:      "_composed",
		ConflictMode:        imageproc.ConflictRename,
		Concurrency:         4,
	}
}

// Store persists Settings as JSON in the user's configuration directory.
type Store struct {
	mu       sync.RWMutex
	filePath string
	current  Settings
}

func NewStore(templateDir string) (*Store, error) {
	cfgBase, err := os.UserConfigDir()
	if err != nil {
		return nil, err
	}
	dir := filepath.Join(cfgBase, "Plateform")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	s := &Store{
		filePath: filepath.Join(dir, "settings.json"),
		current:  DefaultSettings(templateDir),
	}
	_ = s.load()
	return s, nil
}

func (s *Store) load() error {
	raw, err := os.ReadFile(s.filePath)
	if err != nil {
		return err
	}
	return json.Unmarshal(raw, &s.current)
}

func (s *Store) Get() Settings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.current
}

func (s *Store) Save(next Settings) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if next.Concurrency < 1 {
		next.Concurrency = 1
	}
	if next.Concurrency > 16 {
		next.Concurrency = 16
	}
	s.current = next
	data, err := json.MarshalIndent(next, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(s.filePath, data, 0o644)
}
