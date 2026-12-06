import { describe, expect, it } from 'vitest';
import {
  clampCropRect,
  drawNewCropRect,
  fitAspectCropRect,
  getWorkingDimensions,
  moveCropRect,
  resizeCropRect,
  rotateCropRect90,
} from './cropMath';
import {
  base64ToUint8Array,
  buildCroppedFilename,
  uint8ArrayToBase64,
} from './filename';
import type { CropRect, TransformState } from '../types';

const baseTransform: TransformState = {
  rotationQuarterTurns: 0,
  fineAngleDeg: 0,
  flipH: false,
  flipV: false,
};

describe('getWorkingDimensions', () => {
  it('returns original dimensions at 0 and 180 degrees', () => {
    expect(getWorkingDimensions(800, 600, baseTransform)).toMatchObject({
      width: 800,
      height: 600,
    });
    expect(
      getWorkingDimensions(800, 600, { ...baseTransform, rotationQuarterTurns: 2 })
    ).toMatchObject({
      width: 800,
      height: 600,
    });
  });

  it('swaps width and height at 90 and 270 degrees', () => {
    expect(
      getWorkingDimensions(800, 600, { ...baseTransform, rotationQuarterTurns: 1 })
    ).toMatchObject({
      width: 600,
      height: 800,
    });
    expect(
      getWorkingDimensions(800, 600, { ...baseTransform, rotationQuarterTurns: 3 })
    ).toMatchObject({
      width: 600,
      height: 800,
    });
  });

  it('expands bounding box cleanly at 45 degrees', () => {
    const dims = getWorkingDimensions(100, 100, {
      ...baseTransform,
      fineAngleDeg: 45,
    });
    expect(dims.width).toBe(141);
    expect(dims.height).toBe(141);
  });
});

describe('clampCropRect and moveCropRect', () => {
  it('clamps oversized and out-of-bounds rectangles', () => {
    const clamped = clampCropRect({ x: -50, y: 950, width: 1200, height: 400 }, 1000, 800);
    expect(clamped).toEqual({ x: 0, y: 400, width: 1000, height: 400 });
  });

  it('moves crop rectangle while keeping it inside image bounds', () => {
    const start: CropRect = { x: 100, y: 100, width: 200, height: 150 };
    expect(moveCropRect(start, -300, 50, 1000, 800)).toEqual({
      x: 0,
      y: 150,
      width: 200,
      height: 150,
    });
    expect(moveCropRect(start, 2000, 2000, 1000, 800)).toEqual({
      x: 800,
      y: 650,
      width: 200,
      height: 150,
    });
  });
});

describe('resizeCropRect', () => {
  const start: CropRect = { x: 200, y: 150, width: 400, height: 300 };

  it('resizes freeform across corner and edge handles within bounds', () => {
    const se = resizeCropRect(start, 'se', 50, -25, 1000, 800, null);
    expect(se).toEqual({ x: 200, y: 150, width: 450, height: 275 });

    const nw = resizeCropRect(start, 'nw', -500, -500, 1000, 800, null);
    expect(nw).toEqual({ x: 0, y: 0, width: 600, height: 450 });

    const e = resizeCropRect(start, 'e', -395, 0, 1000, 800, null, 16);
    expect(e).toEqual({ x: 200, y: 150, width: 16, height: 300 });
  });

  it('preserves 16:9 aspect ratio on corner and edge handles and never exceeds bounds', () => {
    const aspect = 16 / 9;
    const lockedStart = fitAspectCropRect(1000, 800, aspect);

    const se = resizeCropRect(lockedStart, 'se', -200, -100, 1000, 800, aspect);
    expect(se.width / se.height).toBeCloseTo(aspect, 4);
    expect(se.x).toBeGreaterThanOrEqual(0);
    expect(se.y).toBeGreaterThanOrEqual(0);
    expect(se.x + se.width).toBeLessThanOrEqual(1000.001);
    expect(se.y + se.height).toBeLessThanOrEqual(800.001);

    const nwOvershoot = resizeCropRect(
      { x: 100, y: 100, width: 320, height: 180 },
      'nw',
      -500,
      -500,
      1000,
      800,
      aspect
    );
    expect(nwOvershoot.width / nwOvershoot.height).toBeCloseTo(aspect, 4);
    expect(nwOvershoot.x).toBeGreaterThanOrEqual(0);
    expect(nwOvershoot.y).toBeGreaterThanOrEqual(0);

    const eastEdge = resizeCropRect(
      { x: 200, y: 200, width: 320, height: 180 },
      'e',
      160,
      0,
      1000,
      800,
      aspect
    );
    expect(eastEdge.width / eastEdge.height).toBeCloseTo(aspect, 4);
    expect(eastEdge.x).toBe(200);
  });

  it('preserves 1:1 aspect ratio when drawing a new selection in any quadrant', () => {
    const drawn = drawNewCropRect(400, 400, 200, 150, 1000, 800, 1);
    expect(drawn.width).toBeCloseTo(drawn.height, 4);
    expect(drawn.x).toBeGreaterThanOrEqual(0);
    expect(drawn.y).toBeGreaterThanOrEqual(0);
  });
});

describe('rotateCropRect90', () => {
  it('rotates clockwise and counter-clockwise symmetrically', () => {
    const orig: CropRect = { x: 120, y: 80, width: 300, height: 200 };
    const cw = rotateCropRect90(orig, 1000, 600, 'cw');
    expect(cw).toEqual({ x: 320, y: 120, width: 200, height: 300 });

    const back = rotateCropRect90(cw, 600, 1000, 'ccw');
    expect(back).toEqual(orig);
  });
});

describe('filename and base64 utilities', () => {
  it('builds clean cropped filenames with matching extensions', () => {
    expect(buildCroppedFilename('vacation.jpg', 'image/png')).toBe('vacation-cropped.png');
    expect(buildCroppedFilename('hero-cropped.png', 'image/webp')).toBe('hero-cropped.webp');
    expect(buildCroppedFilename('my photo (1).jpeg', 'image/jpeg')).toBe(
      'my_photo__1_-cropped.jpg'
    );
  });

  it('round-trips multi-kilobyte binary buffers through base64', () => {
    const input = new Uint8Array(100_000);
    for (let i = 0; i < input.length; i += 1) {
      input[i] = (i * 31) & 0xff;
    }
    const encoded = uint8ArrayToBase64(input);
    const decoded = base64ToUint8Array(encoded);
    expect(decoded.length).toBe(input.length);
    expect(decoded[0]).toBe(input[0]);
    expect(decoded[54321]).toBe(input[54321]);
    expect(decoded[input.length - 1]).toBe(input[input.length - 1]);
  });
});
