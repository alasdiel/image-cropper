import {
  ClipboardCopy,
  Crop,
  Download,
  FolderOpen,
  Maximize2,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface TopBarProps {
  isDesktop: boolean;
  hasImage: boolean;
  zoom: number;
  isExporting: boolean;
  onOpenImage: () => void;
  onLoadSample: () => void;
  onReset: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onZoom100: () => void;
  onCopyImage: () => void;
  onSaveImage: () => void;
}

export function TopBar({
  isDesktop,
  hasImage,
  zoom,
  isExporting,
  onOpenImage,
  onLoadSample,
  onReset,
  onZoomIn,
  onZoomOut,
  onZoomFit,
  onZoom100,
  onCopyImage,
  onSaveImage,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-group topbar-brand">
        <span className="brand-icon" aria-hidden="true">
          <Crop size={18} />
        </span>
        <span className="brand-title">Image Cropper</span>
        <span className="runtime-badge" title={isDesktop ? 'Running in Tauri Desktop' : 'Running in Web Browser'}>
          {isDesktop ? 'Desktop' : 'Web'}
        </span>
      </div>

      <div className="topbar-group">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onOpenImage}
          title="Open image (Ctrl/Cmd + O)"
        >
          <FolderOpen size={16} />
          <span>Open</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onLoadSample}
          title="Load a built-in sample image"
        >
          <Sparkles size={15} />
          <span>Sample</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onReset}
          disabled={!hasImage}
          title="Reset crop and transforms (R)"
        >
          <RotateCcw size={15} />
          <span>Reset</span>
        </button>
      </div>

      <div className="topbar-group zoom-controls" aria-label="Zoom controls">
        <button
          type="button"
          className="btn btn-icon"
          onClick={onZoomOut}
          disabled={!hasImage}
          title="Zoom out"
          aria-label="Zoom out"
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          className="btn btn-ghost zoom-readout"
          onClick={onZoom100}
          disabled={!hasImage}
          title="Reset zoom to 100%"
        >
          {hasImage ? `${Math.round(zoom * 100)}%` : '—'}
        </button>
        <button
          type="button"
          className="btn btn-icon"
          onClick={onZoomIn}
          disabled={!hasImage}
          title="Zoom in"
          aria-label="Zoom in"
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          className="btn btn-icon"
          onClick={onZoomFit}
          disabled={!hasImage}
          title="Fit image to viewport"
          aria-label="Fit image to viewport"
        >
          <Maximize2 size={15} />
        </button>
      </div>

      <div className="topbar-group">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onCopyImage}
          disabled={!hasImage || isExporting}
          title="Copy cropped PNG to clipboard"
        >
          <ClipboardCopy size={16} />
          <span>Copy</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onSaveImage}
          disabled={!hasImage || isExporting}
          title={isDesktop ? 'Save cropped image (Ctrl/Cmd + S)' : 'Download cropped image (Ctrl/Cmd + S)'}
        >
          <Download size={16} />
          <span>{isExporting ? 'Exporting…' : isDesktop ? 'Save' : 'Download'}</span>
        </button>
      </div>
    </header>
  );
}
