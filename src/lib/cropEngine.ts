import type { CropRect, ExportOptions, TransformState } from '../types';
import { getWorkingDimensions } from './cropMath';

/**
 * Renders the cropped, transformed region directly onto an offscreen canvas
 * sized to the output dimensions (or scaled down to maxPreviewDim for live previews),
 * avoiding allocating a giant intermediate transformed canvas.
 */
export function renderCroppedCanvas(
  image: HTMLImageElement,
  crop: CropRect,
  transform: TransformState,
  options: ExportOptions,
  maxPreviewDim?: number
): HTMLCanvasElement {
  const srcW = image.naturalWidth;
  const srcH = image.naturalHeight;
  const { width: workW, height: workH, totalRadians } = getWorkingDimensions(
    srcW,
    srcH,
    transform
  );

  const rawOutW = Math.max(1, Math.round(crop.width));
  const rawOutH = Math.max(1, Math.round(crop.height));

  let scale = 1;
  if (maxPreviewDim && (rawOutW > maxPreviewDim || rawOutH > maxPreviewDim)) {
    scale = maxPreviewDim / Math.max(rawOutW, rawOutH);
  }

  const outW = Math.max(1, Math.round(rawOutW * scale));
  const outH = Math.max(1, Math.round(rawOutH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // JPEG has no alpha channel; fill clean white background first
  if (options.format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.save();

  // Apply shape clipping mask
  if (options.shape === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(outW / 2, outH / 2, outW / 2, outH / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else if (options.cornerRadiusPct > 0) {
    const radius = (Math.min(outW, outH) * Math.min(50, options.cornerRadiusPct)) / 100;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(0, 0, outW, outH, radius);
    } else {
      ctx.moveTo(radius, 0);
      ctx.lineTo(outW - radius, 0);
      ctx.quadraticCurveTo(outW, 0, outW, radius);
      ctx.lineTo(outW, outH - radius);
      ctx.quadraticCurveTo(outW, outH, outW - radius, outH);
      ctx.lineTo(radius, outH);
      ctx.quadraticCurveTo(0, outH, 0, outH - radius);
      ctx.lineTo(0, radius);
      ctx.quadraticCurveTo(0, 0, radius, 0);
    }
    ctx.closePath();
    ctx.clip();
  }

  ctx.scale(scale, scale);
  ctx.translate(workW / 2 - crop.x, workH / 2 - crop.y);
  ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
  ctx.rotate(totalRadians);
  ctx.drawImage(image, -srcW / 2, -srcH / 2, srcW, srcH);

  ctx.restore();
  return canvas;
}

export function exportCroppedBlob(
  image: HTMLImageElement,
  crop: CropRect,
  transform: TransformState,
  options: ExportOptions
): Promise<Blob> {
  const canvas = renderCroppedCanvas(image, crop, transform, options);
  const quality = options.format === 'image/png' ? undefined : options.quality;

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode cropped image'));
          return;
        }
        resolve(blob);
      },
      options.format,
      quality
    );
  });
}

/**
 * Generates a vibrant, high-resolution sample landscape image on canvas so users
 * visiting the web app or desktop app can test cropping immediately with 1 click.
 */
export function createSampleImageDataUrl(): string {
  const width = 1600;
  const height = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.7);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.45, '#1e3a8a');
  sky.addColorStop(0.78, '#c2410c');
  sky.addColorStop(1, '#fbbf24');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Glowing sun
  const sunX = width * 0.64;
  const sunY = height * 0.42;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 30, sunX, sunY, 260);
  sunGlow.addColorStop(0, '#fef08a');
  sunGlow.addColorStop(0.35, 'rgba(251, 191, 36, 0.75)');
  sunGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 72, 0, Math.PI * 2);
  ctx.fill();

  // Distant mountain ridge
  ctx.fillStyle = '#312e81';
  ctx.beginPath();
  ctx.moveTo(0, height * 0.66);
  ctx.lineTo(240, height * 0.47);
  ctx.lineTo(480, height * 0.58);
  ctx.lineTo(790, height * 0.4);
  ctx.lineTo(1060, height * 0.54);
  ctx.lineTo(1320, height * 0.36);
  ctx.lineTo(width, height * 0.52);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Mid mountain ridge
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.moveTo(0, height * 0.74);
  ctx.lineTo(310, height * 0.56);
  ctx.lineTo(620, height * 0.69);
  ctx.lineTo(940, height * 0.52);
  ctx.lineTo(1280, height * 0.66);
  ctx.lineTo(width, height * 0.57);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Reflective lake
  const water = ctx.createLinearGradient(0, height * 0.72, 0, height);
  water.addColorStop(0, '#0f172a');
  water.addColorStop(0.5, '#172554');
  water.addColorStop(1, '#020617');
  ctx.fillStyle = water;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);

  // Sun reflections on water
  for (let i = 0; i < 16; i += 1) {
    const y = height * 0.74 + i * 16;
    const barW = Math.max(24, 210 - i * 11);
    ctx.fillStyle = `rgba(253, 224, 71, ${0.42 - i * 0.02})`;
    ctx.fillRect(sunX - barW / 2 + Math.sin(i * 1.4) * 14, y, barW, 5);
  }

  // Subtle geometric calibration accents
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  // Crisp stars in upper sky
  ctx.fillStyle = 'rgba(248, 250, 252, 0.8)';
  const stars = [
    [140, 110, 2.5],
    [290, 82, 2],
    [420, 155, 3],
    [590, 95, 2],
    [820, 125, 2.5],
    [1140, 90, 3],
    [1380, 145, 2.5],
    [1490, 88, 2],
    [980, 74, 2],
    [210, 220, 1.8],
  ];
  for (const [sx, sy, sr] of stars) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas.toDataURL('image/png');
}
