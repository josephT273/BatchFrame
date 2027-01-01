export type ViewId = 'home' | 'templates' | 'composer' | 'settings';

export type PositionPreset =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type ScalingMode = 'auto-fit' | 'percentage' | 'exact';

export type FilenameConflictMode = 'rename' | 'overwrite' | 'skip';

export type PreviewMode = 'composite' | 'original' | 'compare';

export type ImageStatus = 'loading' | 'pending' | 'processing' | 'done' | 'failed' | 'skipped';

export interface ImageImportProgress {
  total: number;
  completed: number;
}

export interface CompositionConfig {
  position: PositionPreset;
  scalingMode: ScalingMode;
  scalePercent: number;
  exactWidth: number;
  exactHeight: number;
  maintainAspectRatio: boolean;
  offsetX: number;
  offsetY: number;
  marginX: number;
  marginY: number;
}

export interface TemplateItem {
  id: string;
  name: string;
  category: string;
  filename: string;
  width: number;
  height: number;
  fileSize: number;
  dataUrl: string;
  createdAt: string;
  isBuiltIn?: boolean;
}

export interface BatchImageItem {
  id: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  sourceUrl: string;
  status: ImageStatus;
  error?: string;
  outputFilename?: string;
  outputSize?: number;
  outputBlob?: Blob;
  outputUrl?: string;
}

export interface PlacementRect {
  x: number;
  y: number;
  width: number;
  height: number;
  photoWidth: number;
  photoHeight: number;
}

export interface BatchProgress {
  total: number;
  completed: number;
  succeeded: number;
  failed: number;
  skipped: number;
  currentFilename: string;
  cancelled: boolean;
}

export interface BatchResultItem {
  imageId: string;
  sourceFilename: string;
  outputFilename: string;
  status: 'done' | 'failed' | 'skipped';
  width: number;
  height: number;
  outputSize?: number;
  error?: string;
  outputBlob?: Blob;
  outputUrl?: string;
}

export interface BatchSummary {
  outputDirectory: string;
  conflictMode?: FilenameConflictMode;
  total: number;
  succeeded: number;
  failed: number;
  skipped: number;
  cancelled: boolean;
  durationMs: number;
  results: BatchResultItem[];
}

export interface AppSettings {
  defaultExportDir: string;
  templateStorageDir: string;
  defaultScalingMode: ScalingMode;
  defaultScalePercent: number;
  defaultPosition: PositionPreset;
  defaultMarginX: number;
  defaultMarginY: number;
  filenamePrefix: string;
  filenameSuffix: string;
  conflictMode: FilenameConflictMode;
  concurrency: number;
}

export type OperatingSystem = 'windows' | 'linux' | 'macos' | 'android';

function detectOperatingSystem(): OperatingSystem {
  if (typeof navigator === 'undefined') return 'linux';

  const userAgent = navigator.userAgent.toLowerCase();
  if (userAgent.includes('android')) return 'android';

  const platform = navigator.platform.toLowerCase();
  if (platform.startsWith('win')) return 'windows';
  if (platform.startsWith('mac')) return 'macos';
  return 'linux';
}

export function getDefaultSettings(os = detectOperatingSystem()): AppSettings {
  const paths: Record<OperatingSystem, Pick<AppSettings, 'defaultExportDir' | 'templateStorageDir'>> = {
    windows: {
      defaultExportDir: '~\\Pictures\\Plateform Exports',
      templateStorageDir: '~\\AppData\\Roaming\\Plateform\\templates',
    },
    linux: {
      defaultExportDir: '~/Pictures/Plateform Exports',
      templateStorageDir: '~/.config/Plateform/templates',
    },
    macos: {
      defaultExportDir: '~/Pictures/Plateform Exports',
      templateStorageDir: '~/Library/Application Support/Plateform/templates',
    },
    android: {
      defaultExportDir: 'Documents/Plateform Exports',
      templateStorageDir: 'AppData/Plateform/templates',
    },
  };

  return {
    ...paths[os],
    defaultScalingMode: 'percentage',
    defaultScalePercent: 100,
    defaultPosition: 'bottom-center',
    defaultMarginX: 0,
    defaultMarginY: 0,
    filenamePrefix: '',
    filenameSuffix: '_composed',
    conflictMode: 'rename',
    concurrency: 4,
  };
}

export const POSITION_PRESETS: { value: PositionPreset; label: string; short: string }[] = [
  { value: 'top-left', label: 'Top Left', short: 'TL' },
  { value: 'top-center', label: 'Top Center', short: 'TC' },
  { value: 'top-right', label: 'Top Right', short: 'TR' },
  { value: 'center-left', label: 'Center Left', short: 'CL' },
  { value: 'center', label: 'Center', short: 'C' },
  { value: 'center-right', label: 'Center Right', short: 'CR' },
  { value: 'bottom-left', label: 'Bottom Left', short: 'BL' },
  { value: 'bottom-center', label: 'Bottom Center', short: 'BC' },
  { value: 'bottom-right', label: 'Bottom Right', short: 'BR' },
];

export const DEFAULT_SETTINGS: AppSettings = getDefaultSettings();

export const DEFAULT_COMPOSITION_CONFIG: CompositionConfig = {
  position: DEFAULT_SETTINGS.defaultPosition,
  scalingMode: DEFAULT_SETTINGS.defaultScalingMode,
  scalePercent: DEFAULT_SETTINGS.defaultScalePercent,
  exactWidth: 1200,
  exactHeight: 400,
  maintainAspectRatio: true,
  offsetX: 0,
  offsetY: 0,
  marginX: DEFAULT_SETTINGS.defaultMarginX,
  marginY: DEFAULT_SETTINGS.defaultMarginY,
};
