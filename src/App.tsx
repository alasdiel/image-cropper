import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASPECT_PRESETS,
  DEFAULT_EXPORT_OPTIONS,
  DEFAULT_TRANSFORM,
  type CropRect,
  type ExportOptions,
  type LoadedImage,
  type TransformState,
} from './types';
import {
  clamp,
  clampCropRect,
  fitAspectCropRect,
  getWorkingDimensions,
  moveCropRect,
  rotateCropRect90,
} from './lib/cropMath';
import { exportCroppedBlob } from './lib/cropEngine';
import { buildCroppedFilename } from './lib/filename';
import {
  isDesktopApp,
  loadFromNativePath,
  openImageDialog,
  saveImageOutput,
  subscribeNativeFileDrop,
} from './platform/adapter';
import { TopBar } from './components/TopBar';
import { CropCanvas } from './components/CropCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { ExportModal } from './components/ExportModal';

interface ToastState {
  id: number;
  message: string;
  kind: 'info' | 'success' | 'error';
}

function loadHtmlImage(srcUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file'));
    img.src = srcUrl;
  });
}

export function App() {
  const isDesktop = useMemo(() => isDesktopApp(), []);

  const [image, setImage] = useState<LoadedImage | null>(null);
  const [transform, setTransform] = useState<TransformState>(DEFAULT_TRANSFORM);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 100, height: 100 });
  const [aspectPresetId, setAspectPresetId] = useState<string>('free');
  const [customRatio, setCustomRatio] = useState<{ w: number; h: number }>({ w: 16, h: 10 });
  const [exportOptions, setExportOptions] = useState<ExportOptions>(DEFAULT_EXPORT_OPTIONS);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });

  const [isDragOver, setIsDragOver] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const previousBlobUrlRef = useRef<string | null>(null);

  const showToast = useCallback((message: string, kind: ToastState['kind'] = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, kind });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  const workingDims = useMemo(() => {
    if (!image) return { width: 1, height: 1, totalRadians: 0 };
    return getWorkingDimensions(image.naturalWidth, image.naturalHeight, transform);
  }, [image, transform]);

  const lockedAspect = useMemo<number | null>(() => {
    if (aspectPresetId === 'free') return null;
    if (aspectPresetId === 'custom') {
      return customRatio.w / Math.max(1, customRatio.h);
    }
    const found = ASPECT_PRESETS.find((p) => p.id === aspectPresetId);
    return found?.ratio ?? null;
  }, [aspectPresetId, customRatio]);

  const computeFitZoom = useCallback(
    (w: number, h: number) => {
      const availW = Math.max(120, viewportSize.width - 72);
      const availH = Math.max(120, viewportSize.height - 88);
      return clamp(Math.min(availW / w, availH / h, 1), 0.05, 4);
    },
    [viewportSize]
  );

  const loadNewImage = useCallback(
    async (srcUrl: string, name: string, path?: string) => {
      try {
        const element = await loadHtmlImage(srcUrl);
        if (
          previousBlobUrlRef.current &&
          previousBlobUrlRef.current.startsWith('blob:') &&
          previousBlobUrlRef.current !== srcUrl
        ) {
          URL.revokeObjectURL(previousBlobUrlRef.current);
        }
        previousBlobUrlRef.current = srcUrl;

        setImage({
          name,
          path,
          srcUrl,
          naturalWidth: element.naturalWidth,
          naturalHeight: element.naturalHeight,
          element,
        });
        setTransform(DEFAULT_TRANSFORM);
        setAspectPresetId('free');
        setCrop({
          x: 0,
          y: 0,
          width: element.naturalWidth,
          height: element.naturalHeight,
        });
        setPan({ x: 0, y: 0 });
        setZoom(computeFitZoom(element.naturalWidth, element.naturalHeight));
      } catch (err) {
        if (srcUrl.startsWith('blob:')) {
          URL.revokeObjectURL(srcUrl);
        }
        showToast(
          err instanceof Error ? err.message : 'Failed to load image',
          'error'
        );
      }
    },
    [computeFitZoom, showToast]
  );

  // Revoke active blob URL on unmount
  useEffect(() => {
    return () => {
      if (previousBlobUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(previousBlobUrlRef.current);
      }
    };
  }, []);

  const handleOpenImage = useCallback(async () => {
    try {
      const result = await openImageDialog();
      if (!result) return;
      await loadNewImage(result.blobUrl, result.name, result.path);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open file', 'error');
    }
  }, [loadNewImage, showToast]);

  const handleReset = useCallback(() => {
    if (!image) return;
    setTransform(DEFAULT_TRANSFORM);
    setAspectPresetId('free');
    setCrop({
      x: 0,
      y: 0,
      width: image.naturalWidth,
      height: image.naturalHeight,
    });
    setExportOptions(DEFAULT_EXPORT_OPTIONS);
    setPan({ x: 0, y: 0 });
    setZoom(computeFitZoom(image.naturalWidth, image.naturalHeight));
    showToast('Reset crop and transforms', 'info');
  }, [image, computeFitZoom, showToast]);

  const handleCloseImage = useCallback(() => {
    if (!image) return;
    if (previousBlobUrlRef.current?.startsWith('blob:')) {
      URL.revokeObjectURL(previousBlobUrlRef.current);
      previousBlobUrlRef.current = null;
    }
    setImage(null);
    setTransform(DEFAULT_TRANSFORM);
    setAspectPresetId('free');
    setCrop({ x: 0, y: 0, width: 100, height: 100 });
    setExportOptions(DEFAULT_EXPORT_OPTIONS);
    setPan({ x: 0, y: 0 });
    setZoom(1);
    setIsExportModalOpen(false);
  }, [image]);

  const handleZoomFit = useCallback(() => {
    if (!image) return;
    setZoom(computeFitZoom(workingDims.width, workingDims.height));
    setPan({ x: 0, y: 0 });
  }, [image, workingDims, computeFitZoom]);

  const handleSelectAspectPreset = useCallback(
    (presetId: string) => {
      setAspectPresetId(presetId);
      if (!image || presetId === 'free') return;

      const ratio =
        presetId === 'custom'
          ? customRatio.w / Math.max(1, customRatio.h)
          : ASPECT_PRESETS.find((p) => p.id === presetId)?.ratio ?? null;

      if (ratio) {
        const center = {
          x: crop.x + crop.width / 2,
          y: crop.y + crop.height / 2,
        };
        setCrop(fitAspectCropRect(workingDims.width, workingDims.height, ratio, center));
      }
    },
    [image, customRatio, crop, workingDims]
  );

  const handleCustomRatioChange = useCallback(
    (next: { w: number; h: number }) => {
      setCustomRatio(next);
      if (!image || aspectPresetId !== 'custom') return;
      const ratio = next.w / Math.max(1, next.h);
      const center = {
        x: crop.x + crop.width / 2,
        y: crop.y + crop.height / 2,
      };
      setCrop(fitAspectCropRect(workingDims.width, workingDims.height, ratio, center));
    },
    [image, aspectPresetId, crop, workingDims]
  );

  const handleCropNumericChange = useCallback(
    (field: keyof CropRect, value: number) => {
      if (!image) return;
      const next: CropRect = { ...crop, [field]: value };
      if (lockedAspect && (field === 'width' || field === 'height')) {
        if (field === 'width') {
          next.height = next.width / lockedAspect;
        } else {
          next.width = next.height * lockedAspect;
        }
      }
      setCrop(clampCropRect(next, workingDims.width, workingDims.height, 1));
    },
    [image, crop, lockedAspect, workingDims]
  );

  const handleRotate90 = useCallback(
    (direction: 'cw' | 'ccw') => {
      if (!image) return;
      const delta = direction === 'cw' ? 1 : 3;
      const nextTurns = ((transform.rotationQuarterTurns + delta) % 4) as 0 | 1 | 2 | 3;
      const nextTransform: TransformState = {
        ...transform,
        rotationQuarterTurns: nextTurns,
      };
      const rotatedCrop = rotateCropRect90(
        crop,
        workingDims.width,
        workingDims.height,
        direction
      );
      setTransform(nextTransform);
      setCrop(rotatedCrop);
    },
    [image, transform, crop, workingDims]
  );

  const handleFineAngleChange = useCallback(
    (fineAngleDeg: number) => {
      if (!image) return;
      const nextTransform: TransformState = { ...transform, fineAngleDeg };
      const nextDims = getWorkingDimensions(
        image.naturalWidth,
        image.naturalHeight,
        nextTransform
      );
      const dx = (nextDims.width - workingDims.width) / 2;
      const dy = (nextDims.height - workingDims.height) / 2;
      setTransform(nextTransform);
      setCrop((prev) =>
        clampCropRect(
          { x: prev.x + dx, y: prev.y + dy, width: prev.width, height: prev.height },
          nextDims.width,
          nextDims.height,
          16
        )
      );
    },
    [image, transform, workingDims]
  );

  const handleToggleFlip = useCallback(
    (axis: 'h' | 'v') => {
      if (!image) return;
      setTransform((prev) => ({
        ...prev,
        flipH: axis === 'h' ? !prev.flipH : prev.flipH,
        flipV: axis === 'v' ? !prev.flipV : prev.flipV,
      }));
      setCrop((prev) => ({
        ...prev,
        x: axis === 'h' ? workingDims.width - (prev.x + prev.width) : prev.x,
        y: axis === 'v' ? workingDims.height - (prev.y + prev.height) : prev.y,
      }));
    },
    [image, workingDims]
  );

  const handleSaveImage = useCallback(async () => {
    if (!image || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await exportCroppedBlob(image.element, crop, transform, exportOptions);
      const suggestedName = buildCroppedFilename(image.name, exportOptions.format);
      const res = await saveImageOutput(
        blob,
        suggestedName,
        exportOptions.format,
        image.path
      );
      if (res.saved) {
        showToast(
          isDesktop
            ? `Saved to ${res.location}`
            : `Downloaded ${res.location}`,
          'success'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [image, isExporting, crop, transform, exportOptions, isDesktop, showToast]);

  const handleCopyImage = useCallback(async () => {
    if (!image || isExporting) return;
    setIsExporting(true);
    try {
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image copy is not supported in this browser');
      }
      const pngBlob = await exportCroppedBlob(image.element, crop, transform, {
        ...exportOptions,
        format: 'image/png',
      });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      showToast('Copied cropped PNG to clipboard', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to copy to clipboard',
        'error'
      );
    } finally {
      setIsExporting(false);
    }
  }, [image, isExporting, crop, transform, exportOptions, showToast]);

  // Tauri native drag-and-drop listener
  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    subscribeNativeFileDrop({
      onHover: (hovering) => {
        if (active) setIsDragOver(hovering);
      },
      onDropPath: async (path) => {
        try {
          const opened = await loadFromNativePath(path);
          if (active) {
            await loadNewImage(opened.blobUrl, opened.name, opened.path);
          }
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Unsupported file dropped',
            'error'
          );
        }
      },
    }).then((fn) => {
      if (active) {
        unlisten = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [loadNewImage, showToast]);

  // Web HTML5 drag-and-drop + clipboard paste listeners
  useEffect(() => {
    let dragCounter = 0;

    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounter += 1;
      setIsDragOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) setIsDragOver(false);
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDragOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast('Please drop an image file', 'error');
        return;
      }
      const blobUrl = URL.createObjectURL(file);
      void loadNewImage(blobUrl, file.name);
    };

    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            const ext = file.type.split('/')[1] || 'png';
            const blobUrl = URL.createObjectURL(file);
            void loadNewImage(blobUrl, file.name || `pasted-image.${ext}`);
            showToast('Pasted image from clipboard', 'info');
            break;
          }
        }
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [loadNewImage, showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenImage();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveImage();
        return;
      }

      if (inInput || !image) return;

      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleReset();
        return;
      }

      const step = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCrop((c) => moveCropRect(c, -step, 0, workingDims.width, workingDims.height));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCrop((c) => moveCropRect(c, step, 0, workingDims.width, workingDims.height));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCrop((c) => moveCropRect(c, 0, -step, workingDims.width, workingDims.height));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCrop((c) => moveCropRect(c, 0, step, workingDims.width, workingDims.height));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [image, workingDims, handleOpenImage, handleSaveImage, handleReset]);

  return (
    <div className="app-shell">
      <TopBar
        isDesktop={isDesktop}
        hasImage={Boolean(image)}
        zoom={zoom}
        isExporting={isExporting}
        onOpenImage={() => void handleOpenImage()}
        onCloseImage={handleCloseImage}
        onReset={handleReset}
        onZoomIn={() => setZoom((z) => clamp(z * 1.25, 0.05, 8))}
        onZoomOut={() => setZoom((z) => clamp(z / 1.25, 0.05, 8))}
        onZoomFit={handleZoomFit}
        onZoom100={() => {
          setZoom(1);
          setPan({ x: 0, y: 0 });
        }}
        onCopyImage={() => void handleCopyImage()}
        onSaveImage={() => void handleSaveImage()}
      />

      <div className="workspace-body">
        <CropCanvas
          image={image}
          crop={crop}
          transform={transform}
          lockedAspect={lockedAspect}
          shape={exportOptions.shape}
          cornerRadiusPx={exportOptions.cornerRadiusPx}
          zoom={zoom}
          pan={pan}
          isDragOver={isDragOver}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onPanChange={setPan}
          onViewportSizeChange={setViewportSize}
          onOpenImage={() => void handleOpenImage()}
        />

        <InspectorPanel
          image={image}
          crop={crop}
          workingWidth={workingDims.width}
          workingHeight={workingDims.height}
          transform={transform}
          aspectPresetId={aspectPresetId}
          customRatio={customRatio}
          exportOptions={exportOptions}
          onCloseImage={handleCloseImage}
          onSelectAspectPreset={handleSelectAspectPreset}
          onCustomRatioChange={handleCustomRatioChange}
          onCropNumericChange={handleCropNumericChange}
          onRotate90={handleRotate90}
          onFineAngleChange={handleFineAngleChange}
          onToggleFlip={handleToggleFlip}
          onExportOptionsChange={(patch) =>
            setExportOptions((prev) => ({ ...prev, ...patch }))
          }
          onOpenExportModal={() => setIsExportModalOpen(true)}
        />
      </div>

      {isExportModalOpen && image && (
        <ExportModal
          image={image}
          crop={crop}
          transform={transform}
          exportOptions={exportOptions}
          isDesktop={isDesktop}
          isExporting={isExporting}
          onExportOptionsChange={(patch) =>
            setExportOptions((prev) => ({ ...prev, ...patch }))
          }
          onCopyImage={() => void handleCopyImage()}
          onSaveImage={() => void handleSaveImage()}
          onClose={() => setIsExportModalOpen(false)}
        />
      )}

      {toast && (
        <div key={toast.id} className={`toast toast-${toast.kind}`} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}
