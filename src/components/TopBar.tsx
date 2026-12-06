import {
  ClipboardCopy,
  Download,
  FolderOpen,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface TopBarProps {
  isDesktop: boolean;
  hasImage: boolean;
  zoom: number;
  isExporting: boolean;
  onOpenImage: () => void;
  onCloseImage: () => void;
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
  onCloseImage,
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
      <div className="topbar-side topbar-left">
        <div className="topbar-group topbar-brand">
          <button
            type="button"
            className="brand-home-btn"
            onClick={onCloseImage}
            title="Return to home (clear current image)"
          >
            <img
              src="./golden-retriever.png"
              alt=""
              className="brand-logo"
            />
            <span className="brand-title">Image Cropper</span>
          </button>
          <span
            className="runtime-badge"
            title={isDesktop ? 'Running in Tauri Desktop' : 'Running in Web Browser'}
          >
            {isDesktop ? 'Desktop' : 'Web'}
          </span>
        </div>

        <div className="topbar-divider" aria-hidden="true" />

        <div className="topbar-group">
          <button
            type="button"
            className="btn btn-honey"
            onClick={onOpenImage}
            title="Open image (Ctrl/Cmd + O)"
          >
            <FolderOpen size={15} />
            <span>Open</span>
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

          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCloseImage}
            disabled={!hasImage}
            title="Remove current image"
          >
            <X size={15} />
            <span>Remove</span>
          </button>
        </div>
      </div>

      <div className="topbar-side topbar-right">
        <div className="topbar-group zoom-controls" aria-label="Zoom controls">
          <button
            type="button"
            className="btn btn-icon"
            onClick={onZoomOut}
            disabled={!hasImage}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut size={15} />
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
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onZoomFit}
            disabled={!hasImage}
            title="Fit image to viewport"
            aria-label="Fit image to viewport"
          >
            <Maximize2 size={14} />
          </button>
        </div>

        <div className="topbar-divider" aria-hidden="true" />

        <div className="topbar-group">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCopyImage}
            disabled={!hasImage || isExporting}
            title="Copy cropped PNG to clipboard"
          >
            <ClipboardCopy size={15} />
            <span>Copy</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onSaveImage}
            disabled={!hasImage || isExporting}
            title={
              isDesktop
                ? 'Save cropped image (Ctrl/Cmd + S)'
                : 'Download cropped image (Ctrl/Cmd + S)'
            }
          >
            <Download size={15} />
            <span>{isExporting ? 'Exporting…' : isDesktop ? 'Save' : 'Download'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
