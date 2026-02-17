# Image Diff Checker

A Chrome extension for visually comparing two images side by side. Supports pixel-level diff, slider, and overlay comparison modes. Built for design reviews, UI regression checks, and quick visual QA.

## Features

### Comparison Modes

- **Pixel Diff** - Compares images pixel by pixel, highlighting differences in red. Displays the diff percentage and provides a sensitivity threshold slider (0-255).
- **Slider** - Splits the canvas with a draggable vertical divider. The left side shows "Before" and the right side shows "After" for direct visual comparison.
- **Overlay** - Stacks both images with an adjustable opacity slider (0-100%). Supports "Normal" and "Difference" blend modes via Canvas composite operations.

### Image Input

- Drag & drop files onto Before/After zones
- Click to open file picker
- Clipboard paste (Ctrl+V)
- Tab capture - screenshot the currently visible browser tab

### Tools

- **Zoom** - Mouse wheel to zoom in/out (0.1x - 10x), with pivot-point zoom
- **Pan** - Click and drag to move the canvas (disabled in Slider mode to avoid conflicts)
- **X/Y Offset** - Fine-tune the After image position by pixel increments for alignment correction
- **Download** - Save individual Before/After images or the comparison result as PNG
- **Persistence** - Both images are saved to `chrome.storage.local` and restored on next open

### Display Modes

- **Popup** - Compact view from the toolbar icon (800x600)
- **Full Page** - Expanded view in a dedicated tab with no size constraints. Switch via the expand button in the popup header.

## Installation

1. Clone or download this folder
2. Open `chrome://extensions/` in Chrome
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `image-diff-checker` directory

## Usage

1. Click the extension icon in the toolbar (opens popup)
2. Optionally click the expand button (top-right) for full-page view
3. Load images into "Before" and "After" slots via drag & drop, file picker, paste, or tab capture
4. Select a comparison mode (Pixel Diff / Slider / Overlay)
5. Adjust controls (threshold, opacity, offset) as needed
6. Download results via the download button

## File Structure

```
image-diff-checker/
├── manifest.json      # Chrome Extension Manifest V3
├── background.js      # Service worker (tab capture, full-page routing)
├── popup.html         # Popup UI entry point
├── app.html           # Full-page UI entry point
├── app.js             # Core logic (ImageDiffChecker class)
├── app.css            # Shared styles (dark theme)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Architecture

### Overview

The extension follows a simple single-class architecture. Both `popup.html` and `app.html` share the same `app.js` and `app.css`, differing only in a CSS class (`body.popup`) that constrains dimensions for the popup view.

```
┌─────────────────────────────────────────────────┐
│  Chrome Extension Runtime                       │
│                                                 │
│  ┌─────────────┐    messages    ┌────────────┐  │
│  │ popup.html  │◄──────────────►│            │  │
│  │ (compact)   │                │ background │  │
│  └──────┬──────┘                │    .js     │  │
│         │ shared                │            │  │
│  ┌──────┴──────┐                │  - capture │  │
│  │  app.html   │◄──────────────►│  - routing │  │
│  │ (full page) │    messages    └────────────┘  │
│  └──────┬──────┘                                │
│         │                                       │
│  ┌──────┴──────┐  ┌───────────┐                 │
│  │   app.js    │  │  app.css  │                 │
│  │ ImageDiff-  │  │ dark theme│                 │
│  │  Checker    │  │ + popup   │                 │
│  │  (class)    │  │  overrides│                 │
│  └─────────────┘  └───────────┘                 │
└─────────────────────────────────────────────────┘
```

### `background.js` - Service Worker

Handles two message types via `chrome.runtime.onMessage`:

| Message | Source | Action |
|---|---|---|
| `captureTab` | popup or app page | Calls `chrome.tabs.captureVisibleTab()` to screenshot the active tab. From popup, captures the current window. From app page, captures the last tracked non-extension tab. |
| `openFullPage` | popup | Opens `app.html` in a new browser tab via `chrome.tabs.create()`. |

Tracks the last active non-extension tab ID via `chrome.tabs.onActivated` so that tab capture works correctly from the full-page view (which is itself a `chrome-extension://` URL).

### `app.js` - ImageDiffChecker Class

Single class that manages all state and rendering. Instantiated on `DOMContentLoaded`.

#### Lifecycle

```
constructor()
  ├── cacheElements()    # querySelector all DOM references
  ├── bindEvents()       # Attach all event listeners
  └── restoreImages()    # Load saved images from chrome.storage.local
```

#### State

| Property | Type | Description |
|---|---|---|
| `images` | `{before: Image, after: Image}` | Loaded image elements |
| `mode` | `string` | Active comparison mode (`diff`, `slider`, `overlay`) |
| `threshold` | `number` | Pixel diff sensitivity (0-255) |
| `opacity` | `number` | Overlay opacity (0-100) |
| `blendMode` | `string` | Overlay blend mode (`normal`, `difference`) |
| `zoom` | `number` | Current zoom level |
| `panX`, `panY` | `number` | Pan offset in pixels |
| `sliderPos` | `number` | Slider divider position (0-1) |
| `offsetX`, `offsetY` | `number` | After image alignment offset |

#### Rendering Pipeline

Each mode has a dedicated render method called via `render()`:

- **`renderPixelDiff()`** - Draws both images to an offscreen canvas, extracts `ImageData` via `getImageData()`, iterates all pixels comparing RGB channel averages against the threshold. Outputs red-highlighted diff pixels and dimmed matching pixels via `putImageData()`.

- **`renderSlider()`** - Uses `ctx.clip()` to draw the Before image on the left side and After image on the right side of a split point. A white divider line is drawn at the boundary. A separate DOM element (`#sliderLine`) overlays the canvas for the draggable handle.

- **`renderOverlay()`** - Draws Before first, then After on top using either `ctx.globalAlpha` (normal mode) or `ctx.globalCompositeOperation = 'difference'` (difference mode).

#### Zoom & Pan

Zoom is applied via CSS `transform: translate(Xpx, Ypx) scale(Z)` on the result canvas with `transform-origin: 0 0`. This avoids re-rendering the canvas on every zoom/pan change. Pivot-point zoom recalculates pan offsets so the zoom centers on the mouse cursor position.

In Slider mode, pan is disabled - all mouse drag interactions control the slider position instead.

#### Image Persistence

Images are stored as data URLs in `chrome.storage.local` under keys `beforeImage` and `afterImage`. A safety getter (`get storage()`) checks for `chrome.storage` availability to prevent errors when the page is loaded outside the extension context. All storage calls use optional chaining (`this.storage?.set()`).

### `app.css` - Styling

Dark theme (`#1a1a2e` background) with the accent color `#5a7af7`. The full-page layout uses `max-width: 1400px` with auto margins. The popup overrides are scoped under `body.popup` and constrain width to 800px with a max-height of 600px.

The canvas container uses a CSS checkerboard pattern (`linear-gradient` backgrounds) to indicate transparency. Drop zones use `dashed` borders that switch to `solid` on image load.

## Tech Stack

- **Manifest V3** - Chrome extension standard
- **Vanilla JS** - No frameworks or libraries
- **Canvas API** - Pixel-level image manipulation (`getImageData`, `putImageData`, `globalCompositeOperation`)
- **CSS Grid / Flexbox** - Layout
- **chrome.storage.local** - Image persistence
- **chrome.tabs.captureVisibleTab** - Tab screenshot capture
