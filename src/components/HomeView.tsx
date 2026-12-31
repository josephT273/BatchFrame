import { ArrowRight, FolderOpen, Images, Layers, SlidersHorizontal } from 'lucide-react';
import { formatBytes } from '../lib/geometry';
import type { BatchImageItem, TemplateItem, ViewId } from '../types/compositor';

interface HomeViewProps {
  templates: TemplateItem[];
  selectedTemplate: TemplateItem | null;
  images: BatchImageItem[];
  onNavigate: (view: ViewId) => void;
  onSelectTemplate: (templateId: string) => void;
  onLoadSamples: () => void;
  loadingSamples: boolean;
}

export function HomeView({
  templates,
  selectedTemplate,
  images,
  onNavigate,
  onSelectTemplate,
  onLoadSamples,
  loadingSamples,
}: HomeViewProps) {
  const completedCount = images.filter((i) => i.status === 'done').length;

  return (
    <div className="h-full overflow-y-auto bg-white">
      <div className="mx-auto max-w-[1040px] px-6 py-8 lg:px-10 lg:py-10">
        {/* Intro */}
        <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between pb-8 border-b border-[#E2E5EA]">
          <div className="max-w-xl">
            <h1 className="text-[28px] font-semibold tracking-tight text-[#171A1F] leading-tight text-balance">
              Batch Image Compositor
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#525866]">
              Overlay a transparent PNG template across multiple photographs with exact alpha compositing, preserved pixel dimensions, and safe batch PNG export.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {images.length === 0 && (
              <button
                type="button"
                onClick={onLoadSamples}
                disabled={loadingSamples}
                className="inline-flex items-center gap-2 rounded-md border border-[#CDD2DA] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171A1F] hover:bg-[#F5F6F8] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <FolderOpen className="h-4 w-4 text-[#525866]" aria-hidden="true" />
                {loadingSamples ? 'Loading…' : 'Load Sample Photos'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('composer')}
              className="inline-flex items-center gap-2 rounded-md bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              Open Composer
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Three-stage workflow */}
        <section className="py-8 border-b border-[#E2E5EA]">
          <h2 className="text-[13px] font-semibold text-[#525866] mb-4">
            Workflow
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigate('templates')}
              className="group flex flex-col items-start rounded-lg border border-[#E2E5EA] bg-[#FAFAFB] p-5 text-left transition-colors hover:border-[#CDD2DA] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
            >
              <div className="flex w-full items-center justify-between">
                <span className="font-mono text-[12px] font-medium text-[#6C7382] tabular-nums">
                  01
                </span>
                <Layers className="h-4 w-4 text-[#6C7382] group-hover:text-[#1D4ED8]" aria-hidden="true" />
              </div>
              <div className="mt-3 text-[15px] font-semibold text-[#171A1F]">
                Select template
              </div>
              <p className="mt-1 text-[13px] text-[#525866] leading-relaxed">
                Import a transparent PNG template, gradient, banner, or frame and organize it by category.
              </p>
              <div className="mt-4 text-[12px] font-mono text-[#525866] tabular-nums">
                {selectedTemplate ? `Active: ${selectedTemplate.name}` : `${templates.length} saved`}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('composer')}
              className="group flex flex-col items-start rounded-lg border border-[#E2E5EA] bg-[#FAFAFB] p-5 text-left transition-colors hover:border-[#CDD2DA] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
            >
              <div className="flex w-full items-center justify-between">
                <span className="font-mono text-[12px] font-medium text-[#6C7382] tabular-nums">
                  02
                </span>
                <Images className="h-4 w-4 text-[#6C7382] group-hover:text-[#1D4ED8]" aria-hidden="true" />
              </div>
              <div className="mt-3 text-[15px] font-semibold text-[#171A1F]">
                Import photographs
              </div>
              <p className="mt-1 text-[13px] text-[#525866] leading-relaxed">
                Add PNG, JPEG, or WebP files via drag-and-drop or multi-selection. Originals stay untouched.
              </p>
              <div className="mt-4 text-[12px] font-mono text-[#525866] tabular-nums">
                {images.length} in batch
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('composer')}
              className="group flex flex-col items-start rounded-lg border border-[#E2E5EA] bg-[#FAFAFB] p-5 text-left transition-colors hover:border-[#CDD2DA] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
            >
              <div className="flex w-full items-center justify-between">
                <span className="font-mono text-[12px] font-medium text-[#6C7382] tabular-nums">
                  03
                </span>
                <SlidersHorizontal className="h-4 w-4 text-[#6C7382] group-hover:text-[#1D4ED8]" aria-hidden="true" />
              </div>
              <div className="mt-3 text-[15px] font-semibold text-[#171A1F]">
                Compose and export
              </div>
              <p className="mt-1 text-[13px] text-[#525866] leading-relaxed">
                Adjust position, scale, and margins with live preview, then export all PNGs in one batch.
              </p>
              <div className="mt-4 text-[12px] font-mono text-[#525866] tabular-nums">
                {completedCount > 0 ? `${completedCount} exported` : 'Ready to run'}
              </div>
            </button>
          </div>
        </section>

        {/* Recent Templates */}
        <section className="pt-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[13px] font-semibold text-[#525866]">
              Saved Templates
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('templates')}
              className="text-[13px] font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap"
            >
              Manage all
            </button>
          </div>

          {templates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CDD2DA] bg-[#FAFAFB] px-6 py-10 text-center">
              <p className="text-[14px] text-[#525866]">No templates saved yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="mt-3 inline-flex items-center rounded-md bg-[#1D4ED8] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF]"
              >
                Import PNG Template
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {templates.slice(0, 4).map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      onSelectTemplate(tpl.id);
                      onNavigate('composer');
                    }}
                    className={`flex flex-col overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                      isSelected
                        ? 'border-[#1D4ED8] bg-[#EFF4FF]/40'
                        : 'border-[#E2E5EA] bg-white hover:border-[#CDD2DA]'
                    }`}
                  >
                    <div className="transparency-grid-dark flex h-28 items-center justify-center p-4">
                      <img
                        src={tpl.dataUrl}
                        alt={tpl.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="p-3">
                      <div className="truncate text-[13px] font-semibold text-[#171A1F]">
                        {tpl.name}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono text-[#6C7382] tabular-nums">
                        <span>{tpl.width}×{tpl.height}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(tpl.fileSize)}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
