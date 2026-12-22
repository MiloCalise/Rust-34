import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { flagSvg, getLocale, LANGUAGES, normalizeLang, t, type I18nKey, type Lang } from "./i18n";
import type {
  AccountProfile,
  AuthStatus,
  CollectionDownloadProgress,
  DownloadProgressEvent,
  LocalSettings,
  PostCollection,
  R34Post,
  RenameAppliedPair,
  RenameBatchResult,
  RenamePair,
  RenamerScanItem,
  RenamerScanProgress,
  RenamerScanResult,
  TaggerPrediction,
  TagSuggestion,
  WatermarkProgressEvent,
  WatermarkResult,
  WatermarkSourceInfo,
  Wd14ModelInfo,
} from "./types";

type MainSection =
  | "home"
  | "posts"
  | "collections"
  | "account"
  | "upload"
  | "watermark"
  | "settings";
type WatermarkPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "middle-left"
  | "center"
  | "middle-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";
type AccountTab = "overview" | "my-posts" | "favorites" | "settings";
type UploadTab = "tagger" | "renamer";
type RenamerPattern =
  | "char_tags"
  | "char_only"
  | "prefix_tags"
  | "prefix_only"
  | "tags_only";
type BooruSource = "rule34" | "danbooru" | "safebooru" | "gelbooru";
type MediaFilter = "all" | "image" | "gif" | "video";
type RatingFilter = "all" | "safe" | "questionable" | "explicit";
type SortFilter = "recent" | "score_desc" | "score_asc";
type AiFilter = "on" | "off" | "only";

interface UpdateInfo {
  current_version: string;
  latest_version: string;
  update_available: boolean;
  release_url: string;
  release_name: string;
  release_notes: string;
}

interface AppState {
  auth: AuthStatus | null;
  loadingAuth: boolean;
  loginError: string;
  loginInfo: string;
  section: MainSection;
  accountTab: AccountTab;
  profile: AccountProfile | null;
  myPosts: R34Post[];
  favorites: R34Post[];
  loadingGrid: boolean;
  gridError: string;
  // Posts explorer (Phase 2)
  postsSource: BooruSource;
  postsQuery: string;
  postsMediaFilter: MediaFilter;
  postsRatingFilter: RatingFilter;
  postsSortFilter: SortFilter;
  postsAiFilter: AiFilter;
  postsLimit: number;
  postsPage: number;
  postsTotalCount: number | null;
  posts: R34Post[];
  postsLoadedOnce: boolean;
  loadingPosts: boolean;
  postsError: string;
  // Preview modal
  previewList: R34Post[];
  previewIndex: number;
  downloadingMedia: boolean;
  downloadStatusMsg: string;
  // Settings & WD14
  settings: LocalSettings;
  models: Wd14ModelInfo[];
  downloadProgress: DownloadProgressEvent | null;
  downloadingModelId: string | null;
  // Upload & Tagger state
  selectedFile: File | null;
  selectedFileDataUrl: string | null;
  taggerFrameBase64: string | null;
  isVideoFile: boolean;
  runningTagger: boolean;
  taggerError: string;
  prediction: TaggerPrediction | null;
  uploadTags: string[];
  uploadRating: "q" | "e";
  uploadSource: string;
  uploadTitle: string;
  uploadNotice: string;
  appPaths: [string, string, string, string] | null;
  settingsNotice: string;
  checkingUpdates: boolean;
  updateInfo: UpdateInfo | null;
  updateError: string;
  showUpdateModal: boolean;
  homeTotalPosts: number | null;
  homeSearchQuery: string;
  homeAutocomplete: TagSuggestion[];
  // Collections (per account)
  collections: PostCollection[];
  activeCollectionId: string | null;
  renamingCollectionId: string | null;
  collectionNotice: string;
  collectionError: string;
  showImportCollection: boolean;
  importingCollection: boolean;
  colDownloadProgress: CollectionDownloadProgress | null;
  downloadingCollection: boolean;
  previewCollectionMode: boolean;
  previewAutoPlay: boolean;
  previewAutoDelaySec: number;
  previewAutoRandom: boolean;
  previewColMenuOpen: boolean;
  previewAutoMenuOpen: boolean;
  previewFullscreen: boolean;
  // Watermark Generator (Desktop only)
  wmSource: WatermarkSourceInfo | null;
  wmLoadingSource: boolean;
  wmType: "text" | "logo";
  wmText: string;
  wmTextColor: string;
  wmTextShadow: boolean;
  wmLogoDataUrl: string | null;
  wmLogoName: string;
  wmPosition: WatermarkPosition;
  wmOpacity: number;
  wmScale: number;
  wmMargin: number;
  wmOutputDir: string;
  wmRunning: boolean;
  wmProgress: WatermarkProgressEvent | null;
  wmResult: WatermarkResult | null;
  wmStepDoneCount: number;
  wmStepNotice: string;
  wmError: string;
  // AI Batch Renamer (sub-tab in Upload & WD14)
  uploadTab: UploadTab;
  renFolder: string;
  renItems: RenamerScanItem[];
  renSelected: Record<string, boolean>;
  renCustomStems: Record<string, string>;
  renPattern: RenamerPattern;
  renPrefix: string;
  renMaxTags: number;
  renSeparator: "_" | "-" | " ";
  renFilterGeneric: boolean;
  renIncludeRating: boolean;
  renScanning: boolean;
  renScanProgress: RenamerScanProgress | null;
  renScanElapsedMs: number;
  renScanCancelled: boolean;
  renApplying: boolean;
  renError: string;
  renNotice: string;
  renLastApplied: RenameAppliedPair[];
}

const state: AppState = {
  auth: null,
  loadingAuth: true,
  loginError: "",
  loginInfo: "",
  section: "home",
  accountTab: "overview",
  profile: null,
  myPosts: [],
  favorites: [],
  loadingGrid: false,
  gridError: "",
  postsSource: "rule34",
  postsQuery: "",
  postsMediaFilter: "all",
  postsRatingFilter: "all",
  postsSortFilter: "recent",
  postsAiFilter: "on",
  postsLimit: 60,
  postsPage: 0,
  postsTotalCount: null,
  posts: [],
  postsLoadedOnce: false,
  loadingPosts: false,
  postsError: "",
  previewList: [],
  previewIndex: -1,
  downloadingMedia: false,
  downloadStatusMsg: "",
  settings: {
    blacklist: [],
    selected_model_id: "wd-swinv2-tagger-v3",
    general_threshold: 0.35,
    character_threshold: 0.85,
    language: "en",
    theme_mode: "system",
    accent_color: "purple",
  },
  models: [],
  downloadProgress: null,
  downloadingModelId: null,
  selectedFile: null,
  selectedFileDataUrl: null,
  taggerFrameBase64: null,
  isVideoFile: false,
  runningTagger: false,
  taggerError: "",
  prediction: null,
  uploadTags: [],
  uploadRating: "e",
  uploadSource: "",
  uploadTitle: "",
  uploadNotice: "",
  appPaths: null,
  settingsNotice: "",
  checkingUpdates: false,
  updateInfo: null,
  updateError: "",
  showUpdateModal: false,
  homeTotalPosts: null,
  homeSearchQuery: "",
  homeAutocomplete: [],
  collections: [],
  activeCollectionId: null,
  renamingCollectionId: null,
  collectionNotice: "",
  collectionError: "",
  showImportCollection: false,
  importingCollection: false,
  colDownloadProgress: null,
  downloadingCollection: false,
  previewCollectionMode: false,
  previewAutoPlay: false,
  previewAutoDelaySec: 5,
  previewAutoRandom: false,
  previewColMenuOpen: false,
  previewAutoMenuOpen: false,
  previewFullscreen: false,
  wmSource: null,
  wmLoadingSource: false,
  wmType: "text",
  wmText: "© Rust 34",
  wmTextColor: "#ffffff",
  wmTextShadow: true,
  wmLogoDataUrl: null,
  wmLogoName: "",
  wmPosition: "bottom-right",
  wmOpacity: 65,
  wmScale: 22,
  wmMargin: 3,
  wmOutputDir: "",
  wmRunning: false,
  wmProgress: null,
  wmResult: null,
  wmStepDoneCount: 0,
  wmStepNotice: "",
  wmError: "",
  uploadTab: "tagger",
  renFolder: "",
  renItems: [],
  renSelected: {},
  renCustomStems: {},
  renPattern: "char_tags",
  renPrefix: "",
  renMaxTags: 3,
  renSeparator: "_",
  renFilterGeneric: true,
  renIncludeRating: false,
  renScanning: false,
  renScanProgress: null,
  renScanElapsedMs: 0,
  renScanCancelled: false,
  renApplying: false,
  renError: "",
  renNotice: "",
  renLastApplied: [],
};

const appEl = document.getElementById("app")!;
let autocompleteTimer: number | null = null;
let langMenuOpen = false;
let postsRequestSeq = 0;

// 100% local instant Rule34 tag category classifier (0 API calls, 0ms latency)
// Category codes: 0=General (blue), 1=Artist (red), 3=Copyright (purple), 4=Character (green), 5=Meta (orange)
const LOCAL_META_TAGS = new Set([
  "ai_generated", "stable_diffusion", "novelai", "midjourney", "nai_diffusion", "dall-e",
  "hi_res", "highres", "high_res", "high_resolution", "high_quality", "absurdres",
  "incredibly_absurdres", "ultra_high_res", "lowres", "4k", "8k", "60fps",
  "animated", "animation", "video", "mp4", "webm", "gif", "animated_gif", "animated_png",
  "sound", "audio", "voice_acted", "music", "loop", "seamless_loop",
  "uncensored", "censored", "mosaic_censoring", "bar_censor", "light_censor",
  "self_upload", "commissioned", "commission", "patreon", "fanbox", "pixiv",
  "gumroad", "subscribestar", "ko-fi", "english", "translated", "translation_request",
  "english_text", "japanese_text", "chinese_text", "korean_text", "text", "dialogue",
  "speech_bubble", "comic", "4koma", "manga", "doujinshi", "webcomic",
  "monochrome", "greyscale", "sketch", "lineart", "wip", "watermark", "web_address",
  "signature", "dated", "artist_name", "tagme", "bad_id", "duplicate", "edit", "collage",
  "3d", "2d", "blender", "sfm", "source_filmmaker", "mmd", "mikumikudance", "koikatsu",
  "daz_studio", "vrchat", "live2d", "spine", "flash", "pixel_art", "vector",
  "official_art", "screencap", "screenshot", "wallpaper", "widescreen",
  "transparent_background", "alpha_channel",
]);

const NON_CHAR_PAREN_SUFFIXES = new Set([
  "cosplay", "style", "disambiguation", "meme", "parody",
  "object", "clothing", "weapon", "pose", "species", "race", "anatomy", "costume", "outfit",
]);

function classifyTagLocal(tag: string): number {
  const lower = tag.toLowerCase();
  if (LOCAL_META_TAGS.has(lower) || lower.startsWith("ai_") || lower.endsWith("_censor") || lower.endsWith("_censoring")) {
    return 5; // Meta (orange)
  }
  const parenIdx = lower.lastIndexOf("_(");
  if (parenIdx > 0 && lower.endsWith(")")) {
    const inside = lower.slice(parenIdx + 2, -1);
    if (inside === "artist") return 1; // Artist (red)
    if (inside === "series" || inside === "game" || inside === "anime" || inside === "manga" || inside === "franchise") {
      return 3; // Copyright (purple)
    }
    if (inside.length > 0 && !NON_CHAR_PAREN_SUFFIXES.has(inside)) {
      return 4; // Character (green)
    }
  }
  return 0; // General (blue)
}

function tagTypeSortRank(ty: number): number {
  switch (ty) {
    case 1: return 0; // Artist (red)
    case 3: return 1; // Copyright (purple)
    case 4: return 2; // Character (green)
    case 5: return 3; // Meta (orange)
    default: return 4; // General (blue)
  }
}

function tagTypeCssClass(ty: number): string {
  switch (ty) {
    case 1: return "tag-artist";
    case 3: return "tag-copyright";
    case 4: return "tag-character";
    case 5: return "tag-meta";
    default: return "tag-general";
  }
}

function samePost(a: R34Post, b: R34Post): boolean {
  return a.id === b.id && (a.booru || "rule34") === (b.booru || "rule34");
}

function renderColoredTagChipsHtml(post: R34Post): string {
  const unique = Array.from(new Set(post.tags.split(/\s+/).filter(Boolean)));
  const hasExactCats = Boolean(
    post.artist_tags || post.copyright_tags || post.character_tags || post.meta_tags
  );
  const artistSet = hasExactCats ? new Set((post.artist_tags || "").split(/\s+/).filter(Boolean)) : null;
  const copySet = hasExactCats ? new Set((post.copyright_tags || "").split(/\s+/).filter(Boolean)) : null;
  const charSet = hasExactCats ? new Set((post.character_tags || "").split(/\s+/).filter(Boolean)) : null;
  const metaSet = hasExactCats ? new Set((post.meta_tags || "").split(/\s+/).filter(Boolean)) : null;

  const getCat = (tag: string): number => {
    if (hasExactCats) {
      if (artistSet?.has(tag)) return 1;
      if (copySet?.has(tag)) return 3;
      if (charSet?.has(tag)) return 4;
      if (metaSet?.has(tag)) return 5;
      return 0;
    }
    return classifyTagLocal(tag);
  };

  unique.sort((a, b) => {
    const ra = tagTypeSortRank(getCat(a));
    const rb = tagTypeSortRank(getCat(b));
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
  return unique
    .map((tag) => {
      const cls = tagTypeCssClass(getCat(tag));
      return `<span class="chip ${cls}" data-search-tag="${esc(tag)}">${esc(tag)}</span>`;
    })
    .join("");
}

let sfwBlurEnabled = localStorage.getItem("rust34_sfw_blur") === "1";

function applySfwBlur() {
  document.documentElement.classList.toggle("sfw-blur", sfwBlurEnabled);
  document.querySelectorAll<HTMLButtonElement>("[data-sfw-blur-btn]").forEach((btn) => {
    btn.classList.toggle("primary", sfwBlurEnabled);
  });
}

function toggleSfwBlur() {
  sfwBlurEnabled = !sfwBlurEnabled;
  localStorage.setItem("rust34_sfw_blur", sfwBlurEnabled ? "1" : "0");
  applySfwBlur();
}

window.addEventListener("storage", (e) => {
  if (e.key === "rust34_sfw_blur") {
    sfwBlurEnabled = e.newValue === "1";
    applySfwBlur();
  }
});
applySfwBlur();

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

function preloadNextPostImage(list: R34Post[], index: number) {
  const next = list[index + 1];
  if (!next) return;
  const url = next.file_url || next.sample_url;
  if (url && !isVideoUrl(url)) {
    const img = new Image();
    img.src = url;
  }
}

function recordRecentSearch(query: string) {
  const q = query.trim();
  if (!q) return;
  const prev = state.settings.recent_searches || [];
  const next = [q, ...prev.filter((item) => item !== q)].slice(0, 8);
  state.settings = { ...state.settings, recent_searches: next };
  void invoke("save_settings", { settings: state.settings }).catch(() => {});
}

function togglePinTag(query: string) {
  const q = query.trim();
  if (!q) return;
  const prev = state.settings.pinned_tags || [];
  const exists = prev.includes(q);
  const next = exists ? prev.filter((item) => item !== q) : [q, ...prev].slice(0, 12);
  state.settings = { ...state.settings, pinned_tags: next };
  void invoke("save_settings", { settings: state.settings }).catch(() => {});
  render();
}

function currentLang(): Lang {
  return normalizeLang(state.settings.language);
}

function tr(key: I18nKey, vars?: Record<string, string | number>): string {
  return t(currentLang(), key, vars);
}

function rust34LogoSvg(): string {
  return `<img src="/rust34-logo.png" alt="Rust 34" />`;
}

function renderLangPicker(direction: "up" | "down"): string {
  const active = LANGUAGES.find((l) => l.code === currentLang()) || LANGUAGES[0];
  return `
    <div class="lang-picker" id="lang-picker">
      <button type="button" class="lang-trigger" id="btn-lang-trigger" title="${esc(tr("language"))}">
        ${flagSvg(active.code)}
        <span>${esc(active.label)}</span>
        <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
      </button>
      ${
        langMenuOpen
          ? `
        <div class="lang-menu ${direction === "up" ? "drop-up" : "drop-down"}" id="lang-menu">
          ${LANGUAGES.map(
            (l) => `
            <button type="button" class="lang-option ${l.code === active.code ? "active" : ""}" data-pick-lang="${l.code}">
              ${flagSvg(l.code)}
              <span>${esc(l.label)}</span>
            </button>
          `
          ).join("")}
        </div>
      `
          : ""
      }
    </div>
  `;
}

function wireLangPicker() {
  document.getElementById("btn-lang-trigger")?.addEventListener("click", (e) => {
    e.stopPropagation();
    langMenuOpen = !langMenuOpen;
    render();
  });
  document.getElementById("lang-menu")?.addEventListener("click", (e) => {
    e.stopPropagation();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-pick-lang]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = normalizeLang(btn.dataset.pickLang);
      langMenuOpen = false;
      void setAppLanguage(code);
    });
  });
}

const ACCENTS: { id: string; color: string; title: string }[] = [
  { id: "purple", color: "#926dff", title: "Purple" },
  { id: "pink", color: "#ff5ca3", title: "Pink" },
  { id: "green", color: "#5cc469", title: "Green" },
  { id: "blue", color: "#499eff", title: "Blue" },
  { id: "amber", color: "#f59e2d", title: "Amber" },
  { id: "red", color: "#f24b5c", title: "Red" },
];

type ThemeMode = "system" | "dark" | "light";
const osDarkMedia = window.matchMedia("(prefers-color-scheme: dark)");

function normalizeThemeMode(raw?: string): ThemeMode {
  if (raw === "light" || raw === "dark" || raw === "system") return raw;
  return "system";
}

function resolveEffectiveTheme(mode: ThemeMode): "dark" | "light" {
  if (mode === "system") {
    return osDarkMedia.matches ? "dark" : "light";
  }
  return mode;
}

function applyTheme() {
  const mode = normalizeThemeMode(state.settings.theme_mode);
  const effective = resolveEffectiveTheme(mode);
  const accent = ACCENTS.some((a) => a.id === state.settings.accent_color)
    ? state.settings.accent_color
    : "purple";
  document.documentElement.dataset.theme = effective;
  document.documentElement.dataset.accent = accent;
}

osDarkMedia.addEventListener("change", () => {
  if (normalizeThemeMode(state.settings.theme_mode) === "system") {
    applyTheme();
  }
});

async function setAppTheme(theme_mode: ThemeMode, accent_color?: string) {
  state.settings = {
    ...state.settings,
    theme_mode,
    accent_color: accent_color ?? state.settings.accent_color,
  };
  applyTheme();
  await invoke("save_settings", { settings: state.settings }).catch(() => {});
  render();
}

function renderThemeBox(): string {
  const mode = normalizeThemeMode(state.settings.theme_mode);
  const accent = state.settings.accent_color || "purple";
  return `
    <div class="theme-box">
      <div class="theme-mode-row">
        <button type="button" class="${mode === "system" ? "primary" : ""}" data-theme-mode="system">System</button>
        <button type="button" class="${mode === "dark" ? "primary" : ""}" data-theme-mode="dark">Dark</button>
        <button type="button" class="${mode === "light" ? "primary" : ""}" data-theme-mode="light">Light</button>
      </div>
      <div class="accent-dots">
        ${ACCENTS.map(
          (a) =>
            `<button
              type="button"
              class="accent-dot ${accent === a.id ? "active" : ""}"
              style="background:${a.color};"
              title="${a.title}"
              data-accent-pick="${a.id}"
            ></button>`
        ).join("")}
      </div>
    </div>
  `;
}

function wireThemeBox() {
  document.querySelectorAll<HTMLButtonElement>("[data-theme-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = normalizeThemeMode(btn.dataset.themeMode);
      void setAppTheme(m);
    });
  });
  document.querySelectorAll<HTMLButtonElement>("[data-accent-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const a = btn.dataset.accentPick || "purple";
      const m = normalizeThemeMode(state.settings.theme_mode);
      void setAppTheme(m, a);
    });
  });
}

async function setAppLanguage(lang: Lang) {
  state.settings = { ...state.settings, language: lang };
  document.documentElement.lang = lang;
  await invoke("save_settings", { settings: state.settings }).catch(() => {});
  render();
}

function openExternalWithFallback(
  cmd: string,
  fallbackUrl: string,
  args?: Record<string, unknown>
) {
  invoke(cmd, args).catch(() => {
    window.open(fallbackUrl, "_blank", "noopener,noreferrer");
  });
}

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isVideoUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.endsWith(".mp4") || lower.endsWith(".webm");
}

function isGifUrl(url: string): boolean {
  return url.toLowerCase().endsWith(".gif");
}

function formatTagForTitle(tag: string): string {
  return tag
    .replace(/_\([^)]*\)$/g, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

const GENERIC_TITLE_SKIP = new Set([
  "1girl", "2girls", "3girls", "1boy", "2boys", "solo", "solo_focus",
  "looking_at_viewer", "long_hair", "short_hair", "medium_hair",
  "blush", "smile", "open_mouth", "closed_mouth", "breasts", "large_breasts",
  "medium_breasts", "small_breasts", "thighs", "navel", "cleavage",
  "simple_background", "white_background", "highres", "absurdres",
  "upper_body", "full_body", "cowboy_shot", "portrait", "standing", "sitting",
  "hair_ornament", "jewelry", "earrings", "gloves", "thighhighs", "barefoot",
  "multiple_girls", "multiple_boys", "hetero", "yuri", "yaoi",
  "blue_eyes", "red_eyes", "green_eyes", "brown_eyes", "yellow_eyes", "purple_eyes",
  "black_hair", "blonde_hair", "brown_hair", "white_hair", "silver_hair", "pink_hair",
  "red_hair", "blue_hair", "purple_hair", "green_hair", "grey_hair",
]);

function generateAutoTitle(pred: TaggerPrediction | null, currentTags: string[]): string {
  const chars = pred ? pred.character_tags.slice(0, 3).map((t) => formatTagForTitle(t.name)) : [];
  const generalPool = pred ? pred.general_tags.map((t) => t.name) : currentTags;

  const descriptive = generalPool
    .filter((t) => !GENERIC_TITLE_SKIP.has(t.toLowerCase()))
    .slice(0, chars.length ? 2 : 3)
    .map(formatTagForTitle);

  if (chars.length > 0) {
    const charPart = chars.join(" & ");
    return descriptive.length ? `${charPart} — ${descriptive.join(", ")}` : charPart;
  }

  if (descriptive.length > 0) {
    return descriptive.join(", ");
  }

  return generalPool.slice(0, 3).map(formatTagForTitle).join(", ");
}

function filterBlacklisted(posts: R34Post[]): R34Post[] {
  if (!state.settings.blacklist.length) return posts;
  const blocked = new Set(state.settings.blacklist.map((t) => t.toLowerCase()));
  return posts.filter((p) => {
    const postTags = p.tags.toLowerCase().split(/\s+/);
    return !postTags.some((t) => blocked.has(t));
  });
}

function buildEffectivePostsQuery(): string {
  const tokens = state.postsQuery
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (state.postsRatingFilter !== "all") {
    tokens.push(`rating:${state.postsRatingFilter}`);
  }
  if (state.postsMediaFilter === "video") {
    tokens.push("video");
  } else if (state.postsMediaFilter === "gif") {
    tokens.push("animated");
    tokens.push("-video");
  } else if (state.postsMediaFilter === "image") {
    tokens.push("-video");
    tokens.push("-animated");
  }

  if (state.postsSortFilter === "score_desc") {
    tokens.push("sort:score:desc");
  } else if (state.postsSortFilter === "score_asc") {
    tokens.push("sort:score:asc");
  }

  if (state.postsAiFilter === "off") {
    tokens.push("-ai_generated");
  } else if (state.postsAiFilter === "only") {
    tokens.push("ai_generated");
  }

  return tokens.join(" ");
}

function applyClientMediaFilter(posts: R34Post[]): R34Post[] {
  const filtered = filterBlacklisted(posts);
  if (state.postsMediaFilter === "gif") {
    return filtered.filter((p) => isGifUrl(p.file_url));
  }
  if (state.postsMediaFilter === "video") {
    return filtered.filter((p) => isVideoUrl(p.file_url));
  }
  if (state.postsMediaFilter === "image") {
    return filtered.filter((p) => !isVideoUrl(p.file_url) && !isGifUrl(p.file_url));
  }
  return filtered;
}

const IS_VIEWER_WINDOW = new URLSearchParams(window.location.search).get("mode") === "viewer";

async function initViewerWindow() {
  let autoPlay = false;
  let autoRandom = false;
  let autoDelaySec = 5;
  let autoMenuOpen = false;
  let colMenuOpen = false;
  let collectionMode = false;
  let viewerCollections: PostCollection[] = [];
  let autoTimer: number | null = null;
  let autoTick: number | null = null;
  let viewerQuery = "";
  let viewerMediaFilter = "all";
  let viewerPage = 0;
  let viewerLimit = 60;
  let hasMoreSeqPages = true;
  let seqPageLoading: Promise<boolean> | null = null;
  let totalCatalogCount: number | null = null;
  let seenIds = new Set<number>();
  let prefetchedRandom: R34Post | null = null;
  let prefetchInFlight: Promise<R34Post | null> | null = null;

  const filterForViewer = (posts: R34Post[]): R34Post[] => {
    const existingIds = new Set(state.previewList.map((p) => p.id));
    let filtered = filterBlacklisted(posts).filter((p) => !existingIds.has(p.id));
    if (viewerMediaFilter === "gif") {
      filtered = filtered.filter((p) => isGifUrl(p.file_url));
    } else if (viewerMediaFilter === "video") {
      filtered = filtered.filter((p) => isVideoUrl(p.file_url));
    } else if (viewerMediaFilter === "image") {
      filtered = filtered.filter((p) => !isVideoUrl(p.file_url) && !isGifUrl(p.file_url));
    }
    return filtered;
  };

  const activeViewerSource = (): string =>
    state.previewList[state.previewIndex]?.booru || state.previewList[0]?.booru || "rule34";

  const loadNextSequentialPage = (): Promise<boolean> => {
    if (!hasMoreSeqPages) return Promise.resolve(false);
    if (seqPageLoading) return seqPageLoading;

    seqPageLoading = (async () => {
      try {
        const nextPage = viewerPage + 1;
        const src = activeViewerSource();
        const raw = await invoke<R34Post[]>("search_posts", {
          tags: viewerQuery,
          page: nextPage,
          limit: viewerLimit || 60,
          source: src,
        });
        if (!raw.length) {
          hasMoreSeqPages = false;
          return false;
        }
        viewerPage = nextPage;
        const added = filterForViewer(raw);
        if (raw.length < (viewerLimit || 60)) {
          hasMoreSeqPages = false;
        }
        if (added.length > 0) {
          state.previewList.push(...added);
          return true;
        }
        return hasMoreSeqPages ? await loadNextSequentialPage() : false;
      } catch {
        hasMoreSeqPages = false;
        return false;
      } finally {
        seqPageLoading = null;
      }
    })();

    return seqPageLoading;
  };

  const clearAutoTimers = () => {
    if (autoTimer !== null) {
      window.clearTimeout(autoTimer);
      autoTimer = null;
    }
    if (autoTick !== null) {
      window.clearInterval(autoTick);
      autoTick = null;
    }
  };

  const ensureTotalCount = async (): Promise<number> => {
    if (totalCatalogCount !== null) return totalCatalogCount;
    try {
      const count = await invoke<number>("count_posts", {
        tags: viewerQuery,
        source: activeViewerSource(),
      });
      totalCatalogCount = count;
      return count;
    } catch {
      totalCatalogCount = state.previewList.length;
      return totalCatalogCount;
    }
  };

  const fetchOneGlobalRandom = async (): Promise<R34Post | null> => {
    const total = await ensureTotalCount();
    if (total <= 1) return null;
    const exclude = Array.from(seenIds).slice(-250);
    try {
      return await invoke<R34Post>("get_random_post", {
        tags: viewerQuery,
        totalCount: total,
        mediaFilter: viewerMediaFilter,
        excludeIds: exclude,
        source: activeViewerSource(),
      });
    } catch {
      return null;
    }
  };

  const prefetchNextRandom = () => {
    if (!autoRandom || prefetchedRandom || prefetchInFlight) return;
    prefetchInFlight = fetchOneGlobalRandom().then((p) => {
      prefetchedRandom = p;
      prefetchInFlight = null;
      return p;
    });
  };

  const pickLocalFallbackIndex = (): number => {
    const len = state.previewList.length;
    if (len <= 1) return state.previewIndex;
    let next = Math.floor(Math.random() * len);
    if (next === state.previewIndex) next = (next + 1) % len;
    return next;
  };

  const advanceNext = async () => {
    if (collectionMode) {
      if (state.previewList.length <= 1) {
        autoPlay = false;
        clearAutoTimers();
        renderViewer();
        return;
      }
      if (autoRandom) {
        state.previewIndex = pickLocalFallbackIndex();
      } else {
        state.previewIndex = (state.previewIndex + 1) % state.previewList.length;
      }
      state.downloadStatusMsg = "";
      const nextPost = state.previewList[state.previewIndex];
      seenIds.add(nextPost.id);
      invoke("set_viewer_title", { title: `Post #${nextPost.id} — Rust 34` }).catch(() => {});
      renderViewer();
      return;
    }

    if (autoRandom) {
      let nextPost = prefetchedRandom;
      prefetchedRandom = null;
      if (!nextPost && prefetchInFlight) {
        nextPost = await prefetchInFlight;
      }
      if (!nextPost) {
        nextPost = await fetchOneGlobalRandom();
      }

      if (nextPost) {
        seenIds.add(nextPost.id);
        state.previewList.push(nextPost);
        state.previewIndex = state.previewList.length - 1;
        state.downloadStatusMsg = "";
        invoke("set_viewer_title", { title: `Post #${nextPost.id} — Rust 34` }).catch(() => {});
        renderViewer();
        return;
      }

      if (state.previewList.length > 1) {
        state.previewIndex = pickLocalFallbackIndex();
        state.downloadStatusMsg = "";
        const fallback = state.previewList[state.previewIndex];
        seenIds.add(fallback.id);
        invoke("set_viewer_title", { title: `Post #${fallback.id} — Rust 34` }).catch(() => {});
        renderViewer();
        return;
      }
    }

    if (state.previewIndex < state.previewList.length - 1) {
      state.previewIndex += 1;
      state.downloadStatusMsg = "";
      const nextPost = state.previewList[state.previewIndex];
      seenIds.add(nextPost.id);
      invoke("set_viewer_title", { title: `Post #${nextPost.id} — Rust 34` }).catch(() => {});
      if (state.previewList.length - 1 - state.previewIndex <= 3 && hasMoreSeqPages) {
        void loadNextSequentialPage();
      }
      renderViewer();
    } else if (hasMoreSeqPages) {
      const loaded = await loadNextSequentialPage();
      if (loaded && state.previewIndex < state.previewList.length - 1) {
        state.previewIndex += 1;
        state.downloadStatusMsg = "";
        const nextPost = state.previewList[state.previewIndex];
        seenIds.add(nextPost.id);
        invoke("set_viewer_title", { title: `Post #${nextPost.id} — Rust 34` }).catch(() => {});
        renderViewer();
        return;
      }
      autoPlay = false;
      clearAutoTimers();
      renderViewer();
    } else {
      autoPlay = false;
      clearAutoTimers();
      renderViewer();
    }
  };

  const scheduleAutoPlay = (isVid: boolean) => {
    clearAutoTimers();
    if (!autoPlay) return;
    if (collectionMode && state.previewList.length <= 1) {
      autoPlay = false;
      return;
    }
    if (!collectionMode && !autoRandom && !hasMoreSeqPages && state.previewIndex >= state.previewList.length - 1) {
      autoPlay = false;
      return;
    }

    if (!collectionMode) {
      if (autoRandom) {
        prefetchNextRandom();
      } else if (state.previewList.length - 1 - state.previewIndex <= 3 && hasMoreSeqPages) {
        void loadNextSequentialPage();
      }
    }

    const fillEl = document.getElementById("autoplay-bar-fill");
    const durationMs = autoDelaySec * 1000;

    if (isVid) {
      const vid = document.getElementById("viewer-video") as HTMLVideoElement | null;
      if (vid) {
        vid.loop = false;
        vid.addEventListener(
          "ended",
          () => {
            if (autoPlay) void advanceNext();
          },
          { once: true }
        );
        if (fillEl) {
          autoTick = window.setInterval(() => {
            if (vid.duration && Number.isFinite(vid.duration)) {
              const pct = Math.min(100, (vid.currentTime / vid.duration) * 100);
              fillEl.style.width = `${pct.toFixed(1)}%`;
            }
          }, 100);
        }
        return;
      }
    }

    const startedAt = Date.now();
    if (fillEl) {
      fillEl.style.width = "0%";
      autoTick = window.setInterval(() => {
        const pct = Math.min(100, ((Date.now() - startedAt) / durationMs) * 100);
        fillEl.style.width = `${pct.toFixed(1)}%`;
      }, 60);
    }
    autoTimer = window.setTimeout(() => {
      if (autoPlay) void advanceNext();
    }, durationMs);
  };

  const resolveArtistQuery = (post: R34Post): string => {
    const owner = post.owner.trim();
    if (!owner) return "";
    const tagList = post.tags.toLowerCase().split(/\s+/);
    const lowerOwner = owner.toLowerCase();
    if (tagList.includes(lowerOwner)) {
      return lowerOwner;
    }
    return `user:${owner}`;
  };

  let zoomMode: "fit" | "width" | "custom" = "fit";
  let zoomLevel = 1;
  let currentViewerPostId: number | null = null;
  let dragState: {
    active: boolean;
    didDrag: boolean;
    startX: number;
    startY: number;
    startScrollL: number;
    startScrollT: number;
  } = { active: false, didDrag: false, startX: 0, startY: 0, startScrollL: 0, startScrollT: 0 };

  const applyZoomDom = () => {
    const mediaEl = document.getElementById("viewer-media");
    const imgEl = document.getElementById("viewer-img") as HTMLImageElement | null;
    const readoutBtn = document.getElementById("btn-zoom-reset");
    const widthBtn = document.getElementById("btn-zoom-width");
    if (!mediaEl || !imgEl) return;

    mediaEl.classList.remove("zoom-fit", "zoom-width", "zoom-custom", "dragging");
    if (zoomMode === "fit") {
      mediaEl.classList.add("zoom-fit");
      imgEl.style.width = "";
      if (readoutBtn) readoutBtn.textContent = "Fit";
    } else if (zoomMode === "width") {
      mediaEl.classList.add("zoom-width");
      imgEl.style.width = "";
      if (readoutBtn) readoutBtn.textContent = "Width";
    } else {
      mediaEl.classList.add("zoom-custom");
      const baseW = mediaEl.clientWidth || 960;
      imgEl.style.width = `${Math.round(baseW * zoomLevel)}px`;
      if (readoutBtn) readoutBtn.textContent = `${Math.round(zoomLevel * 100)}%`;
    }

    if (widthBtn) {
      widthBtn.classList.toggle("primary", zoomMode === "width");
    }
  };

  const adjustZoom = (delta: number) => {
    if (zoomMode === "fit") {
      zoomLevel = delta > 0 ? 1.25 : 0.75;
    } else if (zoomMode === "width") {
      zoomLevel = Math.min(4, Math.max(0.5, 1 + delta));
    } else {
      zoomLevel = Math.min(4, Math.max(0.5, Math.round((zoomLevel + delta) * 100) / 100));
    }
    zoomMode = "custom";
    applyZoomDom();
  };

  const renderViewer = () => {
    clearAutoTimers();
    const post =
      state.previewIndex >= 0 && state.previewIndex < state.previewList.length
        ? state.previewList[state.previewIndex]
        : null;

    if (!post) {
      currentViewerPostId = null;
      appEl.innerHTML = `<div class="viewer-shell"><div class="card muted">${esc(tr("no_post_selected"))}</div></div>`;
      return;
    }

    if (currentViewerPostId !== post.id) {
      currentViewerPostId = post.id;
      zoomMode = "fit";
      zoomLevel = 1;
    }
    preloadNextPostImage(state.previewList, state.previewIndex);

    const isVid = isVideoUrl(post.file_url);
    const hasPrev = state.previewIndex > 0;
    const hasNext = state.previewIndex < state.previewList.length - 1 || (!collectionMode && hasMoreSeqPages);
    const canAuto = autoPlay || (collectionMode ? state.previewList.length > 1 : autoRandom ? state.previewList.length > 0 : hasNext);
    const savedColCount = viewerCollections.filter((c) => c.posts.some((p) => samePost(p, post))).length;

    appEl.innerHTML = `
      <div class="viewer-shell">
        <div class="modal-header">
          <div class="modal-title-meta" title="Post #${post.id} · ★ ${post.score} · ${post.width}×${post.height}${post.owner ? ` · ${tr("by_author")} ${esc(post.owner)}` : ""}">
            <strong>Post #${post.id}</strong>
            <span class="muted"> · ★ ${post.score} · ${post.width}×${post.height}${
              post.owner
                ? ` · ${esc(tr("by_author"))} <span id="btn-artist-search" class="artist-link" title="${esc(tr("search_artist_title", { name: post.owner }))}">${esc(post.owner)}</span>`
                : ""
            }</span>
          </div>
          <div class="modal-actions">
            <button
              id="btn-viewer-sfw-blur"
              type="button"
              data-sfw-blur-btn
              class="${sfwBlurEnabled ? "primary" : ""}"
              title="${esc(tr("sfw_blur_tooltip"))}"
              aria-label="${esc(tr("sfw_blur_tooltip"))}"
              style="padding:7px 9px; display:inline-flex; align-items:center;"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
            </button>
            <button id="btn-prev-preview" ${!hasPrev ? "disabled" : ""}>←</button>
            <button id="btn-next-preview" ${!hasNext ? "disabled" : ""}>→</button>
            <div class="auto-split-wrap" id="auto-split-wrap">
              <button
                id="btn-toggle-autoplay"
                class="auto-split-main ${autoPlay ? "primary" : ""}"
                ${!canAuto ? "disabled" : ""}
                title="${esc(tr("auto_tooltip"))}"
              >
                ${
                  autoPlay
                    ? esc(
                        tr("auto_stop", {
                          sec: autoDelaySec,
                          rand: autoRandom ? tr("auto_rand_short") : "",
                        })
                      )
                    : esc(tr("auto_start"))
                }
              </button>
              <button
                id="btn-auto-menu"
                class="auto-split-caret ${autoPlay ? "primary" : ""} ${autoMenuOpen ? "open" : ""}"
                title="${esc(tr("auto_menu_tooltip"))}"
              ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg></button>
              ${
                autoMenuOpen
                  ? `
                <div class="auto-popover" id="auto-popover">
                  <div class="auto-popover-section">
                    <div class="auto-popover-title">${esc(tr("auto_duration_title"))}</div>
                    <div class="auto-delay-grid">
                      ${[3, 5, 10]
                        .map(
                          (s) =>
                            `<button type="button" class="${autoDelaySec === s ? "primary" : ""}" data-auto-delay="${s}">${s}s</button>`
                        )
                        .join("")}
                      <input
                        id="viewer-auto-custom-sec"
                        type="number"
                        min="1"
                        max="99"
                        placeholder="1-99s"
                        class="auto-delay-custom ${![3, 5, 10].includes(autoDelaySec) ? "active" : ""}"
                        value="${![3, 5, 10].includes(autoDelaySec) ? autoDelaySec : ""}"
                      />
                    </div>
                  </div>
                  <div class="auto-popover-section">
                    <div class="auto-popover-title">${esc(tr("auto_order_title"))}</div>
                    <div class="auto-mode-grid">
                      <button type="button" class="${!autoRandom ? "primary" : ""}" data-auto-mode="seq">${esc(tr("auto_seq"))}</button>
                      <button type="button" class="${autoRandom ? "primary" : ""}" data-auto-mode="rand">${esc(tr("auto_rand"))}</button>
                    </div>
                  </div>
                  <div class="muted" style="font-size:11px;">
                    ${
                      autoRandom
                        ? totalCatalogCount !== null
                          ? esc(
                              tr("auto_rand_count", {
                                count: totalCatalogCount.toLocaleString(getLocale(currentLang())),
                              })
                            )
                          : esc(tr("auto_rand_all"))
                        : esc(tr("auto_video_hint"))
                    }
                  </div>
                </div>
              `
                  : ""
              }
            </div>
            <div class="col-picker-wrap" id="viewer-col-wrap">
              <button
                id="btn-viewer-col"
                class="${savedColCount > 0 ? "primary" : ""}"
                title="${esc(tr("save_to_collection"))}"
              >${savedColCount > 0 ? `★ ${savedColCount}` : "☆"}</button>
              ${
                colMenuOpen
                  ? `
                <div class="col-popover" id="viewer-col-popover">
                  <div class="auto-popover-title">${esc(tr("save_to_collection"))}</div>
                  <div class="col-popover-list">
                    ${
                      viewerCollections.length
                        ? viewerCollections
                            .map((col) => {
                              const has = col.posts.some((p) => samePost(p, post));
                              return `
                                <button type="button" class="col-popover-item ${has ? "active" : ""}" data-toggle-col="${esc(col.id)}">
                                  <span class="col-check">${has ? "✓" : ""}</span>
                                  <span class="col-item-name">${esc(col.name)}</span>
                                  <span class="muted">${col.posts.length}</span>
                                </button>
                              `;
                            })
                            .join("")
                        : `<div class="muted" style="font-size:11px; padding:4px 2px;">${esc(tr("collections_empty"))}</div>`
                    }
                  </div>
                  <form class="col-quick-create" id="viewer-col-create-form">
                    <input id="viewer-col-new-input" type="text" placeholder="${esc(tr("new_collection_placeholder"))}" autocomplete="off" />
                    <button type="submit" class="primary">+</button>
                  </form>
                </div>
              `
                  : ""
              }
            </div>
            <button id="btn-download-media" class="primary" ${state.downloadingMedia ? "disabled" : ""}>
              ${state.downloadingMedia ? esc(tr("downloading_media")) : esc(tr("download"))}
            </button>
          </div>
        </div>

        ${autoPlay ? `<div class="autoplay-bar"><div class="autoplay-bar-fill" id="autoplay-bar-fill"></div></div>` : ""}

        ${state.downloadStatusMsg ? `<div class="alert info">${esc(state.downloadStatusMsg)}</div>` : ""}

        <div class="viewer-media ${!isVid ? `zoom-${zoomMode}` : ""}" id="viewer-media">
          ${
            isVid
              ? `<video id="viewer-video" src="${esc(post.file_url)}" controls autoplay ${autoPlay ? "" : "loop"}></video>`
              : `<img id="viewer-img" src="${esc(post.file_url || post.sample_url)}" alt="Post #${post.id}" draggable="false" />`
          }
        </div>

        ${
          !isVid
            ? `
          <div class="viewer-zoom-bar" id="viewer-zoom-bar">
            <button type="button" id="btn-zoom-out" title="Zoom out (-)">−</button>
            <button type="button" id="btn-zoom-reset" class="zoom-readout" title="Reset zoom (0)">Fit</button>
            <button type="button" id="btn-zoom-in" title="Zoom in (+)">+</button>
            <button type="button" id="btn-zoom-width" title="Fit width / Manga mode (W)">↔</button>
          </div>
        `
            : ""
        }

        <div class="muted" style="margin-bottom:6px;">${esc(tr("click_tag_hint"))}</div>
        <div class="tag-chips" id="viewer-tag-chips" data-post-id="${post.id}">
          ${renderColoredTagChipsHtml(post)}
        </div>
      </div>
    `;

    const step = async (delta: number) => {
      const next = state.previewIndex + delta;
      if (next >= 0 && next < state.previewList.length) {
        state.previewIndex = next;
        state.downloadStatusMsg = "";
        const nextPost = state.previewList[next];
        seenIds.add(nextPost.id);
        invoke("set_viewer_title", { title: `Post #${nextPost.id} — Rust 34` }).catch(() => {});
        if (delta > 0 && state.previewList.length - 1 - state.previewIndex <= 3 && hasMoreSeqPages) {
          void loadNextSequentialPage();
        }
        renderViewer();
      } else if (delta > 0 && hasMoreSeqPages) {
        const loaded = await loadNextSequentialPage();
        if (loaded && state.previewIndex < state.previewList.length - 1) {
          state.previewIndex += 1;
          state.downloadStatusMsg = "";
          const nextPost = state.previewList[state.previewIndex];
          seenIds.add(nextPost.id);
          invoke("set_viewer_title", { title: `Post #${nextPost.id} — Rust 34` }).catch(() => {});
          renderViewer();
        }
      }
    };

    document.getElementById("btn-artist-search")?.addEventListener("click", () => {
      const q = resolveArtistQuery(post);
      if (q) invoke("viewer_search_tag", { tag: q });
    });

    document.getElementById("btn-viewer-sfw-blur")?.addEventListener("click", toggleSfwBlur);
    document.getElementById("btn-prev-preview")?.addEventListener("click", () => void step(-1));
    document.getElementById("btn-next-preview")?.addEventListener("click", () => void step(1));

    document.getElementById("btn-toggle-autoplay")?.addEventListener("click", () => {
      autoPlay = !autoPlay;
      autoMenuOpen = false;
      renderViewer();
    });

    document.getElementById("btn-auto-menu")?.addEventListener("click", (e) => {
      e.stopPropagation();
      autoMenuOpen = !autoMenuOpen;
      colMenuOpen = false;
      renderViewer();
    });

    document.getElementById("btn-viewer-col")?.addEventListener("click", (e) => {
      e.stopPropagation();
      colMenuOpen = !colMenuOpen;
      autoMenuOpen = false;
      renderViewer();
    });

    document.getElementById("viewer-col-popover")?.addEventListener("click", (e) => {
      e.stopPropagation();
    });

    document.querySelectorAll<HTMLButtonElement>("[data-toggle-col]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const colId = btn.dataset.toggleCol;
        if (!colId) return;
        try {
          viewerCollections = await invoke<PostCollection[]>("toggle_post_in_collection", {
            collectionId: colId,
            post,
          });
          renderViewer();
        } catch {
          // ignore
        }
      });
    });

    document.getElementById("viewer-col-create-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("viewer-col-new-input") as HTMLInputElement | null;
      const name = (input?.value || "").trim();
      if (!name) return;
      try {
        const cols = await invoke<PostCollection[]>("create_collection", { name });
        const created = cols[0];
        if (created) {
          viewerCollections = await invoke<PostCollection[]>("toggle_post_in_collection", {
            collectionId: created.id,
            post,
          });
        } else {
          viewerCollections = cols;
        }
        renderViewer();
      } catch {
        // ignore
      }
    });

    document.getElementById("auto-popover")?.addEventListener("click", (e) => {
      e.stopPropagation();
    });

    document.querySelectorAll<HTMLButtonElement>("[data-auto-delay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        autoDelaySec = Number(btn.dataset.autoDelay) || 5;
        renderViewer();
      });
    });

    const viewerCustomInput = document.getElementById("viewer-auto-custom-sec") as HTMLInputElement | null;
    const applyViewerCustomSec = () => {
      if (!viewerCustomInput) return;
      const raw = parseInt(viewerCustomInput.value, 10);
      if (!Number.isNaN(raw)) {
        autoDelaySec = Math.min(99, Math.max(1, raw));
        renderViewer();
      }
    };
    viewerCustomInput?.addEventListener("change", applyViewerCustomSec);
    viewerCustomInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        applyViewerCustomSec();
      }
    });

    document.querySelectorAll<HTMLButtonElement>("[data-auto-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        autoRandom = btn.dataset.autoMode === "rand";
        prefetchedRandom = null;
        if (autoRandom) {
          void ensureTotalCount().then(() => {
            prefetchNextRandom();
            if (autoMenuOpen) renderViewer();
          });
        }
        renderViewer();
      });
    });

    document.getElementById("btn-download-media")?.addEventListener("click", async () => {
      state.downloadingMedia = true;
      state.downloadStatusMsg = "";
      renderViewer();
      try {
        const savedPath = await invoke<string>("download_post_media", {
          fileUrl: post.file_url || post.sample_url,
          postId: post.id,
          booru: post.booru || "rule34",
        });
        state.downloadStatusMsg = tr("saved_to", { path: savedPath });
      } catch (err) {
        state.downloadStatusMsg = tr("error_prefix", { err: String(err) });
      } finally {
        state.downloadingMedia = false;
        renderViewer();
      }
    });

    document.querySelectorAll<HTMLElement>("[data-search-tag]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const tag = chip.dataset.searchTag;
        if (tag) invoke("viewer_search_tag", { tag });
      });
    });

    if (!isVid) {
      applyZoomDom();

      document.getElementById("btn-zoom-out")?.addEventListener("click", (e) => {
        e.stopPropagation();
        adjustZoom(-0.25);
      });
      document.getElementById("btn-zoom-in")?.addEventListener("click", (e) => {
        e.stopPropagation();
        adjustZoom(0.25);
      });
      document.getElementById("btn-zoom-reset")?.addEventListener("click", (e) => {
        e.stopPropagation();
        zoomMode = "fit";
        zoomLevel = 1;
        applyZoomDom();
      });
      document.getElementById("btn-zoom-width")?.addEventListener("click", (e) => {
        e.stopPropagation();
        zoomMode = zoomMode === "width" ? "fit" : "width";
        zoomLevel = 1;
        applyZoomDom();
      });

      const mediaEl = document.getElementById("viewer-media");
      const imgEl = document.getElementById("viewer-img") as HTMLImageElement | null;
      if (mediaEl && imgEl) {
        mediaEl.addEventListener("mousedown", (e) => {
          if (zoomMode !== "custom" || e.button !== 0) return;
          dragState = {
            active: true,
            didDrag: false,
            startX: e.clientX,
            startY: e.clientY,
            startScrollL: mediaEl.scrollLeft,
            startScrollT: mediaEl.scrollTop,
          };
          mediaEl.classList.add("dragging");
        });

        imgEl.addEventListener("click", () => {
          if (dragState.didDrag) {
            dragState.didDrag = false;
            return;
          }
          if (zoomMode === "fit") {
            const isTall =
              imgEl.naturalWidth > 0 && imgEl.naturalHeight / imgEl.naturalWidth >= 1.5;
            if (isTall) {
              zoomMode = "width";
              zoomLevel = 1;
            } else {
              zoomMode = "custom";
              zoomLevel = 1.5;
            }
          } else {
            zoomMode = "fit";
            zoomLevel = 1;
          }
          applyZoomDom();
        });

        mediaEl.addEventListener(
          "wheel",
          (e) => {
            if (!e.ctrlKey) return;
            e.preventDefault();
            adjustZoom(e.deltaY < 0 ? 0.25 : -0.25);
          },
          { passive: false }
        );
      }
    }

    if (autoPlay) {
      scheduleAutoPlay(isVid);
    }
  };

  window.addEventListener("mousemove", (e) => {
    if (!dragState.active) return;
    const mediaEl = document.getElementById("viewer-media");
    if (!mediaEl) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragState.didDrag = true;
    mediaEl.scrollLeft = dragState.startScrollL - dx;
    mediaEl.scrollTop = dragState.startScrollT - dy;
  });

  window.addEventListener("mouseup", () => {
    if (!dragState.active) return;
    dragState.active = false;
    document.getElementById("viewer-media")?.classList.remove("dragging");
  });

  window.addEventListener("click", () => {
    if (autoMenuOpen || colMenuOpen) {
      autoMenuOpen = false;
      colMenuOpen = false;
      renderViewer();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (isTypingTarget(e.target)) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (autoPlay) {
        autoPlay = false;
        renderViewer();
      } else {
        const vid = document.getElementById("viewer-video") as HTMLVideoElement | null;
        if (vid) {
          if (vid.paused) void vid.play().catch(() => {});
          else vid.pause();
        } else if (state.previewList.length > 1 || (!collectionMode && hasMoreSeqPages)) {
          autoPlay = true;
          renderViewer();
        }
      }
      return;
    }
    if (e.key === "b" || e.key === "B") {
      toggleSfwBlur();
      return;
    }
    if (e.key === "ArrowRight") {
      if (state.previewIndex < state.previewList.length - 1) {
        state.previewIndex += 1;
        state.downloadStatusMsg = "";
        const p = state.previewList[state.previewIndex];
        seenIds.add(p.id);
        invoke("set_viewer_title", { title: `Post #${p.id} — Rust 34` }).catch(() => {});
        if (state.previewList.length - 1 - state.previewIndex <= 3 && hasMoreSeqPages) {
          void loadNextSequentialPage();
        }
        renderViewer();
      } else if (hasMoreSeqPages) {
        void loadNextSequentialPage().then((loaded) => {
          if (loaded && state.previewIndex < state.previewList.length - 1) {
            state.previewIndex += 1;
            state.downloadStatusMsg = "";
            const p = state.previewList[state.previewIndex];
            seenIds.add(p.id);
            invoke("set_viewer_title", { title: `Post #${p.id} — Rust 34` }).catch(() => {});
            renderViewer();
          }
        });
      }
    } else if (e.key === "ArrowLeft" && state.previewIndex > 0) {
      state.previewIndex -= 1;
      state.downloadStatusMsg = "";
      const p = state.previewList[state.previewIndex];
      invoke("set_viewer_title", { title: `Post #${p.id} — Rust 34` }).catch(() => {});
      renderViewer();
    } else if (e.key === "+" || e.key === "=") {
      if (document.getElementById("viewer-img")) adjustZoom(0.25);
    } else if (e.key === "-") {
      if (document.getElementById("viewer-img")) adjustZoom(-0.25);
    } else if (e.key === "0") {
      if (document.getElementById("viewer-img")) {
        zoomMode = "fit";
        zoomLevel = 1;
        applyZoomDom();
      }
    } else if (e.key === "w" || e.key === "W") {
      if (document.getElementById("viewer-img")) {
        zoomMode = zoomMode === "width" ? "fit" : "width";
        zoomLevel = 1;
        applyZoomDom();
      }
    }
  });

  await listen<{
    posts: R34Post[];
    index: number;
    query: string;
    media_filter: string;
    page: number;
    limit: number;
    collection_mode?: boolean;
    start_auto?: boolean;
  }>("viewer-update", (ev) => {
    state.previewList = ev.payload.posts;
    state.previewIndex = ev.payload.index;
    viewerQuery = ev.payload.query || "";
    viewerMediaFilter = ev.payload.media_filter || "all";
    viewerPage = ev.payload.page ?? 0;
    viewerLimit = ev.payload.limit || 60;
    collectionMode = Boolean(ev.payload.collection_mode);
    hasMoreSeqPages = !collectionMode;
    autoPlay = Boolean(ev.payload.start_auto) && state.previewList.length > 1;
    colMenuOpen = false;
    autoMenuOpen = false;
    seqPageLoading = null;
    totalCatalogCount = null;
    prefetchedRandom = null;
    prefetchInFlight = null;
    seenIds = new Set(
      state.previewList[state.previewIndex] ? [state.previewList[state.previewIndex].id] : []
    );
    state.downloadStatusMsg = "";
    state.downloadingMedia = false;
    if (autoRandom && !collectionMode) {
      void ensureTotalCount().then(() => prefetchNextRandom());
    }
    renderViewer();
  });

  await listen<PostCollection[]>("collections-updated", (ev) => {
    viewerCollections = ev.payload;
    renderViewer();
  });

  await listen<LocalSettings>("settings-updated", (ev) => {
    state.settings = ev.payload;
    document.documentElement.lang = currentLang();
    applyTheme();
    renderViewer();
  });

  try {
    state.settings = await invoke<LocalSettings>("get_settings");
    document.documentElement.lang = currentLang();
    applyTheme();
  } catch {
    // ignore
  }

  try {
    viewerCollections = await invoke<PostCollection[]>("get_collections");
  } catch {
    viewerCollections = [];
  }

  try {
    const initial = await invoke<{
      posts: R34Post[];
      index: number;
      query: string;
      media_filter: string;
      page: number;
      limit: number;
      collection_mode?: boolean;
      start_auto?: boolean;
    }>("get_viewer_state");
    state.previewList = initial.posts;
    state.previewIndex = initial.index;
    viewerQuery = initial.query || "";
    viewerMediaFilter = initial.media_filter || "all";
    viewerPage = initial.page ?? 0;
    viewerLimit = initial.limit || 60;
    collectionMode = Boolean(initial.collection_mode);
    hasMoreSeqPages = !collectionMode;
    autoPlay = Boolean(initial.start_auto) && state.previewList.length > 1;
    seenIds = new Set(
      state.previewList[state.previewIndex] ? [state.previewList[state.previewIndex].id] : []
    );
  } catch {
    state.previewList = [];
    state.previewIndex = -1;
  }
  renderViewer();
}

async function init() {
  if (IS_VIEWER_WINDOW) {
    await initViewerWindow();
    return;
  }

  await listen<string>("main-search-tag", (ev) => {
    if (ev.payload) {
      state.section = "posts";
      state.postsQuery = ev.payload;
      loadPosts(true);
    }
  });

  await listen<PostCollection[]>("collections-updated", (ev) => {
    state.collections = ev.payload;
    if (state.section === "collections" || state.previewIndex >= 0) {
      render();
    } else {
      const badge = document.querySelector<HTMLElement>('.nav-btn[data-nav="collections"] .badge');
      if (badge) badge.textContent = String(state.collections.length);
      refreshGridStarBadges();
    }
  });

  await listen<CollectionDownloadProgress>("collection-download-progress", (ev) => {
    state.colDownloadProgress = ev.payload;
    const label = document.getElementById("col-dl-progress-label");
    const fill = document.getElementById("col-dl-progress-fill");
    if (label) {
      label.textContent = tr("collection_downloading_all", {
        done: ev.payload.done,
        total: ev.payload.total,
      });
    }
    if (fill && ev.payload.total > 0) {
      fill.style.width = `${((ev.payload.done / ev.payload.total) * 100).toFixed(1)}%`;
    }
  });

  await listen<DownloadProgressEvent>("tagger-download-progress", (ev) => {
    state.downloadProgress = ev.payload;
    const bar = document.getElementById("wd14-progress-fill");
    const label = document.getElementById("wd14-progress-label");
    if (bar && label) {
      bar.style.width = `${ev.payload.percent.toFixed(1)}%`;
      const dlMb = (ev.payload.downloaded_bytes / (1024 * 1024)).toFixed(1);
      const totMb = (ev.payload.total_bytes / (1024 * 1024)).toFixed(1);
      label.textContent = `${ev.payload.file} — ${dlMb} / ${totMb} Mo (${ev.payload.percent.toFixed(0)}%)`;
    }
  });

  await listen<WatermarkProgressEvent>("watermark-progress", (ev) => {
    state.wmProgress = ev.payload;
    const fill = document.getElementById("wm-progress-fill");
    const label = document.getElementById("wm-progress-label");
    if (fill && ev.payload.total > 0) {
      fill.style.width = `${((ev.payload.done / ev.payload.total) * 100).toFixed(1)}%`;
    }
    if (label) {
      label.textContent = `${tr("wm_applying", {
        done: ev.payload.done,
        total: ev.payload.total,
      })} — ${ev.payload.current_file}`;
    }
  });

  await listen<RenamerScanProgress>("renamer-scan-progress", (ev) => {
    state.renScanProgress = ev.payload;
    const fill = document.getElementById("ren-progress-fill");
    const label = document.getElementById("ren-progress-label");
    if (fill && ev.payload.total > 0) {
      fill.style.width = `${((ev.payload.done / ev.payload.total) * 100).toFixed(1)}%`;
    }
    if (label) {
      const cur = ev.payload.current_file ? ` — ${ev.payload.current_file}` : "";
      label.textContent = `${tr("ren_scanning", {
        done: ev.payload.done,
        total: ev.payload.total,
      })}${cur}`;
    }
  });

  window.addEventListener("click", () => {
    closeGridCollectionPopover();
    if (langMenuOpen || state.previewColMenuOpen || state.previewAutoMenuOpen) {
      langMenuOpen = false;
      state.previewColMenuOpen = false;
      state.previewAutoMenuOpen = false;
      render();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (isTypingTarget(e.target)) return;
    if (e.key === "b" || e.key === "B") {
      toggleSfwBlur();
      return;
    }
    if (state.previewIndex < 0) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (state.previewAutoPlay) {
        state.previewAutoPlay = false;
        render();
      } else {
        const vid = document.getElementById("modal-video") as HTMLVideoElement | null;
        if (vid) {
          if (vid.paused) void vid.play().catch(() => {});
          else vid.pause();
        } else if (state.previewList.length > 1) {
          state.previewAutoPlay = true;
          render();
        }
      }
      return;
    }
    if (e.key === "Escape") {
      closePreview();
    } else if (e.key === "ArrowRight") {
      stepPreview(1);
    } else if (e.key === "ArrowLeft") {
      stepPreview(-1);
    }
  });

  try {
    state.settings = await invoke<LocalSettings>("get_settings");
    document.documentElement.lang = currentLang();
    applyTheme();
    state.models = await invoke<Wd14ModelInfo[]>("list_wd14_models");
    state.auth = await invoke<AuthStatus>("get_auth_status");
  } catch (err) {
    state.loginError = String(err);
  } finally {
    state.loadingAuth = false;
  }

  render();

  setTimeout(() => {
    void checkForUpdates(false);
  }, 1500);

  if (state.auth?.logged_in) {
    refreshAccountData();
    void loadCollections();
    void loadHomeTotalPosts();
  }
}

async function loadCollections() {
  try {
    state.collections = await invoke<PostCollection[]>("get_collections");
    render();
  } catch {
    state.collections = [];
  }
}

async function loadHomeTotalPosts() {
  try {
    const count = await invoke<number>("count_posts", { tags: "" });
    if (count > 0) {
      state.homeTotalPosts = count;
      if (state.section === "home") render();
    }
  } catch {
    // ignore
  }
}

async function checkForUpdates(manual: boolean) {
  if (state.checkingUpdates) return;
  state.checkingUpdates = true;
  if (manual) {
    state.updateError = "";
    render();
  }
  try {
    const info = await invoke<UpdateInfo>("check_for_updates");
    state.updateInfo = info;
    state.updateError = "";
    if (info.update_available) {
      state.showUpdateModal = true;
    }
  } catch (err) {
    if (manual) {
      state.updateError = String(err);
    }
  } finally {
    state.checkingUpdates = false;
    if (manual || state.showUpdateModal || state.section === "settings") {
      render();
    }
  }
}

function renderUpdateModal(): string {
  const info = state.updateInfo;
  if (!state.showUpdateModal || !info || !info.update_available) return "";
  return `
    <div class="modal-backdrop" id="update-modal-backdrop">
      <div class="modal-content update-modal-card">
        <div class="modal-header">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <span class="brand-mark" style="width:32px; height:32px; flex-shrink:0;">${rust34LogoSvg()}</span>
            <strong style="font-size:15px;">${esc(tr("update_available_title", { ver: info.latest_version }))}</strong>
          </div>
          <button id="btn-close-update-modal" type="button">×</button>
        </div>
        <p class="muted" style="margin-bottom:12px;">
          ${esc(tr("update_available_desc", { cur: info.current_version }))}
        </p>
        ${
          info.release_notes
            ? `<div class="update-notes-box">${esc(info.release_notes)}</div>`
            : ""
        }
        <div class="update-modal-actions">
          <button id="btn-update-later" type="button">${esc(tr("update_later_btn"))}</button>
          <button id="btn-download-update" class="primary" type="button">${esc(tr("download_update_btn"))}</button>
        </div>
      </div>
    </div>
  `;
}

function wireUpdateModal() {
  const info = state.updateInfo;
  if (!state.showUpdateModal || !info || !info.update_available) return;
  const close = () => {
    state.showUpdateModal = false;
    render();
  };
  document.getElementById("update-modal-backdrop")?.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).id === "update-modal-backdrop") close();
  });
  document.getElementById("btn-close-update-modal")?.addEventListener("click", close);
  document.getElementById("btn-update-later")?.addEventListener("click", close);
  document.getElementById("btn-download-update")?.addEventListener("click", () => {
    openExternalWithFallback("open_release_url", info.release_url, { url: info.release_url });
    close();
  });
}

async function refreshAccountData() {
  try {
    state.profile = await invoke<AccountProfile>("get_account_profile");
    render();
  } catch (err) {
    state.gridError = String(err);
    render();
  }
}

async function loadPosts(resetPage = false) {
  const reqId = ++postsRequestSeq;
  if (resetPage) {
    state.postsPage = 0;
    state.postsTotalCount = null;
  }
  state.loadingPosts = true;
  state.postsError = "";
  render();
  try {
    const query = buildEffectivePostsQuery();
    const postsPromise = invoke<R34Post[]>("search_posts", {
      tags: query,
      page: state.postsPage,
      limit: state.postsLimit,
      source: state.postsSource,
    });
    const countPromise =
      resetPage || state.postsTotalCount === null
        ? invoke<number>("count_posts", { tags: query, source: state.postsSource }).catch(() => null)
        : Promise.resolve(state.postsTotalCount);
    const [posts, totalCount] = await Promise.all([postsPromise, countPromise]);
    if (reqId !== postsRequestSeq) return;
    state.posts = posts;
    if (totalCount !== null) {
      state.postsTotalCount = totalCount;
    }
    state.postsLoadedOnce = true;
  } catch (err) {
    if (reqId !== postsRequestSeq) return;
    state.postsError = String(err);
  } finally {
    if (reqId !== postsRequestSeq) return;
    state.loadingPosts = false;
    render();
    document.getElementById("main-content")?.scrollTo({ top: 0, behavior: "smooth" });
    if (!prefetchedGlobalRandom && !globalRandomPrefetchInFlight) {
      window.setTimeout(() => {
        if (!state.loadingPosts) void prefetchGlobalRandom();
      }, 600);
    }
  }
}

async function loadMyPosts() {
  state.loadingGrid = true;
  state.gridError = "";
  render();
  try {
    state.myPosts = await invoke<R34Post[]>("get_my_posts", { page: 0, limit: 40 });
  } catch (err) {
    state.gridError = String(err);
  } finally {
    state.loadingGrid = false;
    render();
  }
}

async function loadFavorites() {
  state.loadingGrid = true;
  state.gridError = "";
  render();
  try {
    state.favorites = await invoke<R34Post[]>("get_my_favorites", { page: 0, limit: 40 });
  } catch (err) {
    state.gridError = String(err);
  } finally {
    state.loadingGrid = false;
    render();
  }
}

let modalAutoTimer: number | null = null;

function clearModalAutoTimer() {
  if (modalAutoTimer !== null) {
    window.clearTimeout(modalAutoTimer);
    modalAutoTimer = null;
  }
}

function openPreview(
  list: R34Post[],
  index: number,
  query: string,
  mediaFilter: string,
  page: number,
  limit: number,
  collectionMode = false,
  startAuto = false
) {
  invoke("open_viewer_window", {
    posts: list,
    index,
    query,
    mediaFilter,
    page,
    limit,
    collectionMode,
    startAuto,
  }).catch(() => {
    // fallback to inline modal if native window creation fails (or on iOS/Android mobile)
    state.previewList = list;
    state.previewIndex = index;
    state.previewCollectionMode = collectionMode;
    state.previewAutoPlay = startAuto && list.length > 1;
    state.previewColMenuOpen = false;
    state.previewAutoMenuOpen = false;
    state.previewFullscreen = false;
    state.downloadStatusMsg = "";
    state.downloadingMedia = false;
    render();
  });
}

function closePreview() {
  clearModalAutoTimer();
  const androidBridge = (window as unknown as { Rust34Android?: { setFullscreen: (v: boolean) => void } })
    .Rust34Android;
  androidBridge?.setFullscreen(false);
  state.previewAutoPlay = false;
  state.previewColMenuOpen = false;
  state.previewAutoMenuOpen = false;
  state.previewFullscreen = false;
  state.previewIndex = -1;
  state.previewList = [];
  state.downloadStatusMsg = "";
  render();
}

function stepPreview(delta: number) {
  if (state.previewIndex < 0 || !state.previewList.length) return;
  const len = state.previewList.length;
  let next = state.previewIndex + delta;
  if (state.previewCollectionMode && len > 1) {
    next = (next + len) % len;
  }
  if (next >= 0 && next < len) {
    state.previewIndex = next;
    state.previewFullscreen = false;
    state.downloadStatusMsg = "";
    render();
  }
}

function searchTagInPosts(tag: string) {
  closePreview();
  state.section = "posts";
  state.postsQuery = tag;
  loadPosts(true);
}

let lastRenderedSection: MainSection = "home";
const sectionHistory: MainSection[] = [];
let navigatingBack = false;

function handleAndroidBack(): boolean {
  const activeVidFs = document.querySelector<HTMLElement>(".modal-media.video-fs-active");
  if (activeVidFs) {
    activeVidFs.classList.remove("video-fs-active");
    const btn = document.getElementById("btn-modal-video-fs");
    if (btn) {
      btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`;
    }
    const androidBridge = (window as unknown as { Rust34Android?: { setFullscreen: (v: boolean) => void } })
      .Rust34Android;
    androidBridge?.setFullscreen(false);
    return true;
  }

  if (state.previewFullscreen) {
    state.previewFullscreen = false;
    render();
    return true;
  }

  if (
    langMenuOpen ||
    state.previewAutoMenuOpen ||
    state.previewColMenuOpen ||
    document.querySelector(".grid-col-popover")
  ) {
    langMenuOpen = false;
    state.previewAutoMenuOpen = false;
    state.previewColMenuOpen = false;
    closeGridCollectionPopover();
    render();
    return true;
  }

  if (state.showUpdateModal) {
    state.showUpdateModal = false;
    render();
    return true;
  }

  if (state.showImportCollection) {
    state.showImportCollection = false;
    render();
    return true;
  }

  if (state.previewIndex >= 0) {
    closePreview();
    return true;
  }

  if (state.section === "collections" && state.activeCollectionId) {
    state.activeCollectionId = null;
    state.renamingCollectionId = null;
    render();
    return true;
  }

  if (state.section === "account" && state.accountTab !== "overview") {
    state.accountTab = "overview";
    render();
    return true;
  }

  if (state.section === "posts" && state.postsPage > 0) {
    state.postsPage -= 1;
    void loadPosts();
    return true;
  }

  while (sectionHistory.length > 0) {
    const prev = sectionHistory.pop()!;
    if (prev !== state.section) {
      navigatingBack = true;
      state.section = prev;
      render();
      return true;
    }
  }

  if (state.section !== "home") {
    navigatingBack = true;
    state.section = "home";
    render();
    return true;
  }

  return true;
}

(window as unknown as { __rust34HandleAndroidBack?: () => boolean }).__rust34HandleAndroidBack =
  handleAndroidBack;

function render() {
  if (state.loadingAuth) {
    appEl.innerHTML = `<div class="login-shell"><div class="login-card"><h1>Rust 34</h1><p class="subtitle">${esc(tr("checking_auth"))}</p></div></div>`;
    return;
  }

  if (!state.auth?.logged_in) {
    renderLoginScreen();
    return;
  }

  if (state.section !== lastRenderedSection) {
    if (!navigatingBack) {
      if (sectionHistory[sectionHistory.length - 1] !== lastRenderedSection) {
        sectionHistory.push(lastRenderedSection);
        if (sectionHistory.length > 20) sectionHistory.shift();
      }
    }
    lastRenderedSection = state.section;
  }
  navigatingBack = false;

  const prevScroll = document.getElementById("main-content")?.scrollTop ?? 0;
  renderMainShell();
  if (prevScroll > 0) {
    const mc = document.getElementById("main-content");
    if (mc) mc.scrollTop = prevScroll;
  }
}

function renderLoginScreen() {
  appEl.innerHTML = `
    <div class="login-shell">
      <div class="login-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:10px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <span class="brand-mark" style="width:44px; height:44px;">${rust34LogoSvg()}</span>
            <div>
              <h1 style="margin:0; line-height:1.15;">Rust 34</h1>
              <div class="muted">A Rust-based Rule34 desktop client</div>
            </div>
          </div>
          ${renderLangPicker("down")}
        </div>
        <p class="subtitle">${esc(tr("login_subtitle"))}</p>

        ${state.loginError ? `<div class="alert error">${esc(state.loginError)}</div>` : ""}
        ${state.loginInfo ? `<div class="alert info">${esc(state.loginInfo)}</div>` : ""}

        <div class="form-row">
          <div class="form-group">
            <label for="inp-user-id">${esc(tr("user_id_label"))}</label>
            <input id="inp-user-id" type="text" placeholder="e.g. 1234567" value="${esc(state.auth?.user_id || "")}" />
          </div>
          <div class="form-group">
            <label for="inp-username">${esc(tr("username_label"))}</label>
            <input id="inp-username" type="text" placeholder="${esc(tr("username_placeholder"))}" value="${esc(state.auth?.username || "")}" />
          </div>
        </div>

        <div class="form-group">
          <label for="inp-api-key">${esc(tr("api_key_label"))}</label>
          <input id="inp-api-key" type="password" placeholder="${esc(tr("api_key_placeholder"))}" />
        </div>

        <div style="display:flex; gap:10px; justify-content:space-between; margin-top:18px;">
          <button id="btn-open-account-options" type="button">${esc(tr("open_options_site"))}</button>
          <button id="btn-submit-login" class="primary" type="button">${esc(tr("verify_and_enter"))}</button>
        </div>
      </div>
    </div>
  `;

  wireThemeBox();
  wireLangPicker();

  // Auto-split if user pastes full `&api_key=...&user_id=...`
  document.getElementById("inp-api-key")?.addEventListener("input", (e) => {
    const val = (e.target as HTMLInputElement).value;
    if (val.includes("api_key=") && val.includes("user_id=")) {
      const apiMatch = val.match(/api_key=([^&\s]+)/);
      const uidMatch = val.match(/user_id=([^&\s]+)/);
      if (apiMatch) (e.target as HTMLInputElement).value = apiMatch[1];
      if (uidMatch) {
        (document.getElementById("inp-user-id") as HTMLInputElement).value = uidMatch[1];
      }
    }
  });

  document.getElementById("btn-open-account-options")?.addEventListener("click", async () => {
    try {
      await invoke("open_rule34_account_page");
    } catch (err) {
      state.loginError = String(err);
      render();
    }
  });

  document.getElementById("btn-submit-login")?.addEventListener("click", async () => {
    const user_id = (document.getElementById("inp-user-id") as HTMLInputElement).value.trim();
    const username = (document.getElementById("inp-username") as HTMLInputElement).value.trim();
    const api_key = (document.getElementById("inp-api-key") as HTMLInputElement).value.trim();

    state.loginError = "";
    state.loginInfo = tr("verifying_api");
    render();

    try {
      const auth = await invoke<AuthStatus>("save_and_verify_credentials", {
        creds: { username, user_id, api_key },
      });
      state.auth = auth;
      state.section = "home";
      state.loginInfo = "";
      render();
      refreshAccountData();
      void loadCollections();
      void loadHomeTotalPosts();
    } catch (err) {
      state.loginInfo = "";
      state.loginError = String(err);
      render();
    }
  });
}

function renderMainShell() {
  const auth = state.auth!;
  const currentPreview =
    state.previewIndex >= 0 && state.previewIndex < state.previewList.length
      ? state.previewList[state.previewIndex]
      : null;

  appEl.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <span class="brand-mark">${rust34LogoSvg()}</span>
          <div class="brand-text">
            <span class="brand-title">Rust 34</span>
            <span class="brand-sub">Rust-based Rule34 client</span>
          </div>
        </div>

        <nav class="nav">
          <button class="nav-btn ${state.section === "home" ? "active" : ""}" data-nav="home">
            <span>${esc(tr("nav_home"))}</span>
            <span class="badge ok">Hub</span>
          </button>
          <button class="nav-btn ${state.section === "posts" ? "active" : ""}" data-nav="posts">
            <span>Posts</span>
            <span class="badge ok">API</span>
          </button>
          <button class="nav-btn ${state.section === "collections" ? "active" : ""}" data-nav="collections">
            <span>${esc(tr("nav_collections"))}</span>
            <span class="badge ok">${state.collections.length}</span>
          </button>
          <button class="nav-btn ${state.section === "account" ? "active" : ""}" data-nav="account">
            <span>My Account</span>
            <span class="badge ok">User</span>
          </button>
          <button class="nav-btn ${state.section === "upload" ? "active" : ""}" data-nav="upload">
            <span>Upload & WD14</span>
            <span class="badge ok">AI</span>
          </button>
          <button class="nav-btn ${state.section === "watermark" ? "active" : ""}" data-nav="watermark">
            <span>${esc(tr("nav_watermark"))}</span>
            <span class="badge ok">Tool</span>
          </button>
        </nav>

        <div class="sidebar-footer">
          <div class="user-pill">
            <div class="user-pill-info">
              <strong><span class="user-status-dot" title="${esc(tr("api_connected"))}"></span>${esc(state.profile?.username || auth.username || `User #${auth.user_id}`)}</strong>
              <div class="muted">ID: ${esc(auth.user_id)}</div>
            </div>
            <button
              type="button"
              class="gear-btn ${state.section === "settings" ? "active" : ""}"
              data-nav="settings"
              title="${esc(tr("nav_settings"))}"
              aria-label="${esc(tr("nav_settings"))}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </button>
          </div>
          <div class="footer-actions">
            <button id="btn-sidebar-donate" class="donate-nav-btn" type="button">♥ ${esc(tr("donate_btn"))}</button>
            <button id="btn-logout" class="danger">${esc(tr("logout"))}</button>
          </div>
        </div>
      </aside>

      <main class="main-content" id="main-content"></main>

      <nav class="mobile-bottom-nav" aria-label="Navigation">
        <button type="button" class="mob-nav-btn ${state.section === "home" ? "active" : ""}" data-nav="home">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
          <span>${esc(tr("nav_home"))}</span>
        </button>
        <button type="button" class="mob-nav-btn ${state.section === "posts" ? "active" : ""}" data-nav="posts">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
          <span>Posts</span>
        </button>
        <button type="button" class="mob-nav-btn ${state.section === "collections" ? "active" : ""}" data-nav="collections">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
          <span>${esc(tr("nav_collections"))}</span>
        </button>
        <button type="button" class="mob-nav-btn ${state.section === "account" ? "active" : ""}" data-nav="account">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
          <span>Account</span>
        </button>
        <button type="button" class="mob-nav-btn ${state.section === "settings" ? "active" : ""}" data-nav="settings">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
          <span>${esc(tr("nav_settings"))}</span>
        </button>
      </nav>
    </div>
    ${currentPreview ? renderPreviewModal(currentPreview) : ""}
    ${renderUpdateModal()}
  `;

  document.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.section = btn.dataset.nav as MainSection;
      state.settingsNotice = "";
      render();
      if (state.section === "posts" && !state.postsLoadedOnce) {
        await loadPosts(true);
      } else if (state.section === "settings" && !state.appPaths) {
        try {
          state.appPaths = await invoke<[string, string, string, string]>("get_app_paths");
          render();
        } catch {
          // ignore
        }
      }
    });
  });

  document.getElementById("btn-sidebar-donate")?.addEventListener("click", () => {
    void invoke("open_donate_page");
  });

  wireThemeBox();
  wireLangPicker();

  document.getElementById("btn-logout")?.addEventListener("click", async () => {
    await invoke("logout");
    state.auth = null;
    state.profile = null;
    state.myPosts = [];
    state.favorites = [];
    state.posts = [];
    state.postsLoadedOnce = false;
    state.collections = [];
    state.activeCollectionId = null;
    render();
  });

  if (currentPreview) {
    wirePreviewModal(currentPreview);
  }
  wireUpdateModal();

  const container = document.getElementById("main-content")!;
  if (state.section === "home") {
    renderHomeSection(container);
  } else if (state.section === "posts") {
    renderPostsSection(container);
  } else if (state.section === "collections") {
    renderCollectionsSection(container);
  } else if (state.section === "account") {
    renderAccountSection(container);
  } else if (state.section === "upload") {
    renderUploadSection(container);
  } else if (state.section === "watermark") {
    renderWatermarkSection(container);
  } else {
    renderAppSettingsSection(container);
  }
}

interface WaifuCounterSlot {
  id: string;
  name: string;
  signX: number;
  signY: number;
  rot: number;
}

const WAIFU_ROSTER: WaifuCounterSlot[] = [
  { id: "kaguya", name: "Kaguya Shinomiya", signX: 80.1, signY: 35.0, rot: 2 },
  { id: "nazuna", name: "Nazuna Nanakusa", signX: 79.7, signY: 54.8, rot: 5 },
  { id: "mai", name: "Mai Sakurajima", signX: 25.4, signY: 39.3, rot: -1 },
  { id: "soifon", name: "Soi Fon", signX: 81.1, signY: 73.8, rot: -3 },
  { id: "misa", name: "Misa Amane", signX: 20.7, signY: 41.8, rot: -5 },
  { id: "naomi", name: "Naomi Misora", signX: 76.6, signY: 40.7, rot: 1 },
  { id: "yukino", name: "Yukino Yukinoshita", signX: 79.0, signY: 40.2, rot: 1 },
  { id: "frieren", name: "Frieren", signX: 50.5, signY: 67.4, rot: 0 },
  { id: "asuka", name: "Asuka Langley", signX: 77.2, signY: 40.4, rot: 0 },
  { id: "taiga", name: "Taiga Aisaka", signX: 49.5, signY: 82.1, rot: 0 },
];

let waifuRosterOffset = 0;

function getWaifuForSlot(slotIndex: number): WaifuCounterSlot {
  if (slotIndex === 0) return WAIFU_ROSTER[0]; // Kaguya Shinomiya always first!
  const others = WAIFU_ROSTER.slice(1);
  return others[(slotIndex - 1 + waifuRosterOffset) % others.length];
}

function renderWaifuDigitSvg(digit: string, index: number): string {
  const delay = (index * 0.19).toFixed(2);
  if (!/^\d$/.test(digit)) {
    return `<div class="waifu-digit waifu-placeholder" style="animation-delay:${delay}s">–</div>`;
  }
  const w = getWaifuForSlot(index);
  const animClass = `waifu-anim-${index % 4}`;
  return `
    <div class="waifu-digit ${animClass}" style="animation-delay:${delay}s" title="${esc(w.name)}">
      <div class="waifu-sprite-wrap">
        <img
          src="/counter/${esc(w.id)}.png"
          alt="${esc(w.name)}"
          class="waifu-sprite-img"
          draggable="false"
        />
        <span
          class="waifu-sign-digit"
          style="left:${w.signX}%; top:${w.signY}%; transform:translate(-50%, -50%) rotate(${w.rot}deg);"
        >${esc(digit)}</span>
      </div>
    </div>
  `;
}

function renderHomeSection(container: HTMLElement) {
  const countStr =
    state.homeTotalPosts !== null ? String(state.homeTotalPosts) : "--------";
  const formattedCount =
    state.homeTotalPosts !== null
      ? state.homeTotalPosts.toLocaleString(getLocale(currentLang()))
      : null;

  container.innerHTML = `
    <div class="home-shell">
      <div class="home-hero">
        <div class="home-logo-wrap">
          <div class="home-logo-glow"></div>
          <div class="home-logo-mark">${rust34LogoSvg()}</div>
        </div>

        <h1 class="home-title">Rust 34</h1>
        <p class="home-subtitle">${esc(tr("home_subtitle"))}</p>

        <div class="home-quick-links">
          <button type="button" class="home-link-btn" data-home-nav="posts">Posts</button>
          <span class="home-sep" aria-hidden="true"></span>
          <button type="button" class="home-link-btn" data-home-nav="collections">${esc(tr("nav_collections"))}</button>
          <span class="home-sep" aria-hidden="true"></span>
          <button type="button" class="home-link-btn" data-home-nav="account">My Account</button>
          <span class="home-sep desktop-only-nav" aria-hidden="true"></span>
          <button type="button" class="home-link-btn desktop-only-nav" data-home-nav="upload">Upload &amp; WD14</button>
          <span class="home-sep desktop-only-nav" aria-hidden="true"></span>
          <button type="button" class="home-link-btn desktop-only-nav" data-home-nav="watermark">${esc(tr("nav_watermark"))}</button>
        </div>

        <form class="home-search-form" id="home-search-form" autocomplete="off">
          <div class="autocomplete-wrap" style="flex:1;">
            <input
              id="home-search-input"
              class="search-input-clearable"
              type="text"
              placeholder="${esc(tr("home_search_placeholder"))}"
              value="${esc(state.homeSearchQuery)}"
              autocomplete="off"
            />
            <button
              type="button"
              id="btn-clear-home-search"
              class="search-clear-x"
              title="${esc(tr("clear_search"))}"
              aria-label="${esc(tr("clear_search"))}"
              style="display:${state.homeSearchQuery ? "flex" : "none"};"
            >×</button>
            <div id="home-autocomplete-box" class="autocomplete-list" style="display:${state.homeAutocomplete.length ? "block" : "none"};">
              ${state.homeAutocomplete
                .map(
                  (s) => `
                <div class="autocomplete-item" data-home-ac="${esc(s.value)}">
                  <span>${esc(s.value)}</span>
                  <span class="muted">${esc(s.label)}</span>
                </div>
              `
                )
                .join("")}
            </div>
          </div>
          <button type="submit" class="primary">${esc(tr("search"))}</button>
        </form>

        <div class="home-counter-label muted">
          ${
            formattedCount
              ? esc(tr("home_serving", { count: formattedCount }))
              : esc(tr("home_loading_count"))
          }
        </div>

        <div class="waifu-counter-row" id="waifu-counter-row" aria-label="${esc(countStr)}" title="Click to rotate waifus">
          ${countStr
            .split("")
            .map((ch, idx) => renderWaifuDigitSvg(ch, idx))
            .join("")}
        </div>
      </div>
    </div>
  `;

  if (state.homeTotalPosts === null) {
    void loadHomeTotalPosts();
  }

  document.getElementById("waifu-counter-row")?.addEventListener("click", () => {
    waifuRosterOffset = (waifuRosterOffset + 2) % (WAIFU_ROSTER.length - 1);
    render();
  });

  container.querySelectorAll<HTMLButtonElement>("[data-home-nav]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = btn.dataset.homeNav as MainSection;
      state.section = target;
      render();
      if (target === "posts" && !state.postsLoadedOnce) {
        await loadPosts(true);
      }
    });
  });

  const input = document.getElementById("home-search-input") as HTMLInputElement | null;
  const acBox = document.getElementById("home-autocomplete-box");
  const clearBtn = document.getElementById("btn-clear-home-search") as HTMLButtonElement | null;
  let homeAcTimer: number | null = null;

  const wireHomeAcItems = () => {
    acBox?.querySelectorAll<HTMLElement>("[data-home-ac]").forEach((item) => {
      item.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const val = item.dataset.homeAc;
        if (!val || !input) return;
        const parts = input.value.split(/\s+/);
        const last = parts[parts.length - 1] || "";
        const prefix = last.startsWith("-") ? "-" : "";
        parts[parts.length - 1] = prefix + val;
        input.value = parts.join(" ") + " ";
        state.homeSearchQuery = input.value;
        state.homeAutocomplete = [];
        if (acBox) acBox.style.display = "none";
        if (clearBtn) clearBtn.style.display = "flex";
        input.focus();
      });
    });
  };
  wireHomeAcItems();

  input?.addEventListener("input", () => {
    state.homeSearchQuery = input.value;
    if (clearBtn) clearBtn.style.display = input.value ? "flex" : "none";
    if (homeAcTimer) window.clearTimeout(homeAcTimer);
    const tokens = input.value.trimStart().split(/\s+/);
    const last = tokens[tokens.length - 1] || "";
    const rawTerm = last.startsWith("-") ? last.slice(1) : last;
    if (rawTerm.length < 2) {
      state.homeAutocomplete = [];
      if (acBox) acBox.style.display = "none";
      return;
    }
    homeAcTimer = window.setTimeout(async () => {
      try {
        const res = await invoke<TagSuggestion[]>("autocomplete_tags", { query: rawTerm });
        state.homeAutocomplete = res.slice(0, 8);
        if (acBox) {
          if (state.homeAutocomplete.length) {
            acBox.innerHTML = state.homeAutocomplete
              .map(
                (s) => `
                <div class="autocomplete-item" data-home-ac="${esc(s.value)}">
                  <span>${esc(s.value)}</span>
                  <span class="muted">${esc(s.label)}</span>
                </div>
              `
              )
              .join("");
            acBox.style.display = "block";
            wireHomeAcItems();
          } else {
            acBox.style.display = "none";
          }
        }
      } catch {
        // ignore
      }
    }, 180);
  });

  input?.addEventListener("blur", () => {
    setTimeout(() => {
      if (acBox) acBox.style.display = "none";
    }, 150);
  });

  clearBtn?.addEventListener("click", () => {
    state.homeSearchQuery = "";
    state.homeAutocomplete = [];
    if (input) {
      input.value = "";
      input.focus();
    }
    clearBtn.style.display = "none";
    if (acBox) acBox.style.display = "none";
  });

  document.getElementById("home-search-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = (input?.value || "").trim();
    state.homeSearchQuery = q;
    state.homeAutocomplete = [];
    state.postsQuery = q;
    recordRecentSearch(q);
    state.section = "posts";
    await loadPosts(true);
  });
}

function renderAppSettingsSection(container: HTMLElement) {
  const [dlDir, dataDir, osInfo, appVersion] = state.appPaths || ["…", "…", "…", "0.1.8"];
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>${esc(tr("nav_settings"))}</h2>
        <div class="muted">${esc(tr("settings_subtitle"))}</div>
      </div>
      <div style="display:flex; gap:8px; align-items:center;">
        <button id="btn-reset-ui">${esc(tr("reset_settings_btn"))}</button>
        <button id="btn-mobile-logout" class="danger mobile-only-btn">${esc(tr("logout"))}</button>
      </div>
    </div>

    ${state.settingsNotice ? `<div class="alert success">${esc(state.settingsNotice)}</div>` : ""}

    <div class="settings-grid">
      <div class="card">
        <h3 style="margin-bottom:12px;">Theme &amp; ${esc(tr("language"))}</h3>
        <div class="form-group">
          ${renderThemeBox()}
        </div>
        <div class="lang-row" style="margin-top:12px;">
          <label>${esc(tr("language"))}</label>
          ${renderLangPicker("down")}
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:10px;">${esc(tr("folders_title"))}</h3>
        <div class="form-group">
          <label>${esc(tr("downloads_folder_label"))}</label>
          <div class="path-row">
            <span class="path-text" title="${esc(dlDir)}">${esc(dlDir)}</span>
            <button id="btn-open-dl-dir" type="button" style="white-space:nowrap; padding:5px 10px;">${esc(tr("open_folder"))}</button>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>${esc(tr("data_folder_label"))}</label>
          <div class="path-row">
            <span class="path-text" title="${esc(dataDir)}">${esc(dataDir)}</span>
            <button id="btn-open-data-dir" type="button" style="white-space:nowrap; padding:5px 10px;">${esc(tr("open_folder"))}</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:8px;">${esc(tr("support_title"))}</h3>
        <p class="muted" style="margin-bottom:14px;">${esc(tr("report_bug_desc"))}</p>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button id="btn-report-bug" class="primary" type="button">${esc(tr("report_bug_btn"))}</button>
          <button id="btn-copy-diag" type="button">${esc(tr("copy_diag_btn"))}</button>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:8px;">♥ ${esc(tr("donate_title"))}</h3>
        <p class="muted" style="margin-bottom:14px;">${esc(tr("donate_desc"))}</p>
        <button id="btn-donate-paypal" class="primary" type="button">${esc(tr("donate_action"))}</button>
      </div>

      <div class="card">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:10px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <span class="brand-mark" style="width:40px; height:40px;">${rust34LogoSvg()}</span>
            <div>
              <h3 style="margin:0;">Rust 34 <span class="muted">v${esc(appVersion)}</span></h3>
              <div class="muted">${esc(osInfo)} · Rust + Tauri v2 + ONNX WD14</div>
            </div>
          </div>
          <button id="btn-check-updates" type="button" ${state.checkingUpdates ? "disabled" : ""}>
            ${state.checkingUpdates ? esc(tr("checking_updates")) : esc(tr("check_updates_btn"))}
          </button>
        </div>
        ${
          state.updateError
            ? `<div class="update-status-err">${esc(state.updateError)}</div>`
            : state.updateInfo
              ? state.updateInfo.update_available
                ? `<div class="update-status-avail"><button id="btn-open-update-popup" class="primary" type="button">${esc(tr("update_available_short", { ver: state.updateInfo.latest_version }))}</button></div>`
                : `<div class="update-status-ok">✓ ${esc(tr("up_to_date", { ver: state.updateInfo.current_version }))}</div>`
              : ""
        }
        <p class="muted">${esc(tr("about_desc"))}</p>
      </div>

      <div class="card settings-card">
        <h3>${esc(tr("booru_keys_title"))}</h3>
        <p class="muted" style="font-size:12px;">${esc(tr("booru_keys_desc"))}</p>
        <div class="field-group" style="margin-top:8px;">
          <label for="inp-gel-uid">Gelbooru User ID</label>
          <input id="inp-gel-uid" type="text" value="${esc(state.settings.gelbooru_user_id || "")}" placeholder="e.g. 123456" autocomplete="off" />
        </div>
        <div class="field-group">
          <label for="inp-gel-key">Gelbooru API Key (or paste &amp;api_key=...&amp;user_id=...)</label>
          <input id="inp-gel-key" type="password" value="${esc(state.settings.gelbooru_api_key || "")}" placeholder="Gelbooru API key" autocomplete="off" />
        </div>
        <div class="field-group" style="margin-top:8px;">
          <label for="inp-dan-user">Danbooru Username (optional)</label>
          <input id="inp-dan-user" type="text" value="${esc(state.settings.danbooru_username || "")}" placeholder="Danbooru login" autocomplete="off" />
        </div>
        <div class="field-group">
          <label for="inp-dan-key">Danbooru API Key (optional)</label>
          <input id="inp-dan-key" type="password" value="${esc(state.settings.danbooru_api_key || "")}" placeholder="Danbooru API key" autocomplete="off" />
        </div>
        <div style="margin-top:10px;">
          <button id="btn-save-booru-keys" class="primary" type="button">${esc(tr("save_settings"))}</button>
        </div>
      </div>
    </div>
  `;

  wireThemeBox();
  wireLangPicker();

  document.getElementById("btn-mobile-logout")?.addEventListener("click", async () => {
    await invoke("logout");
    state.auth = null;
    state.profile = null;
    state.myPosts = [];
    state.favorites = [];
    state.posts = [];
    state.postsLoadedOnce = false;
    state.collections = [];
    state.activeCollectionId = null;
    render();
  });

  document.getElementById("btn-open-dl-dir")?.addEventListener("click", () => {
    void invoke("open_downloads_folder");
  });
  document.getElementById("btn-open-data-dir")?.addEventListener("click", () => {
    void invoke("open_data_folder");
  });
  document.getElementById("btn-report-bug")?.addEventListener("click", () => {
    openExternalWithFallback("open_bug_report_page", "https://github.com/MiloCalise/Rust-34/issues");
  });
  document.getElementById("btn-donate-paypal")?.addEventListener("click", () => {
    openExternalWithFallback("open_donate_page", "https://paypal.me/milotavares");
  });
  document.getElementById("btn-check-updates")?.addEventListener("click", () => {
    void checkForUpdates(true);
  });
  document.getElementById("btn-open-update-popup")?.addEventListener("click", () => {
    state.showUpdateModal = true;
    render();
  });
  document.getElementById("btn-save-booru-keys")?.addEventListener("click", async () => {
    let gelUid = (document.getElementById("inp-gel-uid") as HTMLInputElement | null)?.value.trim() || "";
    let gelKey = (document.getElementById("inp-gel-key") as HTMLInputElement | null)?.value.trim() || "";
    if (gelKey.includes("api_key=") || gelKey.includes("user_id=")) {
      const mKey = gelKey.match(/api_key=([^&\s]+)/);
      const mUid = gelKey.match(/user_id=([^&\s]+)/);
      if (mKey) gelKey = decodeURIComponent(mKey[1]);
      if (mUid && !gelUid) gelUid = decodeURIComponent(mUid[1]);
    }
    const danUser = (document.getElementById("inp-dan-user") as HTMLInputElement | null)?.value.trim() || "";
    const danKey = (document.getElementById("inp-dan-key") as HTMLInputElement | null)?.value.trim() || "";
    state.settings = {
      ...state.settings,
      gelbooru_user_id: gelUid,
      gelbooru_api_key: gelKey,
      danbooru_username: danUser,
      danbooru_api_key: danKey,
    };
    await invoke("save_settings", { settings: state.settings }).catch(() => {});
    state.settingsNotice = tr("booru_keys_saved");
    render();
  });
  document.getElementById("btn-copy-diag")?.addEventListener("click", async () => {
    const diag = [
      `App: Rust 34 v${appVersion}`,
      `OS: ${osInfo}`,
      `Language: ${currentLang()}`,
      `Theme: ${state.settings.theme_mode} / ${state.settings.accent_color}`,
      `WD14 Model: ${state.settings.selected_model_id}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(diag);
      state.settingsNotice = tr("diag_copied");
      render();
    } catch {
      // ignore
    }
  });
  document.getElementById("btn-reset-ui")?.addEventListener("click", async () => {
    state.settings = {
      ...state.settings,
      language: "en",
      theme_mode: "system",
      accent_color: "purple",
      general_threshold: 0.35,
      character_threshold: 0.85,
    };
    document.documentElement.lang = "en";
    applyTheme();
    await invoke("save_settings", { settings: state.settings }).catch(() => {});
    state.settingsNotice = tr("reset_done");
    render();
  });
}

let prefetchedGlobalRandom: R34Post | null = null;
let globalRandomPrefetchInFlight: Promise<R34Post | null> | null = null;

function prefetchGlobalRandom(): Promise<R34Post | null> {
  if (prefetchedGlobalRandom) return Promise.resolve(prefetchedGlobalRandom);
  if (globalRandomPrefetchInFlight) return globalRandomPrefetchInFlight;
  globalRandomPrefetchInFlight = (async () => {
    try {
      const total = state.homeTotalPosts && state.homeTotalPosts > 0 ? state.homeTotalPosts : 16900000;
      const post = await invoke<R34Post>("get_random_post", {
        tags: "",
        totalCount: state.postsSource === "rule34" ? total : 0,
        mediaFilter: "all",
        excludeIds: [],
        source: state.postsSource,
      });
      prefetchedGlobalRandom = post;
      if (!isVideoUrl(post.file_url)) {
        const preload = new Image();
        preload.src = post.file_url || post.sample_url;
      }
      return post;
    } catch {
      return null;
    } finally {
      globalRandomPrefetchInFlight = null;
    }
  })();
  return globalRandomPrefetchInFlight;
}

function renderPostsSection(container: HTMLElement) {
  const visiblePosts = applyClientMediaFilter(state.posts);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Posts</h2>
        <div class="muted">${esc(tr("posts_subtitle", { page: state.postsPage + 1, count: visiblePosts.length }))}</div>
      </div>
      <div style="display:flex; gap:8px; align-items:center;">
        <button
          id="btn-sfw-blur"
          type="button"
          data-sfw-blur-btn
          class="${sfwBlurEnabled ? "primary" : ""}"
          title="${esc(tr("sfw_blur_tooltip"))}"
          aria-label="${esc(tr("sfw_blur_tooltip"))}"
          style="padding:7px 10px; display:inline-flex; align-items:center;"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
        </button>
        <button id="btn-random-post" type="button">${esc(tr("auto_rand"))}</button>
        <button id="btn-refresh-posts">${esc(tr("refresh"))}</button>
      </div>
    </div>

    <div class="search-bar">
      <div class="autocomplete-wrap">
        <input
          id="inp-posts-search"
          class="search-input-clearable"
          type="text"
          value="${esc(state.postsQuery)}"
          placeholder="${esc(tr("search_placeholder"))}"
          autocomplete="off"
        />
        <button
          id="btn-posts-clear-x"
          type="button"
          class="search-clear-x"
          title="${esc(tr("clear_search"))}"
          style="display:${state.postsQuery ? "flex" : "none"};"
        >×</button>
        <div id="posts-ac-list" class="autocomplete-list" style="display:none;"></div>
      </div>
      <button id="btn-posts-search" class="primary">${esc(tr("search"))}</button>
      ${
        state.postsQuery.trim()
          ? `<button id="btn-pin-current-search" type="button" class="${(state.settings.pinned_tags || []).includes(state.postsQuery.trim()) ? "primary" : ""}" title="${esc(tr("pin_search"))}">★</button>`
          : ""
      }
      ${state.postsQuery ? `<button id="btn-posts-clear">${esc(tr("clear"))}</button>` : ""}
    </div>

    ${(() => {
      const pinned = state.settings.pinned_tags || [];
      const recent = (state.settings.recent_searches || []).filter((r) => !pinned.includes(r)).slice(0, 6);
      if (!pinned.length && !recent.length) return "";
      return `
        <div class="quick-tags-bar">
          ${pinned
            .map(
              (tag) => `
            <span class="quick-tag-pill pinned">
              <button type="button" class="quick-tag-go" data-quick-search="${esc(tag)}">★ ${esc(tag)}</button>
              <button type="button" class="quick-tag-unpin" data-unpin-tag="${esc(tag)}" title="Remove">×</button>
            </span>
          `
            )
            .join("")}
          ${recent
            .map(
              (tag) => `
            <button type="button" class="quick-tag-pill recent" data-quick-search="${esc(tag)}">${esc(tag)}</button>
          `
            )
            .join("")}
        </div>
      `;
    })()}

    <div class="filters-bar">
      <div class="filter-group">
        <label for="flt-source">${esc(tr("source_label_filter"))}</label>
        <select id="flt-source">
          <option value="rule34" ${state.postsSource === "rule34" ? "selected" : ""}>Rule34</option>
          <option value="danbooru" ${state.postsSource === "danbooru" ? "selected" : ""}>Danbooru</option>
          <option value="safebooru" ${state.postsSource === "safebooru" ? "selected" : ""}>Safebooru</option>
          <option value="gelbooru" ${state.postsSource === "gelbooru" ? "selected" : ""}>Gelbooru</option>
        </select>
      </div>

      <div class="filter-group">
        <label for="flt-media">${esc(tr("media"))}</label>
        <select id="flt-media">
          <option value="all" ${state.postsMediaFilter === "all" ? "selected" : ""}>${esc(tr("media_all"))}</option>
          <option value="image" ${state.postsMediaFilter === "image" ? "selected" : ""}>${esc(tr("media_images"))}</option>
          <option value="gif" ${state.postsMediaFilter === "gif" ? "selected" : ""}>${esc(tr("media_gif"))}</option>
          <option value="video" ${state.postsMediaFilter === "video" ? "selected" : ""}>${esc(tr("media_videos"))}</option>
        </select>
      </div>

      <div class="filter-group">
        <label for="flt-rating">${esc(tr("rating"))}</label>
        <select id="flt-rating">
          <option value="all" ${state.postsRatingFilter === "all" ? "selected" : ""}>${esc(tr("rating_all"))}</option>
          <option value="safe" ${state.postsRatingFilter === "safe" ? "selected" : ""}>Safe (s)</option>
          <option value="questionable" ${state.postsRatingFilter === "questionable" ? "selected" : ""}>Questionable (q)</option>
          <option value="explicit" ${state.postsRatingFilter === "explicit" ? "selected" : ""}>Explicit (e)</option>
        </select>
      </div>

      <div class="filter-group">
        <label for="flt-sort">${esc(tr("sort"))}</label>
        <select id="flt-sort">
          <option value="recent" ${state.postsSortFilter === "recent" ? "selected" : ""}>${esc(tr("sort_recent"))}</option>
          <option value="score_desc" ${state.postsSortFilter === "score_desc" ? "selected" : ""}>${esc(tr("sort_score_desc"))}</option>
          <option value="score_asc" ${state.postsSortFilter === "score_asc" ? "selected" : ""}>${esc(tr("sort_score_asc"))}</option>
        </select>
      </div>

      <div class="filter-group">
        <label for="flt-limit">${esc(tr("per_page"))}</label>
        <select id="flt-limit">
          <option value="60" ${state.postsLimit === 60 ? "selected" : ""}>60</option>
          <option value="120" ${state.postsLimit === 120 ? "selected" : ""}>120</option>
          <option value="200" ${state.postsLimit === 200 ? "selected" : ""}>200</option>
        </select>
      </div>

      <div class="filter-group">
        <label for="flt-ai">AI</label>
        <select id="flt-ai">
          <option value="on" ${state.postsAiFilter === "on" ? "selected" : ""}>${esc(tr("ai_all"))}</option>
          <option value="off" ${state.postsAiFilter === "off" ? "selected" : ""}>${esc(tr("ai_off"))}</option>
          <option value="only" ${state.postsAiFilter === "only" ? "selected" : ""}>${esc(tr("ai_only"))}</option>
        </select>
      </div>
    </div>

    <div id="posts-results"></div>

    <div class="pagination">
      ${(() => {
        const cur = state.postsPage; // 0-indexed
        const effectiveLimit =
          state.postsSource === "safebooru" || state.postsSource === "gelbooru"
            ? Math.min(state.postsLimit, 100)
            : state.postsLimit;
        const maxApiPages = effectiveLimit > 100 ? 1000 : 2001;
        const totalPages =
          state.postsTotalCount !== null
            ? Math.max(1, Math.min(Math.ceil(state.postsTotalCount / effectiveLimit), maxApiPages))
            : null;
        const lastIdx = totalPages !== null ? totalPages - 1 : null;
        const canNext =
          !state.loadingPosts &&
          (lastIdx !== null ? cur < lastIdx : state.posts.length >= effectiveLimit);

        // Build page buttons: always include 0 (Page 1), neighbors around cur, and lastIdx (Last page)
        const pages = new Set<number>([0, cur]);
        if (cur - 1 >= 0) pages.add(cur - 1);
        if (lastIdx !== null) {
          if (cur + 1 <= lastIdx) pages.add(cur + 1);
          pages.add(lastIdx);
        } else if (state.posts.length >= state.postsLimit) {
          pages.add(cur + 1);
        }
        const sorted = Array.from(pages).sort((a, b) => a - b);

        let pageBtns = "";
        for (let i = 0; i < sorted.length; i++) {
          const p = sorted[i];
          if (i > 0 && p - sorted[i - 1] > 1) {
            pageBtns += `<span class="pagination-ellipsis muted">…</span>`;
          }
          pageBtns += `<button type="button" class="page-num-btn ${p === cur ? "primary" : ""}" data-goto-page="${p}" ${state.loadingPosts ? "disabled" : ""}>${p + 1}</button>`;
        }

        return `
          <button id="btn-prev-page" ${cur === 0 || state.loadingPosts ? "disabled" : ""}>${esc(tr("prev_page"))}</button>
          <div class="pagination-numbers">${pageBtns}</div>
          <button id="btn-next-page" ${!canNext ? "disabled" : ""}>${esc(tr("next_page"))}</button>
        `;
      })()}
    </div>
  `;

  const resultsEl = document.getElementById("posts-results")!;
  if (state.loadingPosts) {
    resultsEl.innerHTML = `<div class="card">${esc(tr("loading_posts"))}</div>`;
  } else if (state.postsError) {
    resultsEl.innerHTML = `<div class="alert error">${esc(state.postsError)}</div>`;
  } else {
    renderPostsGrid(
      resultsEl,
      visiblePosts,
      tr("no_posts_found"),
      false,
      buildEffectivePostsQuery(),
      state.postsMediaFilter,
      state.postsPage,
      state.postsLimit
    );
  }

  // Search input + live autocomplete on last token
  const searchInput = document.getElementById("inp-posts-search") as HTMLInputElement;
  const acList = document.getElementById("posts-ac-list")!;
  const clearXBtn = document.getElementById("btn-posts-clear-x") as HTMLButtonElement | null;

  const triggerSearch = () => {
    state.postsQuery = searchInput.value.trim();
    recordRecentSearch(state.postsQuery);
    acList.style.display = "none";
    loadPosts(true);
  };

  document.getElementById("btn-sfw-blur")?.addEventListener("click", toggleSfwBlur);

  document.getElementById("btn-pin-current-search")?.addEventListener("click", () => {
    togglePinTag(state.postsQuery);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-quick-search]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = btn.dataset.quickSearch || "";
      state.postsQuery = q;
      recordRecentSearch(q);
      loadPosts(true);
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-unpin-tag]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const q = btn.dataset.unpinTag || "";
      togglePinTag(q);
    });
  });

  clearXBtn?.addEventListener("click", () => {
    state.postsQuery = "";
    searchInput.value = "";
    clearXBtn.style.display = "none";
    acList.style.display = "none";
    searchInput.focus();
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      triggerSearch();
    }
  });

  searchInput.addEventListener("input", () => {
    state.postsQuery = searchInput.value;
    if (clearXBtn) clearXBtn.style.display = searchInput.value ? "flex" : "none";
    if (autocompleteTimer) window.clearTimeout(autocompleteTimer);

    const parts = searchInput.value.split(/\s+/);
    const rawLast = parts[parts.length - 1] || "";
    const isNegated = rawLast.startsWith("-");
    const queryToken = isNegated ? rawLast.slice(1) : rawLast;

    if (queryToken.length < 2) {
      acList.style.display = "none";
      return;
    }

    autocompleteTimer = window.setTimeout(async () => {
      try {
        const items = await invoke<TagSuggestion[]>("autocomplete_tags", {
          query: queryToken,
          source: state.postsSource,
        });
        if (!items.length) {
          acList.style.display = "none";
          return;
        }
        acList.innerHTML = items
          .slice(0, 12)
          .map(
            (item) =>
              `<div class="autocomplete-item" data-posts-ac="${esc(item.value)}">
                <span>${isNegated ? "-" : ""}${esc(item.value)}</span>
                <span class="muted">${esc(item.label)}</span>
              </div>`
          )
          .join("");
        acList.style.display = "block";
        acList.querySelectorAll<HTMLElement>("[data-posts-ac]").forEach((row) => {
          row.addEventListener("click", () => {
            const chosen = (isNegated ? "-" : "") + row.dataset.postsAc!;
            parts[parts.length - 1] = chosen;
            searchInput.value = parts.join(" ") + " ";
            state.postsQuery = searchInput.value;
            acList.style.display = "none";
            searchInput.focus();
          });
        });
      } catch {
        acList.style.display = "none";
      }
    }, 200);
  });

  document.getElementById("btn-posts-search")?.addEventListener("click", triggerSearch);
  document.getElementById("btn-random-post")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    if (btn.disabled) return;

    // Instant path: if a random post is already prefetched, open it immediately with 0 ms wait!
    if (prefetchedGlobalRandom) {
      const post = prefetchedGlobalRandom;
      prefetchedGlobalRandom = null;
      openPreview([post], 0, "", "all", 0, 60);
      void prefetchGlobalRandom();
      return;
    }

    btn.disabled = true;
    const origText = btn.textContent || tr("auto_rand");
    btn.textContent = "…";
    try {
      const post = await prefetchGlobalRandom();
      if (post) {
        prefetchedGlobalRandom = null;
        openPreview([post], 0, "", "all", 0, 60);
        void prefetchGlobalRandom();
      } else {
        throw new Error("Unable to fetch a random post.");
      }
    } catch (err) {
      state.postsError = String(err);
      render();
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  });

  document.getElementById("btn-refresh-posts")?.addEventListener("click", () => loadPosts(false));
  document.getElementById("btn-posts-clear")?.addEventListener("click", () => {
    state.postsQuery = "";
    loadPosts(true);
  });

  document.getElementById("flt-source")?.addEventListener("change", (e) => {
    state.postsSource = (e.target as HTMLSelectElement).value as BooruSource;
    prefetchedGlobalRandom = null;
    loadPosts(true);
  });
  document.getElementById("flt-media")?.addEventListener("change", (e) => {
    state.postsMediaFilter = (e.target as HTMLSelectElement).value as MediaFilter;
    loadPosts(true);
  });
  document.getElementById("flt-rating")?.addEventListener("change", (e) => {
    state.postsRatingFilter = (e.target as HTMLSelectElement).value as RatingFilter;
    loadPosts(true);
  });
  document.getElementById("flt-sort")?.addEventListener("change", (e) => {
    state.postsSortFilter = (e.target as HTMLSelectElement).value as SortFilter;
    loadPosts(true);
  });
  document.getElementById("flt-limit")?.addEventListener("change", (e) => {
    state.postsLimit = Number((e.target as HTMLSelectElement).value) || 60;
    loadPosts(true);
  });
  document.getElementById("flt-ai")?.addEventListener("change", (e) => {
    state.postsAiFilter = (e.target as HTMLSelectElement).value as AiFilter;
    loadPosts(true);
  });

  document.getElementById("btn-prev-page")?.addEventListener("click", () => {
    if (state.postsPage > 0) {
      state.postsPage -= 1;
      loadPosts(false);
    }
  });
  document.getElementById("btn-next-page")?.addEventListener("click", () => {
    state.postsPage += 1;
    loadPosts(false);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-goto-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.gotoPage);
      if (!Number.isNaN(target) && target !== state.postsPage) {
        state.postsPage = target;
        loadPosts(false);
      }
    });
  });
}

function renderAccountSection(container: HTMLElement) {
  const p = state.profile;
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>My Account</h2>
        <div class="muted">${esc(tr("account_subtitle"))}</div>
      </div>
      <div style="display:flex; gap:8px;">
        <button id="btn-open-site-account">${esc(tr("open_options_site"))}</button>
        <button id="btn-refresh-account" class="primary">${esc(tr("refresh"))}</button>
      </div>
    </div>

    <div class="tabs">
      <button class="tab-btn ${state.accountTab === "overview" ? "active" : ""}" data-tab="overview">${esc(tr("tab_overview"))}</button>
      <button class="tab-btn ${state.accountTab === "my-posts" ? "active" : ""}" data-tab="my-posts">${esc(tr("tab_my_posts", { count: p?.posts_count ?? "…" }))}</button>
      <button class="tab-btn ${state.accountTab === "favorites" ? "active" : ""}" data-tab="favorites">${esc(tr("tab_favorites", { count: p?.favorites_count ?? "…" }))}</button>
      <button class="tab-btn ${state.accountTab === "settings" ? "active" : ""}" data-tab="settings">${esc(tr("tab_settings"))}</button>
    </div>

    <div id="account-tab-body"></div>
  `;

  document.getElementById("btn-open-site-account")?.addEventListener("click", () => {
    invoke("open_rule34_account_page");
  });
  document.getElementById("btn-refresh-account")?.addEventListener("click", async () => {
    await refreshAccountData();
    if (state.accountTab === "my-posts") await loadMyPosts();
    if (state.accountTab === "favorites") await loadFavorites();
  });

  container.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.accountTab = btn.dataset.tab as AccountTab;
      render();
      if (state.accountTab === "my-posts" && state.myPosts.length === 0) {
        await loadMyPosts();
      } else if (state.accountTab === "favorites" && state.favorites.length === 0) {
        await loadFavorites();
      }
    });
  });

  const body = document.getElementById("account-tab-body")!;
  if (state.accountTab === "overview") {
    body.innerHTML = `
      <div class="stats-grid">
        <div class="card">
          <div class="stat-label">${esc(tr("stat_user"))}</div>
          <div class="stat-value">${esc(p?.username || state.auth?.username || "—")}</div>
          <div class="muted">User ID #${esc(state.auth?.user_id || "")}</div>
        </div>
        <div class="card">
          <div class="stat-label">${esc(tr("stat_api_status"))}</div>
          <div class="stat-value" style="font-size:17px; margin-top:10px;">${esc(tr("api_connected"))}</div>
        </div>
        <div class="card">
          <div class="stat-label">${esc(tr("stat_my_posts"))}</div>
          <div class="stat-value">${p ? p.posts_count : "…"}</div>
        </div>
        <div class="card">
          <div class="stat-label">${esc(tr("stat_favorites"))}</div>
          <div class="stat-value">${p ? p.favorites_count : "…"}</div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:8px;">${esc(tr("quick_actions"))}</h3>
        <p class="muted" style="margin-bottom:14px;">
          ${esc(tr("quick_actions_desc"))}
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="primary desktop-only-nav" id="btn-go-upload">${esc(tr("btn_go_upload"))}</button>
          <button id="btn-go-posts">${esc(tr("btn_go_posts"))}</button>
          <button id="btn-go-myposts">${esc(tr("btn_go_myposts"))}</button>
          <button id="btn-go-favs">${esc(tr("btn_go_favs"))}</button>
        </div>
      </div>
    `;
    document.getElementById("btn-go-upload")?.addEventListener("click", () => {
      state.section = "upload";
      render();
    });
    document.getElementById("btn-go-posts")?.addEventListener("click", () => {
      state.section = "posts";
      render();
    });
    document.getElementById("btn-go-myposts")?.addEventListener("click", async () => {
      state.accountTab = "my-posts";
      render();
      await loadMyPosts();
    });
    document.getElementById("btn-go-favs")?.addEventListener("click", async () => {
      state.accountTab = "favorites";
      render();
      await loadFavorites();
    });
  } else if (state.accountTab === "my-posts") {
    renderPostsGrid(
      body,
      state.myPosts,
      tr("empty_my_posts"),
      true,
      state.auth?.username ? `user:${state.auth.username}` : "",
      "all",
      0,
      40
    );
  } else if (state.accountTab === "favorites") {
    renderPostsGrid(
      body,
      state.favorites,
      tr("empty_favorites"),
      true,
      state.auth?.user_id ? `fav:${state.auth.user_id}` : "",
      "all",
      0,
      40
    );
  } else {
    renderSettingsTab(body);
  }
}

function renderPostsGrid(
  container: HTMLElement,
  rawPosts: R34Post[],
  emptyMsg: string,
  applyBlacklist: boolean,
  sourceQuery: string,
  sourceMediaFilter: string,
  sourcePage: number,
  sourceLimit: number
) {
  if (state.loadingGrid && applyBlacklist) {
    container.innerHTML = `<div class="card">${esc(tr("loading_api"))}</div>`;
    return;
  }
  if (state.gridError && applyBlacklist) {
    container.innerHTML = `<div class="alert error">${esc(state.gridError)}</div>`;
    return;
  }

  const posts = applyBlacklist ? filterBlacklisted(rawPosts) : rawPosts;
  if (posts.length === 0) {
    container.innerHTML = `<div class="card muted">${esc(emptyMsg)}</div>`;
    return;
  }

  container.innerHTML = `
    <div class="posts-grid">
      ${posts
        .map((post, idx) => {
          const mediaType = isVideoUrl(post.file_url)
            ? "VIDEO"
            : isGifUrl(post.file_url)
              ? "GIF"
              : "";
          const isSaved = state.collections.some((c) => c.posts.some((p) => samePost(p, post)));
          return `
            <div class="post-card" data-post-idx="${idx}">
              <div class="post-thumb-wrap">
                <img src="${esc(post.preview_url || post.sample_url)}" loading="lazy" alt="Post #${post.id}" />
                <button
                  type="button"
                  class="post-col-btn ${isSaved ? "saved" : ""}"
                  data-grid-col-idx="${idx}"
                  data-grid-col-pid="${post.id}"
                  title="${esc(tr("save_to_collection"))}"
                >${isSaved ? "★" : "☆"}</button>
                ${mediaType ? `<span class="media-badge">${mediaType}</span>` : ""}
              </div>
              <div class="post-meta">
                <span>#${post.id}</span>
                <span>★ ${post.score}</span>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>("[data-grid-col-idx]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.gridColIdx);
      if (!Number.isNaN(idx) && posts[idx]) {
        openGridCollectionPopover(posts[idx], btn);
      }
    });
  });

  container.querySelectorAll<HTMLElement>("[data-post-idx]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-grid-col-idx]")) return;
      const idx = Number(card.dataset.postIdx);
      if (!Number.isNaN(idx) && posts[idx]) {
        closeGridCollectionPopover();
        openPreview(posts, idx, sourceQuery, sourceMediaFilter, sourcePage, sourceLimit);
      }
    });
  });
}

let activeGridPopoverPostId: number | null = null;

function closeGridCollectionPopover() {
  activeGridPopoverPostId = null;
  document.getElementById("grid-col-popover")?.remove();
}

function refreshGridStarBadges() {
  document.querySelectorAll<HTMLButtonElement>("[data-grid-col-pid]").forEach((btn) => {
    const pid = Number(btn.dataset.gridColPid);
    const saved = state.collections.some((c) => c.posts.some((p) => p.id === pid));
    btn.classList.toggle("saved", saved);
    btn.textContent = saved ? "★" : "☆";
  });
}

function openGridCollectionPopover(post: R34Post, anchor: HTMLElement) {
  if (activeGridPopoverPostId === post.id && document.getElementById("grid-col-popover")) {
    closeGridCollectionPopover();
    return;
  }
  closeGridCollectionPopover();
  activeGridPopoverPostId = post.id;

  const pop = document.createElement("div");
  pop.id = "grid-col-popover";
  pop.className = "col-popover grid-col-popover";

  const renderPop = () => {
    pop.innerHTML = `
      <div class="auto-popover-title">${esc(tr("save_to_collection"))}</div>
      <div class="col-popover-list">
        ${
          state.collections.length
            ? state.collections
                .map((col) => {
                  const has = col.posts.some((p) => samePost(p, post));
                  return `
                    <button type="button" class="col-popover-item ${has ? "active" : ""}" data-gcol-id="${esc(col.id)}">
                      <span class="col-check">${has ? "✓" : ""}</span>
                      <span class="col-item-name">${esc(col.name)}</span>
                      <span class="muted">${col.posts.length}</span>
                    </button>
                  `;
                })
                .join("")
            : `<div class="muted" style="font-size:11px; padding:4px 2px;">${esc(tr("collections_empty"))}</div>`
        }
      </div>
      <form class="col-quick-create" id="grid-col-create-form">
        <input id="grid-col-new-input" type="text" placeholder="${esc(tr("new_collection_placeholder"))}" autocomplete="off" />
        <button type="submit" class="primary">+</button>
      </form>
    `;

    pop.querySelectorAll<HTMLButtonElement>("[data-gcol-id]").forEach((b) => {
      b.addEventListener("click", async () => {
        const colId = b.dataset.gcolId;
        if (!colId) return;
        try {
          state.collections = await invoke<PostCollection[]>("toggle_post_in_collection", {
            collectionId: colId,
            post,
          });
          refreshGridStarBadges();
          const badge = document.querySelector<HTMLElement>('.nav-btn[data-nav="collections"] .badge');
          if (badge) badge.textContent = String(state.collections.length);
          renderPop();
        } catch {
          // ignore
        }
      });
    });

    pop.querySelector("#grid-col-create-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = pop.querySelector<HTMLInputElement>("#grid-col-new-input");
      const name = (input?.value || "").trim();
      if (!name) return;
      try {
        const cols = await invoke<PostCollection[]>("create_collection", { name });
        const created = cols[0];
        if (created) {
          state.collections = await invoke<PostCollection[]>("toggle_post_in_collection", {
            collectionId: created.id,
            post,
          });
        } else {
          state.collections = cols;
        }
        refreshGridStarBadges();
        const badge = document.querySelector<HTMLElement>('.nav-btn[data-nav="collections"] .badge');
        if (badge) badge.textContent = String(state.collections.length);
        renderPop();
      } catch {
        // ignore
      }
    });
  };

  pop.addEventListener("click", (e) => e.stopPropagation());
  renderPop();
  document.body.appendChild(pop);

  const rect = anchor.getBoundingClientRect();
  const popW = 240;
  const popH = Math.min(300, pop.offsetHeight || 220);
  let left = rect.left;
  if (left + popW > window.innerWidth - 10) {
    left = Math.max(10, window.innerWidth - popW - 10);
  }
  let top = rect.bottom + 6;
  if (top + popH > window.innerHeight - 10) {
    top = Math.max(10, rect.top - popH - 6);
  }
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function renderSettingsTab(container: HTMLElement) {
  container.innerHTML = `
    <div class="card" style="max-width:680px;">
      <h3 style="margin-bottom:10px;">${esc(tr("local_blacklist"))}</h3>
      <p class="muted" style="margin-bottom:10px;">
        ${esc(tr("blacklist_desc"))}
      </p>
      <div class="form-group">
        <textarea id="inp-blacklist" rows="4" placeholder="ex: gore scat">${esc(state.settings.blacklist.join(" "))}</textarea>
      </div>

      <h3 style="margin:16px 0 10px;">${esc(tr("wd14_defaults"))}</h3>
      <div class="form-row">
        <div class="form-group">
          <label for="inp-gen-th">${esc(tr("general_threshold", { val: state.settings.general_threshold.toFixed(2) }))}</label>
          <input id="inp-gen-th" type="range" min="0.1" max="0.9" step="0.05" value="${state.settings.general_threshold}" />
        </div>
        <div class="form-group">
          <label for="inp-char-th">${esc(tr("character_threshold", { val: state.settings.character_threshold.toFixed(2) }))}</label>
          <input id="inp-char-th" type="range" min="0.2" max="0.95" step="0.05" value="${state.settings.character_threshold}" />
        </div>
      </div>

      <button id="btn-save-settings" class="primary">${esc(tr("save_settings"))}</button>
      <span id="settings-saved-msg" class="muted" style="margin-left:10px;"></span>
    </div>
  `;

  document.getElementById("btn-save-settings")?.addEventListener("click", async () => {
    const raw = (document.getElementById("inp-blacklist") as HTMLTextAreaElement).value;
    const blacklist = raw
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const general_threshold = parseFloat((document.getElementById("inp-gen-th") as HTMLInputElement).value);
    const character_threshold = parseFloat((document.getElementById("inp-char-th") as HTMLInputElement).value);

    state.settings = {
      ...state.settings,
      blacklist,
      general_threshold,
      character_threshold,
    };

    await invoke("save_settings", { settings: state.settings });
    const msg = document.getElementById("settings-saved-msg");
    if (msg) msg.textContent = tr("settings_saved");
  });
}

const RENAMER_GENERIC_TAGS = new Set([
  "1girl", "1boy", "2girls", "2boys", "multiple_girls", "multiple_boys",
  "solo", "solo_focus", "looking_at_viewer", "looking_back", "looking_away",
  "simple_background", "white_background", "grey_background", "transparent_background",
  "upper_body", "lower_body", "full_body", "cowboy_shot", "portrait", "close-up",
  "highres", "absurdres", "lowres", "commentary_request", "english_text", "japanese_text",
  "signature", "watermark", "artist_name", "dated", "border", "white_border",
  "blush", "open_mouth", "closed_mouth", "parted_lips", "eyelashes", "long_hair",
  "short_hair", "medium_hair", "very_long_hair", "bangs", "hair_between_eyes",
  "breasts", "medium_breasts", "large_breasts", "small_breasts", "flat_chest",
  "cleavage", "navel", "thighs", "bare_shoulders", "collarbone", "fingers",
]);

function cleanRenamerToken(raw: string): string {
  // Strip _(series) suffix from character tags for concise filenames
  const stripped = raw.replace(/_\([^)]+\)$/, "").replace(/\([^)]+\)$/, "");
  return stripped
    .trim()
    .toLowerCase()
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "")
    .replace(/\s+/g, "_");
}

function computeRenamerStems(): Record<string, string> {
  const sep = state.renSeparator;
  const padLen = Math.max(3, String(state.renItems.length).length);
  const cleanPrefix = cleanRenamerToken(state.renPrefix);
  const usedCounts = new Map<string, number>();
  const result: Record<string, string> = {};

  state.renItems.forEach((item, idx) => {
    const manual = state.renCustomStems[item.path];
    if (manual !== undefined && manual.trim().length > 0) {
      result[item.path] = manual.trim();
      return;
    }

    const parts: string[] = [];
    const primaryChar = item.character_tags.length > 0 ? cleanRenamerToken(item.character_tags[0]) : "";
    const filteredGeneral = item.general_tags
      .filter((tag) => !state.renFilterGeneric || !RENAMER_GENERIC_TAGS.has(tag))
      .slice(0, state.renMaxTags)
      .map(cleanRenamerToken)
      .filter(Boolean);

    if (state.renPattern === "char_tags") {
      if (primaryChar) parts.push(primaryChar);
      else if (cleanPrefix) parts.push(cleanPrefix);
      parts.push(...filteredGeneral);
    } else if (state.renPattern === "char_only") {
      if (primaryChar) parts.push(primaryChar);
      else if (cleanPrefix) parts.push(cleanPrefix);
      else if (filteredGeneral.length) parts.push(filteredGeneral[0]);
    } else if (state.renPattern === "prefix_tags") {
      if (cleanPrefix) parts.push(cleanPrefix);
      else if (primaryChar) parts.push(primaryChar);
      parts.push(...filteredGeneral);
    } else if (state.renPattern === "prefix_only") {
      if (cleanPrefix) parts.push(cleanPrefix);
      else if (primaryChar) parts.push(primaryChar);
    } else if (state.renPattern === "tags_only") {
      parts.push(...filteredGeneral);
      if (parts.length === 0 && primaryChar) parts.push(primaryChar);
    }

    if (state.renIncludeRating && item.rating) {
      parts.push(item.rating);
    }

    // Deduplicate consecutive/repeated tokens
    const deduped: string[] = [];
    for (const p of parts) {
      if (p && !deduped.includes(p)) deduped.push(p);
    }

    let base = deduped.join(sep);
    if (!base) base = cleanPrefix || "image";
    // Replace internal underscores with chosen separator if not "_"
    if (sep !== "_") {
      base = base.replace(/_/g, sep);
    }
    if (base.length > 140) base = base.slice(0, 140);

    const num = String(idx + 1).padStart(padLen, "0");
    let candidate = `${base}${sep}${num}`;
    const key = `${candidate.toLowerCase()}.${item.ext.toLowerCase()}`;
    const seen = usedCounts.get(key) || 0;
    usedCounts.set(key, seen + 1);
    if (seen > 0) {
      candidate = `${candidate}${sep}${seen + 1}`;
    }
    result[item.path] = candidate;
  });

  return result;
}

function renderUploadSection(container: HTMLElement) {
  const activeModel = state.models.find((m) => m.id === state.settings.selected_model_id) || state.models[0];

  const headerHtml = `
    <div class="page-header">
      <div>
        <h2>${esc(tr("upload_title"))}</h2>
        <div class="muted">${esc(state.uploadTab === "renamer" ? tr("ren_subtitle") : tr("upload_subtitle"))}</div>
      </div>
    </div>
    <div class="tabs" style="margin-bottom:16px;">
      <button type="button" class="tab-btn ${state.uploadTab === "tagger" ? "active" : ""}" data-upload-tab="tagger">
        ${esc(tr("upload_tab_tagger"))}
      </button>
      <button type="button" class="tab-btn ${state.uploadTab === "renamer" ? "active" : ""}" data-upload-tab="renamer">
        ${esc(tr("upload_tab_renamer"))}
      </button>
    </div>
  `;

  if (state.uploadTab === "renamer") {
    renderRenamerSubtab(container, headerHtml, activeModel);
    return;
  }

  container.innerHTML = `
    ${headerHtml}

    <div class="upload-layout">
      <!-- Left column: File drop + WD14 AI Tagger -->
      <div style="display:flex; flex-direction:column; gap:16px;">
        <div class="card">
          <div class="dropzone" id="dropzone">
            <strong>${esc(tr("dropzone_title"))}</strong>
            <div class="muted" style="margin-top:4px;">${esc(tr("dropzone_sub"))}</div>
            <input id="file-input" type="file" accept="image/*,video/mp4,video/webm" style="display:none;" />
          </div>

          ${
            state.selectedFileDataUrl
              ? `
            <div class="preview-media">
              ${
                state.isVideoFile
                  ? `<video id="upload-preview-video" src="${state.selectedFileDataUrl}" controls loop muted></video>`
                  : `<img src="${state.selectedFileDataUrl}" alt="Preview" />`
              }
            </div>
            <div class="muted" style="margin-top:8px;">
              ${esc(tr("file_label"))} <strong>${esc(state.selectedFile?.name || "")}</strong>
              ${state.isVideoFile ? esc(tr("video_frame_note")) : ""}
            </div>
          `
              : ""
          }
        </div>

        <div class="card">
          <h3 style="margin-bottom:10px;">${esc(tr("wd14_box_title"))}</h3>
          <div class="form-group">
            <label for="sel-wd14-model">${esc(tr("wd14_model_label"))}</label>
            <select id="sel-wd14-model">
              ${state.models
                .map(
                  (m) =>
                    `<option value="${esc(m.id)}" ${m.id === activeModel?.id ? "selected" : ""}>
                      ${esc(m.name)} (${m.approx_size_mb} MB) ${m.downloaded ? esc(tr("model_ready")) : esc(tr("model_to_download"))}
                    </option>`
                )
                .join("")}
            </select>
            <div class="muted" style="margin-top:4px;">${esc(activeModel?.description || "")}</div>
          </div>

          <div style="display:flex; gap:10px; margin-bottom:10px;">
            ${
              activeModel && !activeModel.downloaded
                ? `<button id="btn-download-model" class="primary" ${state.downloadingModelId ? "disabled" : ""}>
                    ${state.downloadingModelId ? esc(tr("downloading")) : esc(tr("download_model", { name: activeModel.name }))}
                  </button>`
                : `<button id="btn-run-wd14" class="primary" ${!state.taggerFrameBase64 || state.runningTagger ? "disabled" : ""}>
                    ${state.runningTagger ? esc(tr("analyzing_onnx")) : esc(tr("analyze_wd14"))}
                  </button>`
            }
          </div>

          ${
            state.downloadingModelId
              ? `
            <div class="muted" id="wd14-progress-label">${esc(tr("preparing_download"))}</div>
            <div class="progress-bar"><div class="progress-fill" id="wd14-progress-fill" style="width:0%;"></div></div>
          `
              : ""
          }

          ${state.taggerError ? `<div class="alert error" style="margin-top:10px;">${esc(state.taggerError)}</div>` : ""}

          ${
            state.prediction
              ? `
            <hr class="divider" />
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong>${esc(tr("wd14_results", { ms: state.prediction.elapsed_ms }))}</strong>
              <button id="btn-apply-all-tags" class="primary" style="padding:5px 10px; font-size:12px;">${esc(tr("apply_all_tags"))}</button>
            </div>
            <div class="muted" style="margin-bottom:8px;">
              ${esc(tr("suggested_rating"))} <strong>${state.prediction.suggested_rating.toUpperCase()}</strong>
            </div>
            ${
              state.prediction.character_tags.length
                ? `<div class="muted">${esc(tr("characters_label"))}</div>
                   <div class="tag-chips" style="margin-bottom:10px;">
                     ${state.prediction.character_tags
                       .map(
                         (tag) =>
                           `<span class="chip character" data-add-tag="${esc(tag.name)}">+ ${esc(tag.name)} (${Math.round(tag.confidence * 100)}%)</span>`
                       )
                       .join("")}
                   </div>`
                : ""
            }
            <div class="muted">${esc(tr("general_tags_label", { count: state.prediction.general_tags.length }))}</div>
            <div class="tag-chips">
              ${state.prediction.general_tags
                .map(
                  (tag) =>
                    `<span class="chip general" data-add-tag="${esc(tag.name)}">+ ${esc(tag.name)} (${Math.round(tag.confidence * 100)}%)</span>`
                )
                .join("")}
            </div>
          `
              : ""
          }
        </div>
      </div>

      <!-- Right column: Tag Editor + Autocomplete + Open Upload -->
      <div class="card">
        <h3 style="margin-bottom:12px;">${esc(tr("metadata_title"))}</h3>

        <div class="form-group autocomplete-wrap">
          <label for="inp-tag-search">${esc(tr("add_tags_label"))}</label>
          <input id="inp-tag-search" type="text" placeholder="${esc(tr("add_tags_placeholder"))}" autocomplete="off" />
          <div id="autocomplete-list" class="autocomplete-list" style="display:none;"></div>
        </div>

        <div class="form-group">
          <label>${esc(tr("selected_tags_label", { count: state.uploadTags.length }))}</label>
          <div class="tag-chips" id="selected-tags-chips">
            ${
              state.uploadTags.length
                ? state.uploadTags
                    .map(
                      (tag) =>
                        `<span class="chip" data-remove-tag="${esc(tag)}">${esc(tag)} <span class="remove-x">×</span></span>`
                    )
                    .join("")
                : `<span class="muted">${esc(tr("no_tags_yet"))}</span>`
            }
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="sel-rating">Rating</label>
            <select id="sel-rating">
              <option value="q" ${state.uploadRating === "q" ? "selected" : ""}>Questionable (q)</option>
              <option value="e" ${state.uploadRating === "e" ? "selected" : ""}>Explicit (e)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="inp-title" style="display:flex; justify-content:space-between; align-items:center;">
              <span>${esc(tr("title_label"))}</span>
              <button id="btn-gen-title" type="button" style="padding:2px 8px; font-size:11px;">${esc(tr("generate_btn"))}</button>
            </label>
            <input id="inp-title" type="text" value="${esc(state.uploadTitle)}" placeholder="${esc(tr("title_placeholder"))}" />
          </div>
        </div>

        <div class="form-group">
          <label for="inp-source">${esc(tr("source_label"))}</label>
          <input id="inp-source" type="url" value="${esc(state.uploadSource)}" placeholder="https://..." />
        </div>

        ${state.uploadNotice ? `<div class="alert success">${esc(state.uploadNotice)}</div>` : ""}

        <div style="display:flex; flex-direction:column; gap:8px;">
          <button id="btn-copy-and-open-upload" class="primary" style="width:100%; padding:11px;" ${
            state.uploadTags.length === 0 ? "disabled" : ""
          }>
            ${esc(tr("copy_and_open_upload", { count: state.uploadTags.length }))}
          </button>
          <button id="btn-copy-title" style="width:100%; padding:8px;" ${!state.uploadTitle ? "disabled" : ""}>
            ${esc(tr("copy_title"))}
          </button>
        </div>
      </div>
    </div>
  `;

  // Wire sub-tabs
  container.querySelectorAll<HTMLElement>("[data-upload-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.uploadTab as UploadTab;
      if (next && next !== state.uploadTab) {
        state.uploadTab = next;
        render();
      }
    });
  });

  // Wire dropzone & file input
  const dropzone = document.getElementById("dropzone")!;
  const fileInput = document.getElementById("file-input") as HTMLInputElement;
  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) handleSelectedFile(file);
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file) handleSelectedFile(file);
  });

  document.getElementById("sel-wd14-model")?.addEventListener("change", async (e) => {
    state.settings.selected_model_id = (e.target as HTMLSelectElement).value;
    await invoke("save_settings", { settings: state.settings });
    render();
  });

  document.getElementById("btn-download-model")?.addEventListener("click", async () => {
    if (!activeModel) return;
    state.downloadingModelId = activeModel.id;
    state.taggerError = "";
    render();
    try {
      await invoke("download_wd14_model", { modelId: activeModel.id });
      state.models = await invoke<Wd14ModelInfo[]>("list_wd14_models");
    } catch (err) {
      state.taggerError = String(err);
    } finally {
      state.downloadingModelId = null;
      render();
    }
  });

  document.getElementById("btn-run-wd14")?.addEventListener("click", async () => {
    if (!activeModel || !state.taggerFrameBase64) return;
    state.runningTagger = true;
    state.taggerError = "";
    render();
    try {
      const pred = await invoke<TaggerPrediction>("run_wd14_tagger", {
        modelId: activeModel.id,
        imageBase64: state.taggerFrameBase64,
        generalThreshold: state.settings.general_threshold,
        characterThreshold: state.settings.character_threshold,
      });
      state.prediction = pred;
      state.uploadRating = pred.suggested_rating === "q" ? "q" : "e";
      const autoTitle = generateAutoTitle(pred, state.uploadTags);
      if (autoTitle) state.uploadTitle = autoTitle;
    } catch (err) {
      state.taggerError = String(err);
    } finally {
      state.runningTagger = false;
      render();
    }
  });

  document.getElementById("btn-apply-all-tags")?.addEventListener("click", () => {
    if (!state.prediction) return;
    const all = [
      ...state.prediction.character_tags.map((t) => t.name),
      ...state.prediction.general_tags.map((t) => t.name),
    ];
    for (const tag of all) {
      if (!state.uploadTags.includes(tag)) state.uploadTags.push(tag);
    }
    render();
  });

  container.querySelectorAll<HTMLElement>("[data-add-tag]").forEach((el) => {
    el.addEventListener("click", () => {
      const tag = el.dataset.addTag!;
      if (!state.uploadTags.includes(tag)) {
        state.uploadTags.push(tag);
        render();
      }
    });
  });

  container.querySelectorAll<HTMLElement>("[data-remove-tag]").forEach((el) => {
    el.addEventListener("click", () => {
      const tag = el.dataset.removeTag!;
      state.uploadTags = state.uploadTags.filter((t) => t !== tag);
      render();
    });
  });

  // Autocomplete input
  const tagInput = document.getElementById("inp-tag-search") as HTMLInputElement;
  const acList = document.getElementById("autocomplete-list")!;

  tagInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const val = tagInput.value.trim();
      if (val) {
        e.preventDefault();
        for (const t of val.split(/\s+/)) {
          if (t && !state.uploadTags.includes(t)) state.uploadTags.push(t);
        }
        tagInput.value = "";
        acList.style.display = "none";
        render();
      }
    }
  });

  tagInput.addEventListener("input", () => {
    const q = tagInput.value.trim();
    if (autocompleteTimer) window.clearTimeout(autocompleteTimer);
    if (q.length < 2) {
      acList.style.display = "none";
      return;
    }
    autocompleteTimer = window.setTimeout(async () => {
      try {
        const items = await invoke<TagSuggestion[]>("autocomplete_tags", { query: q });
        if (!items.length) {
          acList.style.display = "none";
          return;
        }
        acList.innerHTML = items
          .slice(0, 12)
          .map(
            (item) =>
              `<div class="autocomplete-item" data-ac-val="${esc(item.value)}">
                <span>${esc(item.value)}</span>
                <span class="muted">${esc(item.label)}</span>
              </div>`
          )
          .join("");
        acList.style.display = "block";
        acList.querySelectorAll<HTMLElement>("[data-ac-val]").forEach((row) => {
          row.addEventListener("click", () => {
            const v = row.dataset.acVal!;
            if (!state.uploadTags.includes(v)) state.uploadTags.push(v);
            tagInput.value = "";
            acList.style.display = "none";
            render();
          });
        });
      } catch {
        acList.style.display = "none";
      }
    }, 200);
  });

  document.getElementById("sel-rating")?.addEventListener("change", (e) => {
    state.uploadRating = (e.target as HTMLSelectElement).value as "q" | "e";
  });
  document.getElementById("inp-title")?.addEventListener("input", (e) => {
    state.uploadTitle = (e.target as HTMLInputElement).value;
  });
  document.getElementById("btn-gen-title")?.addEventListener("click", () => {
    const autoTitle = generateAutoTitle(state.prediction, state.uploadTags);
    if (autoTitle) {
      state.uploadTitle = autoTitle;
      render();
    }
  });
  document.getElementById("inp-source")?.addEventListener("input", (e) => {
    state.uploadSource = (e.target as HTMLInputElement).value;
  });

  document.getElementById("btn-copy-and-open-upload")?.addEventListener("click", async () => {
    const tagStr = state.uploadTags.join(" ");
    try {
      await navigator.clipboard.writeText(tagStr);
    } catch {
      // ignore clipboard error
    }
    await invoke("open_rule34_upload_page");
    state.uploadNotice = tr("tags_copied_notice", { count: state.uploadTags.length });
    render();
  });

  document.getElementById("btn-copy-title")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.uploadTitle);
      state.uploadNotice = tr("title_copied_notice");
      render();
    } catch {
      // ignore
    }
  });
}

function renderRenamerSubtab(
  container: HTMLElement,
  headerHtml: string,
  activeModel: Wd14ModelInfo | undefined
) {
  const stems = computeRenamerStems();
  const validItems = state.renItems.filter((it) => !it.error);
  const selectedCount = validItems.filter((it) => state.renSelected[it.path] !== false).length;
  const allSelected = validItems.length > 0 && selectedCount === validItems.length;

  container.innerHTML = `
    ${headerHtml}

    <div class="ren-top-grid">
      <!-- Left: Folder + WD14 Model + Analyze -->
      <div class="card">
        <div class="ren-folder-row">
          <button id="btn-ren-pick-folder" type="button" class="primary" ${state.renScanning || state.renApplying ? "disabled" : ""}>
            ${esc(tr("ren_pick_folder"))}
          </button>
          <div class="ren-folder-path" title="${esc(state.renFolder)}">
            ${state.renFolder ? esc(state.renFolder) : esc(tr("ren_no_folder"))}
          </div>
          ${
            state.renFolder
              ? `<button id="btn-ren-open-folder" type="button">${esc(tr("ren_open_folder"))}</button>`
              : ""
          }
        </div>

        <div class="form-group">
          <label for="sel-ren-model">${esc(tr("wd14_model_label"))}</label>
          <select id="sel-ren-model" ${state.renScanning ? "disabled" : ""}>
            ${state.models
              .map(
                (m) =>
                  `<option value="${esc(m.id)}" ${m.id === activeModel?.id ? "selected" : ""}>
                    ${esc(m.name)} (${m.approx_size_mb} MB) ${m.downloaded ? esc(tr("model_ready")) : esc(tr("model_to_download"))}
                  </option>`
              )
              .join("")}
          </select>
        </div>

        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          ${
            activeModel && !activeModel.downloaded
              ? `<button id="btn-ren-download-model" type="button" class="primary" ${state.downloadingModelId ? "disabled" : ""}>
                  ${state.downloadingModelId ? esc(tr("downloading")) : esc(tr("download_model", { name: activeModel.name }))}
                </button>`
              : state.renScanning
                ? `<button id="btn-ren-stop" type="button" class="danger">${esc(tr("ren_stop_btn"))}</button>`
                : `<button id="btn-ren-scan" type="button" class="primary" ${!state.renFolder || state.renApplying ? "disabled" : ""}>
                    ${esc(tr("ren_analyze_btn"))}
                  </button>`
          }
          ${
            state.renLastApplied.length > 0 && !state.renScanning && !state.renApplying
              ? `<button id="btn-ren-undo" type="button">${esc(tr("ren_undo_btn"))}</button>`
              : ""
          }
        </div>

        ${
          state.downloadingModelId
            ? `
          <div style="margin-top:10px;">
            <div class="muted" id="wd14-progress-label">${esc(tr("preparing_download"))}</div>
            <div class="progress-bar"><div class="progress-fill" id="wd14-progress-fill" style="width:0%;"></div></div>
          </div>
        `
            : ""
        }

        ${
          state.renScanning
            ? `
          <div class="wm-progress-wrap" style="margin-top:12px;">
            <div class="muted" id="ren-progress-label">
              ${esc(tr("ren_scanning", { done: state.renScanProgress?.done ?? 0, total: state.renScanProgress?.total ?? 0 }))}
            </div>
            <div class="wm-progress-bar">
              <div class="wm-progress-fill" id="ren-progress-fill" style="width:${
                state.renScanProgress && state.renScanProgress.total > 0
                  ? ((state.renScanProgress.done / state.renScanProgress.total) * 100).toFixed(1)
                  : "0"
              }%;"></div>
            </div>
          </div>
        `
            : ""
        }

        ${state.renError ? `<div class="alert error" style="margin-top:10px;">${esc(state.renError)}</div>` : ""}
        ${state.renNotice ? `<div class="alert success" style="margin-top:10px;">${esc(state.renNotice)}</div>` : ""}
      </div>

      <!-- Right: Naming pattern & live options -->
      <div class="card">
        <div class="ren-options-grid">
          <div class="form-group" style="margin-bottom:0;">
            <label for="sel-ren-pattern">${esc(tr("ren_pattern_label"))}</label>
            <select id="sel-ren-pattern">
              <option value="char_tags" ${state.renPattern === "char_tags" ? "selected" : ""}>${esc(tr("ren_pat_char_tags"))}</option>
              <option value="char_only" ${state.renPattern === "char_only" ? "selected" : ""}>${esc(tr("ren_pat_char_only"))}</option>
              <option value="prefix_tags" ${state.renPattern === "prefix_tags" ? "selected" : ""}>${esc(tr("ren_pat_prefix_tags"))}</option>
              <option value="prefix_only" ${state.renPattern === "prefix_only" ? "selected" : ""}>${esc(tr("ren_pat_prefix_only"))}</option>
              <option value="tags_only" ${state.renPattern === "tags_only" ? "selected" : ""}>${esc(tr("ren_pat_tags_only"))}</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label for="inp-ren-prefix">${esc(tr("ren_prefix_label"))}</label>
            <input id="inp-ren-prefix" type="text" value="${esc(state.renPrefix)}" placeholder="${esc(tr("ren_prefix_placeholder"))}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label for="sel-ren-max-tags">${esc(tr("ren_max_tags_label"))}</label>
            <select id="sel-ren-max-tags">
              ${[1, 2, 3, 4, 5, 6]
                .map((n) => `<option value="${n}" ${state.renMaxTags === n ? "selected" : ""}>${n}</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label for="sel-ren-sep">${esc(tr("ren_separator_label"))}</label>
            <select id="sel-ren-sep">
              <option value="_" ${state.renSeparator === "_" ? "selected" : ""}>Underscore (_)</option>
              <option value="-" ${state.renSeparator === "-" ? "selected" : ""}>Hyphen (-)</option>
              <option value=" " ${state.renSeparator === " " ? "selected" : ""}>Space ( )</option>
            </select>
          </div>
        </div>

        <div class="ren-checks-row">
          <label>
            <input id="chk-ren-filter-generic" type="checkbox" ${state.renFilterGeneric ? "checked" : ""} />
            <span>${esc(tr("ren_filter_generic"))}</span>
          </label>
          <label>
            <input id="chk-ren-include-rating" type="checkbox" ${state.renIncludeRating ? "checked" : ""} />
            <span>${esc(tr("ren_include_rating"))}</span>
          </label>
        </div>
      </div>
    </div>

    <!-- Preview Table -->
    <div class="card">
      ${
        state.renItems.length === 0
          ? `<div class="muted" style="text-align:center; padding:28px 12px;">${esc(tr("ren_empty_hint"))}</div>`
          : `
        <div class="ren-table-toolbar">
          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:6px; margin:0; cursor:pointer; font-size:13px;">
              <input id="chk-ren-select-all" type="checkbox" ${allSelected ? "checked" : ""} />
              <span>${esc(tr("ren_select_all"))}</span>
            </label>
            <span class="muted" style="font-size:12px;">
              ${esc(tr("ren_selected_count", { selected: selectedCount, total: validItems.length }))}
            </span>
            <span class="muted" style="font-size:12px;">
              · ${esc(
                tr("ren_scanned_summary", {
                  count: state.renItems.length,
                  sec: (state.renScanElapsedMs / 1000).toFixed(1),
                  cancelled: state.renScanCancelled ? " (stopped)" : "",
                })
              )}
            </span>
          </div>
          <button id="btn-ren-apply" type="button" class="primary" ${selectedCount === 0 || state.renApplying || state.renScanning ? "disabled" : ""}>
            ${state.renApplying ? esc(tr("ren_applying")) : esc(tr("ren_apply_btn", { count: selectedCount }))}
          </button>
        </div>

        <div class="ren-table-wrap">
          <table class="ren-table">
            <thead>
              <tr>
                <th style="width:34px;"></th>
                <th style="width:62px;"></th>
                <th>${esc(tr("ren_col_orig"))}</th>
                <th>${esc(tr("ren_col_tags"))}</th>
                <th>${esc(tr("ren_col_new"))}</th>
              </tr>
            </thead>
            <tbody>
              ${state.renItems
                .map((item, idx) => {
                  const checked = !item.error && state.renSelected[item.path] !== false;
                  const stem = stems[item.path] || "";
                  const shownGeneral = item.general_tags
                    .filter((tag) => !state.renFilterGeneric || !RENAMER_GENERIC_TAGS.has(tag))
                    .slice(0, 5);
                  return `
                    <tr class="${checked ? "" : "ren-row-unchecked"}">
                      <td>
                        <input type="checkbox" class="chk-ren-row" data-ren-idx="${idx}" ${checked ? "checked" : ""} ${item.error ? "disabled" : ""} />
                      </td>
                      <td>
                        ${item.thumb_data_url ? `<img class="ren-thumb" src="${item.thumb_data_url}" alt="" />` : ""}
                      </td>
                      <td>
                        <div class="ren-orig-name" title="${esc(item.file_name)}">${esc(item.file_name)}</div>
                        ${item.error ? `<div style="color:#f87171; font-size:11px;">${esc(item.error)}</div>` : ""}
                      </td>
                      <td>
                        <div class="ren-tags-cell">
                          ${item.character_tags
                            .slice(0, 2)
                            .map((t) => `<span class="ren-tag-pill char">${esc(t)}</span>`)
                            .join("")}
                          ${shownGeneral
                            .map((t) => `<span class="ren-tag-pill">${esc(t)}</span>`)
                            .join("")}
                        </div>
                      </td>
                      <td>
                        ${
                          item.error
                            ? `<span class="muted">—</span>`
                            : `<div class="ren-new-wrap">
                                <input type="text" class="ren-new-input" data-ren-stem-idx="${idx}" value="${esc(stem)}" />
                                <span class="ren-ext-badge">.${esc(item.ext)}</span>
                              </div>`
                        }
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;

  // Wire sub-tabs
  container.querySelectorAll<HTMLElement>("[data-upload-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.uploadTab as UploadTab;
      if (next && next !== state.uploadTab) {
        state.uploadTab = next;
        render();
      }
    });
  });

  document.getElementById("btn-ren-pick-folder")?.addEventListener("click", async () => {
    try {
      const picked = await invoke<string | null>("pick_watermark_folder");
      if (picked) {
        state.renFolder = picked;
        state.renError = "";
        state.renNotice = "";
        state.renItems = [];
        state.renSelected = {};
        state.renCustomStems = {};
        state.renLastApplied = [];
        render();
      }
    } catch (err) {
      state.renError = String(err);
      render();
    }
  });

  document.getElementById("btn-ren-open-folder")?.addEventListener("click", () => {
    if (state.renFolder) {
      invoke("open_custom_folder", { path: state.renFolder }).catch(() => {});
    }
  });

  document.getElementById("sel-ren-model")?.addEventListener("change", async (e) => {
    state.settings.selected_model_id = (e.target as HTMLSelectElement).value;
    await invoke("save_settings", { settings: state.settings });
    render();
  });

  document.getElementById("btn-ren-download-model")?.addEventListener("click", async () => {
    if (!activeModel) return;
    state.downloadingModelId = activeModel.id;
    state.renError = "";
    render();
    try {
      await invoke("download_wd14_model", { modelId: activeModel.id });
      state.models = await invoke<Wd14ModelInfo[]>("list_wd14_models");
    } catch (err) {
      state.renError = String(err);
    } finally {
      state.downloadingModelId = null;
      render();
    }
  });

  document.getElementById("btn-ren-scan")?.addEventListener("click", async () => {
    if (!state.renFolder || !activeModel) return;
    state.renScanning = true;
    state.renScanProgress = { done: 0, total: 0, current_file: "" };
    state.renError = "";
    state.renNotice = "";
    state.renCustomStems = {};
    render();
    try {
      const res = await invoke<RenamerScanResult>("scan_folder_wd14", {
        folder: state.renFolder,
        modelId: activeModel.id,
        generalThreshold: state.settings.general_threshold,
        characterThreshold: state.settings.character_threshold,
      });
      state.renItems = res.items;
      state.renScanElapsedMs = res.elapsed_ms;
      state.renScanCancelled = res.cancelled;
      state.renSelected = {};
      for (const it of res.items) {
        state.renSelected[it.path] = !it.error;
      }
    } catch (err) {
      state.renError = String(err);
    } finally {
      state.renScanning = false;
      render();
    }
  });

  document.getElementById("btn-ren-stop")?.addEventListener("click", () => {
    invoke("cancel_renamer_scan").catch(() => {});
  });

  // Live naming options
  document.getElementById("sel-ren-pattern")?.addEventListener("change", (e) => {
    state.renPattern = (e.target as HTMLSelectElement).value as RenamerPattern;
    render();
  });
  const prefixInput = document.getElementById("inp-ren-prefix") as HTMLInputElement | null;
  prefixInput?.addEventListener("input", () => {
    state.renPrefix = prefixInput.value;
    // Live-update preview inputs in-place without losing focus on prefixInput
    const updated = computeRenamerStems();
    container.querySelectorAll<HTMLInputElement>("[data-ren-stem-idx]").forEach((inp) => {
      const idx = Number(inp.dataset.renStemIdx);
      const it = state.renItems[idx];
      if (it && state.renCustomStems[it.path] === undefined) {
        inp.value = updated[it.path] || "";
      }
    });
  });
  document.getElementById("sel-ren-max-tags")?.addEventListener("change", (e) => {
    state.renMaxTags = Number((e.target as HTMLSelectElement).value) || 3;
    render();
  });
  document.getElementById("sel-ren-sep")?.addEventListener("change", (e) => {
    state.renSeparator = (e.target as HTMLSelectElement).value as "_" | "-" | " ";
    render();
  });
  document.getElementById("chk-ren-filter-generic")?.addEventListener("change", (e) => {
    state.renFilterGeneric = (e.target as HTMLInputElement).checked;
    render();
  });
  document.getElementById("chk-ren-include-rating")?.addEventListener("change", (e) => {
    state.renIncludeRating = (e.target as HTMLInputElement).checked;
    render();
  });

  document.getElementById("chk-ren-select-all")?.addEventListener("change", (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    for (const it of state.renItems) {
      if (!it.error) state.renSelected[it.path] = checked;
    }
    render();
  });

  container.querySelectorAll<HTMLInputElement>(".chk-ren-row").forEach((chk) => {
    chk.addEventListener("change", () => {
      const idx = Number(chk.dataset.renIdx);
      const it = state.renItems[idx];
      if (it) {
        state.renSelected[it.path] = chk.checked;
        render();
      }
    });
  });

  container.querySelectorAll<HTMLInputElement>("[data-ren-stem-idx]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const idx = Number(inp.dataset.renStemIdx);
      const it = state.renItems[idx];
      if (it) {
        const val = inp.value;
        if (val.trim().length === 0) {
          delete state.renCustomStems[it.path];
        } else {
          state.renCustomStems[it.path] = val;
        }
      }
    });
  });

  document.getElementById("btn-ren-apply")?.addEventListener("click", async () => {
    const latestStems = computeRenamerStems();
    const pairs: RenamePair[] = [];
    for (const it of state.renItems) {
      if (it.error || state.renSelected[it.path] === false) continue;
      const stem = (latestStems[it.path] || "").trim();
      if (!stem) continue;
      pairs.push({
        old_path: it.path,
        new_name: `${stem}.${it.ext}`,
      });
    }
    if (pairs.length === 0) return;

    state.renApplying = true;
    state.renError = "";
    state.renNotice = "";
    render();
    try {
      const res = await invoke<RenameBatchResult>("apply_rename_batch", { pairs });
      if (res.applied.length > 0) {
        state.renLastApplied = res.applied;
        const mapNew = new Map<string, string>();
        for (const a of res.applied) mapNew.set(a.old_path, a.new_path);
        const nextSelected: Record<string, boolean> = {};
        const nextCustom: Record<string, string> = {};
        for (const it of state.renItems) {
          const newPath = mapNew.get(it.path);
          const wasSel = state.renSelected[it.path] !== false;
          if (newPath) {
            const parts = newPath.split(/[\\/]/);
            it.path = newPath;
            it.file_name = parts[parts.length - 1] || it.file_name;
          }
          nextSelected[it.path] = wasSel;
        }
        state.renSelected = nextSelected;
        state.renCustomStems = nextCustom;
      }
      const skippedTxt = res.skipped > 0 ? ` (${res.skipped} unchanged)` : "";
      const failedTxt = res.failed > 0 ? `, ${res.failed} failed` : "";
      state.renNotice = tr("ren_done_notice", {
        renamed: res.renamed,
        skipped: skippedTxt,
        failed: failedTxt,
      });
      if (res.errors.length > 0) {
        state.renError = res.errors.slice(0, 3).join(" · ");
      }
    } catch (err) {
      state.renError = String(err);
    } finally {
      state.renApplying = false;
      render();
    }
  });

  document.getElementById("btn-ren-undo")?.addEventListener("click", async () => {
    if (state.renLastApplied.length === 0) return;
    const undoPairs: RenamePair[] = state.renLastApplied.map((a) => {
      const parts = a.old_path.split(/[\\/]/);
      return {
        old_path: a.new_path,
        new_name: parts[parts.length - 1] || "",
      };
    });
    state.renApplying = true;
    state.renError = "";
    state.renNotice = "";
    render();
    try {
      const res = await invoke<RenameBatchResult>("apply_rename_batch", { pairs: undoPairs });
      const mapRestored = new Map<string, string>();
      for (const a of res.applied) mapRestored.set(a.old_path, a.new_path);
      const nextSelected: Record<string, boolean> = {};
      for (const it of state.renItems) {
        const restored = mapRestored.get(it.path);
        const wasSel = state.renSelected[it.path] !== false;
        if (restored) {
          const parts = restored.split(/[\\/]/);
          it.path = restored;
          it.file_name = parts[parts.length - 1] || it.file_name;
        }
        nextSelected[it.path] = wasSel;
      }
      state.renSelected = nextSelected;
      state.renCustomStems = {};
      state.renLastApplied = [];
      state.renNotice = tr("ren_undo_notice", { renamed: res.renamed });
      if (res.errors.length > 0) {
        state.renError = res.errors.slice(0, 3).join(" · ");
      }
    } catch (err) {
      state.renError = String(err);
    } finally {
      state.renApplying = false;
      render();
    }
  });
}

function handleSelectedFile(file: File) {
  if (state.selectedFileDataUrl && state.selectedFileDataUrl.startsWith("blob:")) {
    URL.revokeObjectURL(state.selectedFileDataUrl);
  }
  state.selectedFile = file;
  state.prediction = null;
  state.taggerError = "";
  state.uploadNotice = "";
  state.isVideoFile = file.type.startsWith("video/");

  // Zero-copy object URL for instant preview of large images/videos
  const objectUrl = URL.createObjectURL(file);
  state.selectedFileDataUrl = objectUrl;
  state.taggerFrameBase64 = null;
  render();

  if (!state.isVideoFile) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      state.taggerFrameBase64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      render();
    };
    reader.readAsDataURL(file);
  } else {
    const videoEl = document.getElementById("upload-preview-video") as HTMLVideoElement | null;
    if (videoEl) {
      videoEl.addEventListener(
        "loadeddata",
        () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = videoEl.videoWidth || 640;
            canvas.height = videoEl.videoHeight || 640;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
              const pngDataUrl = canvas.toDataURL("image/png");
              state.taggerFrameBase64 = pngDataUrl.split(",")[1];
              render();
            }
          } catch {
            // ignore frame extraction failure
          }
        },
        { once: true }
      );
    }
  }
}

function bytesToB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64UrlToBytes(b64url: string): Uint8Array {
  let b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function encodeCollectionShareCode(col: PostCollection): Promise<string> {
  const cleanName = col.name.replace(/[\r\n]+/g, " ").trim() || "Collection";
  // Delta-encode base36 IDs so consecutive/nearby IDs compress much smaller
  let prev = 0;
  const deltas = col.posts.map((p) => {
    const d = p.id - prev;
    prev = p.id;
    return d.toString(36);
  });
  const raw = `${cleanName}\n${deltas.join(",")}`;
  const rawBytes = new TextEncoder().encode(raw);

  if (typeof CompressionStream !== "undefined") {
    try {
      const compressed = new Uint8Array(
        await new Response(
          new Blob([rawBytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))
        ).arrayBuffer()
      );
      if (compressed.length < rawBytes.length) {
        return `R34C2-${bytesToB64Url(compressed)}`;
      }
    } catch {
      // fall back to R34C1 below
    }
  }

  const idsPart = col.posts.map((p) => p.id.toString(36)).join(",");
  return `R34C1-${bytesToB64Url(new TextEncoder().encode(`${cleanName}\n${idsPart}`))}`;
}

async function decodeCollectionShareCode(
  input: string
): Promise<{ name: string; postIds: number[] } | null> {
  const trimmed = input.trim();
  if (!trimmed.startsWith("R34C1-") && !trimmed.startsWith("R34C2-")) return null;
  try {
    const isV2 = trimmed.startsWith("R34C2-");
    let bytes = b64UrlToBytes(trimmed.slice(6));
    if (isV2) {
      if (typeof DecompressionStream === "undefined") return null;
      bytes = new Uint8Array(
        await new Response(
          new Blob([new Uint8Array(bytes)])
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw"))
        ).arrayBuffer()
      );
    }
    const decoded = new TextDecoder().decode(bytes);
    const nl = decoded.indexOf("\n");
    if (nl < 0) return null;
    const name = decoded.slice(0, nl).trim() || "Imported Collection";
    const idsStr = decoded.slice(nl + 1).trim();
    if (!idsStr) return { name, postIds: [] };
    if (isV2) {
      let cur = 0;
      const postIds: number[] = [];
      for (const part of idsStr.split(",")) {
        const d = parseInt(part, 36);
        if (!Number.isFinite(d)) continue;
        cur += d;
        if (cur > 0) postIds.push(cur);
      }
      return { name, postIds };
    }
    const postIds = idsStr
      .split(",")
      .map((s) => parseInt(s, 36))
      .filter((n) => Number.isFinite(n) && n > 0);
    return { name, postIds };
  } catch {
    return null;
  }
}

async function copyShareCodeForCollection(col: PostCollection) {
  const code = await encodeCollectionShareCode(col);
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = code;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  state.collectionError = "";
  state.collectionNotice = tr("collection_share_copied", { count: col.posts.length });
  render();
}

function renderCollectionsSection(container: HTMLElement) {
  const activeCol = state.activeCollectionId
    ? state.collections.find((c) => c.id === state.activeCollectionId) || null
    : null;

  if (activeCol) {
    const isRenaming = state.renamingCollectionId === activeCol.id;
    container.innerHTML = `
      <div class="page-header">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <button type="button" id="btn-col-back">${esc(tr("collection_back"))}</button>
          ${
            isRenaming
              ? `
            <form id="col-rename-form" style="display:flex; gap:6px; align-items:center;">
              <input id="col-rename-input" type="text" value="${esc(activeCol.name)}" style="width:220px;" autocomplete="off" />
              <button type="submit" class="primary">OK</button>
              <button type="button" id="btn-col-rename-cancel">×</button>
            </form>
          `
              : `
            <div>
              <h2>${esc(activeCol.name)}</h2>
              <div class="muted">${esc(tr("collection_posts_count", { count: activeCol.posts.length }))}</div>
            </div>
          `
          }
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button
            id="btn-col-sfw-blur"
            type="button"
            data-sfw-blur-btn
            class="${sfwBlurEnabled ? "primary" : ""}"
            title="${esc(tr("sfw_blur_tooltip"))}"
            aria-label="${esc(tr("sfw_blur_tooltip"))}"
            style="padding:7px 10px; display:inline-flex; align-items:center;"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
          </button>
          <button type="button" id="btn-col-autoscroll" class="primary" ${activeCol.posts.length === 0 ? "disabled" : ""}>${esc(tr("collection_autoscroll"))}</button>
          <button type="button" id="btn-col-download-all" ${activeCol.posts.length === 0 || state.downloadingCollection ? "disabled" : ""}>${
            state.downloadingCollection && state.colDownloadProgress
              ? esc(tr("collection_downloading_all", { done: state.colDownloadProgress.done, total: state.colDownloadProgress.total }))
              : esc(tr("collection_download_all"))
          }</button>
          <button type="button" id="btn-col-share-active" ${activeCol.posts.length === 0 ? "disabled" : ""}>${esc(tr("collection_share"))}</button>
          <button type="button" id="btn-col-start-rename">${esc(tr("collection_rename"))}</button>
          <button type="button" id="btn-col-delete-active" class="danger">${esc(tr("collection_delete"))}</button>
        </div>
      </div>

      ${
        state.downloadingCollection && state.colDownloadProgress
          ? `
        <div class="card" style="margin-bottom:14px; padding:12px;">
          <div id="col-dl-progress-label" style="font-size:12px; margin-bottom:6px;">${esc(
            tr("collection_downloading_all", {
              done: state.colDownloadProgress.done,
              total: state.colDownloadProgress.total,
            })
          )}</div>
          <div class="progress-bar"><div class="progress-fill" id="col-dl-progress-fill" style="width:${
            state.colDownloadProgress.total > 0
              ? ((state.colDownloadProgress.done / state.colDownloadProgress.total) * 100).toFixed(1)
              : 0
          }%;"></div></div>
        </div>
      `
          : ""
      }

      ${state.collectionNotice ? `<div class="alert success">${esc(state.collectionNotice)}</div>` : ""}
      ${state.collectionError ? `<div class="alert error">${esc(state.collectionError)}</div>` : ""}

      ${
        activeCol.posts.length === 0
          ? `<div class="card muted" style="text-align:center; padding:32px;">${esc(tr("collection_empty_posts"))}</div>`
          : `
        <div class="posts-grid">
          ${activeCol.posts
            .map((p, idx) => {
              const isVid = isVideoUrl(p.file_url);
              const isGif = isGifUrl(p.file_url);
              return `
                <div class="post-card" data-col-open-idx="${idx}">
                  <div class="post-thumb">
                    <img src="${esc(p.preview_url || p.sample_url)}" alt="#${p.id}" loading="lazy" />
                    ${isVid ? `<span class="media-badge">VIDEO</span>` : isGif ? `<span class="media-badge">GIF</span>` : ""}
                    <button type="button" class="col-card-remove" data-col-remove-id="${p.id}" title="${esc(tr("collection_delete"))}">×</button>
                  </div>
                  <div class="post-meta">
                    <span>#${p.id}</span>
                    <span>★ ${p.score}</span>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      `
      }
    `;

    document.getElementById("btn-col-sfw-blur")?.addEventListener("click", toggleSfwBlur);
    document.getElementById("btn-col-back")?.addEventListener("click", () => {
      state.activeCollectionId = null;
      state.renamingCollectionId = null;
      render();
    });

    document.getElementById("btn-col-autoscroll")?.addEventListener("click", () => {
      if (activeCol.posts.length > 0) {
        openPreview(activeCol.posts, 0, "", "all", 0, activeCol.posts.length, true, true);
      }
    });

    document.getElementById("btn-col-download-all")?.addEventListener("click", async () => {
      if (state.downloadingCollection || activeCol.posts.length === 0) return;
      state.downloadingCollection = true;
      state.collectionNotice = "";
      state.collectionError = "";
      state.colDownloadProgress = {
        done: 0,
        total: activeCol.posts.length,
        skipped: 0,
        failed: 0,
        folder: "",
      };
      render();
      try {
        const res = await invoke<CollectionDownloadProgress>("download_collection_media", {
          collectionName: activeCol.name,
          posts: activeCol.posts,
        });
        state.collectionNotice = tr("collection_download_done", {
          done: res.done - res.failed,
          total: res.total,
          folder: res.folder,
        });
      } catch (err) {
        state.collectionError = String(err);
      } finally {
        state.downloadingCollection = false;
        state.colDownloadProgress = null;
        render();
      }
    });

    document.getElementById("btn-col-share-active")?.addEventListener("click", () => {
      void copyShareCodeForCollection(activeCol);
    });

    document.getElementById("btn-col-start-rename")?.addEventListener("click", () => {
      state.renamingCollectionId = activeCol.id;
      render();
      (document.getElementById("col-rename-input") as HTMLInputElement | null)?.focus();
    });

    document.getElementById("btn-col-rename-cancel")?.addEventListener("click", () => {
      state.renamingCollectionId = null;
      render();
    });

    document.getElementById("col-rename-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = ((document.getElementById("col-rename-input") as HTMLInputElement | null)?.value || "").trim();
      if (!name) return;
      state.collections = await invoke<PostCollection[]>("rename_collection", {
        collectionId: activeCol.id,
        name,
      });
      state.renamingCollectionId = null;
      render();
    });

    document.getElementById("btn-col-delete-active")?.addEventListener("click", async () => {
      state.collections = await invoke<PostCollection[]>("delete_collection", {
        collectionId: activeCol.id,
      });
      state.activeCollectionId = null;
      state.renamingCollectionId = null;
      render();
    });

    document.querySelectorAll<HTMLElement>("[data-col-open-idx]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("[data-col-remove-id]")) return;
        const idx = Number(card.dataset.colOpenIdx);
        openPreview(activeCol.posts, idx, "", "all", 0, activeCol.posts.length, true, false);
      });
    });

    document.querySelectorAll<HTMLButtonElement>("[data-col-remove-id]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const pid = Number(btn.dataset.colRemoveId);
        const post = activeCol.posts.find((p) => p.id === pid);
        if (!post) return;
        state.collections = await invoke<PostCollection[]>("toggle_post_in_collection", {
          collectionId: activeCol.id,
          post,
        });
        render();
      });
    });

    return;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>${esc(tr("nav_collections"))}</h2>
        <div class="muted">${esc(tr("collections_subtitle"))}</div>
      </div>
      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <button
          id="btn-cols-overview-sfw-blur"
          type="button"
          data-sfw-blur-btn
          class="${sfwBlurEnabled ? "primary" : ""}"
          title="${esc(tr("sfw_blur_tooltip"))}"
          aria-label="${esc(tr("sfw_blur_tooltip"))}"
          style="padding:7px 10px; display:inline-flex; align-items:center;"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
        </button>
        <form id="col-create-form" style="display:flex; gap:8px; align-items:center;">
          <input id="col-create-input" type="text" placeholder="${esc(tr("new_collection_placeholder"))}" style="width:210px;" autocomplete="off" />
          <button type="submit" class="primary">${esc(tr("create_collection"))}</button>
        </form>
        <button type="button" id="btn-col-toggle-import">${esc(tr("collection_import"))}</button>
      </div>
    </div>

    ${state.collectionNotice ? `<div class="alert success">${esc(state.collectionNotice)}</div>` : ""}
    ${state.collectionError ? `<div class="alert error">${esc(state.collectionError)}</div>` : ""}

    ${
      state.showImportCollection
        ? `
      <form id="col-import-form" class="card" style="margin-bottom:16px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <input id="col-import-input" type="text" placeholder="${esc(tr("collection_import_placeholder"))}" style="flex:1; min-width:220px;" autocomplete="off" ${state.importingCollection ? "disabled" : ""} />
        <button type="submit" class="primary" ${state.importingCollection ? "disabled" : ""}>${state.importingCollection ? esc(tr("collection_importing")) : esc(tr("collection_import"))}</button>
      </form>
    `
        : ""
    }

    ${
      state.collections.length === 0
        ? `<div class="card muted" style="text-align:center; padding:36px;">${esc(tr("collections_empty"))}</div>`
        : `
      <div class="collections-grid">
        ${state.collections
          .map((col) => {
            const cover = col.posts[0]?.preview_url || col.posts[0]?.sample_url || "";
            return `
              <div class="collection-card" data-open-col="${esc(col.id)}">
                <div class="collection-cover">
                  ${
                    cover
                      ? `<img src="${esc(cover)}" alt="${esc(col.name)}" loading="lazy" />`
                      : `<div class="collection-cover-empty">★</div>`
                  }
                  <span class="collection-count-badge">${esc(tr("collection_posts_count", { count: col.posts.length }))}</span>
                </div>
                <div class="collection-card-body">
                  <strong class="collection-card-title">${esc(col.name)}</strong>
                  <div class="collection-card-actions">
                    <button type="button" class="primary" data-play-col="${esc(col.id)}" ${col.posts.length === 0 ? "disabled" : ""}>${esc(tr("collection_autoscroll"))}</button>
                    <button type="button" data-share-col="${esc(col.id)}" ${col.posts.length === 0 ? "disabled" : ""} title="${esc(tr("collection_share"))}">${esc(tr("collection_share"))}</button>
                    <button type="button" class="danger" data-del-col="${esc(col.id)}" title="${esc(tr("collection_delete"))}">×</button>
                  </div>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `
    }
  `;

  document.getElementById("btn-cols-overview-sfw-blur")?.addEventListener("click", toggleSfwBlur);

  document.getElementById("col-create-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("col-create-input") as HTMLInputElement | null;
    const name = (input?.value || "").trim();
    if (!name) return;
    try {
      state.collections = await invoke<PostCollection[]>("create_collection", { name });
      render();
    } catch {
      // ignore
    }
  });

  document.querySelectorAll<HTMLElement>("[data-open-col]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      state.activeCollectionId = card.dataset.openCol || null;
      state.renamingCollectionId = null;
      render();
    });
  });

  document.getElementById("btn-col-toggle-import")?.addEventListener("click", () => {
    state.showImportCollection = !state.showImportCollection;
    state.collectionError = "";
    state.collectionNotice = "";
    render();
    if (state.showImportCollection) {
      (document.getElementById("col-import-input") as HTMLInputElement | null)?.focus();
    }
  });

  document.getElementById("col-import-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = ((document.getElementById("col-import-input") as HTMLInputElement | null)?.value || "").trim();
    const parsed = await decodeCollectionShareCode(raw);
    if (!parsed) {
      state.collectionError = tr("collection_import_invalid");
      state.collectionNotice = "";
      render();
      return;
    }
    state.importingCollection = true;
    state.collectionError = "";
    state.collectionNotice = "";
    render();
    try {
      state.collections = await invoke<PostCollection[]>("import_collection", {
        name: parsed.name,
        postIds: parsed.postIds,
      });
      const imported = state.collections[0];
      state.showImportCollection = false;
      state.collectionNotice = tr("collection_imported_ok", {
        name: imported?.name || parsed.name,
        count: imported?.posts.length ?? 0,
      });
    } catch (err) {
      state.collectionError = String(err);
    } finally {
      state.importingCollection = false;
      render();
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-share-col]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const col = state.collections.find((c) => c.id === btn.dataset.shareCol);
      if (col) void copyShareCodeForCollection(col);
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-play-col]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const col = state.collections.find((c) => c.id === btn.dataset.playCol);
      if (col && col.posts.length > 0) {
        openPreview(col.posts, 0, "", "all", 0, col.posts.length, true, true);
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-col]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = btn.dataset.delCol;
      if (!id) return;
      state.collections = await invoke<PostCollection[]>("delete_collection", { collectionId: id });
      render();
    });
  });
}

function renderPreviewModal(post: R34Post): string {
  const isVid = isVideoUrl(post.file_url);
  const hasPrev = state.previewIndex > 0 || (state.previewCollectionMode && state.previewList.length > 1);
  const hasNext = state.previewIndex < state.previewList.length - 1 || (state.previewCollectionMode && state.previewList.length > 1);
  const canAuto = state.previewList.length > 1;
  const savedColCount = state.collections.filter((c) => c.posts.some((p) => samePost(p, post))).length;

  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-content">
        <div class="modal-header">
          <div class="modal-title-row">
            <div class="modal-title-meta" title="Post #${post.id} · ★ ${post.score} · ${post.width}×${post.height}${post.owner ? ` · ${tr("by_author")} ${esc(post.owner)}` : ""}">
              <strong>Post #${post.id}</strong>
              <span class="muted"> · ★ ${post.score} · ${post.width}×${post.height}${post.owner ? ` · ${esc(tr("by_author"))} ${esc(post.owner)}` : ""}</span>
            </div>
            <button id="btn-close-modal-top" class="mobile-only-btn modal-close-top" aria-label="Close">×</button>
          </div>
          <div class="modal-actions">
            <button
              id="btn-viewer-sfw-blur"
              type="button"
              data-sfw-blur-btn
              class="${sfwBlurEnabled ? "primary" : ""}"
              title="${esc(tr("sfw_blur_tooltip"))}"
              aria-label="${esc(tr("sfw_blur_tooltip"))}"
              style="padding:7px 9px; display:inline-flex; align-items:center;"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
            </button>
            <button id="btn-prev-preview" ${!hasPrev ? "disabled" : ""}>←</button>
            <button id="btn-next-preview" ${!hasNext ? "disabled" : ""}>→</button>
            <div class="auto-split-wrap" id="modal-auto-wrap">
              <button
                id="btn-modal-autoplay"
                class="auto-split-main ${state.previewAutoPlay ? "primary" : ""}"
                ${!canAuto ? "disabled" : ""}
              >
                ${
                  state.previewAutoPlay
                    ? esc(
                        tr("auto_stop", {
                          sec: state.previewAutoDelaySec,
                          rand: state.previewAutoRandom ? tr("auto_rand_short") : "",
                        })
                      )
                    : esc(tr("auto_start"))
                }
              </button>
              <button
                id="btn-modal-auto-menu"
                class="auto-split-caret ${state.previewAutoPlay ? "primary" : ""} ${state.previewAutoMenuOpen ? "open" : ""}"
              ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg></button>
              ${
                state.previewAutoMenuOpen
                  ? `
                <div class="auto-popover" id="modal-auto-popover">
                  <div class="auto-popover-section">
                    <div class="auto-popover-title">${esc(tr("auto_duration_title"))}</div>
                    <div class="auto-delay-grid">
                      ${[3, 5, 10]
                        .map(
                          (s) =>
                            `<button type="button" class="${state.previewAutoDelaySec === s ? "primary" : ""}" data-modal-delay="${s}">${s}s</button>`
                        )
                        .join("")}
                      <input
                        id="modal-auto-custom-sec"
                        type="number"
                        min="1"
                        max="99"
                        placeholder="1-99s"
                        class="auto-delay-custom ${![3, 5, 10].includes(state.previewAutoDelaySec) ? "active" : ""}"
                        value="${![3, 5, 10].includes(state.previewAutoDelaySec) ? state.previewAutoDelaySec : ""}"
                      />
                    </div>
                  </div>
                  <div class="auto-popover-section">
                    <div class="auto-popover-title">${esc(tr("auto_order_title"))}</div>
                    <div class="auto-mode-grid">
                      <button type="button" class="${!state.previewAutoRandom ? "primary" : ""}" data-modal-mode="seq">${esc(tr("auto_seq"))}</button>
                      <button type="button" class="${state.previewAutoRandom ? "primary" : ""}" data-modal-mode="rand">${esc(tr("auto_rand"))}</button>
                    </div>
                  </div>
                </div>
              `
                  : ""
              }
            </div>
            <div class="col-picker-wrap" id="modal-col-wrap">
              <button
                id="btn-modal-col"
                class="${savedColCount > 0 ? "primary" : ""}"
                title="${esc(tr("save_to_collection"))}"
              >${savedColCount > 0 ? `★ ${savedColCount}` : "☆"}</button>
              ${
                state.previewColMenuOpen
                  ? `
                <div class="col-popover" id="modal-col-popover">
                  <div class="auto-popover-title">${esc(tr("save_to_collection"))}</div>
                  <div class="col-popover-list">
                    ${
                      state.collections.length
                        ? state.collections
                            .map((col) => {
                              const has = col.posts.some((p) => samePost(p, post));
                              return `
                                <button type="button" class="col-popover-item ${has ? "active" : ""}" data-modal-toggle-col="${esc(col.id)}">
                                  <span class="col-check">${has ? "✓" : ""}</span>
                                  <span class="col-item-name">${esc(col.name)}</span>
                                  <span class="muted">${col.posts.length}</span>
                                </button>
                              `;
                            })
                            .join("")
                        : `<div class="muted" style="font-size:11px; padding:4px 2px;">${esc(tr("collections_empty"))}</div>`
                    }
                  </div>
                  <form class="col-quick-create" id="modal-col-create-form">
                    <input id="modal-col-new-input" type="text" placeholder="${esc(tr("new_collection_placeholder"))}" autocomplete="off" />
                    <button type="submit" class="primary">+</button>
                  </form>
                </div>
              `
                  : ""
              }
            </div>
            <button id="btn-download-media" class="primary" ${state.downloadingMedia ? "disabled" : ""}>
              ${state.downloadingMedia ? esc(tr("downloading_media")) : esc(tr("download"))}
            </button>
            <button id="btn-close-modal">×</button>
          </div>
        </div>

        ${state.downloadStatusMsg ? `<div class="alert info">${esc(state.downloadStatusMsg)}</div>` : ""}

        <div class="modal-media" id="modal-media-swipe">
          ${
            isVid
              ? `<video id="modal-video" src="${esc(post.file_url)}" controls playsinline autoplay ${state.previewAutoPlay ? "" : "loop"}></video>
                 ${
                   (window as unknown as { Rust34Android?: unknown }).Rust34Android
                     ? `<button type="button" id="btn-modal-video-fs" class="modal-fs-trigger video-fs-btn" title="Fullscreen" aria-label="Fullscreen">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
                        </button>`
                     : ""
                 }`
              : `<img id="modal-img" src="${esc(post.file_url || post.sample_url)}" alt="Post #${post.id}" style="cursor:zoom-in;" />
                 <button type="button" id="btn-modal-fullscreen" class="modal-fs-trigger" title="Fullscreen & Zoom" aria-label="Fullscreen">
                   <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
                 </button>`
          }
        </div>
        ${
          !isVid && state.previewFullscreen
            ? `
          <div class="fs-lightbox" id="fs-lightbox">
            <div class="fs-toolbar">
              <div class="fs-toolbar-group">
                <button type="button" id="btn-fs-zoom-out" aria-label="Zoom out">−</button>
                <button type="button" id="btn-fs-zoom-fit" class="active">Fit</button>
                <button type="button" id="btn-fs-zoom-in" aria-label="Zoom in">+</button>
                <button type="button" id="btn-fs-zoom-width" title="Fit width for tall manga pages">Width</button>
              </div>
              <div class="fs-toolbar-group">
                <button type="button" id="btn-fs-close" class="fs-close-btn" aria-label="Close">×</button>
              </div>
            </div>
            <div class="fs-scroll-stage" id="fs-scroll-stage">
              <div class="fs-img-wrap" id="fs-img-wrap">
                <img class="fs-img" id="fs-img" src="${esc(post.file_url || post.sample_url)}" alt="Post #${post.id}" draggable="false" />
              </div>
            </div>
          </div>
        `
            : ""
        }

        <div class="muted" style="margin-bottom:6px;">${esc(tr("click_tag_hint"))}</div>
        <div class="tag-chips" id="modal-tag-chips" data-post-id="${post.id}">
          ${renderColoredTagChipsHtml(post)}
        </div>
      </div>
    </div>
  `;
}

function wirePreviewModal(post: R34Post) {
  clearModalAutoTimer();
  preloadNextPostImage(state.previewList, state.previewIndex);

  const advanceModalAuto = () => {
    if (!state.previewAutoPlay || state.previewList.length <= 1) return;
    if (state.previewAutoRandom) {
      let next = Math.floor(Math.random() * state.previewList.length);
      if (next === state.previewIndex) next = (next + 1) % state.previewList.length;
      state.previewIndex = next;
      state.downloadStatusMsg = "";
      render();
    } else if (state.previewIndex < state.previewList.length - 1 || state.previewCollectionMode) {
      stepPreview(1);
    } else {
      state.previewAutoPlay = false;
      render();
    }
  };

  if (state.previewAutoPlay && state.previewList.length > 1) {
    const vid = document.getElementById("modal-video") as HTMLVideoElement | null;
    if (vid) {
      vid.loop = false;
      vid.addEventListener("ended", advanceModalAuto, { once: true });
    } else {
      modalAutoTimer = window.setTimeout(advanceModalAuto, state.previewAutoDelaySec * 1000);
    }
  }

  document.getElementById("modal-backdrop")?.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).id === "modal-backdrop") closePreview();
  });
  document.getElementById("btn-viewer-sfw-blur")?.addEventListener("click", toggleSfwBlur);
  document.getElementById("btn-close-modal")?.addEventListener("click", closePreview);
  document.getElementById("btn-close-modal-top")?.addEventListener("click", closePreview);
  document.getElementById("btn-prev-preview")?.addEventListener("click", () => stepPreview(-1));
  document.getElementById("btn-next-preview")?.addEventListener("click", () => stepPreview(1));

  document.getElementById("btn-modal-autoplay")?.addEventListener("click", () => {
    state.previewAutoPlay = !state.previewAutoPlay;
    state.previewAutoMenuOpen = false;
    render();
  });

  document.getElementById("btn-modal-auto-menu")?.addEventListener("click", (e) => {
    e.stopPropagation();
    state.previewAutoMenuOpen = !state.previewAutoMenuOpen;
    state.previewColMenuOpen = false;
    render();
  });

  document.getElementById("modal-auto-popover")?.addEventListener("click", (e) => e.stopPropagation());

  document.querySelectorAll<HTMLButtonElement>("[data-modal-delay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.previewAutoDelaySec = Number(btn.dataset.modalDelay) || 5;
      render();
    });
  });

  const modalCustomInput = document.getElementById("modal-auto-custom-sec") as HTMLInputElement | null;
  const applyModalCustomSec = () => {
    if (!modalCustomInput) return;
    const raw = parseInt(modalCustomInput.value, 10);
    if (!Number.isNaN(raw)) {
      state.previewAutoDelaySec = Math.min(99, Math.max(1, raw));
      render();
    }
  };
  modalCustomInput?.addEventListener("change", applyModalCustomSec);
  modalCustomInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyModalCustomSec();
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-modal-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.previewAutoRandom = btn.dataset.modalMode === "rand";
      render();
    });
  });

  document.getElementById("btn-modal-col")?.addEventListener("click", (e) => {
    e.stopPropagation();
    state.previewColMenuOpen = !state.previewColMenuOpen;
    state.previewAutoMenuOpen = false;
    render();
  });

  document.getElementById("modal-col-popover")?.addEventListener("click", (e) => e.stopPropagation());

  document.querySelectorAll<HTMLButtonElement>("[data-modal-toggle-col]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const colId = btn.dataset.modalToggleCol;
      if (!colId) return;
      try {
        state.collections = await invoke<PostCollection[]>("toggle_post_in_collection", {
          collectionId: colId,
          post,
        });
        render();
      } catch {
        // ignore
      }
    });
  });

  document.getElementById("modal-col-create-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("modal-col-new-input") as HTMLInputElement | null;
    const name = (input?.value || "").trim();
    if (!name) return;
    try {
      const cols = await invoke<PostCollection[]>("create_collection", { name });
      const created = cols[0];
      if (created) {
        state.collections = await invoke<PostCollection[]>("toggle_post_in_collection", {
          collectionId: created.id,
          post,
        });
      } else {
        state.collections = cols;
      }
      render();
    } catch {
      // ignore
    }
  });

  // Touch swipe left/right on mobile modal media to navigate between posts
  const swipeArea = document.getElementById("modal-media-swipe");
  if (swipeArea) {
    let touchStartX = 0;
    let touchStartY = 0;
    swipeArea.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }
      },
      { passive: true }
    );
    swipeArea.addEventListener(
      "touchend",
      (e) => {
        if (e.changedTouches.length === 1) {
          const dx = e.changedTouches[0].clientX - touchStartX;
          const dy = e.changedTouches[0].clientY - touchStartY;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            stepPreview(dx < 0 ? 1 : -1);
          }
        }
      },
      { passive: true }
    );
  }

  document.getElementById("btn-download-media")?.addEventListener("click", async () => {
    state.downloadingMedia = true;
    state.downloadStatusMsg = "";
    render();
    try {
      const savedPath = await invoke<string>("download_post_media", {
        fileUrl: post.file_url || post.sample_url,
        postId: post.id,
        booru: post.booru || "rule34",
      });
      state.downloadStatusMsg = tr("saved_to", { path: savedPath });
    } catch (err) {
      state.downloadStatusMsg = tr("error_prefix", { err: String(err) });
    } finally {
      state.downloadingMedia = false;
      render();
    }
  });

  document.querySelectorAll<HTMLElement>("[data-search-tag]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const tag = chip.dataset.searchTag;
      if (tag) searchTagInPosts(tag);
    });
  });

  document.getElementById("btn-modal-video-fs")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const wrap = document.getElementById("modal-media-swipe");
    const btn = document.getElementById("btn-modal-video-fs");
    if (!wrap || !btn) return;
    const entering = !wrap.classList.contains("video-fs-active");
    wrap.classList.toggle("video-fs-active", entering);
    btn.innerHTML = entering
      ? "×"
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`;
    const androidBridge = (window as unknown as { Rust34Android?: { setFullscreen: (v: boolean) => void } })
      .Rust34Android;
    androidBridge?.setFullscreen(entering);
  });

  // Open mobile fullscreen zoomable lightbox on image/GIF tap or button click
  const openFs = () => {
    if (isVideoUrl(post.file_url)) return;
    state.previewFullscreen = true;
    render();
  };
  document.getElementById("btn-modal-fullscreen")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openFs();
  });
  document.getElementById("modal-img")?.addEventListener("click", () => {
    openFs();
  });

  if (state.previewFullscreen && !isVideoUrl(post.file_url)) {
    wireMobileFullscreenLightbox();
  }
}

function wireMobileFullscreenLightbox() {
  const stage = document.getElementById("fs-scroll-stage");
  const img = document.getElementById("fs-img") as HTMLImageElement | null;
  const btnOut = document.getElementById("btn-fs-zoom-out");
  const btnFit = document.getElementById("btn-fs-zoom-fit");
  const btnIn = document.getElementById("btn-fs-zoom-in");
  const btnWidth = document.getElementById("btn-fs-zoom-width");
  const btnClose = document.getElementById("btn-fs-close");
  if (!stage || !img) return;

  let mode: "fit" | "width" | "custom" = "fit";
  let scale = 1; // 1 = fit scale

  const getFitSize = () => {
    const nw = img.naturalWidth || window.innerWidth;
    const nh = img.naturalHeight || window.innerHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const ratio = Math.min(vw / nw, vh / nh);
    return { fitW: Math.max(1, nw * ratio), fitH: Math.max(1, nh * ratio), nw, nh, vw, vh };
  };

  const applyZoom = (
    newMode: "fit" | "width" | "custom",
    newScale: number,
    anchorClientX?: number,
    anchorClientY?: number
  ) => {
    const { fitW, fitH, nw, nh, vw, vh } = getFitSize();
    const prevW = img.getBoundingClientRect().width || fitW;
    const prevH = img.getBoundingClientRect().height || fitH;
    const prevScrollL = stage.scrollLeft;
    const prevScrollT = stage.scrollTop;

    mode = newMode;
    if (mode === "fit") {
      scale = 1;
      stage.classList.remove("zoomed");
      img.style.width = "";
      img.style.height = "";
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    } else if (mode === "width") {
      const targetW = vw;
      const targetH = Math.round((nh / nw) * targetW);
      scale = Math.max(1, targetW / fitW);
      stage.classList.add("zoomed");
      img.style.width = `${targetW}px`;
      img.style.height = `${targetH}px`;
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    } else {
      scale = Math.max(1, Math.min(6, newScale));
      if (scale <= 1.02) {
        applyZoom("fit", 1);
        return;
      }
      const targetW = Math.round(fitW * scale);
      const targetH = Math.round(fitH * scale);
      stage.classList.add("zoomed");
      img.style.width = `${targetW}px`;
      img.style.height = `${targetH}px`;

      const ax = anchorClientX ?? vw / 2;
      const ay = anchorClientY ?? vh / 2;
      const relX = (prevScrollL + ax) / Math.max(1, prevW);
      const relY = (prevScrollT + ay) / Math.max(1, prevH);
      stage.scrollLeft = Math.max(0, Math.round(relX * targetW - ax));
      stage.scrollTop = Math.max(0, Math.round(relY * targetH - ay));
    }

    if (btnFit) {
      btnFit.textContent = mode === "fit" ? "Fit" : `${Math.round(scale * 100)}%`;
      btnFit.classList.toggle("active", mode === "fit");
    }
    if (btnWidth) {
      btnWidth.classList.toggle("active", mode === "width");
    }
  };

  btnClose?.addEventListener("click", () => {
    state.previewFullscreen = false;
    render();
  });
  btnFit?.addEventListener("click", () => applyZoom("fit", 1));
  btnWidth?.addEventListener("click", () => applyZoom("width", 1));
  btnIn?.addEventListener("click", () => applyZoom("custom", scale * 1.35));
  btnOut?.addEventListener("click", () => applyZoom("custom", scale / 1.35));

  // Auto-select Width mode if it's a very tall manga panel (height > 2.2 * width)
  const autoCheckManga = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > img.naturalWidth * 2.2) {
      applyZoom("width", 1);
    }
  };
  if (img.complete && img.naturalWidth > 0) {
    autoCheckManga();
  } else {
    img.addEventListener("load", autoCheckManga, { once: true });
  }

  // Pinch-to-zoom (2 fingers) + double-tap zoom
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let lastTapTime = 0;

  const touchDist = (t1: Touch, t2: Touch) =>
    Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  stage.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        pinchStartDist = touchDist(e.touches[0], e.touches[1]);
        pinchStartScale = scale;
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapTime < 280) {
          e.preventDefault();
          const t = e.touches[0];
          if (mode === "fit") {
            const isTall = img.naturalHeight > img.naturalWidth * 1.5;
            if (isTall) {
              applyZoom("width", 1);
            } else {
              applyZoom("custom", 2.4, t.clientX, t.clientY);
            }
          } else {
            applyZoom("fit", 1);
          }
          lastTapTime = 0;
        } else {
          lastTapTime = now;
        }
      }
    },
    { passive: false }
  );

  stage.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dist = touchDist(e.touches[0], e.touches[1]);
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        applyZoom("custom", pinchStartScale * (dist / pinchStartDist), midX, midY);
      }
    },
    { passive: false }
  );

  stage.addEventListener(
    "touchend",
    (e) => {
      if (e.touches.length < 2) {
        pinchStartDist = 0;
      }
    },
    { passive: true }
  );
}

// ===== Watermark Generator (Desktop Only) =====
const WM_POSITIONS: { id: WatermarkPosition; icon: string; label: string }[] = [
  { id: "top-left", icon: "↖", label: "Top Left" },
  { id: "top-center", icon: "↑", label: "Top Center" },
  { id: "top-right", icon: "↗", label: "Top Right" },
  { id: "middle-left", icon: "←", label: "Middle Left" },
  { id: "center", icon: "●", label: "Center" },
  { id: "middle-right", icon: "→", label: "Middle Right" },
  { id: "bottom-left", icon: "↙", label: "Bottom Left" },
  { id: "bottom-center", icon: "↓", label: "Bottom Center" },
  { id: "bottom-right", icon: "↘", label: "Bottom Right" },
];

const WM_COLOR_SWATCHES = ["#ffffff", "#000000", "#a78bfa", "#fbbf24", "#f43f5e"];

let wmCachedSampleUrl: string | null = null;
let wmCachedSampleImg: HTMLImageElement | null = null;
let wmCachedLogoUrl: string | null = null;
let wmCachedLogoImg: HTMLImageElement | null = null;

function renderTextOverlayCanvas(
  text: string,
  color: string,
  withShadow: boolean
): HTMLCanvasElement | null {
  const clean = text.trim();
  if (!clean) return null;
  const fontSize = 140;
  const font = `700 ${fontSize}px "Segoe UI", "Inter", system-ui, -apple-system, sans-serif`;
  const pad = withShadow ? 28 : 12;

  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) return null;
  mctx.font = font;
  const metrics = mctx.measureText(clean);
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent || fontSize * 0.82);
  const descent = Math.ceil(metrics.actualBoundingBoxDescent || fontSize * 0.22);
  const textW = Math.ceil(metrics.width);
  const textH = ascent + descent;
  if (textW <= 0 || textH <= 0) return null;

  const canvas = document.createElement("canvas");
  canvas.width = textW + pad * 2;
  canvas.height = textH + pad * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.font = font;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (withShadow) {
    ctx.shadowColor = color.toLowerCase() === "#000000" ? "rgba(255,255,255,0.65)" : "rgba(0,0,0,0.78)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
  }
  ctx.fillStyle = color;
  ctx.fillText(clean, pad, pad + ascent);
  return canvas;
}

function getWatermarkOverlaySource(): HTMLCanvasElement | HTMLImageElement | null {
  if (state.wmType === "logo") {
    return wmCachedLogoImg && wmCachedLogoImg.complete && wmCachedLogoImg.naturalWidth > 0
      ? wmCachedLogoImg
      : null;
  }
  return renderTextOverlayCanvas(state.wmText, state.wmTextColor, state.wmTextShadow);
}

function drawWatermarkPreviewCanvas() {
  const canvas = document.getElementById("wm-preview-canvas") as HTMLCanvasElement | null;
  if (!canvas || !wmCachedSampleImg || !wmCachedSampleImg.complete || !wmCachedSampleImg.naturalWidth) {
    return;
  }
  const bw = wmCachedSampleImg.naturalWidth;
  const bh = wmCachedSampleImg.naturalHeight;
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, bw, bh);
  ctx.drawImage(wmCachedSampleImg, 0, 0, bw, bh);

  const overlay = getWatermarkOverlaySource();
  if (!overlay) return;

  const ovW = overlay instanceof HTMLImageElement ? overlay.naturalWidth : overlay.width;
  const ovH = overlay instanceof HTMLImageElement ? overlay.naturalHeight : overlay.height;
  if (ovW <= 0 || ovH <= 0) return;

  const scaleRatio = Math.max(5, Math.min(85, state.wmScale)) / 100;
  const marginRatio = Math.max(0, Math.min(20, state.wmMargin)) / 100;
  const opacity = Math.max(5, Math.min(100, state.wmOpacity)) / 100;

  let targetW = Math.max(8, Math.round(bw * scaleRatio));
  const aspect = ovH / ovW;
  let targetH = Math.max(4, Math.round(targetW * aspect));
  const maxH = bh * 0.8;
  if (targetH > maxH) {
    targetH = Math.max(4, Math.round(maxH));
    targetW = Math.max(8, Math.round(targetH / aspect));
  }

  const marginPx = Math.round(Math.min(bw, bh) * marginRatio);
  const maxX = Math.max(0, bw - targetW);
  const maxY = Math.max(0, bh - targetH);
  const mX = Math.min(marginPx, maxX);
  const mY = Math.min(marginPx, maxY);

  let ox = maxX - mX;
  if (state.wmPosition.endsWith("left")) ox = mX;
  else if (state.wmPosition.endsWith("center") || state.wmPosition === "center") ox = Math.floor(maxX / 2);

  let oy = maxY - mY;
  if (state.wmPosition.startsWith("top")) oy = mY;
  else if (state.wmPosition.startsWith("middle") || state.wmPosition === "center") oy = Math.floor(maxY / 2);

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.drawImage(overlay, ox, oy, targetW, targetH);
  ctx.restore();
}

function ensureWatermarkImagesLoaded() {
  const sampleUrl = state.wmSource?.sample_data_url || null;
  if (sampleUrl && sampleUrl !== wmCachedSampleUrl) {
    wmCachedSampleUrl = sampleUrl;
    const img = new Image();
    img.onload = () => {
      wmCachedSampleImg = img;
      drawWatermarkPreviewCanvas();
    };
    img.src = sampleUrl;
  } else if (!sampleUrl) {
    wmCachedSampleUrl = null;
    wmCachedSampleImg = null;
  }

  const logoUrl = state.wmLogoDataUrl;
  if (logoUrl && logoUrl !== wmCachedLogoUrl) {
    wmCachedLogoUrl = logoUrl;
    const img = new Image();
    img.onload = () => {
      wmCachedLogoImg = img;
      drawWatermarkPreviewCanvas();
    };
    img.src = logoUrl;
  } else if (!logoUrl) {
    wmCachedLogoUrl = null;
    wmCachedLogoImg = null;
  }

  drawWatermarkPreviewCanvas();
}

async function selectWatermarkSource(isFolder: boolean) {
  state.wmError = "";
  state.wmResult = null;
  state.wmStepDoneCount = 0;
  state.wmStepNotice = "";
  try {
    const picked = await invoke<string | null>(
      isFolder ? "pick_watermark_folder" : "pick_watermark_file"
    );
    if (!picked) return;
    state.wmLoadingSource = true;
    render();
    const info = await invoke<WatermarkSourceInfo>("inspect_watermark_source", {
      path: picked,
      isFolder,
      index: 0,
    });
    state.wmSource = info;
    state.wmOutputDir = info.default_output_dir;
  } catch (err) {
    state.wmError = String(err);
  } finally {
    state.wmLoadingSource = false;
    render();
  }
}

async function stepWatermarkFolder(newIndex: number) {
  const src = state.wmSource;
  if (!src || !src.is_folder || state.wmLoadingSource || state.wmRunning) return;
  const clamped = Math.max(0, Math.min(src.total_images - 1, newIndex));
  if (clamped === src.sample_index) return;
  state.wmError = "";
  state.wmLoadingSource = true;
  render();
  try {
    const info = await invoke<WatermarkSourceInfo>("inspect_watermark_source", {
      path: src.path,
      isFolder: true,
      index: clamped,
    });
    state.wmSource = info;
  } catch (err) {
    state.wmError = String(err);
  } finally {
    state.wmLoadingSource = false;
    render();
  }
}

function getWatermarkOverlayBase64(): string | null {
  if (state.wmType === "logo") {
    if (!state.wmLogoDataUrl) {
      state.wmError = tr("wm_logo_none");
      render();
      return null;
    }
    return state.wmLogoDataUrl;
  }
  const textCanvas = renderTextOverlayCanvas(state.wmText, state.wmTextColor, state.wmTextShadow);
  if (!textCanvas) {
    state.wmError = tr("wm_text_placeholder");
    render();
    return null;
  }
  return textCanvas.toDataURL("image/png");
}

async function runWatermarkCurrentAndNext() {
  const src = state.wmSource;
  if (!src || state.wmRunning) return;
  state.wmError = "";
  const overlayBase64 = getWatermarkOverlayBase64();
  if (!overlayBase64) return;

  state.wmRunning = true;
  state.wmProgress = {
    done: 0,
    total: 1,
    current_file: src.sample_name,
    failed: 0,
  };
  render();

  try {
    const result = await invoke<WatermarkResult>("apply_watermark_batch", {
      req: {
        source_path: src.sample_path,
        is_folder: false,
        output_dir: state.wmOutputDir.trim() || src.default_output_dir,
        overlay_png_base64: overlayBase64,
        opacity: state.wmOpacity / 100,
        scale_percent: state.wmScale,
        position: state.wmPosition,
        margin_percent: state.wmMargin,
      },
    });
    state.wmResult = result;
    state.wmStepDoneCount += result.processed;
    state.wmStepNotice = tr("wm_saved_one_notice", {
      name: src.sample_name,
      done: state.wmStepDoneCount,
    });

    // Automatically advance to the next image in the folder if there is one
    if (src.is_folder && src.sample_index + 1 < src.total_images) {
      const nextInfo = await invoke<WatermarkSourceInfo>("inspect_watermark_source", {
        path: src.path,
        isFolder: true,
        index: src.sample_index + 1,
      });
      state.wmSource = nextInfo;
    }
  } catch (err) {
    state.wmError = String(err);
  } finally {
    state.wmRunning = false;
    render();
  }
}

async function runWatermarkBatch() {
  if (!state.wmSource || state.wmRunning) return;
  state.wmError = "";
  state.wmResult = null;
  state.wmStepNotice = "";

  const overlayBase64 = getWatermarkOverlayBase64();
  if (!overlayBase64) return;

  state.wmRunning = true;
  state.wmProgress = {
    done: 0,
    total: state.wmSource.total_images,
    current_file: "",
    failed: 0,
  };
  render();

  try {
    const result = await invoke<WatermarkResult>("apply_watermark_batch", {
      req: {
        source_path: state.wmSource.path,
        is_folder: state.wmSource.is_folder,
        output_dir: state.wmOutputDir.trim(),
        overlay_png_base64: overlayBase64,
        opacity: state.wmOpacity / 100,
        scale_percent: state.wmScale,
        position: state.wmPosition,
        margin_percent: state.wmMargin,
      },
    });
    state.wmResult = result;
  } catch (err) {
    state.wmError = String(err);
  } finally {
    state.wmRunning = false;
    render();
  }
}

function renderWatermarkSection(container: HTMLElement) {
  const src = state.wmSource;
  const hasWatermark =
    state.wmType === "logo" ? Boolean(state.wmLogoDataUrl) : state.wmText.trim().length > 0;
  const canApply = Boolean(src) && hasWatermark && !state.wmRunning;

  const sourceSummary = src
    ? src.is_folder
      ? tr("wm_source_folder_info", {
          count: src.total_images,
          name: src.sample_name,
          w: src.sample_width,
          h: src.sample_height,
        })
      : tr("wm_source_file_info", {
          name: src.sample_name,
          w: src.sample_width,
          h: src.sample_height,
        })
    : "";

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h1>${esc(tr("wm_title"))}</h1>
        <p class="muted">${esc(tr("wm_subtitle"))}</p>
      </div>
    </div>

    ${state.wmError ? `<div class="alert error">${esc(state.wmError)}</div>` : ""}

    <div class="wm-layout">
      <div class="wm-card">
        <div class="wm-source-bar">
          <button type="button" id="btn-wm-pick-image" class="${src && !src.is_folder ? "primary" : ""}" ${state.wmRunning ? "disabled" : ""}>
            ${esc(tr("wm_pick_image"))}
          </button>
          <button type="button" id="btn-wm-pick-folder" class="${src && src.is_folder ? "primary" : ""}" ${state.wmRunning ? "disabled" : ""}>
            ${esc(tr("wm_pick_folder"))}
          </button>
          ${
            src && src.is_folder && src.total_images > 1
              ? `
            <div class="wm-folder-nav">
              <button type="button" id="btn-wm-prev-img" ${src.sample_index <= 0 || state.wmLoadingSource || state.wmRunning ? "disabled" : ""} title="Previous image">←</button>
              <span class="wm-folder-counter">${src.sample_index + 1} / ${src.total_images}</span>
              <button type="button" id="btn-wm-next-img" ${src.sample_index >= src.total_images - 1 || state.wmLoadingSource || state.wmRunning ? "disabled" : ""} title="Next image">→</button>
            </div>
          `
              : ""
          }
        </div>

        ${
          src
            ? `<div class="wm-source-meta"><strong>${esc(sourceSummary)}</strong><br/>${esc(src.path)}</div>`
            : ""
        }

        <div class="wm-preview-stage">
          ${
            state.wmLoadingSource
              ? `<div class="wm-empty-preview">Loading...</div>`
              : src
                ? `<canvas id="wm-preview-canvas" class="wm-preview-canvas"></canvas>`
                : `<div class="wm-empty-preview">${esc(tr("wm_no_source"))}</div>`
          }
        </div>
      </div>

      <div class="wm-card">
        <div class="wm-field">
          <div class="wm-field-header"><span>${esc(tr("wm_type_label"))}</span></div>
          <div class="wm-seg-toggle">
            <button type="button" id="btn-wm-type-text" class="${state.wmType === "text" ? "active" : ""}">
              ${esc(tr("wm_type_text"))}
            </button>
            <button type="button" id="btn-wm-type-logo" class="${state.wmType === "logo" ? "active" : ""}">
              ${esc(tr("wm_type_logo"))}
            </button>
          </div>
        </div>

        ${
          state.wmType === "text"
            ? `
          <div class="wm-field">
            <input
              id="wm-text-input"
              type="text"
              value="${esc(state.wmText)}"
              placeholder="${esc(tr("wm_text_placeholder"))}"
              autocomplete="off"
            />
          </div>
          <div class="wm-field">
            <div class="wm-field-header"><span>${esc(tr("wm_text_color"))}</span></div>
            <div class="wm-color-row">
              ${WM_COLOR_SWATCHES.map(
                (hex) => `
                <button
                  type="button"
                  class="wm-color-swatch ${state.wmTextColor.toLowerCase() === hex ? "active" : ""}"
                  style="background:${hex};"
                  data-wm-color="${hex}"
                  title="${hex}"
                ></button>
              `
              ).join("")}
              <input id="wm-color-picker" class="wm-color-input" type="color" value="${esc(state.wmTextColor)}" />
            </div>
            <label class="wm-checkbox-row">
              <input id="wm-shadow-check" type="checkbox" ${state.wmTextShadow ? "checked" : ""} />
              <span>${esc(tr("wm_text_shadow"))}</span>
            </label>
          </div>
        `
            : `
          <div class="wm-field">
            <input id="wm-logo-file" type="file" accept="image/png,image/webp,image/jpeg" style="display:none;" />
            <button type="button" id="btn-wm-choose-logo">${esc(tr("wm_logo_pick"))}</button>
            ${
              state.wmLogoDataUrl
                ? `
              <div class="wm-logo-preview-row">
                <img class="wm-logo-thumb" src="${state.wmLogoDataUrl}" alt="Logo" />
                <div class="muted" style="font-size:12px; overflow:hidden; text-overflow:ellipsis;">${esc(state.wmLogoName)}</div>
              </div>
            `
                : `<div class="muted" style="font-size:12px;">${esc(tr("wm_logo_none"))}</div>`
            }
          </div>
        `
        }

        <div class="wm-field">
          <div class="wm-field-header"><span>${esc(tr("wm_position_label"))}</span></div>
          <div class="wm-pos-grid">
            ${WM_POSITIONS.map(
              (p) => `
              <button
                type="button"
                class="wm-pos-btn ${state.wmPosition === p.id ? "active" : ""}"
                data-wm-pos="${p.id}"
                title="${p.label}"
              >${p.icon}</button>
            `
            ).join("")}
          </div>
        </div>

        <div class="wm-field">
          <div class="wm-field-header">
            <span>${esc(tr("wm_opacity_label"))}</span>
            <strong id="wm-opacity-val">${state.wmOpacity}%</strong>
          </div>
          <input id="wm-opacity-range" type="range" min="5" max="100" step="1" value="${state.wmOpacity}" />
        </div>

        <div class="wm-field">
          <div class="wm-field-header">
            <span>${esc(tr("wm_size_label"))}</span>
            <strong id="wm-scale-val">${state.wmScale}%</strong>
          </div>
          <input id="wm-scale-range" type="range" min="5" max="80" step="1" value="${state.wmScale}" />
        </div>

        <div class="wm-field">
          <div class="wm-field-header">
            <span>${esc(tr("wm_margin_label"))}</span>
            <strong id="wm-margin-val">${state.wmMargin}%</strong>
          </div>
          <input id="wm-margin-range" type="range" min="0" max="15" step="1" value="${state.wmMargin}" />
        </div>

        <div class="wm-field">
          <div class="wm-field-header"><span>${esc(tr("wm_output_label"))}</span></div>
          <div class="wm-output-row">
            <input id="wm-output-input" type="text" value="${esc(state.wmOutputDir)}" readonly />
            <button type="button" id="btn-wm-change-output" ${state.wmRunning ? "disabled" : ""}>
              ${esc(tr("wm_change_output"))}
            </button>
          </div>
        </div>

        ${
          state.wmRunning && state.wmProgress
            ? `
          <div class="wm-progress-wrap">
            <div class="muted" id="wm-progress-label" style="font-size:12px;">
              ${esc(tr("wm_applying", { done: state.wmProgress.done, total: state.wmProgress.total }))}
            </div>
            <div class="wm-progress-bar">
              <div
                id="wm-progress-fill"
                class="wm-progress-fill"
                style="width:${state.wmProgress.total > 0 ? ((state.wmProgress.done / state.wmProgress.total) * 100).toFixed(1) : 0}%;"
              ></div>
            </div>
          </div>
        `
            : ""
        }

        ${
          state.wmResult
            ? `
          <div class="alert info" style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <span>${esc(
              state.wmStepNotice
                ? state.wmStepNotice
                : tr("wm_done_notice", {
                    processed: state.wmResult.processed,
                    sec: (state.wmResult.elapsed_ms / 1000).toFixed(1),
                    failed: state.wmResult.failed > 0 ? ` (${state.wmResult.failed} failed)` : "",
                  })
            )}</span>
            <button type="button" id="btn-wm-open-output" class="primary">${esc(tr("wm_open_output"))}</button>
          </div>
        `
            : ""
        }

        <div class="wm-action-row">
          ${
            src && src.is_folder && src.total_images > 1
              ? `
            <button type="button" id="btn-wm-apply-one" class="primary" ${canApply ? "" : "disabled"}>
              ${
                src.sample_index + 1 < src.total_images
                  ? esc(tr("wm_apply_one_next", { cur: src.sample_index + 1, total: src.total_images }))
                  : esc(tr("wm_apply_one_last", { cur: src.sample_index + 1, total: src.total_images }))
              }
            </button>
          `
              : ""
          }
          <button type="button" id="btn-wm-apply" class="${src && src.is_folder && src.total_images > 1 ? "" : "primary"}" ${canApply ? "" : "disabled"}>
            ${
              state.wmRunning && state.wmProgress
                ? esc(tr("wm_applying", { done: state.wmProgress.done, total: state.wmProgress.total }))
                : esc(tr("wm_apply_btn", { count: src ? src.total_images : 0 }))
            }
          </button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("btn-wm-pick-image")?.addEventListener("click", () => {
    void selectWatermarkSource(false);
  });
  document.getElementById("btn-wm-pick-folder")?.addEventListener("click", () => {
    void selectWatermarkSource(true);
  });
  document.getElementById("btn-wm-prev-img")?.addEventListener("click", () => {
    if (state.wmSource) void stepWatermarkFolder(state.wmSource.sample_index - 1);
  });
  document.getElementById("btn-wm-next-img")?.addEventListener("click", () => {
    if (state.wmSource) void stepWatermarkFolder(state.wmSource.sample_index + 1);
  });

  document.getElementById("btn-wm-type-text")?.addEventListener("click", () => {
    state.wmType = "text";
    render();
  });
  document.getElementById("btn-wm-type-logo")?.addEventListener("click", () => {
    state.wmType = "logo";
    render();
  });

  const textInput = document.getElementById("wm-text-input") as HTMLInputElement | null;
  textInput?.addEventListener("input", () => {
    state.wmText = textInput.value;
    const applyBtn = document.getElementById("btn-wm-apply") as HTMLButtonElement | null;
    const applyOneBtn = document.getElementById("btn-wm-apply-one") as HTMLButtonElement | null;
    const disabled = !state.wmSource || !state.wmText.trim() || state.wmRunning;
    if (applyBtn) applyBtn.disabled = disabled;
    if (applyOneBtn) applyOneBtn.disabled = disabled;
    drawWatermarkPreviewCanvas();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-wm-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.wmTextColor = btn.dataset.wmColor || "#ffffff";
      const picker = document.getElementById("wm-color-picker") as HTMLInputElement | null;
      if (picker) picker.value = state.wmTextColor;
      document.querySelectorAll<HTMLButtonElement>("[data-wm-color]").forEach((b) => {
        b.classList.toggle("active", b.dataset.wmColor === state.wmTextColor);
      });
      drawWatermarkPreviewCanvas();
    });
  });

  const colorPicker = document.getElementById("wm-color-picker") as HTMLInputElement | null;
  colorPicker?.addEventListener("input", () => {
    state.wmTextColor = colorPicker.value;
    document.querySelectorAll<HTMLButtonElement>("[data-wm-color]").forEach((b) => {
      b.classList.toggle("active", b.dataset.wmColor?.toLowerCase() === state.wmTextColor.toLowerCase());
    });
    drawWatermarkPreviewCanvas();
  });

  const shadowCheck = document.getElementById("wm-shadow-check") as HTMLInputElement | null;
  shadowCheck?.addEventListener("change", () => {
    state.wmTextShadow = shadowCheck.checked;
    drawWatermarkPreviewCanvas();
  });

  const logoInput = document.getElementById("wm-logo-file") as HTMLInputElement | null;
  document.getElementById("btn-wm-choose-logo")?.addEventListener("click", () => {
    logoInput?.click();
  });
  logoInput?.addEventListener("change", () => {
    const file = logoInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.wmLogoDataUrl = String(reader.result || "");
      state.wmLogoName = file.name;
      render();
    };
    reader.readAsDataURL(file);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-wm-pos]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.wmPosition = btn.dataset.wmPos as WatermarkPosition;
      document.querySelectorAll<HTMLButtonElement>("[data-wm-pos]").forEach((b) => {
        b.classList.toggle("active", b.dataset.wmPos === state.wmPosition);
      });
      drawWatermarkPreviewCanvas();
    });
  });

  const opacityRange = document.getElementById("wm-opacity-range") as HTMLInputElement | null;
  opacityRange?.addEventListener("input", () => {
    state.wmOpacity = Number(opacityRange.value);
    const lbl = document.getElementById("wm-opacity-val");
    if (lbl) lbl.textContent = `${state.wmOpacity}%`;
    drawWatermarkPreviewCanvas();
  });

  const scaleRange = document.getElementById("wm-scale-range") as HTMLInputElement | null;
  scaleRange?.addEventListener("input", () => {
    state.wmScale = Number(scaleRange.value);
    const lbl = document.getElementById("wm-scale-val");
    if (lbl) lbl.textContent = `${state.wmScale}%`;
    drawWatermarkPreviewCanvas();
  });

  const marginRange = document.getElementById("wm-margin-range") as HTMLInputElement | null;
  marginRange?.addEventListener("input", () => {
    state.wmMargin = Number(marginRange.value);
    const lbl = document.getElementById("wm-margin-val");
    if (lbl) lbl.textContent = `${state.wmMargin}%`;
    drawWatermarkPreviewCanvas();
  });

  document.getElementById("btn-wm-change-output")?.addEventListener("click", async () => {
    try {
      const picked = await invoke<string | null>("pick_watermark_folder");
      if (picked) {
        state.wmOutputDir = picked;
        const inp = document.getElementById("wm-output-input") as HTMLInputElement | null;
        if (inp) inp.value = picked;
      }
    } catch {
      // ignore
    }
  });

  document.getElementById("btn-wm-apply-one")?.addEventListener("click", () => {
    void runWatermarkCurrentAndNext();
  });

  document.getElementById("btn-wm-apply")?.addEventListener("click", () => {
    void runWatermarkBatch();
  });

  document.getElementById("btn-wm-open-output")?.addEventListener("click", () => {
    if (state.wmResult?.output_dir) {
      void invoke("open_custom_folder", { path: state.wmResult.output_dir });
    }
  });

  ensureWatermarkImagesLoaded();
}

init();
