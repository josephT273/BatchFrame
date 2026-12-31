import { RotateCcw } from 'lucide-react';
import { validateCompositionConfig } from '../lib/geometry';
import {
  POSITION_PRESETS,
  type CompositionConfig,
  type ScalingMode,
  type TemplateItem,
} from '../types/compositor';

interface ConfigPanelProps {
  templates: TemplateItem[];
  selectedTemplateId: string | null;
  onSelectTemplate: (id: string) => void;
  config: CompositionConfig;
  onChangeConfig: (next: CompositionConfig) => void;
  onResetConfig: () => void;
  onManageTemplates: () => void;
}

const SCALING_MODES: { value: ScalingMode; label: string }[] = [
  { value: 'auto-fit', label: 'Auto Fit' },
  { value: 'percentage', label: '% Width' },
  { value: 'exact', label: 'Exact px' },
];

export function ConfigPanel({
  templates,
  selectedTemplateId,
  onSelectTemplate,
  config,
  onChangeConfig,
  onResetConfig,
  onManageTemplates,
}: ConfigPanelProps) {
  const validation = validateCompositionConfig(config);
  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) ?? null;

  const update = (patch: Partial<CompositionConfig>) => {
    onChangeConfig({ ...config, ...patch });
  };

  return (
    <aside
      aria-label="Composition settings"
      className="flex h-full flex-col border-l border-[#E2E5EA] bg-white"
    >
      <div className="flex items-center justify-between border-b border-[#E2E5EA] px-4 py-3">
        <h2 className="text-[13px] font-semibold text-[#171A1F]">
          Composition
        </h2>
        <button
          type="button"
          onClick={onResetConfig}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#525866] hover:bg-[#F2F4F7] hover:text-[#171A1F]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5">
        {/* Active Template */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="active-template-select"
              className="text-[12px] font-medium text-[#525866]"
            >
              Template
            </label>
            <button
              type="button"
              onClick={onManageTemplates}
              className="text-[11px] font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
            >
              Library
            </button>
          </div>
          <select
            id="active-template-select"
            value={selectedTemplateId ?? ''}
            onChange={(e) => onSelectTemplate(e.target.value)}
            className="h-8 w-full rounded-md border border-[#CDD2DA] bg-white px-2.5 text-[12px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
          >
            {templates.length === 0 && <option value="">No templates saved</option>}
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.width}×{t.height})
              </option>
            ))}
          </select>
          {selectedTemplate && (
            <div className="transparency-grid-dark mt-2 flex h-12 items-center justify-center rounded-md border border-[#E2E5EA] p-1.5">
              <img
                src={selectedTemplate.dataUrl}
                alt={selectedTemplate.name}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          )}
        </div>

        {/* Position Presets (3x3 Grid) */}
        <div className="pt-3 border-t border-[#ECEEF2]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-medium text-[#525866]">
              Position preset
            </span>
            <span className="font-mono text-[11px] text-[#6C7382]">
              {POSITION_PRESETS.find((p) => p.value === config.position)?.label}
            </span>
          </div>
          <div
            role="radiogroup"
            aria-label="Position presets"
            className="grid grid-cols-3 gap-1 rounded-md bg-[#F5F6F8] p-1 border border-[#E2E5EA]"
          >
            {POSITION_PRESETS.map((preset) => {
              const active = config.position === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={preset.label}
                  title={preset.label}
                  onClick={() => update({ position: preset.value })}
                  className={`flex h-8 items-center justify-center rounded text-[11px] font-mono font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                    active
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'bg-white text-[#525866] border border-[#E2E5EA] hover:border-[#CDD2DA] hover:text-[#171A1F]'
                  }`}
                >
                  {preset.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scaling Mode */}
        <div className="pt-3 border-t border-[#ECEEF2] space-y-2.5">
          <span className="block text-[12px] font-medium text-[#525866]">
            Scaling mode
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-md bg-[#F2F4F7] p-0.5">
            {SCALING_MODES.map((m) => {
              const active = config.scalingMode === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => update({ scalingMode: m.value })}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#171A1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#525866] hover:text-[#171A1F]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {config.scalingMode === 'auto-fit' && (
            <p className="text-[12px] text-[#6C7382] leading-snug">
              Fits the template cleanly inside the photograph bounds minus margins, preserving aspect ratio.
            </p>
          )}

          {config.scalingMode === 'percentage' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="scale-percent-input"
                  className="text-[12px] text-[#525866]"
                >
                  Width relative to photo
                </label>
                <div className="flex items-center gap-1.5">
                  {config.scalePercent !== 100 && (
                    <button
                      type="button"
                      onClick={() => update({ scalePercent: 100 })}
                      className="text-[11px] font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
                    >
                      100%
                    </button>
                  )}
                  <span className="font-mono text-[12px] tabular-nums text-[#171A1F]">
                    {config.scalePercent}%
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={5}
                  max={150}
                  step={1}
                  value={Math.min(150, Math.max(5, config.scalePercent))}
                  onChange={(e) => update({ scalePercent: Number(e.target.value) })}
                  aria-label="Template width percentage slider"
                  className="flex-1 accent-[#1D4ED8]"
                />
                <input
                  id="scale-percent-input"
                  type="number"
                  min={1}
                  max={500}
                  value={config.scalePercent}
                  onChange={(e) => update({ scalePercent: Number(e.target.value) })}
                  className="h-8 w-16 shrink-0 rounded-md border border-[#CDD2DA] px-2 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
          )}

          {config.scalingMode === 'exact' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="exact-width-input"
                  className="block text-[11px] text-[#525866] mb-1"
                >
                  Width (px)
                </label>
                <input
                  id="exact-width-input"
                  type="number"
                  min={1}
                  max={16000}
                  value={config.exactWidth}
                  onChange={(e) => update({ exactWidth: Number(e.target.value) })}
                  className="h-8 w-full rounded-md border border-[#CDD2DA] px-2.5 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="exact-height-input"
                  className="block text-[11px] text-[#525866] mb-1"
                >
                  Height (px)
                </label>
                <input
                  id="exact-height-input"
                  type="number"
                  min={1}
                  max={16000}
                  value={config.exactHeight}
                  onChange={(e) => update({ exactHeight: Number(e.target.value) })}
                  className="h-8 w-full rounded-md border border-[#CDD2DA] px-2.5 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
          )}

          {config.scalingMode !== 'auto-fit' && (
            <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
              <span className="text-[12px] text-[#171A1F]">
                Maintain aspect ratio
              </span>
              <input
                type="checkbox"
                checked={config.maintainAspectRatio}
                onChange={(e) => update({ maintainAspectRatio: e.target.checked })}
                className="h-4 w-4 rounded border-[#CDD2DA] accent-[#1D4ED8]"
              />
            </label>
          )}
        </div>

        {/* Margins */}
        <div className="pt-3 border-t border-[#ECEEF2]">
          <span className="block text-[12px] font-medium text-[#525866] mb-1.5">
            Margins (px)
          </span>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="margin-x-input" className="block text-[11px] text-[#6C7382] mb-1">
                Horizontal
              </label>
              <input
                id="margin-x-input"
                type="number"
                min={0}
                max={10000}
                value={config.marginX}
                onChange={(e) => update({ marginX: Number(e.target.value) })}
                className="h-8 w-full rounded-md border border-[#CDD2DA] px-2.5 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="margin-y-input" className="block text-[11px] text-[#6C7382] mb-1">
                Vertical
              </label>
              <input
                id="margin-y-input"
                type="number"
                min={0}
                max={10000}
                value={config.marginY}
                onChange={(e) => update({ marginY: Number(e.target.value) })}
                className="h-8 w-full rounded-md border border-[#CDD2DA] px-2.5 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Offsets */}
        <div className="pt-3 border-t border-[#ECEEF2]">
          <span className="block text-[12px] font-medium text-[#525866] mb-1.5">
            Offsets (px)
          </span>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="offset-x-input" className="block text-[11px] text-[#6C7382] mb-1">
                Horizontal
              </label>
              <input
                id="offset-x-input"
                type="number"
                value={config.offsetX}
                onChange={(e) => update({ offsetX: Number(e.target.value) })}
                className="h-8 w-full rounded-md border border-[#CDD2DA] px-2.5 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="offset-y-input" className="block text-[11px] text-[#6C7382] mb-1">
                Vertical
              </label>
              <input
                id="offset-y-input"
                type="number"
                value={config.offsetY}
                onChange={(e) => update({ offsetY: Number(e.target.value) })}
                className="h-8 w-full rounded-md border border-[#CDD2DA] px-2.5 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {!validation.valid && (
          <div role="alert" className="rounded-md bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
            {validation.errors[0]}
          </div>
        )}
      </div>
    </aside>
  );
}
