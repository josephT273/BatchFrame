import type {
  AppSettings,
  CompositionConfig,
  FilenameConflictMode,
  PlacementRect,
} from '../types/compositor';

export interface ScaledSize {
  width: number;
  height: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateCompositionConfig(config: CompositionConfig): ValidationResult {
  const errors: string[] = [];

  if (config.scalingMode === 'percentage') {
    if (!Number.isFinite(config.scalePercent) || config.scalePercent <= 0 || config.scalePercent > 500) {
      errors.push('Scale percentage must be between 1% and 500%.');
    }
  }

  if (config.scalingMode === 'exact') {
    if (!Number.isFinite(config.exactWidth) || config.exactWidth < 1 || config.exactWidth > 16000) {
      errors.push('Exact width must be between 1 and 16,000 pixels.');
    }
    if (!Number.isFinite(config.exactHeight) || config.exactHeight < 1 || config.exactHeight > 16000) {
      errors.push('Exact height must be between 1 and 16,000 pixels.');
    }
  }

  if (!Number.isFinite(config.marginX) || config.marginX < 0 || config.marginX > 10000) {
    errors.push('Horizontal margin must be 0 or greater.');
  }
  if (!Number.isFinite(config.marginY) || config.marginY < 0 || config.marginY > 10000) {
    errors.push('Vertical margin must be 0 or greater.');
  }
  if (!Number.isFinite(config.offsetX) || Math.abs(config.offsetX) > 20000) {
    errors.push('Horizontal offset is out of supported range.');
  }
  if (!Number.isFinite(config.offsetY) || Math.abs(config.offsetY) > 20000) {
    errors.push('Vertical offset is out of supported range.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Computes scaled template dimensions according to scaling mode,
 * matching internal/imageproc/scaler.go.
 */
export function calculateScaledDimensions(
  photoWidth: number,
  photoHeight: number,
  templateWidth: number,
  templateHeight: number,
  config: CompositionConfig,
): ScaledSize {
  if (photoWidth <= 0 || photoHeight <= 0 || templateWidth <= 0 || templateHeight <= 0) {
    throw new Error('Image and template dimensions must be positive.');
  }

  const aspect = templateWidth / templateHeight;
  let targetW = templateWidth;
  let targetH = templateHeight;

  if (config.scalingMode === 'auto-fit') {
    const availW = Math.max(1, photoWidth - config.marginX * 2);
    const availH = Math.max(1, photoHeight - config.marginY * 2);
    const scale = Math.min(availW / templateWidth, availH / templateHeight);
    targetW = Math.round(templateWidth * scale);
    targetH = Math.round(templateHeight * scale);
  } else if (config.scalingMode === 'percentage') {
    const rawW = photoWidth * (config.scalePercent / 100);
    targetW = Math.round(rawW);
    if (config.maintainAspectRatio) {
      targetH = Math.round(rawW / aspect);
    } else {
      targetH = Math.round(templateHeight * (config.scalePercent / 100));
    }
  } else if (config.scalingMode === 'exact') {
    const reqW = Math.max(1, Math.round(config.exactWidth));
    const reqH = Math.max(1, Math.round(config.exactHeight));
    if (config.maintainAspectRatio) {
      const scale = Math.min(reqW / templateWidth, reqH / templateHeight);
      targetW = Math.round(templateWidth * scale);
      targetH = Math.round(templateHeight * scale);
    } else {
      targetW = reqW;
      targetH = reqH;
    }
  }

  return {
    width: Math.max(1, targetW),
    height: Math.max(1, targetH),
  };
}

/**
 * Computes template origin (x, y) for all 9 presets with margins and offsets,
 * matching internal/imageproc/position.go.
 */
export function calculatePosition(
  photoWidth: number,
  photoHeight: number,
  templateWidth: number,
  templateHeight: number,
  config: CompositionConfig,
): { x: number; y: number } {
  const { position, marginX, marginY, offsetX, offsetY } = config;
  let x = 0;
  let y = 0;

  switch (position) {
    case 'top-left':
      x = marginX;
      y = marginY;
      break;
    case 'top-center':
      x = Math.round((photoWidth - templateWidth) / 2);
      y = marginY;
      break;
    case 'top-right':
      x = photoWidth - templateWidth - marginX;
      y = marginY;
      break;
    case 'center-left':
      x = marginX;
      y = Math.round((photoHeight - templateHeight) / 2);
      break;
    case 'center':
      x = Math.round((photoWidth - templateWidth) / 2);
      y = Math.round((photoHeight - templateHeight) / 2);
      break;
    case 'center-right':
      x = photoWidth - templateWidth - marginX;
      y = Math.round((photoHeight - templateHeight) / 2);
      break;
    case 'bottom-left':
      x = marginX;
      y = photoHeight - templateHeight - marginY;
      break;
    case 'bottom-center':
      x = Math.round((photoWidth - templateWidth) / 2);
      y = photoHeight - templateHeight - marginY;
      break;
    case 'bottom-right':
      x = photoWidth - templateWidth - marginX;
      y = photoHeight - templateHeight - marginY;
      break;
    default:
      throw new Error(`Unsupported position preset: ${String(position)}`);
  }

  return {
    x: Math.round(x + offsetX),
    y: Math.round(y + offsetY),
  };
}

export function computePlacement(
  photoWidth: number,
  photoHeight: number,
  templateWidth: number,
  templateHeight: number,
  config: CompositionConfig,
): PlacementRect {
  const scaled = calculateScaledDimensions(
    photoWidth,
    photoHeight,
    templateWidth,
    templateHeight,
    config,
  );
  const pos = calculatePosition(
    photoWidth,
    photoHeight,
    scaled.width,
    scaled.height,
    config,
  );
  return {
    x: pos.x,
    y: pos.y,
    width: scaled.width,
    height: scaled.height,
    photoWidth,
    photoHeight,
  };
}

/**
 * Pure Porter-Duff source-over alpha compositing on straight RGBA buffers.
 * Never alters destination buffer dimensions. Returns a new composited copy.
 */
export function compositeRGBA(
  dst: Uint8ClampedArray,
  dstW: number,
  dstH: number,
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  offsetX: number,
  offsetY: number,
): Uint8ClampedArray {
  if (dst.length !== dstW * dstH * 4) {
    throw new Error('Destination buffer size does not match dimensions.');
  }
  if (src.length !== srcW * srcH * 4) {
    throw new Error('Source overlay buffer size does not match dimensions.');
  }

  const out = new Uint8ClampedArray(dst);
  const startX = Math.max(0, -offsetX);
  const startY = Math.max(0, -offsetY);
  const endX = Math.min(srcW, dstW - offsetX);
  const endY = Math.min(srcH, dstH - offsetY);

  for (let sy = startY; sy < endY; sy++) {
    const dy = sy + offsetY;
    for (let sx = startX; sx < endX; sx++) {
      const dx = sx + offsetX;
      const sIdx = (sy * srcW + sx) * 4;
      const dIdx = (dy * dstW + dx) * 4;

      const srcA = src[sIdx + 3] / 255;
      if (srcA === 0) continue;

      if (srcA === 1) {
        out[dIdx] = src[sIdx];
        out[dIdx + 1] = src[sIdx + 1];
        out[dIdx + 2] = src[sIdx + 2];
        out[dIdx + 3] = 255;
        continue;
      }

      const dstA = out[dIdx + 3] / 255;
      const outA = srcA + dstA * (1 - srcA);
      if (outA <= 0) {
        out[dIdx] = 0;
        out[dIdx + 1] = 0;
        out[dIdx + 2] = 0;
        out[dIdx + 3] = 0;
        continue;
      }

      out[dIdx] = Math.round((src[sIdx] * srcA + out[dIdx] * dstA * (1 - srcA)) / outA);
      out[dIdx + 1] = Math.round((src[sIdx + 1] * srcA + out[dIdx + 1] * dstA * (1 - srcA)) / outA);
      out[dIdx + 2] = Math.round((src[sIdx + 2] * srcA + out[dIdx + 2] * dstA * (1 - srcA)) / outA);
      out[dIdx + 3] = Math.round(outA * 255);
    }
  }

  return out;
}

/**
 * Resolves PNG export filename and prevents unintended collisions.
 */
export function buildOutputFilename(
  originalFilename: string,
  settings: Pick<AppSettings, 'filenamePrefix' | 'filenameSuffix' | 'conflictMode'>,
  existingNames: Set<string>,
  overrideConflictMode?: FilenameConflictMode,
): { filename: string; skipped: boolean; collided: boolean } {
  const safeBase = originalFilename.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*]+/g, '_').trim() || 'image';
  const prefix = settings.filenamePrefix.replace(/[<>:"/\\|?*]+/g, '_');
  const suffix = settings.filenameSuffix.replace(/[<>:"/\\|?*]+/g, '_');
  const mode = overrideConflictMode ?? settings.conflictMode;

  const candidate = `${prefix}${safeBase}${suffix}.png`;
  const lowerExisting = new Set(Array.from(existingNames, (n) => n.toLowerCase()));

  if (!lowerExisting.has(candidate.toLowerCase())) {
    return { filename: candidate, skipped: false, collided: false };
  }

  if (mode === 'skip') {
    return { filename: candidate, skipped: true, collided: true };
  }

  if (mode === 'overwrite') {
    return { filename: candidate, skipped: false, collided: true };
  }

  let index = 1;
  while (index < 10000) {
    const next = `${prefix}${safeBase}${suffix}_${index}.png`;
    if (!lowerExisting.has(next.toLowerCase())) {
      return { filename: next, skipped: false, collided: true };
    }
    index++;
  }

  throw new Error(`Unable to resolve unique filename for ${originalFilename}`);
}

export function validatePhotoFormat(filename: string, mimeType: string): { valid: boolean; error?: string } {
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  const allowedExt = new Set(['png', 'jpg', 'jpeg', 'webp']);
  const allowedMime = new Set(['image/png', 'image/jpeg', 'image/webp']);

  if (!allowedExt.has(ext) && !allowedMime.has(mimeType)) {
    return {
      valid: false,
      error: `Unsupported format for "${filename}". Import PNG, JPEG, or WebP photographs.`,
    };
  }
  return { valid: true };
}

export function validateTemplateFormat(filename: string, mimeType: string): { valid: boolean; error?: string } {
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  if (ext !== 'png' && mimeType !== 'image/png') {
    return {
      valid: false,
      error: `Template "${filename}" must be a transparent PNG file.`,
    };
  }
  return { valid: true };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
