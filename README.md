# Image Cropper

A fast, cross-platform GUI image cropper built with **Tauri v2** and **React + TypeScript**, engineered to run both as a **native desktop app** and as a **static web app on GitHub Pages**.

## Features

- **Interactive Crop Workspace**: Drag to move, resize with 8 precision handles, draw new crop regions from scratch, zoom with scroll wheel, and pan with `Space + Drag` or middle-click.
- **Aspect Ratio Presets & Custom Ratios**: `Free`, `1:1`, `4:3`, `3:2`, `16:9`, `9:16`, `4:5`, custom `W:H`, and 1-click ratio swap.
- **Crop Shapes**: Rectangular (with adjustable corner radius) or Ellipse / Circle cutout with transparent corners in PNG/WebP.
- **Transforms**: Rotate `-90°` / `+90°` (rotates your crop selection in sync), fine straighten (`-45°` to `+45°`), and flip horizontal / vertical.
- **Exact Pixel Inputs**: Two-way synced `X`, `Y`, `Width`, and `Height` numeric controls plus keyboard arrow nudging (`1px`, or `10px` with `Shift`).
- **Export & Clipboard**: Export full-resolution `PNG`, `JPEG`, or `WebP` (with quality slider), or copy directly to clipboard.
- **Dual-Platform Runtime**:
  - **Tauri Desktop**: Native OS Open/Save file dialogs and OS drag-and-drop file paths handled via Rust commands.
  - **Web Browser / GitHub Pages**: Standard file picker, HTML5 drag-and-drop, clipboard paste (`Ctrl+V`), instant file downloads, and a built-in sample image loader.

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) 20+ and [pnpm](https://pnpm.io/)
- [Rust & Cargo](https://rustup.rs/) + Tauri v2 system prerequisites (only required for desktop builds)

### Install Dependencies

```bash
pnpm install
```

### Run in Web Browser

```bash
pnpm dev
```

Build and preview the static web bundle (`dist/`):

```bash
pnpm build
pnpm preview
```

### Run as Tauri Desktop App

```bash
pnpm tauri dev
```

Build the native desktop binary/bundles:

```bash
pnpm tauri build
```

### Run Tests

```bash
# Frontend geometry & utility unit tests
pnpm test

# Rust backend command unit tests
cargo test --manifest-path src-tauri/Cargo.toml
```

## Deploying to GitHub Pages

This repository (`git@github.com:alasdiel/image-cropper.git`) includes [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) and uses relative Vite asset paths (`base: './'`) so it deploys cleanly to `https://alasdiel.github.io/image-cropper/` as well as custom domains.

1. Push this repository to GitHub with `main` as the default branch.
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Push to `main` (or trigger the workflow manually from the **Actions** tab) to build and publish `dist/` to GitHub Pages.
