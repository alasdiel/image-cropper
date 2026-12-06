export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

export type CropShape = 'rect' | 'ellipse';

export interface TransformState {
  /** Number of 90-degree clockwise quarter turns (0, 1, 2, 3) */
  rotationQuarterTurns: 0 | 1 | 2 | 3;
  /** Fine straighten angle in degrees (-45 to +45) */
  fineAngleDeg: number;
  flipH: boolean;
  flipV: boolean;
}

export type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ExportOptions {
  format: ExportFormat;
  /** Quality between 0.1 and 1.0 (used for JPEG and WebP) */
  quality: number;
  shape: CropShape;
  /** Corner radius percentage (0 to 50) when shape is 'rect' */
  cornerRadiusPct: number;
}

export interface AspectPreset {
  id: string;
  label: string;
  ratio: number | null;
}

export interface LoadedImage {
  name: string;
  path?: string;
  srcUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  element: HTMLImageElement;
}

export const DEFAULT_TRANSFORM: TransformState = {
  rotationQuarterTurns: 0,
  fineAngleDeg: 0,
  flipH: false,
  flipV: false,
};

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  format: 'image/png',
  quality: 0.92,
  shape: 'rect',
  cornerRadiusPct: 0,
};

export const ASPECT_PRESETS: AspectPreset[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
];
