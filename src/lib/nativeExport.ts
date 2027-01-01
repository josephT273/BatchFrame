import type { AppSettings, FilenameConflictMode } from '../types/compositor';

interface WailsRuntime {
  Call: {
    ByName: (methodName: string, ...args: unknown[]) => Promise<unknown>;
  };
}

export interface NativeExportResult {
  outputDirectory: string;
  filename: string;
  outputPath: string;
  size: number;
  skipped: boolean;
}

async function callService<T>(methodName: string, ...args: unknown[]): Promise<T> {
  let runtime = (window as Window & { wails?: WailsRuntime }).wails;
  if (typeof runtime?.Call?.ByName !== 'function') {
    const runtimePath = '/wails/runtime.js';
    runtime = await import(/* @vite-ignore */ runtimePath) as WailsRuntime;
  }
  if (typeof runtime?.Call?.ByName !== 'function') {
    throw new Error('Wails runtime loaded without the native service call API.');
  }
  return runtime.Call.ByName(methodName, ...args) as Promise<T>;
}

export function chooseExportDirectory(): Promise<string> {
  return callService<string>('plateform/internal/app.CompositorService.PickOutputDirectory');
}

export function getNativeSettings(): Promise<Partial<AppSettings>> {
  return callService<Partial<AppSettings>>('plateform/internal/app.CompositorService.GetSettings');
}

export async function exportPNGToDirectory(
  outputDirectory: string,
  filename: string,
  blob: Blob,
  conflictMode: FilenameConflictMode,
): Promise<NativeExportResult> {
  const dataURL = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Unable to read exported PNG "${filename}".`));
    reader.readAsDataURL(blob);
  });
  const separator = dataURL.indexOf(',');
  if (separator < 0) throw new Error(`Unable to encode exported PNG "${filename}".`);
  const encodedPNG = dataURL.slice(separator + 1);
  return callService<NativeExportResult>(
    'plateform/internal/app.CompositorService.ExportPNG',
    outputDirectory,
    filename,
    encodedPNG,
    conflictMode,
  );
}
