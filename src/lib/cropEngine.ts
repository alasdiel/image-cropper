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
  } else if (options.cornerRadiusPx > 0) {
    const radius = Math.min(options.cornerRadiusPx * scale, Math.min(outW, outH) / 2);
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
