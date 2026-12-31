import { useRef, useState } from 'react';
import { FolderOpen, ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { formatBytes } from '../lib/geometry';
import type { BatchImageItem } from '../types/compositor';

interface ImageGalleryProps {
  images: BatchImageItem[];
  selectedImageId: string | null;
  onSelectImage: (id: string) => void;
  onImportFiles: (files: File[]) => void;
  onRemoveImage: (id: string) => void;
  onClearAll: () => void;
  onLoadSamples: () => void;
  loadingSamples: boolean;
  importError: string | null;
  disabled?: boolean;
}

const STATUS_LABEL: Record<BatchImageItem['status'], string> = {
  pending: 'Pending',
  processing: 'Processing…',
  done: 'Done',
  failed: 'Failed',
  skipped: 'Skipped',
};

const STATUS_CLASS: Record<BatchImageItem['status'], string> = {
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
  onLoadSamples,
  loadingSamples,
  importError,
  disabled,
}: ImageGalleryProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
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
        if (!disabled) setDragging(true);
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
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CDD2DA] bg-white px-2.5 text-[12px] font-medium text-[#171A1F] hover:bg-[#F5F6F8] disabled:opacity-50 whitespace-nowrap"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
          {images.length > 0 && (
            <button
              type="button"
              disabled={disabled}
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
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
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

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {images.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-[#CDD2DA] bg-white px-4 py-8 text-center">
            <Upload className="h-6 w-6 text-[#6C7382]" aria-hidden="true" />
            <p className="mt-2.5 text-[13px] font-medium text-[#171A1F]">
              Drop photographs here
            </p>
            <p className="mt-1 text-[11px] text-[#6C7382]">
              PNG, JPEG, or WebP. Multi-select supported.
            </p>
            <div className="mt-4 flex flex-col gap-2 w-full">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="w-full rounded-md bg-[#1D4ED8] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#1E40AF]"
              >
                Choose Files
              </button>
              <button
                type="button"
                disabled={loadingSamples}
                onClick={onLoadSamples}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#CDD2DA] bg-white px-3 py-1.5 text-[12px] font-medium text-[#171A1F] hover:bg-[#F5F6F8] disabled:opacity-50"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#525866]" aria-hidden="true" />
                {loadingSamples ? 'Loading…' : 'Load Samples'}
              </button>
            </div>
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
                  onClick={() => onSelectImage(item.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded"
                >
                  <img
                    src={item.sourceUrl}
                    alt={item.filename}
                    className="h-10 w-10 shrink-0 rounded border border-[#E2E5EA] object-cover bg-[#ECEEF2]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium text-[#171A1F]">
                      {item.filename}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#6C7382] whitespace-nowrap overflow-hidden">
                      <span>{item.width}×{item.height}</span>
                      <span aria-hidden="true">·</span>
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
                  disabled={disabled}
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
