import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOutputFilename,
  calculatePosition,
  calculateScaledDimensions,
  compositeRGBA,
  computePlacement,
  validateCompositionConfig,
  validateTemplateFormat,
} from './geometry';
import {
  getDefaultSettings,
  type CompositionConfig,
  type PositionPreset,
} from '../types/compositor';

const baseConfig: CompositionConfig = {
  position: 'bottom-right',
  scalingMode: 'percentage',
  scalePercent: 25,
  exactWidth: 200,
  exactHeight: 100,
  maintainAspectRatio: true,
  offsetX: 0,
  offsetY: 0,
  marginX: 20,
  marginY: 30,
};

test('default storage paths use platform-appropriate conventions', () => {
  assert.deepEqual(
    [getDefaultSettings('windows').defaultExportDir, getDefaultSettings('windows').templateStorageDir],
    ['~\\Pictures\\Plateform Exports', '~\\AppData\\Roaming\\Plateform\\templates'],
  );
  assert.deepEqual(
    [getDefaultSettings('linux').defaultExportDir, getDefaultSettings('linux').templateStorageDir],
    ['~/Pictures/Plateform Exports', '~/.config/Plateform/templates'],
  );
  assert.deepEqual(
    [getDefaultSettings('android').defaultExportDir, getDefaultSettings('android').templateStorageDir],
    ['Documents/Plateform Exports', 'AppData/Plateform/templates'],
  );
});

test('all 9 position presets compute exact coordinates with margins and offsets', () => {
  const photoW = 1000;
  const photoH = 800;
  const tplW = 200;
  const tplH = 100;

  const expected: Record<PositionPreset, { x: number; y: number }> = {
    'top-left': { x: 20, y: 30 },
    'top-center': { x: 400, y: 30 },
    'top-right': { x: 780, y: 30 },
    'center-left': { x: 20, y: 350 },
    'center': { x: 400, y: 350 },
    'center-right': { x: 780, y: 350 },
    'bottom-left': { x: 20, y: 670 },
    'bottom-center': { x: 400, y: 670 },
    'bottom-right': { x: 780, y: 670 },
  };

  for (const [preset, coords] of Object.entries(expected)) {
    const pos = calculatePosition(photoW, photoH, tplW, tplH, {
      ...baseConfig,
      position: preset as PositionPreset,
      offsetX: 0,
      offsetY: 0,
    });
    assert.deepEqual(pos, coords, `preset ${preset} mismatch`);
  }

  const shifted = calculatePosition(photoW, photoH, tplW, tplH, {
    ...baseConfig,
    position: 'bottom-right',
    offsetX: -15,
    offsetY: 12,
  });
  assert.deepEqual(shifted, { x: 765, y: 682 });
});

test('percentage scaling computes width relative to photograph and preserves aspect ratio', () => {
  const scaled = calculateScaledDimensions(2000, 1000, 400, 100, {
    ...baseConfig,
    scalingMode: 'percentage',
    scalePercent: 25,
    maintainAspectRatio: true,
  });
  assert.deepEqual(scaled, { width: 500, height: 125 });
});

test('exact pixel dimensions respect maintainAspectRatio toggle', () => {
  const locked = calculateScaledDimensions(1000, 1000, 400, 200, {
    ...baseConfig,
    scalingMode: 'exact',
    exactWidth: 200,
    exactHeight: 200,
    maintainAspectRatio: true,
  });
  assert.deepEqual(locked, { width: 200, height: 100 });

  const unlocked = calculateScaledDimensions(1000, 1000, 400, 200, {
    ...baseConfig,
    scalingMode: 'exact',
    exactWidth: 200,
    exactHeight: 200,
    maintainAspectRatio: false,
  });
  assert.deepEqual(unlocked, { width: 200, height: 200 });
});

test('auto-fit scales template within available margin bounds without distortion', () => {
  const fit = calculateScaledDimensions(1000, 600, 800, 200, {
    ...baseConfig,
    scalingMode: 'auto-fit',
    marginX: 100,
    marginY: 50,
  });
  // availW = 800, availH = 500 -> scale = 1.0 -> 800x200
  assert.deepEqual(fit, { width: 800, height: 200 });

  const shrunk = calculateScaledDimensions(1000, 600, 2000, 1000, {
    ...baseConfig,
    scalingMode: 'auto-fit',
    marginX: 100,
    marginY: 50,
  });
  // availW = 800, availH = 500 -> scale = 0.4 -> 800x400
  assert.deepEqual(shrunk, { width: 800, height: 400 });
});

test('computePlacement keeps original photo dimensions unchanged', () => {
  const placement = computePlacement(1920, 1080, 600, 200, baseConfig);
  assert.equal(placement.photoWidth, 1920);
  assert.equal(placement.photoHeight, 1080);
  assert.equal(placement.width, 480);
  assert.equal(placement.height, 160);
  assert.equal(placement.x, 1920 - 480 - 20);
  assert.equal(placement.y, 1080 - 160 - 30);
});

test('compositeRGBA performs accurate Porter-Duff alpha compositing and preserves canvas size', () => {
  // 2x2 opaque blue background
  const dst = new Uint8ClampedArray([
    0, 0, 200, 255,   0, 0, 200, 255,
    0, 0, 200, 255,   0, 0, 200, 255,
  ]);
  // 2x1 overlay: left pixel fully transparent, right pixel 50% red (128 alpha)
  const src = new Uint8ClampedArray([
    255, 0, 0, 0,     255, 0, 0, 128,
  ]);

  const out = compositeRGBA(dst, 2, 2, src, 2, 1, 0, 0);
  assert.equal(out.length, dst.length);

  // Pixel (0,0) unchanged (overlay alpha = 0)
  assert.deepEqual(Array.from(out.slice(0, 4)), [0, 0, 200, 255]);

  // Pixel (1,0) blended: srcA = 128/255 ≈ 0.502, red ≈ 128, blue ≈ 100, alpha = 255
  assert.equal(out[4], 128);
  assert.equal(out[5], 0);
  assert.equal(out[6], 100);
  assert.equal(out[7], 255);

  // Bottom row unchanged
  assert.deepEqual(Array.from(out.slice(8, 12)), [0, 0, 200, 255]);
});

test('compositeRGBA safely clips out-of-bounds overlays without throwing or resizing', () => {
  const dst = new Uint8ClampedArray(2 * 2 * 4);
  dst.fill(255);
  const src = new Uint8ClampedArray([
    10, 20, 30, 255,  40, 50, 60, 255,
    70, 80, 90, 255,  100, 110, 120, 255,
  ]);

  const out = compositeRGBA(dst, 2, 2, src, 2, 2, -1, -1);
  // Only src bottom-right pixel (100,110,120,255) lands at dst (0,0)
  assert.deepEqual(Array.from(out.slice(0, 4)), [100, 110, 120, 255]);
  assert.deepEqual(Array.from(out.slice(4, 8)), [255, 255, 255, 255]);
});

test('filename collision handling prevents unintended overwrites and converts extension to .png', () => {
  const existing = new Set(['photo_composed.png', 'photo_composed_1.png']);
  const renamed = buildOutputFilename(
    'photo.jpg',
    { filenamePrefix: '', filenameSuffix: '_composed', conflictMode: 'rename' },
    existing,
  );
  assert.deepEqual(renamed, { filename: 'photo_composed_2.png', skipped: false, collided: true });

  const skipped = buildOutputFilename(
    'photo.jpg',
    { filenamePrefix: '', filenameSuffix: '_composed', conflictMode: 'skip' },
    existing,
  );
  assert.deepEqual(skipped, { filename: 'photo_composed.png', skipped: true, collided: true });

  const overwritten = buildOutputFilename(
    'photo.jpg',
    { filenamePrefix: '', filenameSuffix: '_composed', conflictMode: 'overwrite' },
    existing,
  );
  assert.deepEqual(overwritten, { filename: 'photo_composed.png', skipped: false, collided: true });
});

test('validation rejects invalid configs and non-PNG templates', () => {
  const bad = validateCompositionConfig({ ...baseConfig, scalePercent: 0 });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length > 0);

  assert.equal(validateTemplateFormat('overlay.jpg', 'image/jpeg').valid, false);
  assert.equal(validateTemplateFormat('overlay.png', 'image/png').valid, true);
});
