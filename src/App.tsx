import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Play, Square } from 'lucide-react';
import { GenerateDialog, SummaryDialog } from './components/BatchModals';
import { ConfigPanel } from './components/ConfigPanel';
import { HomeView } from './components/HomeView';
import { ImageGallery } from './components/ImageGallery';
import { PreviewStage } from './components/PreviewStage';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TemplatesView } from './components/TemplatesView';
import { decodePhotoFile, runBatchComposition } from './lib/engine';
import { validateCompositionConfig } from './lib/geometry';
import {
  buildDefaultTemplates,
  LEGACY_BUILT_IN_TEMPLATE_IDS,
  loadSamplePhotographs,
} from './lib/samples';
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
  const [loadingSamples, setLoadingSamples] = useState(false);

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

  // Initialize templates and sample photos once on mount
  useEffect(() => {
    let active = true;
    async function init() {
      const saved = await loadSavedTemplates();
      // Preserve every custom user-uploaded template while upgrading legacy watermark/stamp seeds
      const userTemplates = saved.filter((t) => !t.isBuiltIn && !LEGACY_BUILT_IN_TEMPLATE_IDS.has(t.id));
      const legacyIds = saved
        .filter((t) => LEGACY_BUILT_IN_TEMPLATE_IDS.has(t.id))
        .map((t) => t.id);

      let list = saved.filter((t) => !LEGACY_BUILT_IN_TEMPLATE_IDS.has(t.id));
      if (legacyIds.length > 0) {
        await Promise.all(legacyIds.map((id) => deleteTemplateLocal(id)));
      }

      const hasCurrentBuiltIns = list.some((t) => t.isBuiltIn);
      if (!hasCurrentBuiltIns) {
        const defaults = buildDefaultTemplates();
        await Promise.all(defaults.map((t) => saveTemplateLocal(t)));
        list = [...userTemplates, ...defaults];
      }

      if (!active) return;
      setTemplates(list);
      setSelectedTemplateId(list[0]?.id ?? null);

      try {
        const samplePhotos = await loadSamplePhotographs();
        if (!active) return;
        setImages(samplePhotos);
        setSelectedImageId(samplePhotos[0]?.id ?? null);
      } catch {
        // Leave gallery empty if sample fetch fails
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId],
  );

  const selectedImageIndex = useMemo(
    () => images.findIndex((i) => i.id === selectedImageId),
    [images, selectedImageId],
  );

  const selectedImage = selectedImageIndex >= 0 ? images[selectedImageIndex] : null;

  const handleLoadSamples = useCallback(async () => {
    setLoadingSamples(true);
    setImportError(null);
    try {
      const samples = await loadSamplePhotographs();
      setImages((prev) => {
        const existingIds = new Set(prev.map((i) => i.id));
        const additions = samples.filter((s) => !existingIds.has(s.id));
        return [...prev, ...additions];
      });
      setSelectedImageId((prev) => prev ?? samples[0]?.id ?? null);
      setActiveView('composer');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to load sample photographs.');
    } finally {
      setLoadingSamples(false);
    }
  }, []);

  const handleImportFiles = useCallback(async (files: File[]) => {
    setImportError(null);
    const decoded: BatchImageItem[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const item = await decodePhotoFile(file);
        decoded.push(item);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed to import ${file.name}`);
      }
    }

    if (decoded.length > 0) {
      setImages((prev) => [...prev, ...decoded]);
      setSelectedImageId((prev) => prev ?? decoded[0].id);
    }
    if (errors.length > 0) {
      setImportError(errors[0]);
    }
  }, []);

  const handleRemoveImage = useCallback(
    (id: string) => {
      setImages((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target && !target.isSample && target.sourceUrl.startsWith('blob:')) {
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
        if (!item.isSample && item.sourceUrl.startsWith('blob:')) {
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

  const handleResetSettings = useCallback(() => {
    const defaults = resetSettingsLocal();
    setSettings(defaults);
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

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F5F6F8] text-[#171A1F]">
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
              onLoadSamples={handleLoadSamples}
              loadingSamples={loadingSamples}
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
                    onLoadSamples={handleLoadSamples}
                    loadingSamples={loadingSamples}
                    importError={importError}
                    disabled={runningBatch}
                  />
                </div>

                <div className="min-h-0 min-w-0 overflow-hidden">
                  <PreviewStage
                    image={selectedImage}
                    imageIndex={selectedImageIndex}
                    totalImages={images.length}
                    template={selectedTemplate}
                    config={config}
                    previewMode={previewMode}
                    onChangePreviewMode={setPreviewMode}
                    onPrev={() => {
                      if (selectedImageIndex > 0) {
                        setSelectedImageId(images[selectedImageIndex - 1].id);
                      }
                    }}
                    onNext={() => {
                      if (selectedImageIndex < images.length - 1) {
                        setSelectedImageId(images[selectedImageIndex + 1].id);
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
                      onLoadSamples={handleLoadSamples}
                      loadingSamples={loadingSamples}
                      importError={importError}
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
              <footer className="shrink-0 border-t border-[#E2E5EA] bg-white px-4 py-3">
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
                        onClick={handleOpenGenerate}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Generate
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
