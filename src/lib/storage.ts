import { DEFAULT_SETTINGS, type AppSettings, type TemplateItem } from '../types/compositor';

const DB_NAME = 'plateform-compositor-db';
const DB_VERSION = 1;
const TEMPLATE_STORE = 'templates';
const SETTINGS_KEY = 'plateform.settings.v2';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TEMPLATE_STORE)) {
        db.createObjectStore(TEMPLATE_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open template storage.'));
  });
}

export async function loadSavedTemplates(): Promise<TemplateItem[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(TEMPLATE_STORE, 'readonly');
      const store = tx.objectStore(TEMPLATE_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as TemplateItem[]) ?? [];
        rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read templates.'));
    });
  } catch {
    return [];
  }
}

export async function saveTemplateLocal(template: TemplateItem): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(TEMPLATE_STORE, 'readwrite');
    tx.objectStore(TEMPLATE_STORE).put(template);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save template.'));
  });
}

export async function deleteTemplateLocal(id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(TEMPLATE_STORE, 'readwrite');
    tx.objectStore(TEMPLATE_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete template.'));
  });
}

export function loadSettingsLocal(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const normalizePath = (value: string | undefined) => value?.replace(/\\/g, '/').toLowerCase();
    const oldExportPaths = new Set(['~/pictures/plateform exports']);
    const oldTemplatePaths = new Set([
      '~/.config/plateform/templates',
      '~/.local/share/plateform/templates',
      '~/appdata/roaming/plateform/templates',
      '~/library/application support/plateform/templates',
      'appdata/plateform/templates',
    ]);
    if (oldExportPaths.has(normalizePath(parsed.defaultExportDir) ?? '')) {
      parsed.defaultExportDir = DEFAULT_SETTINGS.defaultExportDir;
    }
    if (oldTemplatePaths.has(normalizePath(parsed.templateStorageDir) ?? '')) {
      parsed.templateStorageDir = DEFAULT_SETTINGS.templateStorageDir;
    }
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      concurrency: Math.min(16, Math.max(1, Number(parsed.concurrency ?? DEFAULT_SETTINGS.concurrency))),
      defaultScalePercent: Math.min(
        500,
        Math.max(1, Number(parsed.defaultScalePercent ?? DEFAULT_SETTINGS.defaultScalePercent)),
      ),
      defaultMarginX: Math.max(0, Number(parsed.defaultMarginX ?? DEFAULT_SETTINGS.defaultMarginX)),
      defaultMarginY: Math.max(0, Number(parsed.defaultMarginY ?? DEFAULT_SETTINGS.defaultMarginY)),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettingsLocal(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function resetSettingsLocal(): AppSettings {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS };
}
