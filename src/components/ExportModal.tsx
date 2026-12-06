import { useEffect, useRef } from 'react';
import { ClipboardCopy, Download, X } from 'lucide-react';
import type {
  CropRect,
  ExportFormat,
  ExportOptions,
  LoadedImage,
  TransformState,
} from '../types';
import { renderCroppedCanvas } from '../lib/cropEngine';
import { buildCroppedFilename } from '../lib/filename';

interface ExportModalProps {
  image: LoadedImage;
  crop: CropRect;
  transform: TransformState;
  exportOptions: ExportOptions;
  isDesktop: boolean;
  isExporting: boolean;
  onExportOptionsChange: (patch: Partial<ExportOptions>) => void;
  onCopyImage: () => void;
  onSaveImage: () => void;
  onClose: () => void;
}

export function ExportModal({
  image,
  crop,
  transform,
  exportOptions,
  isDesktop,
  isExporting,
  onExportOptionsChange,
  onCopyImage,
  onSaveImage,
  onClose,
}: ExportModalProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const target = previewCanvasRef.current;
    if (!target) return;

    const rendered = renderCroppedCanvas(
      image.element,
      crop,
      transform,
      exportOptions,
      780
    );
    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(rendered, 0, 0);
  }, [image, crop, transform, exportOptions]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const outW = Math.max(1, Math.round(crop.width));
  const outH = Math.max(1, Math.round(crop.height));
  const filename = buildCroppedFilename(image.name, exportOptions.format);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="export-modal-title" className="modal-title">
              Export Preview
            </h2>
            <p className="modal-subtitle">
              {filename} · {outW} × {outH} px
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close export modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-preview-stage">
          <canvas ref={previewCanvasRef} className="modal-preview-canvas" />
        </div>

        <div className="modal-controls">
          <div className="modal-control-group">
            <span className="card-title">Format</span>
            <div className="segmented-control segmented-3">
              {(
                [
                  ['image/png', 'PNG'],
                  ['image/jpeg', 'JPEG'],
                  ['image/webp', 'WebP'],
                ] as [ExportFormat, string][]
              ).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  className={`seg-btn ${exportOptions.format === fmt ? 'active' : ''}`}
                  onClick={() => onExportOptionsChange({ format: fmt })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {exportOptions.format !== 'image/png' && (
            <label className="slider-field modal-quality">
              <div className="slider-label-row">
                <span>Quality</span>
                <span>{Math.round(exportOptions.quality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.01}
                value={exportOptions.quality}
                onChange={(e) =>
                  onExportOptionsChange({ quality: Number(e.target.value) })
                }
              />
            </label>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCopyImage}
            disabled={isExporting}
          >
            <ClipboardCopy size={15} />
            <span>Copy PNG</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onSaveImage}
            disabled={isExporting}
          >
            <Download size={15} />
            <span>{isExporting ? 'Exporting…' : isDesktop ? 'Save File' : 'Download'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
