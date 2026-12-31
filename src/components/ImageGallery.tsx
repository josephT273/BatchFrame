import { useRef, useState } from 'react';
import { ImagePlus, LoaderCircle, Trash2, Upload, X } from 'lucide-react';
import { formatBytes } from '../lib/geometry';
import type { BatchImageItem, ImageImportProgress } from '../types/compositor';

interface ImageGalleryProps {
  images: BatchImageItem[];
  selectedImageId: string | null;
  onSelectImage: (id: string) => void;
  onImportFiles: (files: File[]) => void;
  onRemoveImage: (id: string) => void;
  onClearAll: () => void;
  importError: string | null;
  importProgress: ImageImportProgress | null;
  disabled?: boolean;
}

const STATUS_LABEL: Record<BatchImageItem['status'], string> = {
  loading: 'Loading…',
  pending: 'Pending',
  processing: 'Processing…',
  done: 'Done',
  failed: 'Failed',
  skipped: 'Skipped',
};

const STATUS_CLASS: Record<BatchImageItem['status'], string> = {
  loading: 'text-[#1D4ED8]',
  pending: 'text-[#6C7382]',
  processing: 'text-[#1D4ED8]',
  done: 'text-[#15803D]',
  failed: 'text-[#DC2626]',
  skipped: 'text-[#B45309]',
};

export function ImageGallery({
  images,
  selectedImageId,
  onSelectImage,
  onImportFiles,
  onRemoveImage,
  onClearAll,
  importError,
  importProgress,
  disabled,
}: ImageGalleryProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const selectionDisabled = disabled || importProgress !== null;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (selectionDisabled) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      onImportFiles(files);
    }
  };

  return (
    <section
      aria-label="Imported photographs"
      onDragOver={(e) => {
        e.preventDefault();
        if (!selectionDisabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`flex h-full flex-col border-r border-[#E2E5EA] bg-[#FAFAFB] ${
        dragging ? 'ring-2 ring-inset ring-[#1D4ED8] bg-[#EFF4FF]/40' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#E2E5EA] px-3.5 py-3">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-[#171A1F]">
            Batch Gallery
          </h2>
          <p className="text-[11px] font-mono tabular-nums text-[#6C7382]">
            {images.length} {images.length === 1 ? 'photo' : 'photos'}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={selectionDisabled}
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CDD2DA] bg-white px-2.5 text-[12px] font-medium text-[#171A1F] hover:bg-[#F5F6F8] disabled:opacity-50 whitespace-nowrap"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
          {images.length > 0 && (
            <button
              type="button"
              disabled={selectionDisabled}
              onClick={onClearAll}
              aria-label="Clear all imported photographs"
              title="Clear gallery"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6C7382] hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          disabled={selectionDisabled}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length > 0) onImportFiles(files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {importError && (
        <div role="alert" className="mx-3 mt-2.5 rounded-md bg-[#FEF2F2] px-2.5 py-2 text-[11px] text-[#B91C1C]">
          {importError}
        </div>
      )}

      {importProgress && (
        <div className="mx-3 mt-2.5 space-y-1.5" aria-live="polite">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#1D4ED8]">
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Loading images {importProgress.completed}/{importProgress.total}
          </div>
          <div
            role="progressbar"
            aria-label="Image import progress"
            aria-valuemin={0}
            aria-valuemax={importProgress.total}
            aria-valuenow={importProgress.completed}
            className="h-1 w-full overflow-hidden rounded-full bg-[#E9ECF0]"
          >
            <div
              className="h-full bg-[#1D4ED8] transition-[width] duration-200"
              style={{ width: `${(importProgress.completed / importProgress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {images.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-[#CDD2DA] bg-white px-4 py-8 text-center">
            <Upload className="h-6 w-6 text-[#6C7382]" aria-hidden="true" />
            <p className="mt-2.5 text-[13px] font-medium text-[#171A1F]">
              Drop photographs here
            </p>
            <p className="mt-1 text-[11px] text-[#6C7382]">
              HEIC/HEIF and other image formats supported by your device.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-4 w-full rounded-md bg-[#1D4ED8] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#1E40AF]"
            >
              Choose images
            </button>
          </div>
        ) : (
          images.map((item) => {
            const active = selectedImageId === item.id;
            return (
              <div
                key={item.id}
                className={`group relative flex items-center gap-2.5 rounded-md border p-2 transition-colors ${
                  active
                    ? 'border-[#1D4ED8] bg-white shadow-[0_1px_2px_rgba(29,78,216,0.08)]'
                    : 'border-transparent bg-transparent hover:bg-white hover:border-[#E2E5EA]'
                }`}
              >
                <button
                  type="button"
                  disabled={item.status === 'loading'}
                  onClick={() => onSelectImage(item.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded"
                >
                  {item.status === 'loading' ? (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#E2E5EA] bg-white text-[#1D4ED8]">
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-label="Loading image" />
                    </div>
                  ) : (
                    <img
                      src={item.sourceUrl}
                      alt={item.filename}
                      className="h-10 w-10 shrink-0 rounded border border-[#E2E5EA] object-cover bg-[#ECEEF2]"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium text-[#171A1F]">
                      {item.filename}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#6C7382] whitespace-nowrap overflow-hidden">
                      {item.status === 'loading' ? (
                        <span>Preparing preview…</span>
                      ) : (
                        <>
                          <span>{item.width}×{item.height}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{formatBytes(item.fileSize)}</span>
                    </div>
                    <div className={`mt-0.5 text-[11px] font-medium ${STATUS_CLASS[item.status]}`}>
                      {STATUS_LABEL[item.status]}
                      {item.error ? ` — ${item.error}` : ''}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={selectionDisabled}
                  onClick={() => onRemoveImage(item.id)}
                  aria-label={`Remove ${item.filename}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#6C7382] opacity-70 hover:opacity-100 hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-30"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
