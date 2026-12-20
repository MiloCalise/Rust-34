<div align="center">
  <img src="docs/screenshots/logo.png" alt="Rust 34 Logo" width="110" />
  <h1>Rust 34</h1>
  <p><strong>A fast, local-first Rust &amp; Tauri v2 desktop client for rule34.xxx with integrated ONNX WD14 AI auto-tagging.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Rust-Backend-orange?logo=rust" alt="Rust" />
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/ONNX-WD14%20Local%20AI-926dff" alt="WD14 ONNX" />
    <img src="https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux%20%7C%20macOS-blueviolet" alt="Cross-platform" />
  </p>
</div>

---

## Download

Pre-built installers and executables are available on the [**Releases**](https://github.com/MiloCalise/Rust-34/releases/latest) page.

---

## Features

### Home Landing Page (SFW on Launch)
- Opens on a clean, **SFW Home hub** instead of immediately loading NSFW thumbnails.
- Centered tag search bar with live `rule34.xxx` autocomplete + quick links.
- Real-time total post counter with **10 custom animated chibi waifu sprites** (varied poses, zero duplicates, click to rotate roster).

### Posts Explorer
- **Multi-tag search with live autocomplete** from `api.rule34.xxx` (including `-tag` exclusions).
- **Fast filters**:
  - **Media**: `All`, `Images`, `GIF`, `Videos` (native hardware-accelerated MP4/WebM playback)
  - **Rating**: `All`, `Questionable (q)`, `Explicit (e)`
  - **Sort**: `Newest`, `Highest Score`, `Lowest Score`
  - **Per page**: `60`, `120`, or `200` posts (automatic concurrent paging in Rust)
  - **AI filter**: `All`, `Off` (`-ai_generated`), or `AI Only` (`ai_generated`)
- **Local Blacklist** automatically applied across all grids and auto-scroll modes.

### Detached Native Media Viewer
- Opens posts in an **independent movable, resizable, minimizable native window** (multi-monitor friendly).
- Full HD image, GIF, and **MP4/WebM video player** with audio and playback controls.
- **Image Zoom & Manga Mode**: zoom (`50%`–`400%`), **Fit Width** mode (`W` or 1-click on tall strips) for smooth vertical manga/comic reading, `Ctrl + Wheel` zoom, and click-and-drag panning.
- **Auto-Scroll (Slideshow)** split-control menu:
  - Configurable duration (`3s`, `5s`, `8s`, `10s`, `15s`, `30s`) for images & GIFs.
  - **Smart video handling**: waits for videos to finish playing before advancing.
  - **Sequential mode**: automatically pre-loads the next pages seamlessly without disturbing the main window.
  - **Global Random mode**: samples randomly across the **entire search catalog** (up to 200,000 results) with background prefetching.
- **Clickable artist name & tags** to jump straight into a search in the main window.
- **One-click HD download** directly to `Downloads/Rust-34/`.

### My Account
- Mandatory API login (`user_id` + `api_key`) stored securely in your OS credential manager (**Windows Credential Manager**, **Linux Secret Service**, **macOS Keychain**).
- View your recent **My Posts**, **My Favorites**, local **Blacklist**, and default **WD14** confidence thresholds.

### Upload & Local AI Auto-Tagger (WD14 ONNX)
- Drag & drop any image, GIF, or video (`MP4/WebM` — a frame is automatically extracted for AI tagging).
- Runs **SmilingWolf WD14 v3** models **100% locally in Rust** via ONNX Runtime (`ort`):
  - `WD SwinV2 Tagger v3` *(recommended)*
  - `WD ConvNeXt Tagger v3` *(fastest on CPU)*
  - `WD EVA02 Large Tagger v3` *(highest accuracy)*
- In-app model downloader from HuggingFace with live progress bar.
- **Automatic title generation** from detected characters & descriptive tags + live rule34.xxx tag autocomplete + 1-click **Copy tags & open Upload**.

### Settings, Themes & 9 Languages
- **Themes**: `System` (follows OS Dark/Light mode in real time), `Dark`, and `Light`.
- **6 Accent Colors**: Purple *(default)*, Pink, Green, Blue, Amber, Red — synced live across windows.
- **9 UI Languages** *(tags and technical terms stay in English)*: English *(default)*, Français, 日本語, 中文 (简体), 한국어, Español, Deutsch, Português, Русский.
- **Local Folders & Diagnostics**: One-click open for `Downloads/Rust-34` and `WD14 models` folders, **Copy System Info** (never includes API keys), direct **Report a Bug** button, and automatic + on-demand **GitHub Releases update checker**.

---

## Screenshots *(NSFW thumbnails blurred)*

### Home Landing Page (SFW)
![Home Landing Page](docs/screenshots/home.gif)

### Posts Explorer
![Posts Explorer](docs/screenshots/posts-explorer.png)

### My Account
![My Account](docs/screenshots/my-account.png)

### Upload & Local WD14 AI Tagger
![Upload & WD14 Tagger](docs/screenshots/upload-wd14.png)

### Settings & Customization
![Settings](docs/screenshots/settings.png)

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
- **Node.js** (18+)
- **Windows**: Visual Studio 2022 C++ Build Tools (MSVC)
- **Linux**: `libwebkit2gtk-4.1-dev`, `build-essential`, `libssl-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`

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
