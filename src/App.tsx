import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LoaderCircle, Menu, Play, Square } from 'lucide-react';
import { GenerateDialog, SummaryDialog } from './components/BatchModals';
import { ConfigPanel } from './components/ConfigPanel';
import { HomeView } from './components/HomeView';
import { ImageGallery } from './components/ImageGallery';
import { PreviewStage } from './components/PreviewStage';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TemplatesView } from './components/TemplatesView';
import { decodePhotoFile, runBatchComposition } from './lib/engine';
import { createId } from './lib/id';
import { validateCompositionConfig } from './lib/geometry';
import { isWailsRuntime } from './lib/bridge';
import { chooseExportDirectory, getNativeSettings } from './lib/nativeExport';
import {
  deleteTemplateLocal,
  loadSavedTemplates,
  loadSettingsLocal,
  resetSettingsLocal,
  saveSettingsLocal,
  saveTemplateLocal,
} from './lib/storage';
import {
  DEFAULT_COMPOSITION_CONFIG,
  type AppSettings,
  type BatchImageItem,
  type BatchProgress,
  type BatchSummary,
  type CompositionConfig,
  type FilenameConflictMode,
  type ImageImportProgress,
  type PreviewMode,
  type TemplateItem,
  type ViewId,
} from './types/compositor';

const VIEW_TITLES: Record<ViewId, string> = {
  home: 'Home',
  templates: 'Templates',
  composer: 'Image Composer',
  settings: 'Settings',
};

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [galleryDrawerOpen, setGalleryDrawerOpen] = useState(false);
  const [configDrawerOpen, setConfigDrawerOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettingsLocal());
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  const [images, setImages] = useState<BatchImageItem[]>([]);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<ImageImportProgress | null>(null);

  const [config, setConfig] = useState<CompositionConfig>(() => {
    const initial = loadSettingsLocal();
    return {
      ...DEFAULT_COMPOSITION_CONFIG,
      position: initial.defaultPosition,
      scalingMode: initial.defaultScalingMode,
      scalePercent: initial.defaultScalePercent,
      marginX: initial.defaultMarginX,
      marginY: initial.defaultMarginY,
    };
  });

  const [previewMode, setPreviewMode] = useState<PreviewMode>('composite');

  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [batchSummary, setBatchSummary] = useState<BatchSummary | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Remove bundled demo templates left by older versions, retaining user templates.
  useEffect(() => {
    let active = true;
    async function init() {
      const saved = await loadSavedTemplates();
      const oldSampleTemplateIds = new Set([
        'tpl-northfield-wordmark',
        'tpl-studio-proof-seal',
        'tpl-attribution-bar',
      ]);
      const userTemplates = saved.filter(
        (template) =>
          !template.isBuiltIn &&
          !oldSampleTemplateIds.has(template.id),
      );
      const sampleIds = saved
        .filter((template) => template.isBuiltIn || oldSampleTemplateIds.has(template.id))
        .map((t) => t.id);

      if (sampleIds.length > 0) {
        await Promise.all(sampleIds.map((id) => deleteTemplateLocal(id)));
      }

      if (!active) return;
      setTemplates(userTemplates);
      setSelectedTemplateId(userTemplates[0]?.id ?? null);
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isWailsRuntime()) return;
    let active = true;
    void getNativeSettings().then((nativeSettings) => {
      if (!active) return;
      const localSettings = loadSettingsLocal();
      const next = {
        ...localSettings,
        defaultExportDir: localSettings.defaultExportDir || nativeSettings.defaultExportDir || '',
        templateStorageDir: localSettings.templateStorageDir || nativeSettings.templateStorageDir || '',
      };
      saveSettingsLocal(next);
      setSettings(next);
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId],
  );

  const availableImages = useMemo(
    () => images.filter((image) => image.status !== 'loading'),
    [images],
  );
  const selectedImageIndex = useMemo(
    () => availableImages.findIndex((image) => image.id === selectedImageId),
    [availableImages, selectedImageId],
  );

  const selectedImage = selectedImageIndex >= 0 ? availableImages[selectedImageIndex] : null;

  const handleImportFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    setImportError(null);
    const queued = files.map((file) => {
      const id = `img-${createId()}`;
      return {
        file,
        id,
        placeholder: {
          id,
          filename: file.name,
          mimeType: file.type,
          fileSize: file.size,
          width: 0,
          height: 0,
          sourceUrl: '',
          status: 'loading' as const,
        },
      };
    });
    setImages((prev) => [...prev, ...queued.map((entry) => entry.placeholder)]);
    setImportProgress({ total: files.length, completed: 0 });

    const errors: string[] = [];
    const processingOrder = queued
      .map((_, index) => index)
      .sort((left, right) => queued[left].file.size - queued[right].file.size);
    let nextIndex = 0;
    let completed = 0;
    const workerCount = 1;

    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (nextIndex < processingOrder.length) {
          const entry = queued[processingOrder[nextIndex++]];
          try {
            const decoded = await decodePhotoFile(entry.file, entry.id);
            setImages((prev) =>
              prev.map((image) => (image.id === entry.id ? decoded : image)),
            );
            setSelectedImageId((prev) => prev ?? entry.id);
          } catch (err) {
            setImages((prev) => prev.filter((image) => image.id !== entry.id));
            errors.push(err instanceof Error ? err.message : `Failed to import ${entry.file.name}`);
          } finally {
            completed++;
            setImportProgress({ total: files.length, completed });
          }
        }
      }),
    );

    setImportProgress(null);
    if (errors.length > 0) {
      setImportError(errors[0]);
    }
  }, []);

  const handleRemoveImage = useCallback(
    (id: string) => {
      setImages((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target?.sourceUrl.startsWith('blob:')) {
          URL.revokeObjectURL(target.sourceUrl);
        }
        if (target?.outputUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(target.outputUrl);
        }
        const next = prev.filter((i) => i.id !== id);
        if (selectedImageId === id) {
          setSelectedImageId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [selectedImageId],
  );

  const handleClearAllImages = useCallback(() => {
    setImages((prev) => {
      for (const item of prev) {
        if (item.sourceUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.sourceUrl);
        }
        if (item.outputUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(item.outputUrl);
        }
      }
      return [];
    });
    setSelectedImageId(null);
    setBatchProgress(null);
  }, []);

  const handleAddTemplate = useCallback(async (template: TemplateItem) => {
    await saveTemplateLocal(template);
    setTemplates((prev) => [template, ...prev]);
  }, []);

  const handleDeleteTemplate = useCallback(
    async (id: string) => {
      await deleteTemplateLocal(id);
      setTemplates((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (selectedTemplateId === id) {
          setSelectedTemplateId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [selectedTemplateId],
  );

  const handleSaveSettings = useCallback((next: AppSettings) => {
    saveSettingsLocal(next);
    setSettings(next);
  }, []);

  const handleResetSettings = useCallback(async () => {
    const defaults = resetSettingsLocal();
    if (!isWailsRuntime()) {
      setSettings(defaults);
      return defaults;
    }
    try {
      const nativeSettings = await getNativeSettings();
      const next = {
        ...defaults,
        defaultExportDir: nativeSettings.defaultExportDir || '',
        templateStorageDir: nativeSettings.templateStorageDir || '',
      };
      saveSettingsLocal(next);
      setSettings(next);
      return next;
    } catch {
      setSettings(defaults);
      return defaults;
    }
  }, []);

  const handleResetConfig = useCallback(() => {
    setConfig({
      ...DEFAULT_COMPOSITION_CONFIG,
      position: settings.defaultPosition,
      scalingMode: settings.defaultScalingMode,
      scalePercent: settings.defaultScalePercent,
      marginX: settings.defaultMarginX,
      marginY: settings.defaultMarginY,
    });
  }, [settings]);

  const handleOpenGenerate = () => {
    setBatchError(null);
    if (!selectedTemplate) {
      setBatchError('Select a transparent PNG template before generating.');
      return;
    }
    if (images.length === 0) {
      setBatchError('Import at least one photograph before generating.');
      return;
    }
    if (importProgress) {
      setBatchError('Wait for the selected photographs to finish loading before generating.');
      return;
    }
    const validation = validateCompositionConfig(config);
    if (!validation.valid) {
      setBatchError(validation.errors[0]);
      return;
    }
    setGenerateDialogOpen(true);
  };

  const handleConfirmBatch = async (outputDirectory: string, conflictMode: FilenameConflictMode) => {
    if (!selectedTemplate) return;
    setGenerateDialogOpen(false);
    setBatchError(null);
    setRunningBatch(true);

    // Reset previous run status cleanly
    setImages((prev) =>
      prev.map((item) => ({
        ...item,
        status: 'pending',
        error: undefined,
      })),
    );

    const controller = new AbortController();
    abortRef.current = controller;

    setBatchProgress({
      total: images.length,
      completed: 0,
      succeeded: 0,
      failed: 0,
      skipped: 0,
      currentFilename: images[0]?.filename ?? '',
      cancelled: false,
    });

    try {
      const summary = await runBatchComposition({
        images,
        template: selectedTemplate,
        config,
        settings,
        outputDirectory,
        conflictMode,
        signal: controller.signal,
        onProgress: (p) => setBatchProgress(p),
        onItemUpdate: (imageId, patch) => {
          setImages((prev) =>
            prev.map((item) => (item.id === imageId ? { ...item, ...patch } : item)),
          );
        },
      });
      setBatchSummary(summary);
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'Batch generation failed.');
    } finally {
      abortRef.current = null;
      setRunningBatch(false);
    }
  };

  const handleCancelBatch = () => {
    abortRef.current?.abort();
  };

  const progressPct =
    batchProgress && batchProgress.total > 0
      ? Math.round((batchProgress.completed / batchProgress.total) * 100)
      : 0;
  const importProgressPct =
    importProgress && importProgress.total > 0
      ? Math.round((importProgress.completed / importProgress.total) * 100)
      : 0;

  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-[#F5F6F8] text-[#171A1F]">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        templateCount={templates.length}
        imageCount={images.length}
        mobileOpen={mobileNavOpen}
        onToggleMobile={() => setMobileNavOpen((v) => !v)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Minimal Mobile Header (visible below lg) */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#E2E5EA] bg-white px-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#171A1F] hover:bg-[#F2F4F7]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-[14px] font-semibold text-[#171A1F]">
              {VIEW_TITLES[activeView]}
            </span>
          </div>
          {activeView !== 'composer' && (
            <button
              type="button"
              onClick={() => setActiveView('composer')}
              className="rounded-md bg-[#1D4ED8] px-3 py-1 text-[12px] font-medium text-white"
            >
              Composer
            </button>
          )}
        </header>

        {/* Active View */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {activeView === 'home' && (
            <HomeView
              templates={templates}
              selectedTemplate={selectedTemplate}
              images={images}
              onNavigate={setActiveView}
              onSelectTemplate={(id) => setSelectedTemplateId(id)}
            />
          )}

          {activeView === 'templates' && (
            <TemplatesView
              templates={templates}
              selectedTemplateId={selectedTemplateId}
              onSelectTemplate={setSelectedTemplateId}
              onAddTemplate={handleAddTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onOpenComposer={() => setActiveView('composer')}
            />
          )}

          {activeView === 'composer' && (
            <div className="flex h-full flex-col overflow-hidden">
              {/* Narrow-screen quick toggles for gallery/controls */}
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E5EA] bg-[#FAFAFB] px-3 py-1.5 xl:hidden">
                <button
                  type="button"
                  onClick={() => setGalleryDrawerOpen(true)}
                  className="md:hidden inline-flex items-center gap-1.5 rounded border border-[#CDD2DA] bg-white px-2.5 py-1 text-[12px] font-medium text-[#171A1F]"
                >
                  Photos ({images.length})
                </button>
                <span className="hidden md:inline text-[12px] text-[#6C7382]">
                  Adjust placement and scaling
                </span>
                <button
                  type="button"
                  onClick={() => setConfigDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#CDD2DA] bg-white px-2.5 py-1 text-[12px] font-medium text-[#171A1F] ml-auto"
                >
                  Controls
                </button>
              </div>

              {/* Three-pane workspace */}
              <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[272px_1fr] xl:grid-cols-[276px_1fr_284px] overflow-hidden">
                <div className="hidden md:block min-h-0 overflow-hidden">
                  <ImageGallery
                    images={images}
                    selectedImageId={selectedImageId}
                    onSelectImage={setSelectedImageId}
                    onImportFiles={handleImportFiles}
                    onRemoveImage={handleRemoveImage}
                    onClearAll={handleClearAllImages}
                    importError={importError}
                    importProgress={importProgress}
                    disabled={runningBatch}
                  />
                </div>

                <div className="min-h-0 min-w-0 overflow-hidden">
                  <PreviewStage
                    image={selectedImage}
                    imageIndex={selectedImageIndex}
                    totalImages={availableImages.length}
                    template={selectedTemplate}
                    config={config}
                    previewMode={previewMode}
                    onChangePreviewMode={setPreviewMode}
                    onPrev={() => {
                      if (selectedImageIndex > 0) {
                        setSelectedImageId(availableImages[selectedImageIndex - 1].id);
                      }
                    }}
                    onNext={() => {
                      if (selectedImageIndex < availableImages.length - 1) {
                        setSelectedImageId(availableImages[selectedImageIndex + 1].id);
                      }
                    }}
                  />
                </div>

                <div className="hidden xl:block min-h-0 overflow-hidden">
                  <ConfigPanel
                    templates={templates}
                    selectedTemplateId={selectedTemplateId}
                    onSelectTemplate={setSelectedTemplateId}
                    config={config}
                    onChangeConfig={setConfig}
                    onResetConfig={handleResetConfig}
                    onManageTemplates={() => setActiveView('templates')}
                  />
                </div>
              </div>

              {/* Mobile Gallery Drawer */}
              {galleryDrawerOpen && (
                <div className="fixed inset-0 z-40 flex md:hidden">
                  <button
                    type="button"
                    aria-label="Close photos drawer"
                    onClick={() => setGalleryDrawerOpen(false)}
                    className="fixed inset-0 bg-black/30"
                  />
                  <div className="relative z-50 h-full w-[290px] max-w-[85vw] bg-white shadow-xl">
                    <ImageGallery
                      images={images}
                      selectedImageId={selectedImageId}
                      onSelectImage={(id) => {
                        setSelectedImageId(id);
                        setGalleryDrawerOpen(false);
                      }}
                      onImportFiles={handleImportFiles}
                      onRemoveImage={handleRemoveImage}
                      onClearAll={handleClearAllImages}
                      importError={importError}
                      importProgress={importProgress}
                      disabled={runningBatch}
                    />
                  </div>
                </div>
              )}

              {/* Narrow-screen Config Drawer */}
              {configDrawerOpen && (
                <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
                  <button
                    type="button"
                    aria-label="Close controls drawer"
                    onClick={() => setConfigDrawerOpen(false)}
                    className="fixed inset-0 bg-black/30"
                  />
                  <div className="relative z-50 h-full w-[300px] max-w-[88vw] bg-white shadow-xl">
                    <ConfigPanel
                      templates={templates}
                      selectedTemplateId={selectedTemplateId}
                      onSelectTemplate={setSelectedTemplateId}
                      config={config}
                      onChangeConfig={setConfig}
                      onResetConfig={handleResetConfig}
                      onManageTemplates={() => {
                        setConfigDrawerOpen(false);
                        setActiveView('templates');
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Bottom Batch Generation Bar */}
              <footer className="shrink-0 border-t border-[#E2E5EA] bg-white px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-4 sm:py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {runningBatch && batchProgress ? (
                      <div className="max-w-md space-y-1">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="truncate font-medium text-[#171A1F]">
                            Processing {batchProgress.currentFilename}
                          </span>
                          <span className="font-mono tabular-nums text-[#525866] ml-2">
                            {batchProgress.completed}/{batchProgress.total} ({progressPct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E9ECF0]">
                          <div
                            className="h-full bg-[#1D4ED8] transition-[width] duration-150"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    ) : importProgress ? (
                      <div className="max-w-md space-y-1">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
                            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            Loading images
                          </span>
                          <span className="font-mono tabular-nums text-[#525866] ml-2">
                            {importProgress.completed}/{importProgress.total} ({importProgressPct}%)
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="Image import progress"
                          aria-valuemin={0}
                          aria-valuemax={importProgress.total}
                          aria-valuenow={importProgress.completed}
                          className="h-1.5 w-full overflow-hidden rounded-full bg-[#E9ECF0]"
                        >
                          <div
                            className="h-full bg-[#1D4ED8] transition-[width] duration-150"
                            style={{ width: `${importProgressPct}%` }}
                          />
                        </div>
                      </div>
                    ) : batchError ? (
                      <p role="alert" className="text-[12px] font-medium text-[#DC2626]">
                        {batchError}
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-[#525866]">
                        <span className="font-mono tabular-nums">
                          {images.length} {images.length === 1 ? 'photo' : 'photos'}
                        </span>
                        <span aria-hidden="true" className="text-[#CDD2DA]">·</span>
                        <span className="truncate max-w-[240px]">
                          {selectedTemplate ? selectedTemplate.name : 'No template selected'}
                        </span>
                        <span aria-hidden="true" className="text-[#CDD2DA]">·</span>
                        <span className="font-mono">
                          {settings.filenamePrefix}name{settings.filenameSuffix}.png
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {batchSummary && !runningBatch && (
                      <button
                        type="button"
                        onClick={() => setBatchSummary(batchSummary)}
                        className="rounded-md border border-[#CDD2DA] bg-white px-3 py-2 text-[12px] font-medium text-[#171A1F] hover:bg-[#F5F6F8] whitespace-nowrap"
                      >
                        View Report
                      </button>
                    )}

                    {runningBatch ? (
                      <button
                        type="button"
                        onClick={handleCancelBatch}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#DC2626] bg-white px-4 py-2 text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] whitespace-nowrap"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={importProgress !== null}
                        onClick={handleOpenGenerate}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {importProgress ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        )}
                        {importProgress ? 'Loading images…' : 'Generate'}
                      </button>
                    )}
                  </div>
                </div>
              </footer>
            </div>
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onResetSettings={handleResetSettings}
            />
          )}
        </main>
      </div>

      {/* Batch Modals */}
      {selectedTemplate && (
        <GenerateDialog
          open={generateDialogOpen}
          imageCount={images.length}
          template={selectedTemplate}
          settings={settings}
          onCancel={() => setGenerateDialogOpen(false)}
          onChooseDirectory={async () => {
            const directory = await chooseExportDirectory();
            return directory || null;
          }}
          onConfirm={handleConfirmBatch}
        />
      )}

      <SummaryDialog
        summary={batchSummary}
        onClose={() => setBatchSummary(null)}
      />
    </div>
  );
}
