# Plateform — Batch Image Compositor

Plateform is a lightweight, cross-platform application built with **Wails 3**, **Capacitor**, **Go**, **React 19**, **TypeScript**, **Vite**, **Tailwind CSS**, and **Bun**. It overlays a transparent PNG template onto multiple photographs in a single batch while strictly preserving each source photograph's decoded pixel dimensions and never modifying original files.

## Features

- **Template Management**: Import transparent PNG templates, assign names, organize into categories/folders, browse thumbnail cards on transparency checkerboards, select, reuse, and delete templates stored in the OS application data directory.
- **Image Importing**: Import multiple images by drag-and-drop or multi-file selection. JPEG, PNG, GIF, WebP, BMP, and TIFF are supported by the image decoders; HEIC/HEIF (including iPhone photos) is converted locally for preview and export. Other formats can be imported when the runtime can decode them. View thumbnails, dimensions, file size, and per-item status.
- **Responsive Workspace**: The composer adapts its gallery, preview, and controls for desktop, tablet, and narrow screens.
- **Android App**: Capacitor packages the browser composition engine as an Android app. Image imports use Android's document picker, while individual PNGs and batch ZIPs can be saved or shared using Android's system share sheet.
- **Composition Configuration**:
  - Nine position presets (`top-left`, `top-center`, `top-right`, `center-left`, `center`, `center-right`, `bottom-left`, `bottom-center`, `bottom-right`).
  - Three scaling modes: Automatic fit, Percentage of photograph width, and Exact width/height in pixels.
  - Maintain aspect ratio toggle, horizontal/vertical margins, and horizontal/vertical offsets.
- **Live Preview System**: Switch between Composite, Original, and Split Compare modes with Previous/Next navigation (and Left/Right arrow keys). Displays exact original dimensions, export dimensions, and computed template placement coordinates.
- **Batch Generation**: Bounded-concurrency processing, responsive progress tracking, cancellation support, per-image error isolation, filename collision prevention (`rename`, `skip`, or explicit `overwrite` confirmation), source-overwrite protection, and lossless PNG export.
- **Application Settings**: Persist default export directory, template storage location, default scaling mode, default position, filename prefix/suffix, collision handling, and worker concurrency locally.

> **Note on JPEG inputs:** JPEG photographs are decoded and composited without altering dimensions, then exported as lossless PNG. Converting a JPEG to PNG does not restore detail already lost during prior JPEG compression.

> **Note on image formats:** There is no universal decoder for every proprietary camera RAW format. Imports are attempted without a format whitelist; unsupported formats report a decode error instead of being silently rejected.

> **Clean start:** The app opens without sample photos or built-in templates. Existing user templates remain available; bundled demo templates from earlier versions are removed.

## Technology Stack

- **Desktop Framework**: Wails 3 (`github.com/wailsapp/wails/v3`)
- **Android Framework**: Capacitor 8 with Android Filesystem and Share plugins
- **Backend**: Go (`image`, `image/draw`, `image/gif`, `golang.org/x/image`)
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, HEIC/HEIF conversion
- **Package Manager**: Bun
- **Testing**: Go `testing` package & Node `node:test` (via `tsx`)

## Architecture

```
plateform/
├── main.go                          # Wails 3 entrypoint (application.New, NewService, AssetOptions)
├── capacitor.config.ts              # Capacitor app identity and frontend build output
├── android/                          # Generated Capacitor Android project
├── Taskfile.yml                     # Root Wails 3 orchestrator (build, dev, run, package, bindings)
├── build/
│   ├── config.yml                   # Wails 3 app metadata and dev_mode configuration
│   ├── Taskfile.yml                 # Shared Bun frontend & bindings tasks
│   ├── linux/Taskfile.yml           # Linux build/package/run tasks
│   ├── windows/Taskfile.yml         # Windows build/package/run tasks
│   └── darwin/Taskfile.yml          # macOS build/package/run tasks
├── go.mod                           # Go module targeting Wails v3
├── internal/
│   ├── app/service.go               # Wails 3 bound service (dialogs, preview, templates, batch)
│   ├── batch/
│   │   ├── processor.go             # Bounded-concurrency batch processor with cancellation
│   │   └── processor_test.go        # Batch error-isolation & dimension preservation tests
│   ├── imageproc/
│   │   ├── types.go                 # Config, presets, scaling modes, validation
│   │   ├── decoder.go               # Source photograph decoder
│   │   ├── template_loader.go       # Transparent PNG template loader
│   │   ├── position.go              # 9-point anchor calculator with margins & offsets
│   │   ├── scaler.go                # Auto-fit, percentage, exact scaler + Catmull-Rom resample
│   │   ├── compositor.go            # Porter-Duff draw.Over alpha compositor
│   │   ├── encoder.go               # Atomic PNG encoder & collision resolver
│   │   └── imageproc_test.go        # Pixel-level alpha compositing, preset & validation tests
│   ├── settings/store.go            # OS config directory JSON settings persistence
│   └── templates/store.go           # OS app-data directory template store
└── src/
    ├── types/compositor.ts          # TypeScript models aligned 1:1 with Go structs
    ├── lib/
    │   ├── geometry.ts              # Pure scaling, positioning, alpha compositing & collision math
    │   ├── compositor.test.ts       # Unit tests verifying geometry, pixels & collisions
    │   ├── engine.ts                # Browser preview & ZIP batch execution engine
    │   ├── storage.ts               # IndexedDB template store & localStorage settings
    │   ├── image.ts                  # Local image loading and HEIC/HEIF conversion
    │   ├── bridge.ts                # Wails and Capacitor runtime detection
    │   └── androidExport.ts          # Android cache files and system share sheet
    └── components/                  # Modular desktop UI views & panels
```

### Runtime Behavior

When launched inside the Wails 3 desktop shell, the frontend communicates with the Go backend services via generated Wails 3 TypeScript bindings and native dialogs. Android runs the same browser composition engine in a Capacitor WebView, persists templates in IndexedDB, and exports files through Android's native share sheet. When run standalone in a web browser (for preview or development without Go/WebKit), `src/lib/engine.ts` executes the mathematically identical Porter-Duff `source-over` alpha compositing pipeline using Canvas 2D, IndexedDB persistence, and `.zip` / individual PNG downloads.

## Development Setup

### Prerequisites

- **Go** 1.23+
- **Bun** 1.2+
- **Wails 3 CLI**:
  ```bash
  go install github.com/wailsapp/wails/v3/cmd/wails3@latest
  ```
- **Linux system libraries** (GTK / WebKitGTK):
  ```bash
  sudo apt-get install libgtk-3-dev libwebkit2gtk-4.1-dev build-essential pkg-config
  ```

### Install Dependencies

```bash
bun install
go mod tidy
```

### Run in Development Mode

```bash
# Full Wails 3 desktop app
wails3 dev

# Frontend-only browser preview
bun run dev
```

### Build for Android

Install **Node.js 22+**, **JDK 21**, and **Android Studio** with the Android SDK and platform tools. The generated APK build also requires Android SDK environment configuration as set up by Android Studio.

```bash
# Install the JavaScript dependencies
npm install

# Build the web UI, sync it into the Android project, and build a debug APK
npm run android:build
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Open the project in Android Studio with `npm run android:open`, or run `npm run android:sync` after changing the frontend. Android imports use the system file picker; exports open the system share sheet so the user can choose a destination or another app. A signed release APK/AAB can be configured from Android Studio.

## Building for Production

### Generate Wails 3 Bindings

```bash
wails3 generate bindings -ts
```

### Build for Linux

```bash
bun run build
GOOS=linux GOARCH=amd64 go build -tags production -o bin/plateform-linux-amd64 .
```

### Build for Windows

```bash
bun run build
GOOS=windows GOARCH=amd64 go build -tags production -ldflags "-H=windowsgui" -o bin/plateform-windows-amd64.exe .
```

Or run the provided Taskfile targets:

```bash
task build:linux
task build:windows
```

## Testing

```bash
# Go image processing & batch engine tests (verifies actual output pixels)
go test -v ./...

# Frontend pure geometry, alpha compositing & collision unit tests
bunx tsx --test src/lib/compositor.test.ts
```

## License

Apache-2.0
