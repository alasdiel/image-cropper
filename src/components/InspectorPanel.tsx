import { useEffect, useRef } from 'react';
import {
  Circle,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  Square,
  X,
} from 'lucide-react';
import {
  ASPECT_PRESETS,
  type CropRect,
  type ExportFormat,
  type ExportOptions,
  type LoadedImage,
  type TransformState,
} from '../types';
import { renderCroppedCanvas } from '../lib/cropEngine';

interface InspectorPanelProps {
  image: LoadedImage | null;
  crop: CropRect;
  workingWidth: number;
  workingHeight: number;
  transform: TransformState;
  aspectPresetId: string;
  customRatio: { w: number; h: number };
  exportOptions: ExportOptions;
  onCloseImage: () => void;
  onSelectAspectPreset: (presetId: string) => void;
  onCustomRatioChange: (next: { w: number; h: number }) => void;
  onCropNumericChange: (field: keyof CropRect, value: number) => void;
  onRotate90: (direction: 'cw' | 'ccw') => void;
  onFineAngleChange: (angle: number) => void;
  onToggleFlip: (axis: 'h' | 'v') => void;
  onExportOptionsChange: (patch: Partial<ExportOptions>) => void;
}

export function InspectorPanel({
  image,
  crop,
  workingWidth,
  workingHeight,
  transform,
  aspectPresetId,
  customRatio,
  exportOptions,
  onCloseImage,
  onSelectAspectPreset,
  onCustomRatioChange,
  onCropNumericChange,
  onRotate90,
  onFineAngleChange,
  onToggleFlip,
  onExportOptionsChange,
}: InspectorPanelProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const target = previewCanvasRef.current;
    if (!target || !image) return;

    const rendered = renderCroppedCanvas(image.element, crop, transform, exportOptions, 240);
    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(rendered, 0, 0);
  }, [image, crop, transform, exportOptions]);

  const outW = Math.max(1, Math.round(crop.width));
  const outH = Math.max(1, Math.round(crop.height));

  return (
    <aside className="inspector">
      {/* Source Info */}
      <section className="panel-section">
        <div className="section-header-row">
          <h2 className="section-title">Image</h2>
          {image && (
            <button
              type="button"
              className="btn-link"
              onClick={onCloseImage}
              title="Remove image"
            >
              <X size={13} />
              <span>Remove</span>
            </button>
          )}
        </div>
        {image ? (
          <div className="meta-box">
            <div className="meta-name" title={image.path ?? image.name}>
              {image.name}
            </div>
            <div className="meta-dims">
              Original: {image.naturalWidth} × {image.naturalHeight} px
            </div>
          </div>
        ) : (
          <p className="muted-text">No image loaded yet.</p>
        )}
      </section>

      {/* Aspect Ratio */}
      <section className="panel-section">
        <h2 className="section-title">Aspect Ratio</h2>

        <select
          className="select-input"
          aria-label="Aspect Ratio"
          disabled={!image}
          value={aspectPresetId}
          onChange={(e) => onSelectAspectPreset(e.target.value)}
        >
          {ASPECT_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>

        {aspectPresetId === 'custom' && (
          <div className="custom-ratio-row">
            <label className="field-inline">
              <span>W</span>
              <input
                type="number"
                min={1}
                max={999}
                value={customRatio.w}
                onChange={(e) =>
                  onCustomRatioChange({
                    ...customRatio,
                    w: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </label>
            <span className="ratio-colon">:</span>
            <label className="field-inline">
              <span>H</span>
              <input
                type="number"
                min={1}
                max={999}
                value={customRatio.h}
                onChange={(e) =>
                  onCustomRatioChange({
                    ...customRatio,
                    h: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </label>
          </div>
        )}
      </section>

      {/* Shape & Corner Radius */}
      <section className="panel-section">
        <h2 className="section-title">Shape</h2>
        <div className="segmented-control">
          <button
            type="button"
            className={`seg-btn ${exportOptions.shape === 'rect' ? 'active' : ''}`}
            disabled={!image}
            onClick={() => onExportOptionsChange({ shape: 'rect' })}
          >
            <Square size={14} />
            <span>Rectangle</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${exportOptions.shape === 'ellipse' ? 'active' : ''}`}
            disabled={!image}
            onClick={() => onExportOptionsChange({ shape: 'ellipse' })}
          >
            <Circle size={14} />
            <span>Ellipse</span>
          </button>
        </div>

        {exportOptions.shape === 'rect' && (() => {
          const maxRadiusPx = Math.max(1, Math.floor(Math.min(outW, outH) / 2));
          const clampedRadiusPx = Math.min(exportOptions.cornerRadiusPx, maxRadiusPx);
          return (
            <div className="slider-field">
              <div className="slider-label-row">
                <span>Corner Radius</span>
                <label className="inline-px-input">
                  <input
                    type="number"
                    min={0}
                    max={maxRadiusPx}
                    step={1}
                    disabled={!image}
                    value={exportOptions.cornerRadiusPx}
                    onChange={(e) =>
                      onExportOptionsChange({
                        cornerRadiusPx: Math.max(
                          0,
                          Math.min(maxRadiusPx, Math.round(Number(e.target.value) || 0))
                        ),
                      })
                    }
                  />
                  <span className="unit-suffix">px</span>
                </label>
              </div>
              <input
                type="range"
                aria-label="Corner Radius"
                min={0}
                max={maxRadiusPx}
                step={1}
                disabled={!image}
                value={clampedRadiusPx}
                onChange={(e) =>
                  onExportOptionsChange({ cornerRadiusPx: Number(e.target.value) })
                }
              />
            </div>
          );
        })()}
      </section>

      {/* Crop Geometry */}
      <section className="panel-section">
        <h2 className="section-title">Crop Pixels</h2>
        <div className="coord-grid">
          <label className="coord-field">
            <span>X</span>
            <input
              type="number"
              min={0}
              max={Math.max(0, workingWidth - 1)}
              disabled={!image}
              value={Math.round(crop.x)}
              onChange={(e) => onCropNumericChange('x', Number(e.target.value) || 0)}
            />
          </label>
          <label className="coord-field">
            <span>Y</span>
            <input
              type="number"
              min={0}
              max={Math.max(0, workingHeight - 1)}
              disabled={!image}
              value={Math.round(crop.y)}
              onChange={(e) => onCropNumericChange('y', Number(e.target.value) || 0)}
            />
          </label>
          <label className="coord-field">
            <span>W</span>
            <input
              type="number"
              min={1}
              max={Math.max(1, workingWidth)}
              disabled={!image}
              value={outW}
              onChange={(e) => onCropNumericChange('width', Number(e.target.value) || 1)}
            />
          </label>
          <label className="coord-field">
            <span>H</span>
            <input
              type="number"
              min={1}
              max={Math.max(1, workingHeight)}
              disabled={!image}
              value={outH}
              onChange={(e) => onCropNumericChange('height', Number(e.target.value) || 1)}
            />
          </label>
        </div>
      </section>

      {/* Transform */}
      <section className="panel-section">
        <h2 className="section-title">Transform</h2>
        <div className="transform-buttons">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!image}
            onClick={() => onRotate90('ccw')}
            title="Rotate 90° counter-clockwise"
          >
            <RotateCcw size={14} />
            <span>-90°</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!image}
            onClick={() => onRotate90('cw')}
            title="Rotate 90° clockwise"
          >
            <RotateCw size={14} />
            <span>+90°</span>
          </button>
          <button
            type="button"
            className={`btn btn-secondary btn-sm ${transform.flipH ? 'btn-toggled' : ''}`}
            disabled={!image}
            onClick={() => onToggleFlip('h')}
            title="Flip horizontally"
          >
            <FlipHorizontal2 size={14} />
          </button>
          <button
            type="button"
            className={`btn btn-secondary btn-sm ${transform.flipV ? 'btn-toggled' : ''}`}
            disabled={!image}
            onClick={() => onToggleFlip('v')}
            title="Flip vertically"
          >
            <FlipVertical2 size={14} />
          </button>
        </div>

        <label className="slider-field">
          <div className="slider-label-row">
            <span>Straighten</span>
            <button
              type="button"
              className="btn-link"
              disabled={!image || transform.fineAngleDeg === 0}
              onClick={() => onFineAngleChange(0)}
              title="Reset straighten angle to 0°"
            >
              {transform.fineAngleDeg > 0 ? `+${transform.fineAngleDeg}°` : `${transform.fineAngleDeg}°`}
            </button>
          </div>
          <input
            type="range"
            min={-45}
            max={45}
            step={0.5}
            disabled={!image}
            value={transform.fineAngleDeg}
            onChange={(e) => onFineAngleChange(Number(e.target.value))}
          />
        </label>
      </section>

      {/* Export Settings & Live Preview */}
      <section className="panel-section">
        <h2 className="section-title">Export</h2>

        <div className="segmented-control">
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

        {exportOptions.format !== 'image/png' && (
          <label className="slider-field">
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

        {image && (
          <div className="preview-card">
            <div className="preview-stage">
              <canvas ref={previewCanvasRef} className="preview-canvas" />
            </div>
            <div className="preview-caption">
              Output: <strong>{outW} × {outH} px</strong>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}
