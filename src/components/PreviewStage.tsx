import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react';
import { composeImageToCanvas } from '../lib/engine';
import type {
  BatchImageItem,
  CompositionConfig,
  PlacementRect,
  PreviewMode,
  TemplateItem,
} from '../types/compositor';

interface PreviewStageProps {
  image: BatchImageItem | null;
  imageIndex: number;
  totalImages: number;
  template: TemplateItem | null;
  config: CompositionConfig;
  previewMode: PreviewMode;
  onChangePreviewMode: (mode: PreviewMode) => void;
  onPrev: () => void;
  onNext: () => void;
}

export function PreviewStage({
  image,
  imageIndex,
  totalImages,
  template,
  config,
  previewMode,
  onChangePreviewMode,
  onPrev,
  onNext,
}: PreviewStageProps) {
  const compositeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [placement, setPlacement] = useState<PlacementRect | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      if (!image || !template || !compositeCanvasRef.current) {
        setPlacement(null);
        setRenderError(null);
        return;
      }

      setRendering(true);
      setRenderError(null);
      try {
        const result = await composeImageToCanvas(
          image.sourceUrl,
          template.dataUrl,
          config,
          compositeCanvasRef.current,
        );
        if (!cancelled) {
          setPlacement(result.placement);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Preview rendering failed.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    render();
    return () => {
      cancelled = true;
    };
  }, [image, template, config]);

  // Keyboard arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowLeft' && imageIndex > 0) {
        onPrev();
      } else if (e.key === 'ArrowRight' && imageIndex < totalImages - 1) {
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [imageIndex, totalImages, onPrev, onNext]);

  return (
    <section
      aria-label="Composition preview"
      className="flex h-full min-w-0 flex-1 flex-col bg-[#E9ECF0]"
    >
      {/* Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EA] bg-white px-4 py-2.5">
        <div className="flex items-center gap-1 rounded-md bg-[#F2F4F7] p-0.5">
          {(
            [
              { id: 'composite', label: 'Composite' },
              { id: 'original', label: 'Original' },
              { id: 'compare', label: 'Split Compare' },
            ] as const
          ).map((tab) => {
            const active = previewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangePreviewMode(tab.id)}
                className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#171A1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#525866] hover:text-[#171A1F]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {image && (
            <span className="hidden sm:inline truncate max-w-[200px] text-[12px] font-medium text-[#525866]">
              {image.filename}
            </span>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!image || imageIndex <= 0}
              onClick={onPrev}
              aria-label="Previous photograph"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#CDD2DA] bg-white text-[#171A1F] hover:bg-[#F5F6F8] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[44px] text-center font-mono text-[12px] tabular-nums text-[#525866]">
              {totalImages > 0 ? `${imageIndex + 1} / ${totalImages}` : '0 / 0'}
            </span>
            <button
              type="button"
              disabled={!image || imageIndex >= totalImages - 1}
              onClick={onNext}
              aria-label="Next photograph"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#CDD2DA] bg-white text-[#171A1F] hover:bg-[#F5F6F8] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Stage Canvas */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-5">
        {!image ? (
          <div className="flex flex-col items-center justify-center text-center text-[#6C7382] max-w-xs">
            <ImageIcon className="h-10 w-10 stroke-[1.5]" aria-hidden="true" />
            <p className="mt-3 text-[14px] font-medium text-[#525866]">
              No photograph selected
            </p>
            <p className="mt-1 text-[12px]">
              Import photographs into the gallery on the left to preview template placement and export dimensions.
            </p>
          </div>
        ) : (
          <div className="relative flex max-h-full max-w-full items-center justify-center shadow-[0_6px_24px_rgba(15,23,42,0.12)] bg-white">
            {/* Real Canvas 2D composited image — kept mounted so ref always exists */}
            <canvas
              ref={compositeCanvasRef}
              data-testid="preview-canvas"
              className={`block max-h-[calc(100dvh-230px)] max-w-full w-auto h-auto object-contain ${
                previewMode === 'original' ? 'hidden' : ''
              }`}
            />

            {/* Original photograph overlay for Original or Split Compare mode */}
            {previewMode === 'original' && (
              <img
                src={image.sourceUrl}
                alt={`Original ${image.filename}`}
                className="block max-h-[calc(100dvh-230px)] max-w-full w-auto h-auto object-contain"
              />
            )}

            {previewMode === 'compare' && (
              <>
                <img
                  src={image.sourceUrl}
                  alt={`Original comparison for ${image.filename}`}
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  style={{
                    clipPath: `inset(0 ${100 - compareSplit}% 0 0)`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.28)]"
                  style={{ left: `${compareSplit}%` }}
                >
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border border-black/20 bg-white shadow-md">
                    <div className="flex gap-0.5">
                      <span className="h-3 w-px bg-[#525866]" />
                      <span className="h-3 w-px bg-[#525866]" />
                    </div>
                  </div>
                </div>
                <span className="pointer-events-none absolute left-2.5 top-2.5 rounded bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
                  Original
                </span>
                <span className="pointer-events-none absolute right-2.5 top-2.5 rounded bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
                  Composite
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={compareSplit}
                  onChange={(e) => setCompareSplit(Number(e.target.value))}
                  aria-label="Compare original and composite split position"
                  className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                />
              </>
            )}

            {!template && (
              <div className="absolute inset-x-3 bottom-3 rounded bg-black/70 px-3 py-1.5 text-center text-[12px] text-white">
                Select a transparent PNG template to preview composition.
              </div>
            )}

            {renderError && (
              <div role="alert" className="absolute inset-x-3 top-3 rounded bg-[#B91C1C] px-3 py-1.5 text-[12px] text-white">
                {renderError}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dimension & Placement Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E5EA] bg-white px-4 py-2 text-[12px] text-[#525866]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
          <span>
            Original:{' '}
            <strong className="font-medium text-[#171A1F]">
              {image ? `${image.width}×${image.height}px` : '—'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-[#CDD2DA]">·</span>
          <span>
            Export:{' '}
            <strong className="font-medium text-[#171A1F]">
              {image ? `${image.width}×${image.height}px PNG` : '—'}
            </strong>
          </span>
          {placement && (
            <>
              <span aria-hidden="true" className="text-[#CDD2DA]">·</span>
              <span>
                Template:{' '}
                <strong className="font-medium text-[#171A1F]">
                  {placement.width}×{placement.height}px
                </strong>{' '}
                at ({placement.x}, {placement.y})
              </span>
            </>
          )}
        </div>
        {rendering && (
          <span className="text-[11px] text-[#6C7382]">Updating preview…</span>
        )}
      </div>
    </section>
  );
}
