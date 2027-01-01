import JSZip from 'jszip';
import { createId } from './id';
import {
  buildOutputFilename,
  computePlacement,
  validateCompositionConfig,
  validateTemplateFormat,
} from './geometry';
import { decodeImageFile, loadImageElement } from './image';
import type {
  AppSettings,
  BatchImageItem,
  BatchProgress,
  BatchResultItem,
  BatchSummary,
  CompositionConfig,
  FilenameConflictMode,
  PlacementRect,
  TemplateItem,
} from '../types/compositor';

export async function decodePhotoFile(file: File, id = `img-${createId()}`): Promise<BatchImageItem> {
  const imageFile = await decodeImageFile(file);
  const sourceUrl = URL.createObjectURL(imageFile);
  try {
    const img = await loadImageElement(sourceUrl);
    if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      throw new Error(`Decoded dimensions are invalid for "${file.name}".`);
    }
    return {
      id,
      filename: file.name,
      mimeType: file.type || imageFile.type,
      fileSize: file.size,
      width: img.naturalWidth,
      height: img.naturalHeight,
      sourceUrl,
      status: 'pending',
    };
  } catch (error) {
    URL.revokeObjectURL(sourceUrl);
    const reason = error instanceof Error ? error.message : 'Unknown decoder error.';
    throw new Error(
      `Unable to import "${file.name}". ${reason} HEIC/HEIF is supported; other formats depend on the image decoders available in this runtime.`,
    );
  }
}

export async function decodeTemplateFile(
  file: File,
  name: string,
  category: string,
): Promise<TemplateItem> {
  const format = validateTemplateFormat(file.name, file.type);
  if (!format.valid) {
    throw new Error(format.error ?? 'Templates must be transparent PNG files.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(dataUrl);
  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    throw new Error(`Invalid PNG dimensions for "${file.name}".`);
  }

  return {
    id: `tpl-${createId()}`,
    name: name.trim() || file.name.replace(/\.png$/i, ''),
    category: category.trim() || 'Uncategorized',
    filename: file.name,
    width: img.naturalWidth,
    height: img.naturalHeight,
    fileSize: file.size,
    dataUrl,
    createdAt: new Date().toISOString(),
    isBuiltIn: false,
  };
}

/**
 * Renders an exact pixel-accurate composition using source-over alpha compositing.
 * Never alters, resizes, or crops the source photograph.
 */
export async function composeImageToCanvas(
  photoUrl: string,
  templateUrl: string,
  config: CompositionConfig,
  canvas?: HTMLCanvasElement,
): Promise<{ canvas: HTMLCanvasElement; placement: PlacementRect }> {
  const validation = validateCompositionConfig(config);
  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  const [photoImg, templateImg] = await Promise.all([
    loadImageElement(photoUrl),
    loadImageElement(templateUrl),
  ]);

  const photoW = photoImg.naturalWidth;
  const photoH = photoImg.naturalHeight;
  const tplW = templateImg.naturalWidth;
  const tplH = templateImg.naturalHeight;

  const placement = computePlacement(photoW, photoH, tplW, tplH, config);
  const target = canvas ?? document.createElement('canvas');
  target.width = photoW;
  target.height = photoH;

  const ctx = target.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D rendering context.');
  }

  ctx.clearRect(0, 0, photoW, photoH);
  // Draw original photograph at exact 1:1 native pixel dimensions
  ctx.drawImage(photoImg, 0, 0, photoW, photoH);
  // High-quality interpolation for scaled transparent PNG template overlay
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Porter-Duff source-over alpha compositing (matches Go draw.Over)
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(templateImg, placement.x, placement.y, placement.width, placement.height);

  return { canvas: target, placement };
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('PNG encoding failed.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1.0,
    );
  });
}

export interface RunBatchOptions {
  images: BatchImageItem[];
  template: TemplateItem;
  config: CompositionConfig;
  settings: AppSettings;
  outputDirectory: string;
  conflictMode?: FilenameConflictMode;
  signal: AbortSignal;
  onProgress: (progress: BatchProgress) => void;
  onItemUpdate: (imageId: string, patch: Partial<BatchImageItem>) => void;
}

/**
 * Bounded-concurrency batch processor matching internal/batch/processor.go.
 * Handles per-image failures cleanly and supports cancellation.
 */
export async function runBatchComposition(options: RunBatchOptions): Promise<BatchSummary> {
  const start = performance.now();
  const {
    images,
    template,
    config,
    settings,
    outputDirectory,
    conflictMode,
    signal,
    onProgress,
    onItemUpdate,
  } = options;

  const validation = validateCompositionConfig(config);
  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  // Decode template once and reuse across all workers
  const templateImg = await loadImageElement(template.dataUrl);
  const existingNames = new Set<string>();
  const results: BatchResultItem[] = new Array(images.length);

  let nextIndex = 0;
  let completed = 0;
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;

  const concurrency = Math.max(1, Math.min(8, settings.concurrency || 4, images.length));

  const emitProgress = (currentFilename: string) => {
    onProgress({
      total: images.length,
      completed,
      succeeded,
      failed,
      skipped,
      currentFilename,
      cancelled: signal.aborted,
    });
  };

  async function worker() {
    while (true) {
      if (signal.aborted) break;
      const idx = nextIndex++;
      if (idx >= images.length) break;

      const item = images[idx];
      const nameResolution = buildOutputFilename(
        item.filename,
        settings,
        existingNames,
        conflictMode,
      );

      if (nameResolution.skipped) {
        skipped++;
        completed++;
        onItemUpdate(item.id, {
          status: 'skipped',
          outputFilename: nameResolution.filename,
          error: undefined,
        });
        results[idx] = {
          imageId: item.id,
          sourceFilename: item.filename,
          outputFilename: nameResolution.filename,
          status: 'skipped',
          width: item.width,
          height: item.height,
        };
        emitProgress(item.filename);
        continue;
      }

      existingNames.add(nameResolution.filename);
      onItemUpdate(item.id, { status: 'processing', error: undefined });
      emitProgress(item.filename);

      const canvas = document.createElement('canvas');
      try {
        const photoImg = await loadImageElement(item.sourceUrl);
        if (signal.aborted) {
          onItemUpdate(item.id, { status: 'pending' });
          break;
        }

        const photoW = photoImg.naturalWidth;
        const photoH = photoImg.naturalHeight;
        const placement = computePlacement(
          photoW,
          photoH,
          templateImg.naturalWidth,
          templateImg.naturalHeight,
          config,
        );

        canvas.width = photoW;
        canvas.height = photoH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Could not initialize canvas buffer.');
        }

        ctx.clearRect(0, 0, photoW, photoH);
        ctx.drawImage(photoImg, 0, 0, photoW, photoH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(templateImg, placement.x, placement.y, placement.width, placement.height);

        const blob = await canvasToPngBlob(canvas);
        const outputUrl = URL.createObjectURL(blob);

        // Release backing bitmap buffer promptly
        canvas.width = 0;
        canvas.height = 0;

        succeeded++;
        completed++;
        onItemUpdate(item.id, {
          status: 'done',
          outputFilename: nameResolution.filename,
          outputSize: blob.size,
          outputBlob: blob,
          outputUrl,
          error: undefined,
        });
        results[idx] = {
          imageId: item.id,
          sourceFilename: item.filename,
          outputFilename: nameResolution.filename,
          status: 'done',
          width: photoW,
          height: photoH,
          outputSize: blob.size,
          outputBlob: blob,
          outputUrl,
        };
      } catch (err) {
        canvas.width = 0;
        canvas.height = 0;
        const message = err instanceof Error ? err.message : 'Composition failed.';
        failed++;
        completed++;
        onItemUpdate(item.id, { status: 'failed', error: message });
        results[idx] = {
          imageId: item.id,
          sourceFilename: item.filename,
          outputFilename: nameResolution.filename,
          status: 'failed',
          width: item.width,
          height: item.height,
          error: message,
        };
      }

      emitProgress(item.filename);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  return {
    outputDirectory,
    conflictMode: conflictMode ?? settings.conflictMode,
    total: images.length,
    succeeded,
    failed,
    skipped,
    cancelled: signal.aborted,
    durationMs: Math.round(performance.now() - start),
    results: results.filter(Boolean),
  };
}

export async function downloadBatchAsZip(results: BatchResultItem[], zipName: string): Promise<void> {
  const blob = await createBatchZipBlob(results);
  triggerBlobDownload(blob, zipName);
}

export async function createBatchZipBlob(results: BatchResultItem[]): Promise<Blob> {
  const zip = new JSZip();
  let added = 0;
  for (const r of results) {
    if (r.status === 'done' && r.outputBlob) {
      zip.file(r.outputFilename, r.outputBlob);
      added++;
    }
  }
  if (added === 0) {
    throw new Error('No completed PNG outputs are available to download.');
  }
  return zip.generateAsync({ type: 'blob' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
