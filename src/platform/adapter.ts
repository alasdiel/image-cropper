import { isTauri } from '@tauri-apps/api/core';
import type { ExportFormat } from '../types';
import {
  base64ToUint8Array,
  formatToExtension,
  uint8ArrayToBase64,
} from '../lib/filename';

interface RustImageFilePayload {
  name: string;
  path: string;
  mime: string;
  base64: string;
}

export interface OpenedImageResult {
  name: string;
  path?: string;
  blobUrl: string;
}

export interface SaveImageResult {
  saved: boolean;
  location?: string;
}

export function isDesktopApp(): boolean {
  try {
    return isTauri();
  } catch {
    return false;
  }
}

function payloadToOpenedImage(payload: RustImageFilePayload): OpenedImageResult {
  const bytes = base64ToUint8Array(payload.base64);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: payload.mime });
  return {
    name: payload.name,
    path: payload.path,
    blobUrl: URL.createObjectURL(blob),
  };
}

export async function loadFromNativePath(path: string): Promise<OpenedImageResult> {
  const { invoke } = await import('@tauri-apps/api/core');
  const payload = await invoke<RustImageFilePayload>('read_image_from_path', { path });
  return payloadToOpenedImage(payload);
}

export async function openImageDialog(): Promise<OpenedImageResult | null> {
  if (isDesktopApp()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const selected = await open({
      multiple: false,
      directory: false,
      title: 'Open Image',
      filters: [
        {
          name: 'Images',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif', 'ico', 'tiff'],
        },
      ],
    });
    if (!selected || typeof selected !== 'string') {
      return null;
    }
    return loadFromNativePath(selected);
  }

  // Standard Web Browser file picker
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';

    let settled = false;
    const finish = (result: OpenedImageResult | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(result);
    };

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      finish({
        name: file.name,
        blobUrl: URL.createObjectURL(file),
      });
    });

    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

function getParentDirectory(filePath?: string): string | undefined {
  if (!filePath) return undefined;
  const lastSlash = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  if (lastSlash <= 0) return undefined;
  return filePath.slice(0, lastSlash);
}

export async function saveImageOutput(
  blob: Blob,
  suggestedName: string,
  format: ExportFormat,
  sourcePath?: string
): Promise<SaveImageResult> {
  if (isDesktopApp()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { invoke } = await import('@tauri-apps/api/core');
    const ext = formatToExtension(format);
    const parentDir = getParentDirectory(sourcePath);
    const defaultPath = parentDir ? `${parentDir}/${suggestedName}` : suggestedName;

    const targetPath = await save({
      title: 'Save Cropped Image',
      defaultPath,
      filters: [
        {
          name: `${ext.toUpperCase()} Image`,
          extensions: [ext],
        },
      ],
    });

    if (!targetPath) {
      return { saved: false };
    }

    const buffer = await blob.arrayBuffer();
    const base64Data = uint8ArrayToBase64(new Uint8Array(buffer));
    await invoke('write_image_to_path', {
      path: targetPath,
      base64Data,
    });

    return { saved: true, location: targetPath };
  }

  // Standard Web Browser download
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = suggestedName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { saved: true, location: suggestedName };
}

export async function subscribeNativeFileDrop(handlers: {
  onHover: (hovering: boolean) => void;
  onDropPath: (path: string) => void;
}): Promise<() => void> {
  if (!isDesktopApp()) {
    return () => {};
  }

  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  const unlisten = await getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload;
    if (payload.type === 'enter' || payload.type === 'over') {
      handlers.onHover(true);
    } else if (payload.type === 'leave') {
      handlers.onHover(false);
    } else if (payload.type === 'drop') {
      handlers.onHover(false);
      const firstPath = payload.paths[0];
      if (firstPath) {
        handlers.onDropPath(firstPath);
      }
    }
  });

  return unlisten;
}
