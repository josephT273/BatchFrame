package batch

import (
	"context"
	"fmt"
	"os"
	"sync"
	"time"

	"plateform/internal/imageproc"
)

// Job describes a single batch composition run.
type Job struct {
	TemplatePath string                      `json:"templatePath"`
	SourcePaths  []string                    `json:"sourcePaths"`
	OutputDir    string                      `json:"outputDir"`
	Config       imageproc.CompositionConfig `json:"config"`
	Prefix       string                      `json:"prefix"`
	Suffix       string                      `json:"suffix"`
	ConflictMode imageproc.ConflictMode      `json:"conflictMode"`
	Concurrency  int                         `json:"concurrency"`
}

// Progress is emitted while a batch job executes.
type Progress struct {
	Total           int    `json:"total"`
	Completed       int    `json:"completed"`
	Succeeded       int    `json:"succeeded"`
	Failed          int    `json:"failed"`
	Skipped         int    `json:"skipped"`
	CurrentFilename string `json:"currentFilename"`
	Cancelled       bool   `json:"cancelled"`
}

// ResultItem reports the outcome for a single photograph.
type ResultItem struct {
	SourcePath string `json:"sourcePath"`
	OutputPath string `json:"outputPath"`
	Status     string `json:"status"`
	Width      int    `json:"width"`
	Height     int    `json:"height"`
	OutputSize int64  `json:"outputSize"`
	Error      string `json:"error,omitempty"`
}

// Summary contains the aggregate report for a finished batch job.
type Summary struct {
	OutputDir  string       `json:"outputDir"`
	Total      int          `json:"total"`
	Succeeded  int          `json:"succeeded"`
	Failed     int          `json:"failed"`
	Skipped    int          `json:"skipped"`
	Cancelled  bool         `json:"cancelled"`
	DurationMs int64        `json:"durationMs"`
	Results    []ResultItem `json:"results"`
}

// Process runs batch composition with bounded concurrency, cancellation support,
// and isolated per-image error handling. Source photographs are never modified.
func Process(ctx context.Context, job Job, onProgress func(Progress)) (Summary, error) {
	start := time.Now()
	if err := job.Config.Validate(); err != nil {
		return Summary{}, err
	}
	if len(job.SourcePaths) == 0 {
		return Summary{}, fmt.Errorf("no source photographs provided")
	}
	if err := os.MkdirAll(job.OutputDir, 0o755); err != nil {
		return Summary{}, fmt.Errorf("create output directory: %w", err)
	}

	templateImg, _, _, err := imageproc.LoadTemplatePNG(job.TemplatePath)
	if err != nil {
		return Summary{}, err
	}

	workers := job.Concurrency
	if workers <= 0 {
		workers = 4
	}
	if workers > 16 {
		workers = 16
	}
	if workers > len(job.SourcePaths) {
		workers = len(job.SourcePaths)
	}

	results := make([]ResultItem, len(job.SourcePaths))
	jobsCh := make(chan int, len(job.SourcePaths))
	for i := range job.SourcePaths {
		jobsCh <- i
	}
	close(jobsCh)

	var (
		mu        sync.Mutex
		wg        sync.WaitGroup
		completed int
		succeeded int
		failed    int
		skipped   int
	)

	// Serialize path reservation so concurrent workers never claim the same output file.
	var pathMu sync.Mutex

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range jobsCh {
				select {
				case <-ctx.Done():
					return
				default:
				}

				srcPath := job.SourcePaths[idx]
				res := ResultItem{SourcePath: srcPath}

				pathMu.Lock()
				outPath, shouldSkip, resolveErr := imageproc.ResolveOutputPath(
					srcPath,
					job.OutputDir,
					job.Prefix,
					job.Suffix,
					job.ConflictMode,
				)
				if resolveErr == nil && !shouldSkip {
					// Reserve placeholder atomically to guarantee unique names across workers.
					if f, createErr := os.OpenFile(outPath, os.O_CREATE|os.O_WRONLY, 0o644); createErr == nil {
						_ = f.Close()
					}
				}
				pathMu.Unlock()

				if resolveErr != nil {
					res.Status = "failed"
					res.Error = resolveErr.Error()
				} else if shouldSkip {
					res.Status = "skipped"
					res.OutputPath = outPath
				} else {
					decoded, decErr := imageproc.DecodeFile(srcPath)
					if decErr != nil {
						res.Status = "failed"
						res.Error = decErr.Error()
						_ = os.Remove(outPath)
					} else {
						composed, _, compErr := imageproc.Compose(decoded.Image, templateImg, job.Config)
						if compErr != nil {
							res.Status = "failed"
							res.Error = compErr.Error()
							_ = os.Remove(outPath)
						} else {
							bytesWritten, writeErr := imageproc.WritePNGFile(outPath, composed)
							if writeErr != nil {
								res.Status = "failed"
								res.Error = writeErr.Error()
							} else {
								res.Status = "done"
								res.OutputPath = outPath
								res.Width = decoded.Width
								res.Height = decoded.Height
								res.OutputSize = bytesWritten
							}
						}
					}
				}

				results[idx] = res

				mu.Lock()
				completed++
				switch res.Status {
				case "done":
					succeeded++
				case "failed":
					failed++
				case "skipped":
					skipped++
				}
				snap := Progress{
					Total:           len(job.SourcePaths),
					Completed:       completed,
					Succeeded:       succeeded,
					Failed:          failed,
					Skipped:         skipped,
					CurrentFilename: srcPath,
					Cancelled:       ctx.Err() != nil,
				}
				mu.Unlock()

				if onProgress != nil {
					onProgress(snap)
				}
			}
		}()
	}

	wg.Wait()

	return Summary{
		OutputDir:  job.OutputDir,
		Total:      len(job.SourcePaths),
		Succeeded:  succeeded,
		Failed:     failed,
		Skipped:    skipped,
		Cancelled:  ctx.Err() != nil,
		DurationMs: time.Since(start).Milliseconds(),
		Results:    results,
	}, nil
}
