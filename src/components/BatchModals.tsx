import { useState } from 'react';
import { Archive, CheckCircle2, Download, X, XCircle } from 'lucide-react';
import { downloadBatchAsZip, triggerBlobDownload } from '../lib/engine';
import { formatBytes } from '../lib/geometry';
import type {
  AppSettings,
  BatchSummary,
  FilenameConflictMode,
  TemplateItem,
} from '../types/compositor';

interface GenerateDialogProps {
  open: boolean;
  imageCount: number;
  template: TemplateItem;
  settings: AppSettings;
  onCancel: () => void;
  onConfirm: (outputDirectory: string, conflictMode: FilenameConflictMode) => void;
}

export function GenerateDialog({
  open,
  imageCount,
  template,
  settings,
  onCancel,
  onConfirm,
}: GenerateDialogProps) {
  const [outputDir, setOutputDir] = useState(settings.defaultExportDir);
  const [conflictMode, setConflictMode] = useState<FilenameConflictMode>(settings.conflictMode);
  const [overwriteConfirmed, setOverwriteConfirmed] = useState(false);

  if (!open) return null;

  const canStart =
    outputDir.trim().length > 0 &&
    (conflictMode !== 'overwrite' || overwriteConfirmed);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="generate-dialog-title"
        className="w-full max-w-md rounded-lg border border-[#E2E5EA] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E2E5EA] px-5 py-3.5">
          <h2 id="generate-dialog-title" className="text-[15px] font-semibold text-[#171A1F]">
            Generate Batch PNGs
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel batch generation"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#6C7382] hover:bg-[#F5F6F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-[13px]">
          <div className="rounded-md border border-[#E2E5EA] bg-[#FAFAFB] px-3.5 py-2.5 text-[12px] text-[#525866] space-y-1">
            <div className="flex justify-between gap-2">
              <span>Photographs</span>
              <span className="font-mono tabular-nums text-[#171A1F]">{imageCount}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Template</span>
              <span className="truncate font-medium text-[#171A1F]">{template.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Output format</span>
              <span className="font-mono text-[#171A1F]">Lossless PNG (native dimensions)</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="export-directory-input"
              className="block text-[12px] font-medium text-[#525866] mb-1"
            >
              Output directory
            </label>
            <input
              id="export-directory-input"
              type="text"
              value={outputDir}
              onChange={(e) => setOutputDir(e.target.value)}
              className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 font-mono text-[12px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#6C7382]">
              In browser preview mode, outputs are packaged directly for download as individual PNGs or a single ZIP archive.
            </p>
          </div>

          <div>
            <label
              htmlFor="conflict-mode-select"
              className="block text-[12px] font-medium text-[#525866] mb-1"
            >
              If output filename already exists
            </label>
            <select
              id="conflict-mode-select"
              value={conflictMode}
              onChange={(e) => {
                setConflictMode(e.target.value as FilenameConflictMode);
                setOverwriteConfirmed(false);
              }}
              className="h-9 w-full rounded-md border border-[#CDD2DA] bg-white px-2.5 text-[13px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="rename">Rename with numeric suffix (Recommended)</option>
              <option value="skip">Skip existing file</option>
              <option value="overwrite">Overwrite existing file</option>
            </select>
          </div>

          {conflictMode === 'overwrite' && (
            <label className="flex items-start gap-2 rounded-md border border-[#FCD34D] bg-[#FFFBEB] p-2.5 text-[12px] text-[#92400E] cursor-pointer">
              <input
                type="checkbox"
                checked={overwriteConfirmed}
                onChange={(e) => setOverwriteConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#B45309]"
              />
              <span>
                I confirm existing output files may be overwritten. Original source photographs are never modified.
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md border border-[#CDD2DA] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171A1F] hover:bg-[#F5F6F8]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canStart}
              onClick={() => onConfirm(outputDir.trim(), conflictMode)}
              className="rounded-md bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              Start Batch
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SummaryDialogProps {
  summary: BatchSummary | null;
  onClose: () => void;
}

export function SummaryDialog({ summary, onClose }: SummaryDialogProps) {
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  if (!summary) return null;

  const handleDownloadZip = async () => {
    setZipping(true);
    setZipError(null);
    try {
      await downloadBatchAsZip(summary.results, 'plateform-batch-exports.zip');
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'Failed to create ZIP archive.');
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-dialog-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-[#E2E5EA] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E2E5EA] px-5 py-3.5">
          <div>
            <h2 id="summary-dialog-title" className="text-[15px] font-semibold text-[#171A1F]">
              {summary.cancelled ? 'Batch Cancelled' : 'Batch Complete'}
            </h2>
            <p className="mt-0.5 text-[12px] font-mono tabular-nums text-[#6C7382]">
              {summary.succeeded} succeeded · {summary.failed} failed · {summary.skipped} skipped · {(summary.durationMs / 1000).toFixed(2)}s
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close batch report"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#6C7382] hover:bg-[#F5F6F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E5EA] text-[#6C7382]">
                <th className="py-2 pr-3 font-medium">Output filename</th>
                <th className="py-2 pr-3 font-medium">Dimensions</th>
                <th className="py-2 pr-3 font-medium">Size</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 text-right font-medium">Export</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF2]">
              {summary.results.map((r) => (
                <tr key={r.imageId}>
                  <td className="py-2.5 pr-3 font-mono text-[#171A1F] truncate max-w-[210px]">
                    {r.outputFilename}
                    {r.error && (
                      <div className="font-sans text-[11px] text-[#DC2626] mt-0.5">
                        {r.error}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-[#525866] whitespace-nowrap">
                    {r.width}×{r.height}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-[#525866] whitespace-nowrap">
                    {r.outputSize ? formatBytes(r.outputSize) : '—'}
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    {r.status === 'done' ? (
                      <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Done
                      </span>
                    ) : r.status === 'failed' ? (
                      <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Failed
                      </span>
                    ) : (
                      <span className="text-[#B45309] font-medium">Skipped</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    {r.status === 'done' && r.outputBlob && (
                      <button
                        type="button"
                        onClick={() => triggerBlobDownload(r.outputBlob!, r.outputFilename)}
                        className="inline-flex items-center gap-1 rounded border border-[#CDD2DA] bg-white px-2 py-1 text-[11px] font-medium text-[#171A1F] hover:bg-[#F5F6F8]"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        PNG
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {zipError && (
            <p role="alert" className="mt-3 rounded-md bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
              {zipError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#E2E5EA] px-5 py-3.5 bg-[#FAFAFB]">
          <span className="truncate font-mono text-[11px] text-[#6C7382]">
            Target: {summary.outputDirectory}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#CDD2DA] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171A1F] hover:bg-[#F5F6F8]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={summary.succeeded === 0 || zipping}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              {zipping ? 'Packaging…' : 'Download All (ZIP)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
