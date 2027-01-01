import { useEffect, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { getRuntimeLabel } from '../lib/bridge';
import {
  DEFAULT_SETTINGS,
  POSITION_PRESETS,
  type AppSettings,
  type FilenameConflictMode,
  type PositionPreset,
  type ScalingMode,
} from '../types/compositor';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onResetSettings: () => Promise<AppSettings>;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onResetSettings,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleReset = async () => {
    const defaults = await onResetSettings();
    setDraft(defaults);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="h-full overflow-y-auto bg-white">
      <div className="mx-auto max-w-[720px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#E2E5EA]">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-[#171A1F]">
              Settings
            </h1>
            <p className="mt-1 text-[13px] text-[#525866]">
              Configure default paths, template placement, and export naming rules. Stored locally.
            </p>
          </div>
          <span className="max-w-[40%] break-words text-right font-mono text-[11px] text-[#6C7382] sm:max-w-none sm:shrink-0 sm:pt-1">
            {getRuntimeLabel()}
          </span>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-8">
          {/* Storage Paths */}
          <section className="space-y-4">
            <h2 className="text-[13px] font-semibold text-[#171A1F]">
              Storage locations
            </h2>
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="setting-export-dir"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Default export directory
                </label>
                <input
                  id="setting-export-dir"
                  type="text"
                  value={draft.defaultExportDir}
                  onChange={(e) => setDraft({ ...draft, defaultExportDir: e.target.value })}
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 font-mono text-[12px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-template-dir"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Template storage location
                </label>
                <input
                  id="setting-template-dir"
                  type="text"
                  value={draft.templateStorageDir}
                  onChange={(e) => setDraft({ ...draft, templateStorageDir: e.target.value })}
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 font-mono text-[12px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#6C7382]">
                  On desktop builds, templates are stored inside your OS application data directory rather than the installation folder.
                </p>
              </div>
            </div>
          </section>

          {/* Default Composition */}
          <section className="pt-6 border-t border-[#ECEEF2] space-y-4">
            <h2 className="text-[13px] font-semibold text-[#171A1F]">
              Default composition
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="setting-scaling-mode"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Default scaling mode
                </label>
                <select
                  id="setting-scaling-mode"
                  value={draft.defaultScalingMode}
                  onChange={(e) =>
                    setDraft({ ...draft, defaultScalingMode: e.target.value as ScalingMode })
                  }
                  className="h-9 w-full rounded-md border border-[#CDD2DA] bg-white px-2.5 text-[13px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="auto-fit">Automatic fit</option>
                  <option value="percentage">Percentage of photo width</option>
                  <option value="exact">Exact width and height (px)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="setting-position"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Default positioning
                </label>
                <select
                  id="setting-position"
                  value={draft.defaultPosition}
                  onChange={(e) =>
                    setDraft({ ...draft, defaultPosition: e.target.value as PositionPreset })
                  }
                  className="h-9 w-full rounded-md border border-[#CDD2DA] bg-white px-2.5 text-[13px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                >
                  {POSITION_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="setting-scale-pct"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Default scale percentage (%)
                </label>
                <input
                  id="setting-scale-pct"
                  type="number"
                  min={1}
                  max={500}
                  value={draft.defaultScalePercent}
                  onChange={(e) =>
                    setDraft({ ...draft, defaultScalePercent: Number(e.target.value) })
                  }
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-concurrency"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Batch worker concurrency
                </label>
                <input
                  id="setting-concurrency"
                  type="number"
                  min={1}
                  max={16}
                  value={draft.concurrency}
                  onChange={(e) => setDraft({ ...draft, concurrency: Number(e.target.value) })}
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 font-mono text-[12px] tabular-nums text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Export Filename Behavior */}
          <section className="pt-6 border-t border-[#ECEEF2] space-y-4">
            <h2 className="text-[13px] font-semibold text-[#171A1F]">
              Export filename behavior
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="setting-prefix"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Filename prefix
                </label>
                <input
                  id="setting-prefix"
                  type="text"
                  value={draft.filenamePrefix}
                  onChange={(e) => setDraft({ ...draft, filenamePrefix: e.target.value })}
                  placeholder="Optional"
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 font-mono text-[12px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-suffix"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Filename suffix
                </label>
                <input
                  id="setting-suffix"
                  type="text"
                  value={draft.filenameSuffix}
                  onChange={(e) => setDraft({ ...draft, filenameSuffix: e.target.value })}
                  placeholder="_composed"
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 font-mono text-[12px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="setting-conflict-mode"
                className="block text-[12px] font-medium text-[#525866] mb-1"
              >
                Collision handling
              </label>
              <select
                id="setting-conflict-mode"
                value={draft.conflictMode}
                onChange={(e) =>
                  setDraft({ ...draft, conflictMode: e.target.value as FilenameConflictMode })
                }
                className="h-9 w-full rounded-md border border-[#CDD2DA] bg-white px-2.5 text-[13px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="rename">Append numeric suffix (_1, _2)</option>
                <option value="skip">Skip existing files</option>
                <option value="overwrite">Ask before overwriting</option>
              </select>
              <p className="mt-1.5 text-[12px] font-mono text-[#6C7382]">
                Example: photo.jpg → {draft.filenamePrefix}photo{draft.filenameSuffix}.png
              </p>
            </div>
          </section>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E2E5EA]">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CDD2DA] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171A1F] hover:bg-[#F5F6F8]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore Defaults
            </button>

            <div className="flex items-center gap-3">
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#15803D]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Saved
                </span>
              )}
              <button
                type="submit"
                className="rounded-md bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF]"
              >
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
