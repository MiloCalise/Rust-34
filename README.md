<div align="center">
  <img src="docs/screenshots/logo.png" alt="Rust 34 Logo" width="110" />
  <h1>Rust 34</h1>
  <p><strong>A fast, local-first Multi-Booru client (Rule34, Danbooru, Safebooru, Gelbooru) built with Rust &amp; Tauri v2 — for Desktop (with local ONNX WD14 AI auto-tagging &amp; Watermark Generator) and Mobile (iOS &amp; Android).</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Rust-Backend-orange?logo=rust" alt="Rust" />
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Sources-Rule34%20%7C%20Danbooru%20%7C%20Safebooru%20%7C%20Gelbooru-926dff" alt="Multi-Booru" />
    <img src="https://img.shields.io/badge/ONNX-WD14%20Local%20AI-6c47ff" alt="WD14 ONNX" />
    <img src="https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux%20%7C%20macOS%20%7C%20iOS%20%7C%20Android-blueviolet" alt="Cross-platform" />
  </p>
</div>

---

## Screenshots

### Home Landing Page
![Home Landing Page](docs/screenshots/home.gif)

### Posts Explorer
![Posts Explorer](docs/screenshots/posts-explorer.png)

### Collections & Serverless Sharing
![Collections](docs/screenshots/collections.png)

### My Account
![My Account](docs/screenshots/my-account.png)

### Upload & Local WD14 AI Tagger
![Upload & WD14 Tagger](docs/screenshots/upload-wd14.png)

### Watermark Generator
![Watermark Generator](docs/screenshots/watermark.png)

### Settings & Customization
![Settings](docs/screenshots/settings.png)

---

## Features

### Home Landing Page (SFW on Launch)
- Opens on a clean, **SFW Home hub** instead of immediately loading NSFW thumbnails.
- Centered tag search bar with live `rule34.xxx` autocomplete + quick links.
- Real-time total post counter with **10 custom animated chibi waifu sprites** (varied poses, zero duplicates, click to rotate roster, responsive scaling on mobile).

### Posts Explorer (Multi-Booru)
- **Multi-Source switcher**: browse **Rule34** *(default)*, **Danbooru** *(0% AI, exact official tag categories, works without an API key)*, **Safebooru** *(100% SFW, no API key needed)*, and **Gelbooru** *(optional API key in Settings)* with unified filters, autocomplete, Random, Collections, and Downloads.
- **Multi-tag search with live autocomplete** per active source (including `-tag` exclusions).
- **Recent Searches & Pinned Tags**: pin your favorite tags (`★`) for 1-click access right below the search bar.
- **Instant Global Random**: 1-click `Random` button using fast `O(1)` ID sampling across the entire catalog with background prefetching & image preloading.
- **Quick SFW Blur Mode (Boss Key)**: eye icon in Posts, Collections & Viewer — or press **`B`** — to instantly blur all thumbnails and media across windows.
- **Quick Save-to-Collection (`☆` / `★`)**: add or remove any post from any source directly from the search grid without opening it or losing your scroll position.
- **Fast filters**:
  - **Source**: `Rule34`, `Danbooru`, `Safebooru`, `Gelbooru`
  - **Media**: `All`, `Images`, `GIF`, `Videos` (native hardware-accelerated MP4/WebM playback)
  - **Rating**: `All`, `Safe (s)`, `Questionable (q)`, `Explicit (e)`
  - **Sort**: `Newest`, `Highest Score`, `Lowest Score`
  - **Per page**: `60`, `120`, or `200` posts (automatic concurrent paging in Rust)
  - **AI filter**: `All`, `Off` (`-ai_generated`), or `AI Only` (`ai_generated`)
- **Color-coded & ordered post tags**: instant 0ms tag categorization (Artist, Copyright, Character, Meta, General).
- **Numbered Pagination**: jump directly to **Page 1**, neighboring pages, or the **Last page**.
- **Local Blacklist** automatically applied across all grids, random picks, and auto-scroll modes.

### Collections & Serverless Sharing
- **Per-account local collections** (`collections_<user_id>.json`) — create, rename, and delete custom collections with cover thumbnails, post counters, and **source-aware deduplication** across Rule34, Danbooru, Safebooru, and Gelbooru.
- **Collection Auto-Scroll**: launch sequential looping or random slideshow strictly inside any collection.
- **Batch Download All**: download every post in a collection concurrently into `Downloads/Rust-34/<Collection>/` with source-prefixed filenames (`r34_`, `danbooru_`, `safebooru_`, `gelbooru_`) and a live progress bar (automatically skips already-downloaded files).
- **Offline Share & Import (`R34C2-...`)**: share any collection as a compact `deflate-raw` compressed code with **zero server** and **zero personal account data** — paste it in **Import** on another PC, iPhone, or Android device to recreate the collection automatically.

### Native Media Viewer (Desktop & Mobile)
- **Desktop**: independent movable, resizable, minimizable native window (multi-monitor friendly).
- **iOS & Android**: full-screen touch viewer with left/right **swipe navigation**, **fullscreen image/GIF lightbox** (pinch-to-zoom up to 600%, double-tap zoom, and **Fit Width** vertical scroll mode for tall manga panels), immersive **fullscreen video playback** on both iOS & Android, and **in-app Android back gesture** navigation that never accidentally quits the app.
- **Next-image preloading** for instant transitions when stepping or auto-scrolling.
- **Image Zoom & Manga Mode** *(Desktop)*: zoom (`50%`–`400%`), **Fit Width** mode (`W` or 1-click on tall strips) for vertical manga/comic reading, `Ctrl + Wheel` zoom, and click-and-drag panning.
- **Auto-Scroll (Slideshow)** split-control menu:
  - Presets **`3s`**, **`5s`**, **`10s`** + custom **`1–99s`** input.
  - **`Spacebar`** to pause/resume Auto-Scroll or video playback.
  - **Smart video handling**: waits for videos to finish playing before advancing.
  - **Sequential & Global Random modes** with background prefetching.
- **Clickable artist name & tags** + **1-click HD download**.

### My Account
- Mandatory API login (`user_id` + `api_key`) stored securely in your OS credential manager (**Windows Credential Manager**, **Linux Secret Service**, **macOS Keychain**, or encrypted app sandbox on iOS/Android).
- Exact post & favorite counts (`count_posts`), **My Posts**, **My Favorites**, local **Blacklist**, and default **WD14** confidence thresholds.

### Upload & Local AI Auto-Tagger (WD14 ONNX — Desktop only)
- Drag & drop any image, GIF, or video (`MP4/WebM` — a frame is automatically extracted for AI tagging).
- Runs **SmilingWolf WD14 v3** models **100% locally in Rust** via ONNX Runtime (`ort`):
  - `WD SwinV2 Tagger v3` *(recommended)*
  - `WD ConvNeXt Tagger v3` *(fastest on CPU)*
  - `WD EVA02 Large Tagger v3` *(highest accuracy)*
- In-app model downloader from HuggingFace with live progress bar.
- **Automatic title generation** from detected characters & descriptive tags + live `rule34.xxx` tag autocomplete + 1-click **Copy tags & open Upload**.

### Watermark Generator (Desktop only)
- Apply a **custom text/phrase** (color picker, presets, optional drop shadow) or a **logo image** (PNG/WebP/JPG) with **real-time canvas preview**.
- **9 classic positions** (`3×3` grid) + live **Opacity**, **Size**, and **Edge Margin** sliders.
- Supports **Single Image** or **Folder (Batch)** conversion with both **Apply to All** and step-by-step **Apply & Next** (so you can adjust watermark placement per image inside a folder).
- Fast native Rust `image` processing (`Lanczos3` + alpha compositing) — **originals are never overwritten** (exported to a dedicated `watermarked/` or custom output folder).

### Settings, Themes & 9 Languages
- **Themes**: `System` (follows OS Dark/Light mode in real time), `Dark`, and `Light`.
- **6 Accent Colors**: Purple *(default)*, Pink, Green, Blue, Amber, Red — synced live across windows.
- **9 UI Languages** *(tags and technical terms stay in English)*: English *(default)*, Français, 日本語, 中文 (简体), 한국어, Español, Deutsch, Português, Русский.
- **Additional Booru API Keys (Optional)**: Danbooru & Safebooru work out of the box with no API key; optionally add a free **Gelbooru** API key (auto-splits `&api_key=...&user_id=...`) or a **Danbooru** login/API key for >2-tag queries.
- **Local Folders & Diagnostics**: One-click open for `Downloads/Rust-34` and `WD14 models` folders, **Copy System Info** (never includes API keys), direct **Report a Bug** button, and automatic + on-demand **GitHub Releases update checker**.

---

## Download & Installation

All pre-built installers, executables, and mobile packages are published on the [**Releases**](https://github.com/MiloCalise/Rust-34/releases/latest) page.

### Desktop (Windows, Linux, macOS)
- Download the installer or binary for your OS from [**GitHub Releases**](https://github.com/MiloCalise/Rust-34/releases/latest) (`.exe` / `.msi`, `.AppImage` / `.deb`, `.dmg`).

### iOS (iPhone / iPad — iOS 15+)
- Recommended setup: use [**iLoader**](https://iloader.app) ([GitHub](https://github.com/nab138/iloader)) to set up **SideStore** / **LiveContainer** on your iPhone, then add the official Rust 34 source for 1-click installs & automatic updates:
  ```text
  https://raw.githubusercontent.com/MiloCalise/Rust-34/main/altstore-source.json
  ```
- Or download the unsigned `Rust-34_vX.Y.Z_ios_unsigned.ipa` directly from [**Releases**](https://github.com/MiloCalise/Rust-34/releases/latest) and sideload it with **iLoader**, **SideStore**, **AltStore**, **Feather**, or **Sideloadly**.
- Downloaded media on iOS is saved directly in the **Files** app under **On My iPhone → Rust 34**.

### Android (arm64)
- Download `Rust-34_vX.Y.Z_android_arm64.apk` from [**Releases**](https://github.com/MiloCalise/Rust-34/releases/latest) and install it directly in 1 tap (or track updates automatically with **Obtainium**).

---

## Getting Your API Credentials

1. Sign in to [rule34.xxx](https://rule34.xxx).
2. Go to **My Account → Options** (`https://rule34.xxx/index.php?page=account&s=options`).
3. Scroll down to **API Access Credentials** and generate/copy the string (`&api_key=...&user_id=...`).
4. Paste it directly into **Rust 34**'s login screen (auto-splits `api_key` and `user_id`).

---

## Building from Source

### Prerequisites
- **Rust** (`rustup` / `cargo`)
- **Node.js** (20+)
- **Windows**: Visual Studio 2022 C++ Build Tools (MSVC)
- **Linux**: `libwebkit2gtk-4.1-dev`, `build-essential`, `libssl-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libsecret-1-dev`, `libdbus-1-dev`, `libfuse2`
- **iOS / Android**: see [`.github/workflows/build-ios.yml`](.github/workflows/build-ios.yml) and [`.github/workflows/build-android.yml`](.github/workflows/build-android.yml)

### Run in Development
```bash
npm install
npm run tauri dev
```

### Build Release Installer / Executable
```bash
npm install
npm run tauri build
```
Artifacts are generated in `src-tauri/target/release/bundle/`.

---

## Support the Project

If you enjoy **Rust 34**, you can support development here:
- [Donate via PayPal](https://paypal.me/milotavares)

---

## Credits

- **Creator & Maintainer**: [@MiloCalise](https://github.com/MiloCalise)
- **Co-developed with**: **Antigravity** *(Google DeepMind)*
