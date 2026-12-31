package templates

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"plateform/internal/imageproc"
)

// Template represents a locally saved transparent PNG overlay template.
type Template struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Category  string `json:"category"`
	Filename  string `json:"filename"`
	Path      string `json:"path"`
	Width     int    `json:"width"`
	Height    int    `json:"height"`
	FileSize  int64  `json:"fileSize"`
	DataURL   string `json:"dataUrl"`
	CreatedAt string `json:"createdAt"`
}

// Store persists templates in the OS application data directory.
type Store struct {
	mu      sync.RWMutex
	dir     string
	idxPath string
	items   []Template
}

// DefaultDir resolves the OS-appropriate application data directory for templates.
func DefaultDir() (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(base, "Plateform", "templates"), nil
}

// NewStore opens or initializes the local template store.
func NewStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("create template directory: %w", err)
	}
	s := &Store{
		dir:     dir,
		idxPath: filepath.Join(dir, "index.json"),
	}
	_ = s.load()
	return s, nil
}

func (s *Store) Dir() string {
	return s.dir
}

func (s *Store) load() error {
	data, err := os.ReadFile(s.idxPath)
	if err != nil {
		return err
	}
	return json.Unmarshal(data, &s.items)
}

func (s *Store) save() error {
	data, err := json.MarshalIndent(s.items, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(s.idxPath, data, 0o644)
}

// List returns all saved templates with inline PNG data URLs for thumbnail rendering.
func (s *Store) List() []Template {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]Template, len(s.items))
	for i, item := range s.items {
		if raw, err := os.ReadFile(item.Path); err == nil {
			item.DataURL = "data:image/png;base64," + base64.StdEncoding.EncodeToString(raw)
		}
		out[i] = item
	}
	return out
}

// Import validates and copies a PNG template into the application data directory.
func (s *Store) Import(srcPath, name, category string) (Template, error) {
	_, w, h, err := imageproc.LoadTemplatePNG(srcPath)
	if err != nil {
		return Template{}, err
	}

	raw, err := os.ReadFile(srcPath)
	if err != nil {
		return Template{}, err
	}

	id := fmt.Sprintf("tpl-%d", time.Now().UnixNano())
	destName := id + ".png"
	destPath := filepath.Join(s.dir, destName)
	if err := os.WriteFile(destPath, raw, 0o644); err != nil {
		return Template{}, err
	}

	tpl := Template{
		ID:        id,
		Name:      name,
		Category:  category,
		Filename:  filepath.Base(srcPath),
		Path:      destPath,
		Width:     w,
		Height:    h,
		FileSize:  int64(len(raw)),
		DataURL:   "data:image/png;base64," + base64.StdEncoding.EncodeToString(raw),
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
	}

	s.mu.Lock()
	s.items = append([]Template{tpl}, s.items...)
	err = s.save()
	s.mu.Unlock()
	if err != nil {
		return Template{}, err
	}
	return tpl, nil
}

// Delete removes a template record and its stored PNG file.
func (s *Store) Delete(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for i, item := range s.items {
		if item.ID == id {
			_ = os.Remove(item.Path)
			s.items = append(s.items[:i], s.items[i+1:]...)
			return s.save()
		}
	}
	return fmt.Errorf("template %q not found", id)
}

// GetPath looks up the filesystem path for a saved template ID.
func (s *Store) GetPath(id string) (string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, item := range s.items {
		if item.ID == id {
			return item.Path, nil
		}
	}
	return "", fmt.Errorf("template %q not found", id)
}
