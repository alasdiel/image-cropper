import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, ImagePlus, Sparkles } from 'lucide-react';
import type {
  CropRect,
  CropShape,
  LoadedImage,
  ResizeHandle,
  TransformState,
} from '../types';
import {
  clamp,
  drawNewCropRect,
  getWorkingDimensions,
  moveCropRect,
  resizeCropRect,
} from '../lib/cropMath';

interface CropCanvasProps {
  image: LoadedImage | null;
  crop: CropRect;
  transform: TransformState;
  lockedAspect: number | null;
  shape: CropShape;
  cornerRadiusPct: number;
  zoom: number;
  pan: { x: number; y: number };
  isDragOver: boolean;
  onCropChange: (next: CropRect) => void;
  onZoomChange: (nextZoom: number) => void;
  onPanChange: (nextPan: { x: number; y: number }) => void;
  onViewportSizeChange: (size: { width: number; height: number }) => void;
  onOpenImage: () => void;
  onLoadSample: () => void;
}

type DragSession =
  | {
      kind: 'pan';
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
    }
  | {
      kind: 'move';
      startClientX: number;
      startClientY: number;
      startCrop: CropRect;
    }
  | {
      kind: 'resize';
      handle: ResizeHandle;
      startClientX: number;
      startClientY: number;
      startCrop: CropRect;
    }
  | {
      kind: 'draw';
      anchorImgX: number;
      anchorImgY: number;
    };

const HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export function CropCanvas({
  image,
  crop,
  transform,
  lockedAspect,
  shape,
  cornerRadiusPct,
  zoom,
  pan,
  isDragOver,
  onCropChange,
  onZoomChange,
  onPanChange,
  onViewportSizeChange,
  onOpenImage,
  onLoadSample,
}: CropCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);

  // Observe stage viewport size for fit-to-screen calculation
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      onViewportSizeChange({ width: el.clientWidth, height: el.clientHeight });
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onViewportSizeChange]);

  // Spacebar pan mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const working = image
    ? getWorkingDimensions(image.naturalWidth, image.naturalHeight, transform)
    : null;

  // Render transformed image into the display canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image || !working) return;

    const displayW = Math.max(1, Math.round(working.width * zoom));
    const displayH = Math.max(1, Math.round(working.height * zoom));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Cap backing store size so extreme zoom does not blow GPU memory
    const maxBacking = 4096;
    const rawBackingW = Math.round(displayW * dpr);
    const rawBackingH = Math.round(displayH * dpr);
    const backingScale = Math.min(
      1,
      maxBacking / Math.max(1, rawBackingW),
      maxBacking / Math.max(1, rawBackingH)
    );

    canvas.width = Math.max(1, Math.round(rawBackingW * backingScale));
    canvas.height = Math.max(1, Math.round(rawBackingH * backingScale));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    ctx.scale(canvas.width / working.width, canvas.height / working.height);
    ctx.translate(working.width / 2, working.height / 2);
    ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
    ctx.rotate(working.totalRadians);
    ctx.drawImage(
      image.element,
      -image.naturalWidth / 2,
      -image.naturalHeight / 2,
      image.naturalWidth,
      image.naturalHeight
    );
    ctx.restore();
  }, [image, working, zoom, transform]);

  const clientToImageCoords = useCallback(
    (clientX: number, clientY: number) => {
      const surface = surfaceRef.current;
      if (!surface || !working) return { x: 0, y: 0 };
      const rect = surface.getBoundingClientRect();
      return {
        x: clamp((clientX - rect.left) / zoom, 0, working.width),
        y: clamp((clientY - rect.top) / zoom, 0, working.height),
      };
    },
    [working, zoom]
  );

  const handleStageWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!image) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      onZoomChange(clamp(zoom * factor, 0.05, 8));
    },
    [image, zoom, onZoomChange]
  );

  const beginPointerDrag = (
    e: React.PointerEvent<HTMLElement>,
    session: DragSession
  ) => {
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = session;
    setIsInteracting(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const session = dragRef.current;
    if (!session || !working) return;

    if (session.kind === 'pan') {
      onPanChange({
        x: session.startPanX + (e.clientX - session.startClientX),
        y: session.startPanY + (e.clientY - session.startClientY),
      });
      return;
    }

    if (session.kind === 'move') {
      const dx = (e.clientX - session.startClientX) / zoom;
      const dy = (e.clientY - session.startClientY) / zoom;
      onCropChange(moveCropRect(session.startCrop, dx, dy, working.width, working.height));
      return;
    }

    if (session.kind === 'resize') {
      const dx = (e.clientX - session.startClientX) / zoom;
      const dy = (e.clientY - session.startClientY) / zoom;
      onCropChange(
        resizeCropRect(
          session.startCrop,
          session.handle,
          dx,
          dy,
          working.width,
          working.height,
          lockedAspect
        )
      );
      return;
    }

    if (session.kind === 'draw') {
      const cur = clientToImageCoords(e.clientX, e.clientY);
      onCropChange(
        drawNewCropRect(
          session.anchorImgX,
          session.anchorImgY,
          cur.x,
          cur.y,
          working.width,
          working.height,
          lockedAspect
        )
      );
    }
  };

  const endPointerDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsInteracting(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!image) return;
    if (spacePressed || e.button === 1) {
      beginPointerDrag(e, {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      });
    }
  };

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!image || !working) return;
    if (spacePressed || e.button === 1) {
      beginPointerDrag(e, {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      });
      return;
    }
    if (e.button !== 0) return;
    const pt = clientToImageCoords(e.clientX, e.clientY);
    beginPointerDrag(e, {
      kind: 'draw',
      anchorImgX: pt.x,
      anchorImgY: pt.y,
    });
  };

  const handleCropBoxPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!image) return;
    if (spacePressed || e.button === 1) {
      beginPointerDrag(e, {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      });
      return;
    }
    if (e.button !== 0) return;
    beginPointerDrag(e, {
      kind: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: crop,
    });
  };

  const handleResizeHandlePointerDown = (
    handle: ResizeHandle,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    beginPointerDrag(e, {
      kind: 'resize',
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: crop,
    });
  };

  if (!image || !working) {
    return (
      <main
        ref={stageRef}
        className={`canvas-stage canvas-empty ${isDragOver ? 'drag-active' : ''}`}
      >
        <div className="empty-card">
          <div className="empty-icon">
            <ImagePlus size={36} />
          </div>
          <h1>Drop an image to start cropping</h1>
          <p>
            Supports PNG, JPEG, WebP, GIF, BMP, and SVG. Paste directly from your
            clipboard with <kbd>Ctrl+V</kbd>.
          </p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={onOpenImage}>
              <FolderOpen size={16} />
              <span>Open Image</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={onLoadSample}>
              <Sparkles size={16} />
              <span>Load Sample Image</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const displayW = working.width * zoom;
  const displayH = working.height * zoom;
  const boxX = crop.x * zoom;
  const boxY = crop.y * zoom;
  const boxW = crop.width * zoom;
  const boxH = crop.height * zoom;
  const rxPx =
    shape === 'ellipse'
      ? boxW / 2
      : (Math.min(boxW, boxH) * Math.min(50, cornerRadiusPct)) / 100;
  const ryPx = shape === 'ellipse' ? boxH / 2 : rxPx;

  return (
    <main
      ref={stageRef}
      className={`canvas-stage ${spacePressed ? 'pan-mode' : ''} ${
        isDragOver ? 'drag-active' : ''
      }`}
      onWheel={handleStageWheel}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointerDrag}
      onPointerCancel={endPointerDrag}
    >
      <div
        ref={surfaceRef}
        className="image-surface"
        style={{
          width: `${displayW}px`,
          height: `${displayH}px`,
          transform: `translate(${pan.x}px, ${pan.y}px)`,
        }}
        onPointerDown={handleSurfacePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointerDrag}
        onPointerCancel={endPointerDrag}
      >
        <canvas
          ref={canvasRef}
          className="source-canvas"
          style={{ width: `${displayW}px`, height: `${displayH}px` }}
        />

        {/* Scrim outside crop region */}
        <svg
          className="crop-scrim"
          width={displayW}
          height={displayH}
          viewBox={`0 0 ${displayW} ${displayH}`}
          aria-hidden="true"
        >
          <defs>
            <mask id="crop-cutout-mask">
              <rect x="0" y="0" width={displayW} height={displayH} fill="white" />
              {shape === 'ellipse' ? (
                <ellipse
                  cx={boxX + boxW / 2}
                  cy={boxY + boxH / 2}
                  rx={boxW / 2}
                  ry={boxH / 2}
                  fill="black"
                />
              ) : (
                <rect
                  x={boxX}
                  y={boxY}
                  width={boxW}
                  height={boxH}
                  rx={rxPx}
                  ry={ryPx}
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width={displayW}
            height={displayH}
            fill="rgba(2, 6, 23, 0.65)"
            mask="url(#crop-cutout-mask)"
          />
        </svg>

        {/* Interactive crop selection box */}
        <div
          className={`crop-box ${isInteracting ? 'interacting' : ''}`}
          style={{
            left: `${boxX}px`,
            top: `${boxY}px`,
            width: `${boxW}px`,
            height: `${boxH}px`,
            borderRadius: shape === 'ellipse' ? '50%' : `${rxPx}px`,
          }}
          onPointerDown={handleCropBoxPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerDrag}
          onPointerCancel={endPointerDrag}
        >
          {/* Rule-of-thirds gridlines */}
          <div className="crop-grid" aria-hidden="true">
            <span className="grid-v grid-v-1" />
            <span className="grid-v grid-v-2" />
            <span className="grid-h grid-h-1" />
            <span className="grid-h grid-h-2" />
          </div>

          {/* Floating output pixel dimensions badge */}
          <div className="crop-dimensions-pill" aria-live="polite">
            {Math.max(1, Math.round(crop.width))} × {Math.max(1, Math.round(crop.height))} px
          </div>

          {/* 8 resize handles */}
          {HANDLES.map((handle) => (
            <div
              key={handle}
              className={`crop-handle handle-${handle}`}
              data-handle={handle}
              onPointerDown={(e) => handleResizeHandlePointerDown(handle, e)}
              onPointerMove={handlePointerMove}
              onPointerUp={endPointerDrag}
              onPointerCancel={endPointerDrag}
            />
          ))}
        </div>
      </div>

      {isDragOver && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay-inner">Drop image to open</div>
        </div>
      )}

      <div className="stage-hint">
        Scroll to zoom · Hold <kbd>Space</kbd> + drag to pan · Arrow keys to nudge
      </div>
    </main>
  );
}
