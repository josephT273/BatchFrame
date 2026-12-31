import { useMemo, useRef, useState } from 'react';
import { Check, FolderPlus, Plus, Trash2, Upload, X } from 'lucide-react';
import { decodeTemplateFile } from '../lib/engine';
import { formatBytes } from '../lib/geometry';
import type { TemplateItem } from '../types/compositor';

interface TemplatesViewProps {
  templates: TemplateItem[];
  selectedTemplateId: string | null;
  onSelectTemplate: (id: string) => void;
  onAddTemplate: (template: TemplateItem) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
  onOpenComposer: () => void;
}

export function TemplatesView({
  templates,
  selectedTemplateId,
  onSelectTemplate,
  onAddTemplate,
  onDeleteTemplate,
  onOpenComposer,
}: TemplatesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState('');
  const [templateCategory, setTemplateCategory] = useState('Overlays');
  const [importError, setImportError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const t of templates) {
      if (t.category) set.add(t.category);
    }
    return ['All', ...Array.from(set).sort()];
  }, [templates]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (selectedCategory !== 'All' && t.category !== selectedCategory) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [templates, selectedCategory, searchQuery]);

  const suggestCategory = (filename: string): string => {
    const lower = filename.toLowerCase();
    if (lower.includes('gradient') || lower.includes('grad') || lower.includes('fade') || lower.includes('scrim')) {
      return 'Gradients';
    }
    if (lower.includes('frame') || lower.includes('border')) {
      return 'Frames';
    }
    if (lower.includes('banner') || lower.includes('lower') || lower.includes('bar') || lower.includes('strip')) {
      return 'Banners';
    }
    return 'Overlays';
  };

  const handleFileChosen = (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    if (!file.name.toLowerCase().endsWith('.png') && file.type !== 'image/png') {
      setImportError('Templates must be transparent PNG files (.png).');
      return;
    }
    setPendingFile(file);
    if (!templateName) {
      setTemplateName(file.name.replace(/\.png$/i, '').replace(/[_-]+/g, ' '));
    }
    setTemplateCategory(suggestCategory(file.name));
    const reader = new FileReader();
    reader.onload = () => setPendingPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const resetModal = () => {
    setImportOpen(false);
    setPendingFile(null);
    setPendingPreview(null);
    setTemplateName('');
    setTemplateCategory('Overlays');
    setImportError(null);
  };

  const handleSubmitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFile) {
      setImportError('Choose a transparent PNG file to import.');
      return;
    }
    if (!templateName.trim()) {
      setImportError('Assign a name for this template.');
      return;
    }

    setSaving(true);
    setImportError(null);
    try {
      const tpl = await decodeTemplateFile(pendingFile, templateName, templateCategory);
      await onAddTemplate(tpl);
      onSelectTemplate(tpl.id);
      resetModal();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import template.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-white overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-col items-stretch justify-between gap-3 border-b border-[#E2E5EA] px-4 py-4 sm:flex-row sm:items-center sm:px-6">
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-[#171A1F]">
            Templates
          </h1>
          <p className="mt-0.5 text-[13px] text-[#525866]">
            {templates.length} saved locally in application storage
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter templates…"
            aria-label="Filter templates"
            className="h-9 min-w-0 flex-1 rounded-md border border-[#CDD2DA] bg-white px-3 text-[13px] text-[#171A1F] placeholder:text-[#6C7382] focus:border-[#1D4ED8] focus:outline-none sm:w-48 sm:flex-none"
          />
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 text-[13px] font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Import Template
          </button>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#E2E5EA] bg-[#FAFAFB] px-4 py-2 sm:px-6">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          const count =
            cat === 'All'
              ? templates.length
              : templates.filter((t) => t.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-[#171A1F] border border-[#E2E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                  : 'text-[#525866] border border-transparent hover:text-[#171A1F] hover:bg-[#EBEDF2]'
              }`}
            >
              <span>{cat}</span>
              <span className="font-mono text-[11px] tabular-nums text-[#6C7382]">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grid */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#CDD2DA] bg-[#FAFAFB] py-16 px-6 text-center">
            <FolderPlus className="h-8 w-8 text-[#6C7382]" aria-hidden="true" />
            <h2 className="mt-3 text-[15px] font-semibold text-[#171A1F]">
              No templates in {selectedCategory}
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-[#525866]">
              Import a transparent PNG file to save it locally and reuse across batches.
            </p>
            <button
              type="button"
              onClick={() => {
                if (selectedCategory !== 'All') setTemplateCategory(selectedCategory);
                setImportOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import PNG Template
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((tpl) => {
              const isSelected = selectedTemplateId === tpl.id;
              return (
                <article
                  key={tpl.id}
                  className={`flex flex-col overflow-hidden rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-[#1D4ED8] bg-[#EFF4FF]/30'
                      : 'border-[#E2E5EA] bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTemplate(tpl.id)}
                    aria-label={`Select template ${tpl.name}`}
                    className="transparency-grid-dark flex h-40 w-full items-center justify-center p-5 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1D4ED8]"
                  >
                    <img
                      src={tpl.dataUrl}
                      alt={tpl.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-[14px] font-semibold text-[#171A1F]">
                          {tpl.name}
                        </h3>
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] shrink-0">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Active
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[#6C7382]">
                        <span>{tpl.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {tpl.width}×{tpl.height}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatBytes(tpl.fileSize)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-2 pt-3 border-t border-[#ECEEF2]">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTemplate(tpl.id);
                          onOpenComposer();
                        }}
                        className="rounded-md border border-[#CDD2DA] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#171A1F] hover:bg-[#F5F6F8] whitespace-nowrap"
                      >
                        Use in Composer
                      </button>

                      {confirmDeleteId === tpl.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteTemplate(tpl.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-[#DC2626] px-2 py-1 text-[12px] font-medium text-white hover:bg-[#B91C1C]"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md px-2 py-1 text-[12px] text-[#525866] hover:bg-[#F5F6F8]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tpl.id)}
                          aria-label={`Delete template ${tpl.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6C7382] hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Import Template Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-template-title"
            className="my-auto w-full max-w-md rounded-lg border border-[#E2E5EA] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E5EA] px-5 py-3.5">
              <h2 id="import-template-title" className="text-[15px] font-semibold text-[#171A1F]">
                Import Transparent PNG Template
              </h2>
              <button
                type="button"
                onClick={resetModal}
                aria-label="Close import template dialog"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#6C7382] hover:bg-[#F5F6F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitImport} className="space-y-4 p-5">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileChosen(e.dataTransfer.files?.[0]);
                }}
                className="transparency-grid-dark relative flex h-36 flex-col items-center justify-center rounded-md border border-dashed border-[#8E95A2] p-4 text-center"
              >
                {pendingPreview ? (
                  <img
                    src={pendingPreview}
                    alt="Template preview"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="text-white/90">
                    <Upload className="mx-auto h-6 w-6 opacity-80" aria-hidden="true" />
                    <p className="mt-2 text-[13px] font-medium">
                      Drop a transparent PNG here
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/65">
                      Alpha channel will be preserved
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,.png"
                  onChange={(e) => handleFileChosen(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2.5 right-2.5 rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-[#171A1F] shadow-sm hover:bg-[#F5F6F8]"
                >
                  {pendingFile ? 'Replace PNG' : 'Choose File'}
                </button>
              </div>

              <div>
                <label
                  htmlFor="tpl-name-input"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Template name
                </label>
                <input
                  id="tpl-name-input"
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g. Bottom Gradient Overlay"
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 text-[13px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="tpl-category-input"
                  className="block text-[12px] font-medium text-[#525866] mb-1"
                >
                  Folder / category
                </label>
                <input
                  id="tpl-category-input"
                  type="text"
                  list="template-category-list"
                  value={templateCategory}
                  onChange={(e) => setTemplateCategory(e.target.value)}
                  placeholder="e.g. Gradients"
                  className="h-9 w-full rounded-md border border-[#CDD2DA] px-3 text-[13px] text-[#171A1F] focus:border-[#1D4ED8] focus:outline-none"
                />
                <datalist id="template-category-list">
                  {categories
                    .filter((c) => c !== 'All')
                    .map((c) => (
                      <option key={c} value={c} />
                    ))}
                </datalist>
              </div>

              {importError && (
                <p role="alert" className="rounded-md bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
                  {importError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetModal}
                  className="rounded-md border border-[#CDD2DA] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171A1F] hover:bg-[#F5F6F8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
