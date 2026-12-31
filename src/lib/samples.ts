import type { BatchImageItem, TemplateItem } from '../types/compositor';

const SAMPLE_PHOTOS = [
  {
    id: 'sample-coastal',
    filename: 'nordic_coastline_01.jpg',
    sourceUrl: '/src/assets/images/sample_photo_coastal_1798703973917.jpg',
  },
  {
    id: 'sample-architecture',
    filename: 'atrium_daylight_02.jpg',
    sourceUrl: '/src/assets/images/sample_photo_architecture_1798703973824.jpg',
  },
  {
    id: 'sample-ceramic',
    filename: 'stoneware_study_03.jpg',
    sourceUrl: '/src/assets/images/sample_photo_ceramic_1798703974167.jpg',
  },
  {
    id: 'sample-coffee',
    filename: 'morning_sketchbook_04.jpg',
    sourceUrl: '/src/assets/images/sample_photo_coffee_1798703973748.jpg',
  },
];

export const LEGACY_BUILT_IN_TEMPLATE_IDS = new Set([
  'tpl-northfield-wordmark',
  'tpl-studio-proof-seal',
  'tpl-attribution-bar',
]);

function canvasToDataUrlAndSize(canvas: HTMLCanvasElement): { dataUrl: string; byteSize: number } {
  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] ?? '';
  const byteSize = Math.floor((base64.length * 3) / 4);
  return { dataUrl, byteSize };
}

/**
 * Generates real full-width transparent PNG template overlays (gradients, frames,
 * and banners) using Canvas 2D so users can immediately test edge-to-edge template
 * composition before importing their own transparent PNG templates.
 */
export function buildDefaultTemplates(): TemplateItem[] {
  const now = '2026-12-01T10:00:00.000Z';

  // 1. Bottom Dark Gradient (1200x420)
  const bottomGrad = document.createElement('canvas');
  bottomGrad.width = 1200;
  bottomGrad.height = 420;
  const ctx1 = bottomGrad.getContext('2d')!;
  ctx1.clearRect(0, 0, 1200, 420);
  const g1 = ctx1.createLinearGradient(0, 0, 0, 420);
  g1.addColorStop(0, 'rgba(12, 16, 22, 0)');
  g1.addColorStop(0.45, 'rgba(12, 16, 22, 0.35)');
  g1.addColorStop(1, 'rgba(12, 16, 22, 0.88)');
  ctx1.fillStyle = g1;
  ctx1.fillRect(0, 0, 1200, 420);
  const res1 = canvasToDataUrlAndSize(bottomGrad);

  // 2. Dual Vignette Gradient (1200x900)
  const dualGrad = document.createElement('canvas');
  dualGrad.width = 1200;
  dualGrad.height = 900;
  const ctx2 = dualGrad.getContext('2d')!;
  ctx2.clearRect(0, 0, 1200, 900);
  const topScrim = ctx2.createLinearGradient(0, 0, 0, 260);
  topScrim.addColorStop(0, 'rgba(12, 16, 22, 0.65)');
  topScrim.addColorStop(1, 'rgba(12, 16, 22, 0)');
  ctx2.fillStyle = topScrim;
  ctx2.fillRect(0, 0, 1200, 260);
  const botScrim = ctx2.createLinearGradient(0, 620, 0, 900);
  botScrim.addColorStop(0, 'rgba(12, 16, 22, 0)');
  botScrim.addColorStop(1, 'rgba(12, 16, 22, 0.8)');
  ctx2.fillStyle = botScrim;
  ctx2.fillRect(0, 620, 1200, 280);
  const res2 = canvasToDataUrlAndSize(dualGrad);

  // 3. Archival Frame Border (1200x900)
  const frame = document.createElement('canvas');
  frame.width = 1200;
  frame.height = 900;
  const ctx3 = frame.getContext('2d')!;
  ctx3.clearRect(0, 0, 1200, 900);
  ctx3.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx3.lineWidth = 28;
  ctx3.strokeRect(14, 14, 1172, 872);
  ctx3.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx3.lineWidth = 2;
  ctx3.strokeRect(44, 44, 1112, 812);
  const res3 = canvasToDataUrlAndSize(frame);

  // 4. Lower Third Banner (1200x180)
  const banner = document.createElement('canvas');
  banner.width = 1200;
  banner.height = 180;
  const ctx4 = banner.getContext('2d')!;
  ctx4.clearRect(0, 0, 1200, 180);
  ctx4.fillStyle = 'rgba(17, 24, 39, 0.82)';
  ctx4.fillRect(0, 36, 1200, 144);
  ctx4.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx4.fillRect(0, 36, 1200, 2);
  ctx4.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx4.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx4.textBaseline = 'middle';
  ctx4.fillText('Template Banner Area', 48, 96);
  ctx4.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx4.font = '400 18px "JetBrains Mono", monospace';
  ctx4.fillText('Full-width transparent PNG overlay', 48, 136);
  const res4 = canvasToDataUrlAndSize(banner);

  return [
    {
      id: 'tpl-bottom-dark-gradient',
      name: 'Bottom Dark Gradient',
      category: 'Gradients',
      filename: 'bottom_dark_gradient.png',
      width: 1200,
      height: 420,
      fileSize: res1.byteSize,
      dataUrl: res1.dataUrl,
      createdAt: now,
      isBuiltIn: true,
    },
    {
      id: 'tpl-dual-vignette',
      name: 'Dual Vignette Gradient',
      category: 'Gradients',
      filename: 'dual_vignette_gradient.png',
      width: 1200,
      height: 900,
      fileSize: res2.byteSize,
      dataUrl: res2.dataUrl,
      createdAt: '2026-12-01T09:50:00.000Z',
      isBuiltIn: true,
    },
    {
      id: 'tpl-archival-frame',
      name: 'Archival Frame Border',
      category: 'Frames',
      filename: 'archival_frame_border.png',
      width: 1200,
      height: 900,
      fileSize: res3.byteSize,
      dataUrl: res3.dataUrl,
      createdAt: '2026-12-01T09:40:00.000Z',
      isBuiltIn: true,
    },
    {
      id: 'tpl-lower-banner',
      name: 'Lower Third Banner',
      category: 'Banners',
      filename: 'lower_third_banner.png',
      width: 1200,
      height: 180,
      fileSize: res4.byteSize,
      dataUrl: res4.dataUrl,
      createdAt: '2026-12-01T09:30:00.000Z',
      isBuiltIn: true,
    },
  ];
}

export async function loadSamplePhotographs(): Promise<BatchImageItem[]> {
  const results = await Promise.all(
    SAMPLE_PHOTOS.map(async (sample) => {
      const response = await fetch(sample.sourceUrl);
      if (!response.ok) {
        throw new Error(`Could not load sample image ${sample.filename}`);
      }
      const blob = await response.blob();
      const bitmap = await loadImageElement(sample.sourceUrl);
      return {
        id: sample.id,
        filename: sample.filename,
        mimeType: blob.type || 'image/jpeg',
        fileSize: blob.size,
        width: bitmap.naturalWidth,
        height: bitmap.naturalHeight,
        sourceUrl: sample.sourceUrl,
        isSample: true,
        status: 'pending' as const,
      };
    }),
  );
  return results;
}

export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image file.'));
    img.src = url;
  });
}
