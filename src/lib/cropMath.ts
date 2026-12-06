import type { CropRect, ResizeHandle, TransformState } from '../types';

export interface WorkingDimensions {
  width: number;
  height: number;
  totalRadians: number;
}

export function getWorkingDimensions(
  srcW: number,
  srcH: number,
  transform: TransformState
): WorkingDimensions {
  const totalDegrees = transform.rotationQuarterTurns * 90 + transform.fineAngleDeg;
  const totalRadians = (totalDegrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(totalRadians));
  const sin = Math.abs(Math.sin(totalRadians));

  return {
    width: Math.max(1, Math.round(srcW * cos + srcH * sin)),
    height: Math.max(1, Math.round(srcW * sin + srcH * cos)),
    totalRadians,
  };
}

export function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

export function clampCropRect(
  rect: CropRect,
  boundsW: number,
  boundsH: number,
  minSize = 16
): CropRect {
  const safeW = Math.max(1, boundsW);
  const safeH = Math.max(1, boundsH);
  const effMinW = Math.min(minSize, safeW);
  const effMinH = Math.min(minSize, safeH);

  const width = clamp(rect.width, effMinW, safeW);
  const height = clamp(rect.height, effMinH, safeH);
  const x = clamp(rect.x, 0, safeW - width);
  const y = clamp(rect.y, 0, safeH - height);

  return { x, y, width, height };
}

export function fitAspectCropRect(
  boundsW: number,
  boundsH: number,
  aspect: number,
  currentCenter?: { x: number; y: number }
): CropRect {
  const safeW = Math.max(1, boundsW);
  const safeH = Math.max(1, boundsH);
  const safeAspect = aspect > 0 ? aspect : safeW / safeH;

  let width: number;
  let height: number;
  if (safeW / safeH > safeAspect) {
    height = safeH;
    width = height * safeAspect;
  } else {
    width = safeW;
    height = width / safeAspect;
  }

  const cx = currentCenter ? currentCenter.x : safeW / 2;
  const cy = currentCenter ? currentCenter.y : safeH / 2;

  return clampCropRect(
    {
      x: cx - width / 2,
      y: cy - height / 2,
      width,
      height,
    },
    safeW,
    safeH,
    1
  );
}

export function moveCropRect(
  rect: CropRect,
  dx: number,
  dy: number,
  boundsW: number,
  boundsH: number
): CropRect {
  const x = clamp(rect.x + dx, 0, Math.max(0, boundsW - rect.width));
  const y = clamp(rect.y + dy, 0, Math.max(0, boundsH - rect.height));
  return { ...rect, x, y };
}

export function resizeCropRect(
  startRect: CropRect,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  boundsW: number,
  boundsH: number,
  aspect: number | null,
  minSize = 16
): CropRect {
  const safeW = Math.max(1, boundsW);
  const safeH = Math.max(1, boundsH);
  const effMin = Math.min(minSize, safeW, safeH);

  const startLeft = startRect.x;
  const startTop = startRect.y;
  const startRight = startRect.x + startRect.width;
  const startBottom = startRect.y + startRect.height;

  // Freeform resize
  if (!aspect || aspect <= 0) {
    let left = startLeft;
    let top = startTop;
    let right = startRight;
    let bottom = startBottom;

    if (handle.includes('w')) {
      left = clamp(startLeft + dx, 0, startRight - effMin);
    }
    if (handle.includes('e')) {
      right = clamp(startRight + dx, startLeft + effMin, safeW);
    }
    if (handle.includes('n')) {
      top = clamp(startTop + dy, 0, startBottom - effMin);
    }
    if (handle.includes('s')) {
      bottom = clamp(startBottom + dy, startTop + effMin, safeH);
    }

    return {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    };
  }

  // Aspect-locked resize
  const isCorner = handle.length === 2;
  if (isCorner) {
    const anchorX = handle.includes('w') ? startRight : startLeft;
    const anchorY = handle.includes('n') ? startBottom : startTop;

    const maxW = handle.includes('w') ? anchorX : safeW - anchorX;
    const maxH = handle.includes('n') ? anchorY : safeH - anchorY;

    const targetW = handle.includes('w')
      ? startRect.width - dx
      : startRect.width + dx;
    const targetH = handle.includes('n')
      ? startRect.height - dy
      : startRect.height + dy;

    // Choose driver axis by whichever has the larger relative delta from start
    const relW = Math.abs(targetW - startRect.width) / Math.max(1, startRect.width);
    const relH = Math.abs(targetH - startRect.height) / Math.max(1, startRect.height);

    let width: number;
    let height: number;
    if (relW >= relH) {
      width = Math.max(1, targetW);
      height = width / aspect;
    } else {
      height = Math.max(1, targetH);
      width = height * aspect;
    }

    // Clamp to max available space from anchor while preserving aspect
    const maxScale = Math.min(1, maxW / width, maxH / height);
    width *= maxScale;
    height *= maxScale;

    // Enforce minimum size while respecting maxW/maxH
    const minW = aspect >= 1 ? effMin * aspect : effMin;
    const minH = minW / aspect;
    if (width < minW || height < minH) {
      const clampedMinScale = Math.min(1, maxW / minW, maxH / minH);
      width = minW * clampedMinScale;
      height = minH * clampedMinScale;
    }

    const x = handle.includes('w') ? anchorX - width : anchorX;
    const y = handle.includes('n') ? anchorY - height : anchorY;

    return { x, y, width, height };
  }

  // Edge handles with aspect lock: opposite edge stays fixed, perpendicular center stays fixed
  const centerX = startLeft + startRect.width / 2;
  const centerY = startTop + startRect.height / 2;

  if (handle === 'e' || handle === 'w') {
    const anchorX = handle === 'w' ? startRight : startLeft;
    const maxWFromAnchor = handle === 'w' ? anchorX : safeW - anchorX;
    const maxHFromCenter = 2 * Math.min(centerY, safeH - centerY);
    const maxW = Math.min(maxWFromAnchor, maxHFromCenter * aspect);

    const minW = Math.min(maxW, aspect >= 1 ? effMin * aspect : effMin);
    const rawW = handle === 'w' ? startRect.width - dx : startRect.width + dx;
    const width = clamp(rawW, minW, maxW);
    const height = width / aspect;

    return {
      x: handle === 'w' ? anchorX - width : anchorX,
      y: centerY - height / 2,
      width,
      height,
    };
  }

  // handle === 'n' || handle === 's'
  const anchorY = handle === 'n' ? startBottom : startTop;
  const maxHFromAnchor = handle === 'n' ? anchorY : safeH - anchorY;
  const maxWFromCenter = 2 * Math.min(centerX, safeW - centerX);
  const maxH = Math.min(maxHFromAnchor, maxWFromCenter / aspect);

  const minH = Math.min(maxH, aspect >= 1 ? effMin : effMin / aspect);
  const rawH = handle === 'n' ? startRect.height - dy : startRect.height + dy;
  const height = clamp(rawH, minH, maxH);
  const width = height * aspect;

  return {
    x: centerX - width / 2,
    y: handle === 'n' ? anchorY - height : anchorY,
    width,
    height,
  };
}

export function drawNewCropRect(
  anchorX: number,
  anchorY: number,
  currentX: number,
  currentY: number,
  boundsW: number,
  boundsH: number,
  aspect: number | null,
  minSize = 16
): CropRect {
  const safeW = Math.max(1, boundsW);
  const safeH = Math.max(1, boundsH);
  const ax = clamp(anchorX, 0, safeW);
  const ay = clamp(anchorY, 0, safeH);
  const cx = clamp(currentX, 0, safeW);
  const cy = clamp(currentY, 0, safeH);

  const dirX = cx >= ax ? 1 : -1;
  const dirY = cy >= ay ? 1 : -1;
  const maxW = dirX > 0 ? safeW - ax : ax;
  const maxH = dirY > 0 ? safeH - ay : ay;

  let width = Math.abs(cx - ax);
  let height = Math.abs(cy - ay);

  if (aspect && aspect > 0) {
    if (width / aspect >= height) {
      height = width / aspect;
    } else {
      width = height * aspect;
    }
    const scale = Math.min(1, maxW / Math.max(1e-6, width), maxH / Math.max(1e-6, height));
    width *= scale;
    height *= scale;
  }

  const effMin = Math.min(minSize, safeW, safeH);
  if (width < effMin && height < effMin) {
    if (aspect && aspect > 0) {
      width = aspect >= 1 ? effMin * aspect : effMin;
      height = width / aspect;
    } else {
      width = effMin;
      height = effMin;
    }
  }

  const x = dirX > 0 ? ax : ax - width;
  const y = dirY > 0 ? ay : ay - height;

  return clampCropRect({ x, y, width, height }, safeW, safeH, 1);
}

export function rotateCropRect90(
  rect: CropRect,
  oldBoundsW: number,
  oldBoundsH: number,
  direction: 'cw' | 'ccw'
): CropRect {
  if (direction === 'cw') {
    return clampCropRect(
      {
        x: oldBoundsH - (rect.y + rect.height),
        y: rect.x,
        width: rect.height,
        height: rect.width,
      },
      oldBoundsH,
      oldBoundsW,
      1
    );
  }

  return clampCropRect(
    {
      x: rect.y,
      y: oldBoundsW - (rect.x + rect.width),
      width: rect.height,
      height: rect.width,
    },
    oldBoundsH,
    oldBoundsW,
    1
  );
}
