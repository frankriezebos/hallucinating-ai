"use strict";
const $ = (selector) => document.querySelector(selector);
const board = $("#cb-board");
const feedback = $("#feedback");
const form = $("#command-form");
const input = $("#command-input");
const storageKey = "daydream-desktop-v1";

// ── AI config lives only in localStorage ────────────────────────
const aiStorageKey = "daydream-ai";
let aiConfig = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(aiStorageKey));
    return saved && typeof saved === "object" && !Array.isArray(saved)
      ? saved
      : {};
  } catch {
    return {};
  }
})();
function saveAiConfig() {
  try {
    localStorage.setItem(aiStorageKey, JSON.stringify(aiConfig));
  } catch {}
}
function configHeader(config = aiConfig) {
  const out = {};
  const provider = config.provider;
  if (provider) {
    const own = config[provider] || {};
    out.provider = provider;
    if (own.key) out.key = own.key;
    if (own.model) out.model = own.model;
    if (
      ["gemini", "openai", "openrouter"].includes(provider) &&
      typeof own.search === "boolean"
    )
      out.search = own.search;
    if (provider === "strata" && own.host) out.host = own.host;
  }
  if (config.image?.provider) out.image = config.image;
  return Object.keys(out).length ? encodeURIComponent(JSON.stringify(out)) : "";
}
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  if (
    typeof input === "string" &&
    input.startsWith("/api/") &&
    !init.headers?.["X-Daydream-Config"] &&
    (init.method === "POST" || input === "/api/setup")
  ) {
    const header = configHeader();
    if (header)
      init = {
        ...init,
        headers: { ...init.headers, "X-Daydream-Config": header },
      };
  }
  const response = await nativeFetch(input, init);
  if (response.headers.get("X-Daydream-Notice") === "search-unavailable") {
    setTimeout(
      () =>
        showToast(
          "Google Search is unavailable for your Gemini key right now.",
          true,
        ),
      0,
    );
  }
  return response;
};

// ── State ────────────────────────────────────────────────────────
let state = {
  theme: "default",
  appearance: "auto",
  custom: null,
  windows: [],
  taskbarWeather: "",
  apps: [],
  spaces: [],
  activeSpace: "",
};
let busy = false;
const newSpaceId = () =>
  `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const cleanWindows = (list) =>
  Array.isArray(list)
    ? list
        .filter(
          (item) =>
            item &&
            ["clock", "weather", "news", "text", "image"].includes(item.type) &&
            typeof item.title === "string",
        )
        .slice(0, 30)
    : [];
const cleanApps = (list) =>
  Array.isArray(list)
    ? list
        .filter(
          (app) =>
            app &&
            typeof app.id === "string" &&
            typeof app.title === "string" &&
            typeof app.html === "string",
        )
        .slice(0, 20)
    : [];

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && typeof saved === "object") {
    state.custom =
      saved.custom && typeof saved.custom === "object" ? saved.custom : null;
    state.theme =
      ["default", "blue", "matrix", "xp", "98", "cyberpunk", "ubuntu"].includes(
        saved.theme,
      ) ||
      (saved.theme === "custom" && state.custom)
        ? saved.theme
        : "default";
    state.appearance = ["auto", "light", "dark"].includes(saved.appearance)
      ? saved.appearance
      : "auto";
    state.taskbarWeather =
      typeof saved.taskbarWeather === "string" ? saved.taskbarWeather : "";
    state.sidebarCity =
      typeof saved.sidebarCity === "string"
        ? saved.sidebarCity.slice(0, 80)
        : "";
    state.sidebarCityManual = saved.sidebarCityManual === true;
    if (Array.isArray(saved.spaces) && saved.spaces.length) {
      state.spaces = saved.spaces
        .filter((space) => space && typeof space.id === "string")
        .slice(0, 12)
        .map((space) => ({
          id: space.id,
          name: String(space.name || "Board").slice(0, 30),
          windows: cleanWindows(space.windows),
          apps: cleanApps(space.apps),
          positions:
            space.positions && typeof space.positions === "object"
              ? space.positions
              : {},
        }));
    }
    if (!state.spaces.length)
      state.spaces = [
        {
          id: newSpaceId(),
          name: "My board",
          windows: cleanWindows(saved.windows),
          apps: cleanApps(saved.apps),
          positions: {},
        },
      ];
    state.activeSpace = state.spaces.some((s) => s.id === saved.activeSpace)
      ? saved.activeSpace
      : state.spaces[0].id;
  }
} catch (error) {
  console.warn("Could not restore state:", error);
}
if (!state.spaces.length)
  state.spaces = [
    {
      id: newSpaceId(),
      name: "My board",
      windows: [],
      apps: [],
      positions: {},
    },
  ];
if (!state.activeSpace) state.activeSpace = state.spaces[0].id;
const activeSpace = () =>
  state.spaces.find((s) => s.id === state.activeSpace) || state.spaces[0];
state.windows = activeSpace().windows;
state.apps = activeSpace().apps;

function save() {
  try {
    const space = activeSpace();
    space.windows = state.windows;
    space.apps = state.apps;
    const { windows, apps, ...rest } = state;
    localStorage.setItem(storageKey, JSON.stringify(rest));
  } catch (error) {
    setFeedback("Could not save.", true);
    console.warn(error);
  }
}

function setFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
}

// ── Theme system ─────────────────────────────────────────────────
const customThemeVars = [
  "--bg",
  "--panel",
  "--panel-2",
  "--line",
  "--text",
  "--muted",
  "--accent",
  "--accent-soft",
  "--hero",
  "--hero-dark",
  "--on-accent",
  "--scheme",
  "--font",
  "--ctl-radius",
  "--t-radius",
  "--desk-bg",
  "--title-bg",
  "--title-text",
  "--taskbar-bg",
];
const fontStacks = {
  system: 'system-ui,"Segoe UI",Roboto,sans-serif',
  serif: 'Georgia,"Times New Roman",serif',
  mono: '"Cascadia Mono",Consolas,"Courier New",monospace',
  rounded: '"Trebuchet MS","Segoe UI",Verdana,sans-serif',
  handwriting: '"Segoe Print","Comic Sans MS","Bradley Hand",cursive',
  retro: 'Tahoma,"MS Sans Serif",Verdana,sans-serif',
  elegant: '"Palatino Linotype",Palatino,Georgia,serif',
  display: 'Impact,"Arial Black","Segoe UI",sans-serif',
};
function colorLum(hex) {
  const channel = (i) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}
const contrast = (a, b) => {
  const [hi, lo] = [colorLum(a), colorLum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const readableOn = (bg) =>
  contrast("#ffffff", bg) >= contrast("#111111", bg) ? "#ffffff" : "#111111";

function sanitizeTheme(raw) {
  const data = raw && typeof raw === "object" ? raw : {};
  const dark = data.scheme !== "light";
  const color = (value, fallback) =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim())
      ? value.trim().toLowerCase()
      : fallback;
  const gradient = (value) =>
    typeof value === "string" &&
    /^(?:repeating-)?(?:linear|radial)-gradient\([#a-z0-9%,.\s()-]{3,300}\)$/i.test(
      value.trim(),
    )
      ? value.trim()
      : "";
  const theme = {
    name:
      (typeof data.name === "string" && data.name.trim().slice(0, 40)) ||
      "Custom",
    scheme: dark ? "dark" : "light",
    bg: color(data.bg, dark ? "#11131b" : "#f4f1ea"),
    panel: color(data.panel, dark ? "#1a1c26" : "#ffffff"),
    panel2: color(data.panel2, dark ? "#20222d" : "#ece8de"),
    line: color(data.line, dark ? "#30313c" : "#cfc9bb"),
    text: color(data.text, dark ? "#f4f0e9" : "#1c1b19"),
    accent: color(data.accent, "#7c6cf0"),
    hero: color(data.hero, "#c0addf"),
    font: fontStacks[data.font] ? data.font : "system",
    radius: Math.min(22, Math.max(0, Math.round(Number(data.radius)) || 0)),
    desktopBackground: gradient(data.desktopBackground),
    titlebar: gradient(data.titlebar),
  };
  const ensure = (fg, bgs, min) =>
    bgs.every((bg) => contrast(fg, bg) >= min) ? fg : readableOn(bgs[0]);
  theme.text = ensure(theme.text, [theme.bg, theme.panel, theme.panel2], 4.5);
  theme.muted = ensure(
    color(data.muted, theme.text),
    [theme.bg, theme.panel],
    3.2,
  );
  theme.accentText = ensure(
    color(data.accentText, readableOn(theme.accent)),
    [theme.accent],
    4.5,
  );
  theme.heroText = ensure(
    color(data.heroText, readableOn(theme.hero)),
    [theme.hero],
    4.5,
  );
  theme.taskbar = color(data.taskbar, theme.panel2);
  const titleBase = (theme.titlebar.match(/#[0-9a-f]{6}/i) || [
    theme.panel2,
  ])[0].toLowerCase();
  theme.titlebarText = ensure(
    color(data.titlebarText, theme.text),
    [titleBase],
    4.5,
  );
  theme.taskbarText = ensure(theme.text, [theme.taskbar], 4.5);
  return theme;
}

function themeVariables(theme) {
  const vars = {
    "--bg": theme.bg,
    "--panel": theme.panel,
    "--panel-2": theme.panel2,
    "--line": theme.line,
    "--text": theme.text,
    "--muted": theme.muted,
    "--accent": theme.accent,
    "--accent-soft":
      contrast(theme.accent, theme.bg) >= 3 ? theme.accent : theme.text,
    "--hero": theme.hero,
    "--hero-dark": theme.heroText,
    "--on-accent": theme.accentText,
    "--scheme": theme.scheme,
    "--font": fontStacks[theme.font],
    "--ctl-radius": `${Math.min(theme.radius, 10)}px`,
    "--t-radius": `${theme.radius}px`,
    "--title-text": theme.titlebarText,
    "--taskbar-bg": theme.taskbar,
  };
  if (theme.desktopBackground) vars["--desk-bg"] = theme.desktopBackground;
  if (theme.titlebar) vars["--title-bg"] = theme.titlebar;
  return vars;
}

// Light and dark: "auto" follows the device setting, "light"/"dark" override it.
const lightQuery = window.matchMedia("(prefers-color-scheme: light)");
function resolvedAppearance() {
  if (state.appearance === "light" || state.appearance === "dark")
    return state.appearance;
  return lightQuery.matches ? "light" : "dark";
}
function applyAppearance() {
  // Preset looks (xp, 98, matrix, …) and AI-made themes carry their own colours.
  const own = !["default"].includes(state.theme);
  const light = !own && resolvedAppearance() === "light";
  document.body.classList.toggle("mode-light", light);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = light ? "#f4f1ea" : "#11131b";
}
lightQuery.addEventListener("change", () => {
  if (state.appearance === "auto") applyAppearance();
});

function setTheme(theme, custom = state.custom) {
  state.theme = theme === "custom" && !custom ? "default" : theme;
  if (theme === "custom" && custom) state.custom = custom;
  const style = document.body.style;
  customThemeVars.forEach((name) => style.removeProperty(name));
  document.body.className =
    state.theme === "default"
      ? ""
      : `theme-${state.theme === "custom" ? "custom" : state.theme}`;
  if (state.theme === "custom")
    Object.entries(themeVariables(state.custom)).forEach(([name, value]) =>
      style.setProperty(name, value),
    );
  applyAppearance();
  const palette = paletteCss();
  document
    .querySelectorAll(".float-frame")
    .forEach((frame) =>
      frame.contentWindow?.postMessage({ ddTheme: palette }, "*"),
    );
  save();
}

function paletteCss() {
  const css = getComputedStyle(document.body);
  const value = (name, fallback = "") =>
    css.getPropertyValue(name).trim() || fallback;
  const font = value("--font");
  const radius = value("--ctl-radius");
  return (
    `:root{--bg:${value("--bg")}!important;--surface:${value("--panel")}!important;--surface-2:${value("--panel-2")}!important;--text:${value("--text")}!important;--muted:color-mix(in srgb,${value("--text")} 65%,${value("--bg")})!important;--accent:${value("--accent")}!important;--on-accent:${value("--on-accent", "#1d1a24")}!important;--border:${value("--line")}!important;--radius:12px;color-scheme:${value("--scheme", "dark")}}` +
    `[data-tb=accent]{background-image:${value("--btn-img", "none")}!important}` +
    (font ? `*{font-family:${font}!important}` : "") +
    (radius
      ? `button,input,select,textarea{border-radius:${radius}!important}`
      : "")
  );
}

function appStyles() {
  return `<style id="dd-theme">${paletteCss()}</style><style>:where(*,*::before,*::after){box-sizing:border-box}:where(body){margin:0;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.45}:where(button,input,select,textarea){font:inherit}[data-tb=page]{background-color:var(--bg)!important}[data-tb=surface]{background-color:var(--surface)!important}[data-tb=raised]{background-color:var(--surface-2)!important}[data-tb=accent]{background-color:var(--accent)!important}[data-tc=text]{color:var(--text)!important}[data-tc=muted]{color:var(--muted)!important}[data-tc=onaccent]{color:var(--on-accent)!important}[data-tr]{border-color:var(--border)!important}:where(button,[role=button]):hover{filter:brightness(1.15)}::placeholder{color:var(--muted)!important}</style><script>addEventListener('message',e=>{if(e.data&&typeof e.data.ddTheme==='string'){const s=document.getElementById('dd-theme');if(s)s.textContent=e.data.ddTheme}})</script><script>(${themeScript.toString()})()</script>`;
}

function themeScript() {
  const probe = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  const parse = (color) => {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000";
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
  };
  const lum = ({ r, g, b }) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const sat = ({ r, g, b }) => Math.max(r, g, b) - Math.min(r, g, b);
  const levels = ["page", "surface", "raised"];
  const skip = new Set([
    "SCRIPT",
    "STYLE",
    "SVG",
    "CANVAS",
    "IMG",
    "VIDEO",
    "HEAD",
    "META",
    "LINK",
    "TITLE",
    "PATH",
  ]);
  let queued = false;
  const apply = () => {
    queued = false;
    document.documentElement.dataset.tb = document.body.dataset.tb = "page";
    const all = [
      document.documentElement,
      document.body,
      ...document.body.querySelectorAll("*"),
    ].slice(0, 2000);
    for (const el of all) {
      if (skip.has(el.tagName.toUpperCase()) || el.closest("svg")) continue;
      const style = getComputedStyle(el);
      const interactive = el.matches(
        "button,[role=button],input[type=button],input[type=submit]",
      );
      if (!el.dataset.tb && style.backgroundImage === "none") {
        const bg = parse(style.backgroundColor);
        if (bg.a > 0.3) {
          if (interactive && sat(bg) > 35) {
            el.dataset.tb = "accent";
            el.dataset.tc = "onaccent";
          } else if (lum(bg) > 0.45 && sat(bg) <= 35 + (interactive ? 0 : 25)) {
            const parent =
              el === document.documentElement || el === document.body
                ? null
                : el.parentElement && el.parentElement.closest("[data-tb]");
            const above = parent ? levels.indexOf(parent.dataset.tb) : -1;
            el.dataset.tb =
              el === document.documentElement || el === document.body
                ? "page"
                : levels[above < 0 ? 1 : above === 1 ? 2 : above === 2 ? 1 : 1];
          }
        }
      }
      if (!el.dataset.tc) {
        const color = parse(style.color);
        if (color.a > 0.5 && lum(color) < 0.45 && sat(color) <= 90)
          el.dataset.tc = lum(color) < 0.2 ? "text" : "muted";
      }
      if (!el.dataset.tr) {
        const border = parse(style.borderTopColor);
        if (
          parseFloat(style.borderTopWidth) > 0 &&
          border.a > 0.3 &&
          lum(border) > 0.5
        )
          el.dataset.tr = "1";
      }
    }
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(apply);
    }
  };
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    new MutationObserver(queue).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });
  });
}

const appPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">`;
const storageShim = `<script>try{localStorage.getItem('x')}catch(e){for(const n of['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,n,{configurable:true,value:{getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>void m.set(String(k),String(v)),removeItem:k=>void m.delete(String(k)),clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}})}}</script>`;

function appDocument(html, extra = "") {
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${appPolicy}${storageShim}${appStyles()}${extra}`;
  if (/<head[^>]*>/i.test(html))
    return html.replace(/<head[^>]*>/i, (m) => m + head);
  if (/<html[^>]*>/i.test(html))
    return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`);
  if (/<body[^>]*>/i.test(html))
    return html.replace(/<body[^>]*>/i, (m) => `<head>${head}</head>${m}`);
  return `<!doctype html><html><head>${head}</head><body>${html}</body></html>`;
}

// ── Helpers ──────────────────────────────────────────────────────
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function weatherDescription(code) {
  if (code === 0) return "Clear skies.";
  if ([1, 2, 3].includes(code)) return "Partly cloudy.";
  if ([45, 48].includes(code)) return "Foggy.";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle.";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rainy.";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snowy.";
  if ([95, 96, 99].includes(code)) return "Thunderstorms.";
  return "Some weather.";
}
function makeClock() {
  const clock = node("div", "clock-face");
  clock.setAttribute("aria-label", "Analog clock");
  [
    "clock-dot",
    "hand hour-hand",
    "hand minute-hand",
    "hand second-hand",
    "tick t12",
    "tick t3",
    "tick t6",
    "tick t9",
  ].forEach((name) => clock.append(node("span", name)));
  return clock;
}
function updateClocks() {
  const now = new Date();
  const time = new Intl.DateTimeFormat(i18n.locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
  const day = new Intl.DateTimeFormat(i18n.locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(now);
  const clockEl = $("#digital-clock");
  if (clockEl) clockEl.textContent = time;
  $("#taskbar-clock").textContent = time;
  const dateEl = $("#clock-date");
  if (dateEl) dateEl.textContent = day;
  $("#top-date").textContent = new Intl.DateTimeFormat(i18n.locale, {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(now);
  document.querySelectorAll(".clock-face").forEach((clock) => {
    clock.querySelector(".hour-hand").style.transform =
      `rotate(${(now.getHours() % 12) * 30 + now.getMinutes() / 2}deg)`;
    clock.querySelector(".minute-hand").style.transform =
      `rotate(${now.getMinutes() * 6 + now.getSeconds() / 10}deg)`;
    clock.querySelector(".second-hand").style.transform =
      `rotate(${now.getSeconds() * 6}deg)`;
  });
  document.querySelectorAll(".clock-readout").forEach((el) => {
    el.textContent = `${time} · ${day}`;
  });
}

// ── Fill card body content ───────────────────────────────────────
function fillPinBody(body, item) {
  if (item.type === "clock") {
    body.append(makeClock(), node("div", "clock-readout"));
  } else if (item.type === "weather" && item.data) {
    body.append(
      node("div", "weather-temp", `${Math.round(item.data.temperature)}°`),
      node(
        "div",
        "weather-detail",
        `${weatherDescription(item.data.code)} Wind ${Math.round(item.data.wind)} km/h`,
      ),
      node("div", "weather-detail", `${item.data.city}, ${item.data.country}`),
    );
    const src = node("a", "source-link", "Weather by Open-Meteo ↗");
    src.href = "https://open-meteo.com/";
    src.target = "_blank";
    src.rel = "noopener noreferrer";
    body.append(src);
  } else if (item.type === "news" && Array.isArray(item.articles)) {
    const list = node("ul");
    item.articles.forEach((article) => {
      try {
        const linkUrl = new URL(article.url);
        if (!["http:", "https:"].includes(linkUrl.protocol)) return;
        const li = node("li");
        const link = node("a", "", article.title);
        link.href = linkUrl.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        if (article.date) link.append(node("small", "", article.date));
        li.append(link);
        list.append(li);
      } catch {}
    });
    body.append(
      node("small", "", `Headlines from ${item.source || "NOS"}`),
      list,
    );
  } else if (item.type === "image" && /^data:image\//.test(item.src || "")) {
    const wrap = node("div", "image-win");
    const img = node("img");
    img.src = item.src;
    img.alt = item.prompt || item.title;
    const dl = node("a", "", "Download ↓");
    dl.href = item.src;
    dl.download = "daydream-image.jpg";
    wrap.append(img, dl);
    body.append(wrap);
  } else if (item.type === "text") {
    body.textContent = item.content || "";
  }
}

// ── Pin colour rotation ──────────────────────────────────────────
const pinColors = ["", "pin-blue", "pin-green", "pin-yellow", "pin-purple"];
let pinColorIndex = 0;
function nextPinColor() {
  const c = pinColors[pinColorIndex % pinColors.length];
  pinColorIndex++;
  return c;
}

// ── Position helpers ─────────────────────────────────────────────
let topPinZ = 10;
function getPositions() {
  return activeSpace().positions || (activeSpace().positions = {});
}
function savedPos(id) {
  return getPositions()[id];
}
function savePos(id, x, y, rot) {
  getPositions()[id] = { x, y, rot };
  save();
}
function removePos(id) {
  delete getPositions()[id];
}

function scatterPosition(index) {
  const boardRect = board.getBoundingClientRect();
  const cols = Math.max(1, Math.floor((boardRect.width || 900) / 310));
  const col = index % cols;
  const row = Math.floor(index / cols);
  const baseX = 24 + col * 300 + (col % 2) * 20;
  const baseY = 30 + row * 320 + (col % 3) * 15;
  const jitterX = (Math.random() - 0.5) * 40;
  const jitterY = (Math.random() - 0.5) * 30;
  return { x: Math.max(8, baseX + jitterX), y: Math.max(24, baseY + jitterY) };
}
function randomTilt() {
  return (Math.random() - 0.5) * 5;
}

// ── Drag logic ───────────────────────────────────────────────────
function makeDraggable(card, id) {
  const header = card.querySelector(".pin-header");
  header.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button,input,form")) return;
    event.preventDefault();
    card.style.zIndex = ++topPinZ;
    card.style.transform = `rotate(${parseFloat(card.dataset.rot || 0)}deg) scale(1.03)`;
    const startX = event.clientX - card.offsetLeft;
    const startY = event.clientY - card.offsetTop;
    header.setPointerCapture(event.pointerId);
    const move = (e) => {
      const x = Math.max(0, e.clientX - startX);
      const y = Math.max(0, e.clientY - startY);
      card.style.left = `${x}px`;
      card.style.top = `${y}px`;
    };
    const stop = () => {
      card.style.transform = `rotate(${parseFloat(card.dataset.rot || 0)}deg)`;
      savePos(
        id,
        card.offsetLeft,
        card.offsetTop,
        parseFloat(card.dataset.rot || 0),
      );
      header.removeEventListener("pointermove", move);
      header.removeEventListener("pointerup", stop);
      header.removeEventListener("pointercancel", stop);
    };
    header.addEventListener("pointermove", move);
    header.addEventListener("pointerup", stop);
    header.addEventListener("pointercancel", stop);
  });
  card.addEventListener("pointerdown", () => {
    card.style.zIndex = ++topPinZ;
  });
}

// ── Build a pin card ─────────────────────────────────────────────
const itemIcons = {
  clock: "clock",
  weather: "sun",
  news: "news",
  text: "sparkle",
  image: "sparkle",
  app: "sparkle",
};
const pinCards = new Map(); // id -> card element

function buildPinCard(item, index) {
  const card = node("section", `pin-card ${nextPinColor()}`);
  card.setAttribute("role", "article");
  card.setAttribute("aria-label", item.title);
  card.dataset.id = item.id;

  // Position
  const pos = savedPos(item.id);
  const rot = pos ? pos.rot : randomTilt();
  card.dataset.rot = rot;
  card.style.transform = `rotate(${rot}deg)`;
  card.style.zIndex = ++topPinZ;

  if (pos) {
    card.style.left = `${pos.x}px`;
    card.style.top = `${pos.y}px`;
  } else {
    const { x, y } = scatterPosition(index);
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
    savePos(item.id, x, y, rot);
  }

  // Header
  const header = node("div", "pin-header");
  const iconWrap = node("div", "pin-icon");
  iconWrap.append(icon(itemIcons[item.type] || "sparkle"));
  const title = node("div", "pin-title", item.title);
  const controls = node("div", "pin-controls");

  const refreshBtn = node("button", "pin-btn");
  refreshBtn.type = "button";
  refreshBtn.setAttribute("aria-label", "Rebuild");
  refreshBtn.title = "Rebuild";
  refreshBtn.append(icon("refresh"));

  const closeBtn = node("button", "pin-btn");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Remove");
  closeBtn.title = "Remove from board";
  closeBtn.append(icon("close"));

  controls.append(refreshBtn, closeBtn);
  header.append(iconWrap, title, controls);

  // Body
  const body = node("div", "pin-body");
  if (item.type === "app") {
    card.classList.add("pin-app");
    const frame = document.createElement("iframe");
    frame.className = "pin-frame";
    frame.title = item.title;
    frame.style.height = "320px";
    frame.setAttribute("sandbox", "allow-scripts");
    frame.srcdoc = appDocument(item.html);
    body.append(frame);
  } else {
    fillPinBody(body, item);
  }

  // Improve form at bottom
  const improveForm = node("form", "pin-improve-form");
  const improveInput = node("input");
  improveInput.type = "text";
  improveInput.placeholder =
    item.type === "app"
      ? "Change or improve this app…"
      : "Change or improve this…";
  improveInput.maxLength = 300;
  improveInput.setAttribute("aria-label", "Improve");
  const sendBtn = node("button", "pin-btn");
  sendBtn.type = "submit";
  sendBtn.setAttribute("aria-label", "Apply");
  sendBtn.append(icon("arrow"));
  improveForm.append(improveInput, sendBtn);

  card.append(header, body, improveForm);

  // ── Wire interactions ────────────────────────────────────────
  closeBtn.addEventListener("click", () => removePin(item.id));

  refreshBtn.addEventListener("click", () => {
    runPinTask(card, "Rebuilding…", async () => {
      if (item.type === "app" && item.prompt) {
        const result = await generateApp(item.prompt, startJob());
        if (result.kind === "app") {
          const built = await perfectApp(item.prompt, result, startJob());
          item.html = built.html;
          const frame = body.querySelector(".pin-frame");
          if (frame) frame.srcdoc = appDocument(item.html);
          save();
          return "App rebuilt.";
        }
      }
      const rebuilt = await rebuildItem(item);
      body.replaceChildren();
      fillPinBody(body, item);
      updateClocks();
      save();
      return rebuilt;
    });
  });

  improveForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const change = improveInput.value.trim();
    if (!change) return;
    improveInput.value = "";
    if (item.type === "app") {
      runPinTask(card, "Improving app…", async () => {
        const job = startJob();
        const built = await improveApp(item, change, job);
        item.html = built.html;
        const frame = body.querySelector(".pin-frame");
        if (frame) frame.srcdoc = appDocument(item.html);
        save();
        return "App updated.";
      });
    } else {
      removePin(item.id);
      submit(
        item.type === "weather"
          ? `weather in ${change}`
          : `${item.prompt || item.title}: ${change}`,
      );
    }
  });

  makeDraggable(card, item.id);
  return card;
}

async function rebuildItem(item) {
  if (item.type === "weather") {
    item.data = await getWeather(item.data?.city || "Amsterdam");
    return `Weather updated.`;
  }
  if (item.type === "news") {
    item.articles = item.topic
      ? await getTopicNews(item.topic)
      : await getNews(item.country || "NL");
    return "News refreshed.";
  }
  if (item.type === "clock") return "Clock refreshed.";
  if (item.type === "image" && item.prompt) {
    const data = await getJson("/api/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: item.prompt }),
    });
    item.src = await shrinkImage(data.image);
    return "Image regenerated.";
  }
  return "Done.";
}

function runPinTask(card, startMessage, work) {
  if (busy) {
    showToast("Another build is running. Please wait.", true);
    return;
  }
  busy = true;
  form.querySelector("button").disabled = true;
  card.classList.add("pin-busy");
  setFeedback(startMessage);
  work()
    .then((msg) => {
      setFeedback(msg);
    })
    .catch((error) => {
      const text =
        error.name === "AbortError"
          ? "Cancelled."
          : error.message || "Could not rebuild.";
      setFeedback(text, true);
      showToast(text, error.name !== "AbortError");
    })
    .finally(() => {
      busy = false;
      form.querySelector("button").disabled = false;
      card.classList.remove("pin-busy");
    });
}

// ── Render the whole board ───────────────────────────────────────
function render() {
  // Remove cards that no longer exist
  pinCards.forEach((card, id) => {
    const exists =
      state.windows.some((w) => w.id === id) ||
      state.apps.some((a) => a.id === id);
    if (!exists) {
      card.remove();
      pinCards.delete(id);
    }
  });

  // Add new cards
  const allItems = [
    ...state.apps.map((app) => ({ ...app, type: "app" })),
    ...state.windows,
  ];
  $("#cb-empty").hidden = allItems.length > 0;

  allItems.forEach((item, index) => {
    if (!pinCards.has(item.id)) {
      const card = buildPinCard(item, index);
      board.append(card);
      pinCards.set(item.id, card);
    }
  });

  updateClocks();
  renderApps();
}

function removePin(id) {
  if (state.apps.some((a) => a.id === id)) {
    state.apps = state.apps.filter((a) => a.id !== id);
  } else {
    state.windows = state.windows.filter((w) => w.id !== id);
  }
  removePos(id);
  pinCards.get(id)?.remove();
  pinCards.delete(id);
  $("#cb-empty").hidden = state.apps.length + state.windows.length > 0;
  save();
  renderApps();
}

function addWindow(item) {
  const id = crypto.randomUUID();
  const newItem = { ...item, id };
  state.windows.unshift(newItem);
  state.windows.slice(30).forEach((old) => {
    removePos(old.id);
    pinCards.get(old.id)?.remove();
    pinCards.delete(old.id);
  });
  state.windows = state.windows.slice(0, 30);
  save();
  const card = buildPinCard(newItem, 0);
  board.append(card);
  pinCards.set(id, card);
  $("#cb-empty").hidden = true;
  updateClocks();
  renderApps();
}

function addApp(title, html, prompt) {
  const app = { id: crypto.randomUUID(), title, html, prompt };
  state.apps.unshift(app);
  state.apps.slice(20).forEach((old) => {
    removePos(old.id);
    pinCards.get(old.id)?.remove();
    pinCards.delete(old.id);
  });
  state.apps = state.apps.slice(0, 20);
  save();
  const card = buildPinCard({ ...app, type: "app" }, 0);
  board.append(card);
  pinCards.set(app.id, card);
  $("#cb-empty").hidden = true;
  renderApps();
}

// ── Apps sidebar ─────────────────────────────────────────────────
function renderApps() {
  const list = $("#app-list");
  list.replaceChildren();
  const appSection = $("#app-section");
  appSection.hidden = state.apps.length === 0;
  document.querySelectorAll(".app-task").forEach((el) => el.remove());
  state.apps.forEach((app) => {
    const row = node("div", "app-row");
    const open = node("button", "app-open", app.title);
    open.type = "button";
    open.prepend(icon("sparkle"));
    open.addEventListener("click", () => {
      const card = pinCards.get(app.id);
      if (card) {
        card.style.zIndex = ++topPinZ;
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    const remove = node("button", "float-button", "");
    remove.type = "button";
    remove.setAttribute("aria-label", `Delete ${app.title}`);
    remove.append(icon("close"));
    remove.addEventListener("click", () => removePin(app.id));
    row.append(open, remove);
    list.append(row);

    const task = node("button", "app-task open", app.title);
    task.type = "button";
    task.addEventListener("click", () => {
      const card = pinCards.get(app.id);
      if (card) {
        card.style.zIndex = ++topPinZ;
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    $("#taskbar-items").append(task);
  });
  state.windows.forEach((item) => {
    const task = node("button", "app-task open", item.title);
    task.type = "button";
    task.addEventListener("click", () => {
      const card = pinCards.get(item.id);
      if (card) {
        card.style.zIndex = ++topPinZ;
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    $("#taskbar-items").append(task);
  });
}

$("#cb-apps-close")?.addEventListener("click", () => {
  $("#app-section").hidden = true;
});

// ── Floating windows (kept for apps that need full-screen, but
//    primary UX is pin cards. We keep the infrastructure.) ────────
const openApps = new Map();
let topZ = 20;
function iconButton(name, label, onClick) {
  const button = node("button", "float-button");
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.append(icon(name));
  button.addEventListener("click", onClick);
  return button;
}
function focusApp(win) {
  win.style.zIndex = ++topZ;
}
function makeFloating({
  id,
  title,
  iconName = "sparkle",
  body,
  height = 600,
  width = 520,
  controls,
  headerExtra,
}) {
  const win = node("section", "float-window");
  win.setAttribute("role", "dialog");
  win.setAttribute("aria-label", title);
  const w = Math.min(width, window.innerWidth - 24);
  const h = Math.min(height, window.innerHeight - 110);
  const offset = (openApps.size % 6) * 28;
  win.style.cssText = `width:${w}px;height:${h}px;left:${Math.max(12, (window.innerWidth - w) / 2 - 120 + offset)}px;top:${Math.max(12, 70 + offset)}px;z-index:${++topZ}`;
  const header = node("div", "float-header");
  header.append(icon(iconName), node("strong", "", title));
  if (headerExtra) header.append(headerExtra(win));
  const bar = node("div", "float-controls");
  bar.append(
    ...(controls ? controls(win) : []),
    iconButton("minimize", "Minimize", () => {
      win.hidden = true;
    }),
    iconButton("maximize", "Maximize or restore", () =>
      win.classList.toggle("maximized"),
    ),
    iconButton("close", "Close", () => {
      win.remove();
      openApps.delete(id);
    }),
  );
  header.append(bar);
  win.append(header, body);
  win.addEventListener("pointerdown", () => focusApp(win));
  header.addEventListener("pointerdown", (event) => {
    if (
      event.target.closest("button,input,form") ||
      win.classList.contains("maximized")
    )
      return;
    const startX = event.clientX - win.offsetLeft;
    const startY = event.clientY - win.offsetTop;
    header.setPointerCapture(event.pointerId);
    const move = (e) => {
      win.style.left = `${Math.min(Math.max(0, e.clientX - startX), window.innerWidth - 80)}px`;
      win.style.top = `${Math.min(Math.max(0, e.clientY - startY), window.innerHeight - 80)}px`;
    };
    const stop = () => {
      header.removeEventListener("pointermove", move);
      header.removeEventListener("pointerup", stop);
      header.removeEventListener("pointercancel", stop);
    };
    header.addEventListener("pointermove", move);
    header.addEventListener("pointerup", stop);
    header.addEventListener("pointercancel", stop);
  });
  header.addEventListener("dblclick", (event) => {
    if (!event.target.closest("button,input,form"))
      win.classList.toggle("maximized");
  });
  $("#floating").append(win);
  openApps.set(id, win);
  return win;
}

// ── API helpers ──────────────────────────────────────────────────
async function getJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The request failed.");
  return data;
}
async function getWeather(city) {
  return getJson(`/api/weather?city=${encodeURIComponent(city)}`);
}
async function fetchNewsXml(url) {
  const response = await fetch(url);
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || "Could not load the news.");
  }
  return response.text();
}
function parseNews(source) {
  const xml = new DOMParser().parseFromString(source, "application/xml");
  if (xml.querySelector("parsererror"))
    throw new Error("Could not read the news feed.");
  const text = (el, sel) => el.querySelector(sel)?.textContent || "";
  const articles = [...xml.querySelectorAll("item, entry")]
    .slice(0, 8)
    .map((item) => {
      const date = new Date(
        text(item, "pubDate") ||
          text(item, "published") ||
          text(item, "updated"),
      );
      return {
        title: text(item, "title").trim() || "Untitled",
        url:
          text(item, "link") ||
          item.querySelector("link[href]")?.getAttribute("href") ||
          "",
        date: Number.isNaN(date.getTime())
          ? ""
          : new Intl.DateTimeFormat(i18n.locale, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }).format(date),
      };
    });
  if (!articles.length) throw new Error("No headlines available right now.");
  return articles;
}
async function getNews(country = "NL") {
  return parseNews(
    await fetchNewsXml(`/api/news?country=${encodeURIComponent(country)}`),
  );
}
async function getTopicNews(topic) {
  return parseNews(
    await fetchNewsXml(
      `/api/news-topic?q=${encodeURIComponent(topic)}&lang=${encodeURIComponent(i18n.lang)}`,
    ),
  );
}

function extractCity(prompt) {
  const match = prompt.match(
    /\b(?:in|of|for)\s+([^,?.!]+?)(?=\s+(?:as|on|in|to|please|today|right now)\b|$)/i,
  );
  return match ? match[1].trim() : "";
}
function shrinkImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 768 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

// ── Theme handling ───────────────────────────────────────────────
const themeNames = {
  default: "original",
  xp: "Windows XP-inspired",
  98: "Windows 98-inspired",
  blue: "blue",
  matrix: "matrix",
  cyberpunk: "cyberpunk",
  ubuntu: "Ubuntu-inspired",
};
const presetWords = {
  default: ["original", "default", "reset", "purple", "lavender", "normal"],
  blue: ["blue"],
  matrix: ["matrix", "hacker"],
  cyberpunk: ["cyberpunk", "cyberpunk 2077", "neon"],
  ubuntu: ["ubuntu", "linux", "gnome"],
  xp: ["xp", "windows xp", "windows"],
  98: ["98", "windows 98", "windows 95", "95", "classic"],
};
function presetFor(text) {
  const core = text
    .toLowerCase()
    .replace(
      /\b(change|switch|make|set|turn|the|a|an|my|it|to|into|theme|style|look|vibe|of|website|desktop|site|page|please|like|use|apply|me|with)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  return (
    Object.keys(presetWords).find((theme) =>
      presetWords[theme].includes(core),
    ) || ""
  );
}
async function applyThemeRequest(text) {
  const preset = presetFor(text);
  if (preset) {
    setTheme(preset);
    return `Your ${themeNames[preset]} theme is ready.`;
  }
  const response = await fetch("/api/theme", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: text, lang: i18n.lang }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error || "Could not design that theme.");
  const custom = sanitizeTheme(data);
  setTheme("custom", custom);
  return `Your "${custom.name}" theme is ready.`;
}

// ── Image generation ─────────────────────────────────────────────
const imageWords =
  "(?:image|picture|photo|photograph|illustration|drawing|painting|artwork|logo|poster|wallpaper|portrait|sketch)";
const imageRequest = new RegExp(
  `^\\s*(?:please\\s+)?(?:(?:generate|create|make|draw|paint|render|design|show|give|get|produce)(?:\\s+me)?\\s+(?:an?\\s+|the\\s+|some\\s+)?(?:[\\w-]+\\s+){0,2}?${imageWords}\\b|draw\\b|paint\\b|imagine\\b)`,
  "i",
);
function imageSubject(prompt) {
  const subject = prompt
    .replace(
      new RegExp(
        `^\\s*(?:please\\s+)?(?:(?:generate|create|make|draw|paint|render|design|show|give|get|produce)(?:\\s+me)?\\s+(?:an?\\s+|the\\s+|some\\s+)?(?:[\\w-]+\\s+){0,2}?${imageWords}\\s*(?:of|with|showing|about|depicting)?\\s*|(?:draw|paint|imagine)\\s+(?:me\\s+)?)`,
        "i",
      ),
      "",
    )
    .trim();
  return subject || prompt.trim();
}
async function makeImage(prompt) {
  const subject = imageSubject(prompt);
  const data = await getJson("/api/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: subject }),
  });
  const src = await shrinkImage(data.image);
  addWindow({
    type: "image",
    title: subject.length > 40 ? `${subject.slice(0, 37)}…` : subject,
    src,
    prompt: subject,
  });
  return "Your image is pinned.";
}

const titleCase = (text) => text.replace(/\b\p{L}/gu, (l) => l.toUpperCase());
const cleanTopic = (text) =>
  text
    .replace(/[?!.]+$/, "")
    .replace(/^(?:the|a|an)\s+/i, "")
    .trim()
    .slice(0, 100);

async function makeStudy(topic) {
  setFeedback(`Studying ${topic}…`);
  const [study, news] = await Promise.all([
    getJson("/api/study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, lang: i18n.lang }),
    }),
    getTopicNews(topic).catch(() => []),
  ]);
  const name = titleCase(topic).slice(0, 30);
  const space = createSpace(`Study: ${name}`.slice(0, 30));
  renderSpaces();
  addWindow({
    type: "text",
    title: `Top 10: ${study.title || name}`.slice(0, 60),
    content: study.facts.map((f, i) => `${i + 1}. ${f}`).join("\n\n"),
    prompt: `Give me a top 10 of good-to-know facts about ${topic}`,
  });
  if (news.length)
    addWindow({
      type: "news",
      title: `Latest news: ${name}`.slice(0, 60),
      source: "Google News",
      articles: news,
      topic,
    });
  let note = "";
  if (aiStatus?.image?.provider && study.images?.[0]) {
    setFeedback(`Study open. Painting illustration…`);
    try {
      const data = await getJson("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: study.images[0] }),
      });
      const src = await shrinkImage(data.image);
      if (state.activeSpace === space.id)
        addWindow({
          type: "image",
          title: name.slice(0, 40),
          src,
          prompt: study.images[0],
        });
    } catch (error) {
      note = ` Illustration failed: ${error.message}`;
    }
  }
  return `Study on ${topic} is pinned.${note}`;
}

// ── Main command router ──────────────────────────────────────────
async function runCommand(prompt) {
  const lower = prompt.toLowerCase();
  const study = prompt.match(
    /^\s*(?:please\s+)?(?:make|create|build|do|write)\s+(?:me\s+)?an?\s+(?:study|studie)\s+(?:about|on|of|over)\s+(.+)$/i,
  );
  if (study && cleanTopic(study[1]))
    return await makeStudy(cleanTopic(study[1]));

  const topicNews = prompt.match(
    /^\s*(?:please\s+)?(?:show|get|give|find|open)?\s*(?:me\s+)?(?:the\s+)?(?:latest|newest|recent|current|top)?\s*(?:news|headlines)\s+(?:about|on|regarding|over)\s+(.+)$/i,
  );
  if (
    topicNews &&
    cleanTopic(topicNews[1]) &&
    !/\b(netherlands|dutch|nos|holland)\b/i.test(topicNews[1])
  ) {
    const topic = cleanTopic(topicNews[1]);
    addWindow({
      type: "news",
      title: `Latest news: ${titleCase(topic)}`.slice(0, 60),
      source: "Google News",
      articles: await getTopicNews(topic),
      topic,
    });
    return `News about ${topic} pinned.`;
  }
  const topicFirst = prompt.match(
    /\b(?:latest|newest|recent|laatste|nieuwste|actuele)\s+([\w&+.\- ]{2,40}?)\s+(?:news|headlines|nieuws)\b/i,
  );
  if (
    topicFirst &&
    cleanTopic(topicFirst[1]) &&
    !/\b(netherlands|dutch|nos|holland|nederland)\b/i.test(topicFirst[1])
  ) {
    const topic = cleanTopic(topicFirst[1]);
    addWindow({
      type: "news",
      title: `Latest news: ${titleCase(topic)}`.slice(0, 60),
      source: "Google News",
      articles: await getTopicNews(topic),
      topic,
    });
    return `News about ${topic} pinned.`;
  }
  if (
    imageRequest.test(prompt) &&
    !/\b(app|website|web page|game|tool|editor|viewer|gallery|generator|calculator|widget|dashboard)\b/.test(
      lower,
    )
  ) {
    setFeedback("Generating image…");
    return await makeImage(prompt);
  }
  if (
    /\b(theme|vibe)\b/.test(lower) ||
    /\b(change|switch|restyle)\b.*\b(looks?|style)\b/.test(lower)
  )
    return await applyThemeRequest(prompt);
  if (/\bweather\b/.test(lower)) {
    const city = extractCity(prompt);
    if (!city) throw new Error('Tell me a city, e.g. "weather in Paris".');
    const data = await getWeather(city);
    if (/\btaskbar\b/.test(lower)) {
      state.taskbarWeather = data.city;
      $("#taskbar-weather").textContent =
        `${data.city} ${Math.round(data.temperature)}°`;
      save();
      return `${data.city} weather in taskbar.`;
    }
    addWindow({ type: "weather", title: `Weather in ${data.city}`, data });
    return `Weather for ${data.city} pinned.`;
  }
  if (
    /\b(news|headlines)\b/.test(lower) &&
    /\b(netherlands|dutch|nos|holland)\b/.test(lower)
  ) {
    addWindow({
      type: "news",
      title: "News from the Netherlands",
      source: "NOS",
      articles: await getNews("NL"),
      country: "NL",
    });
    return "NOS headlines pinned.";
  }
  if (
    /\b(clock|timepiece)\b/.test(lower) &&
    /\b(add|show|create|make|widget|clock)\b/.test(lower)
  ) {
    addWindow({ type: "clock", title: "Local time" });
    return "Clock pinned.";
  }
  return generateFromAi(prompt);
}

async function generateFromAi(prompt) {
  const job = startJob();
  try {
    const result = await generateApp(prompt, job);
    if (result.kind === "app") {
      const built = await perfectApp(prompt, result, job);
      await job.complete();
      addApp(built.title, built.html, prompt);
      return `${built.title} is pinned.`;
    }
    addWindow({
      type: "text",
      title: result.title,
      content: result.content,
      prompt: prompt.slice(0, 2000),
    });
    return "Pinned.";
  } finally {
    job.end();
  }
}

async function submit(prompt, run = runCommand) {
  if (busy || !prompt.trim()) return;
  busy = true;
  form.querySelector("button").disabled = true;
  setFeedback(run === makeImage ? "Generating image…" : "Building widget…");
  try {
    const message = await run(prompt.trim());
    input.value = "";
    setFeedback(message);
  } catch (error) {
    setFeedback(
      error.name === "AbortError"
        ? "Cancelled."
        : error.message || "Something went wrong.",
      true,
    );
  } finally {
    busy = false;
    form.querySelector("button").disabled = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  submit(input.value);
});
document.querySelectorAll("[data-command]").forEach((button) =>
  button.addEventListener("click", () => {
    const prompt = button.dataset.command;
    input.value = prompt;
    submit(prompt, button.dataset.image !== undefined ? makeImage : runCommand);
  }),
);

$("#clear-button").addEventListener("click", () => {
  state.windows.forEach((item) => {
    removePos(item.id);
    pinCards.get(item.id)?.remove();
    pinCards.delete(item.id);
  });
  state.apps.forEach((app) => {
    removePos(app.id);
    pinCards.get(app.id)?.remove();
    pinCards.delete(app.id);
  });
  state.windows = [];
  state.apps = [];
  state.taskbarWeather = "";
  $("#taskbar-weather").textContent = "";
  if (activeSpace().positions) activeSpace().positions = {};
  save();
  render();
  setFeedback("Board cleared.");
});

// ── Spaces ───────────────────────────────────────────────────────
function renderSpaces(editing = "") {
  const list = $("#space-list");
  list.replaceChildren();
  const name = activeSpace().name;
  $("#crumb-name").textContent = name;
  $("#task-name").textContent = name.toUpperCase();
  state.spaces.forEach((space) => {
    const row = node(
      "div",
      `space-row${space.id === state.activeSpace ? " active nav-item" : ""}`,
    );
    if (space.id === editing) {
      const field = node("input", "space-edit");
      field.value = space.name;
      field.maxLength = 30;
      field.setAttribute("aria-label", "Board name");
      let done = false;
      const finish = (commit) => {
        if (done) return;
        done = true;
        const value = field.value.trim();
        if (commit && value) {
          space.name = value;
          save();
        }
        renderSpaces();
      };
      field.addEventListener("keydown", (event) => {
        if (event.key === "Enter") finish(true);
        if (event.key === "Escape") finish(false);
      });
      field.addEventListener("blur", () => finish(true));
      row.append(field);
      list.append(row);
      field.focus();
      field.select();
      return;
    }
    const open = node("button", "space-open");
    open.type = "button";
    open.append(icon("grid"), node("span", "", space.name));
    open.addEventListener("click", () => switchSpace(space.id));
    open.addEventListener("dblclick", () => renderSpaces(space.id));
    row.append(open, node("span", "nav-indicator"));
    const rename = node("button", "space-rename", "✎");
    rename.type = "button";
    rename.title = `Rename ${space.name}`;
    rename.addEventListener("click", () => renderSpaces(space.id));
    row.append(rename);
    if (state.spaces.length > 1)
      row.append(
        iconButton("close", `Delete ${space.name}`, () =>
          deleteSpace(space.id),
        ),
      );
    list.append(row);
  });
}

function switchSpace(id) {
  if (id === state.activeSpace || !state.spaces.some((s) => s.id === id))
    return;
  save();
  pinCards.forEach((card) => card.remove());
  pinCards.clear();
  openApps.forEach((win) => win.remove());
  openApps.clear();
  state.activeSpace = id;
  state.windows = activeSpace().windows;
  state.apps = activeSpace().apps;
  save();
  render();
  renderSpaces();
}

function createSpace(name) {
  if (state.spaces.length >= 12) throw new Error("Twelve boards is the limit.");
  const space = {
    id: newSpaceId(),
    name: name.slice(0, 30),
    windows: [],
    apps: [],
    positions: {},
  };
  state.spaces.push(space);
  switchSpace(space.id);
  return space;
}

function deleteSpace(id) {
  const space = state.spaces.find((s) => s.id === id);
  if (!space || state.spaces.length < 2) return;
  const count = space.windows.length + space.apps.length;
  if (
    count &&
    !confirm(
      `Delete "${space.name}" and its ${count} item${count === 1 ? "" : "s"}?`,
    )
  )
    return;
  if (id === state.activeSpace)
    switchSpace(state.spaces.find((s) => s.id !== id).id);
  state.spaces = state.spaces.filter((s) => s.id !== id);
  save();
  renderSpaces();
}

$("#new-space").addEventListener("click", () => {
  try {
    const space = createSpace(`Board ${state.spaces.length + 1}`);
    renderSpaces(space.id);
  } catch (error) {
    showToast(error.message);
  }
});
renderSpaces();

// ── Toasts ───────────────────────────────────────────────────────
function showToast(text, isError) {
  let stack = $("#toasts");
  if (!stack) {
    stack = node("div", "toasts");
    stack.id = "toasts";
    stack.setAttribute("role", "status");
    stack.setAttribute("aria-live", "polite");
    document.body.append(stack);
  }
  const toast = node("div", `toast${isError ? " error" : ""}`, text);
  const close = node("button", "toast-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Dismiss");
  const remove = () => toast.remove();
  close.addEventListener("click", remove);
  toast.append(close);
  stack.append(toast);
  setTimeout(remove, 8000);
}

// ── Init ─────────────────────────────────────────────────────────
if (state.custom) state.custom = sanitizeTheme(state.custom);
setTheme(state.theme);
render();
setInterval(updateClocks, 1000);
if (state.taskbarWeather) {
  const savedCity = state.taskbarWeather;
  getWeather(savedCity)
    .then((data) => {
      if (state.taskbarWeather === savedCity)
        $("#taskbar-weather").textContent =
          `${data.city} ${Math.round(data.temperature)}°`;
    })
    .catch(() => {});
}

// ── Setup / AI settings ──────────────────────────────────────────
const setup = $("#setup");
const setupForm = $("#setup-form");
const setupStatus = $("#setup-status");
const providerInfo = {
  gemini: {
    label: "Google Gemini",
    name: "Gemini API key",
    link: "https://aistudio.google.com/apikey",
    linkText: "Get a free Gemini key",
  },
  openai: {
    label: "OpenAI",
    name: "OpenAI API key",
    link: "https://platform.openai.com/api-keys",
    linkText: "Get an OpenAI key",
  },
  openrouter: {
    label: "OpenRouter",
    name: "OpenRouter API key",
    link: "https://openrouter.ai/keys",
    linkText: "Get an OpenRouter key",
  },
  ollama: { label: "Ollama", name: "", link: "", linkText: "" },
  strata: {
    label: "Strata",
    name: "Strata key (optional)",
    link: "",
    linkText: "",
  },
};
let setupProvider = "";
const suggestedModels = {
  gemini: [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-latest",
    "gemini-pro-latest",
  ],
  openai: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o", "gpt-4o-mini"],
  openrouter: [
    "openrouter/free",
    "google/gemma-4-31b-it:free",
    "openai/gpt-4.1-mini",
    "anthropic/claude-sonnet-4.5",
    "google/gemini-2.5-flash",
  ],
  strata: [],
};
let aiStatus = null;
let serverStatus = null;

function buildAiStatus() {
  const server = serverStatus || {};
  const own = (name) => aiConfig[name] || {};
  const provider = aiConfig.provider || server.provider || "";
  const hasKey = {
    gemini: Boolean(own("gemini").key || server.hasKey?.gemini),
    openai: Boolean(own("openai").key || server.hasKey?.openai),
    openrouter: Boolean(own("openrouter").key || server.hasKey?.openrouter),
    strata: Boolean(own("strata").key || server.hasKey?.strata),
  };
  const image = aiConfig.image;
  return {
    provider,
    configured:
      Boolean(provider) &&
      (["ollama", "strata"].includes(provider) || hasKey[provider]),
    model: {
      ollama: own("ollama").model || server.model?.ollama || "",
      strata: own("strata").model || server.model?.strata || "",
      gemini: own("gemini").model || server.model?.gemini || "",
      openai: own("openai").model || server.model?.openai || "",
      openrouter: own("openrouter").model || server.model?.openrouter || "",
    },
    hasKey,
    search:
      typeof own(provider).search === "boolean"
        ? own(provider).search
        : Boolean(server.search),
    image: {
      provider: image
        ? image.provider === "off"
          ? ""
          : image.provider
        : server.image?.provider || "",
      accountId: image?.accountId || server.image?.accountId || "",
      hasToken: Boolean(image?.token || server.image?.hasToken),
      model: image?.model || server.image?.model || "",
    },
    ollama: server.ollama,
    strata: server.strata,
  };
}

const isFreeModel = (name) =>
  name === "openrouter/free" || name.endsWith(":free");
function syncFreeToggle() {
  $("#setup-free").checked = isFreeModel($("#setup-cloud-model").value.trim());
}
$("#setup-free").addEventListener("change", (event) => {
  $("#setup-cloud-model").value = event.target.checked
    ? "openrouter/free"
    : "openai/gpt-4.1-mini";
});
$("#setup-cloud-model").addEventListener("input", syncFreeToggle);

// Shows what Strata reports at the URL in the form: the loaded models and a hint.
function renderStrataStatus() {
  const { running, models, host, needsKey } = aiStatus?.strata || {
    running: false,
    models: [],
    host: "http://localhost:1234",
    needsKey: false,
  };
  const savedHost = aiConfig.strata?.host || host || "http://localhost:1234";
  if (!$("#setup-strata-host").value) $("#setup-strata-host").value = savedHost;
  const select = $("#setup-strata-model");
  select.replaceChildren(
    ...models.map((name) => {
      const o = node("option", "", name);
      o.value = name;
      return o;
    }),
  );
  const savedModel = aiStatus?.model?.strata;
  if (savedModel && models.includes(savedModel)) select.value = savedModel;
  select.disabled = !models.length;
  const helpEl = $("#setup-strata-help");
  helpEl.replaceChildren(
    document.createTextNode(
      running
        ? needsKey
          ? `Strata is running at ${host} but asks for its key. Paste the key Strata shows in its server settings. `
          : models.length
            ? `Strata is running at ${host}. Everything stays on your computer.`
            : "Strata is running but has no models loaded. Load a model in Strata, then reopen this screen."
        : `Strata was not found at ${$("#setup-strata-host").value || savedHost}. `,
    ),
    ...(running
      ? []
      : [
          Object.assign(node("a", "", "Get Strata"), {
            href: "https://strataai.io",
            target: "_blank",
            rel: "noopener noreferrer",
          }),
          document.createTextNode(", start it, then reopen this screen."),
        ]),
  );
}

function chooseProvider(provider) {
  setupProvider = provider;
  setupStatus.textContent = "";
  setupStatus.classList.remove("error");
  document.querySelectorAll(".setup-option").forEach((button) => {
    const selected = button.dataset.provider === provider;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-checked", selected);
  });
  const info = providerInfo[provider];
  const local = ["ollama", "strata"].includes(provider);
  setupForm.hidden = false;
  // Strata can ask for a local key, so it shows the key row without needing one.
  $("#setup-key-row").hidden = provider === "ollama";
  $("#setup-key-label").textContent = info.name;
  $("#setup-cloud-model-row").hidden = local;
  $("#setup-ollama-row").hidden = provider !== "ollama";
  $("#setup-strata-row").hidden = provider !== "strata";
  $("#setup-search-row").hidden = provider !== "gemini";
  $("#setup-search").checked = Boolean(aiStatus?.search);
  $("#setup-web-row").hidden = !["openai", "openrouter"].includes(provider);
  $("#setup-web").checked = Boolean(aiStatus?.search);
  $("#setup-free-row").hidden = provider !== "openrouter";
  const hasKey = Boolean(aiStatus?.hasKey?.[provider]);
  $("#setup-key").required = !local && !hasKey;
  $("#setup-key-saved").hidden = !hasKey;
  // A typed Strata key stays in the field while the form re-checks the server.
  if (provider !== "strata") $("#setup-key").value = "";
  const setupLink = $("#setup-link");
  setupLink.href = info.link || "#";
  setupLink.textContent = info.linkText || "";
  if (!local) {
    $("#setup-cloud-model").value = aiStatus?.model?.[provider] || "";
    syncFreeToggle();
    $("#setup-model-list").replaceChildren(
      ...(suggestedModels[provider] || []).map((name) => {
        const o = node("option");
        o.value = name;
        return o;
      }),
    );
  }
  if (provider === "ollama") {
    const { running, models } = aiStatus?.ollama || {
      running: false,
      models: [],
    };
    const select = $("#setup-model");
    select.replaceChildren(
      ...models.map((name) => {
        const o = node("option", "", name);
        o.value = name;
        return o;
      }),
    );
    if (aiStatus?.model?.ollama && models.includes(aiStatus.model.ollama))
      select.value = aiStatus.model.ollama;
    select.disabled = !models.length;
    $("#setup-ollama-help").replaceChildren(
      document.createTextNode(
        running
          ? models.length
            ? "Ollama is running. Everything stays on your computer."
            : 'Ollama is running but has no models. Run "ollama pull qwen3" in a terminal, then reopen this screen.'
          : "Ollama was not found. ",
      ),
      ...(running
        ? []
        : [
            Object.assign(node("a", "", "Install and start Ollama"), {
              href: "https://ollama.com/download",
              target: "_blank",
              rel: "noopener noreferrer",
            }),
            document.createTextNode(", then reopen this screen."),
          ]),
    );
  } else if (provider === "strata") {
    renderStrataStatus();
  }
  $("#setup-submit").textContent = local
    ? "Use this model"
    : "Save and connect";
}

// Strata picks its own port, so the URL and key fields need a fresh probe.
// The key field is shared with Gemini/OpenAI/OpenRouter, so only probe while Strata is selected.
let strataProbe = 0;
async function recheckStrata() {
  if (setupProvider !== "strata") return;
  const entry = {
    ...aiConfig.strata,
    host: $("#setup-strata-host").value.trim(),
    model: $("#setup-strata-model").value.trim(),
  };
  const typed = $("#setup-key").value.trim();
  if (typed) entry.key = typed;
  const token = ++strataProbe;
  try {
    const status = await getJson("/api/setup", {
      headers: {
        "X-Daydream-Config": configHeader({
          provider: "strata",
          strata: entry,
        }),
      },
    });
    if (token !== strataProbe || setupProvider !== "strata") return;
    serverStatus = status;
    aiStatus = buildAiStatus();
    chooseProvider("strata");
  } catch (error) {
    if (token !== strataProbe || setupProvider !== "strata") return;
    setupStatus.classList.add("error");
    setupStatus.textContent = error.message;
  }
}
for (const id of ["#setup-strata-host", "#setup-key"]) {
  let timer = 0;
  $(id).addEventListener("input", () => {
    if (setupProvider !== "strata") return;
    clearTimeout(timer);
    timer = setTimeout(recheckStrata, 600);
  });
}

function showSetupTab(tab) {
  setup.querySelector(".setup-card").dataset.tab = tab;
  setup
    .querySelectorAll(".setup-tab")
    .forEach((button) =>
      button.setAttribute("aria-selected", String(button.dataset.tab === tab)),
    );
}
setup
  .querySelectorAll(".setup-tab")
  .forEach((button) =>
    button.addEventListener("click", () => showSetupTab(button.dataset.tab)),
  );

function openSetup(closable) {
  setup.hidden = false;
  showSetupTab("ai");
  setup.dataset.closable = closable ? "1" : "";
  const languageSelect = $("#language-select");
  languageSelect.replaceChildren(
    ...Object.entries(i18n.languages).map(([code, info]) =>
      Object.assign(node("option", "", info.name), { value: code }),
    ),
  );
  languageSelect.value = i18n.lang;
  $("#setup-skip").textContent = closable ? "Close" : "Skip for now";
  chooseProvider(
    aiStatus?.provider && providerInfo[aiStatus.provider]
      ? aiStatus.provider
      : "",
  );
  if (!aiStatus?.provider) setupForm.hidden = true;
  $("#image-status").textContent = "";
  chooseImage(aiStatus?.image?.provider || "off");
  openNewsSettings();
  setup.querySelector(".setup-option").focus();
}
function closeSetup() {
  setup.hidden = true;
  localStorage.setItem("daydream-setup-seen", "1");
}

$("#language-select").addEventListener("change", (event) => {
  i18n.set(event.target.value);
  updateClocks();
  renderSpaces();
});

// Appearance switch (General settings tab)
const appearanceSelect = $("#appearance-select");
appearanceSelect.value = state.appearance;
appearanceSelect.addEventListener("change", (event) => {
  state.appearance = ["auto", "light", "dark"].includes(event.target.value)
    ? event.target.value
    : "auto";
  save();
  applyAppearance();
});

function showAiStatus() {
  const model = aiStatus?.configured
    ? aiStatus.model?.[aiStatus.provider] ||
      providerInfo[aiStatus.provider]?.label
    : "";
  $("#ai-settings-label").textContent = aiStatus?.configured
    ? "Settings"
    : "Set up AI";
  $("#ai-settings-label").title = aiStatus?.configured ? `AI: ${model}` : "";
  $("#ai-settings").classList.toggle("needs-setup", !aiStatus?.configured);
}

async function refreshServerStatus() {
  try {
    serverStatus = await getJson("/api/setup");
  } catch (error) {
    console.warn("Could not read server setup:", error);
  }
  aiStatus = buildAiStatus();
}

document
  .querySelectorAll(".setup-option")
  .forEach((button) =>
    button.addEventListener("click", () =>
      chooseProvider(button.dataset.provider),
    ),
  );
$("#setup-skip").addEventListener("click", closeSetup);
$("#ai-settings").addEventListener("click", async () => {
  await refreshServerStatus();
  openSetup(true);
});
$("#forget-keys").addEventListener("click", () => {
  localStorage.removeItem(aiStorageKey);
  aiConfig = {};
  aiStatus = buildAiStatus();
  showAiStatus();
  $("#forget-status").textContent = "Done. Keys removed.";
  chooseProvider("");
  setupForm.hidden = true;
  chooseImage("off");
});
setup.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeSetup();
});
setupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("#setup-submit");
  submit.disabled = true;
  setupStatus.classList.remove("error");
  setupStatus.textContent =
    setupProvider === "ollama" ? "Checking Ollama…" : "Testing your key…";
  try {
    const local = ["ollama", "strata"].includes(setupProvider);
    const isStrata = setupProvider === "strata";
    const entry = {
      ...aiConfig[setupProvider],
      model: isStrata
        ? $("#setup-strata-model").value.trim()
        : local
          ? $("#setup-model").value.trim()
          : $("#setup-cloud-model").value.trim(),
    };
    if (isStrata) {
      const host = $("#setup-strata-host").value.trim();
      if (host) entry.host = host;
      else delete entry.host;
      const typed = $("#setup-key")
        .value.trim()
        .replace(/^(["'])(.*)\1$/, "$2")
        .trim();
      if (typed) entry.key = typed;
    }
    if (!local) {
      const typed = $("#setup-key")
        .value.trim()
        .replace(/^(["'])(.*)\1$/, "$2")
        .trim();
      if (typed) entry.key = typed;
      if (!entry.key && !aiStatus?.hasKey?.[setupProvider])
        throw new Error("Please paste your API key.");
    }
    if (setupProvider === "gemini") entry.search = $("#setup-search").checked;
    if (["openai", "openrouter"].includes(setupProvider))
      entry.search = $("#setup-web").checked;
    setupStatus.textContent = isStrata
      ? "Checking Strata…"
      : local
        ? "Checking Ollama…"
        : "Testing your key…";
    const candidate = { provider: setupProvider, [setupProvider]: entry };
    await getJson("/api/setup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Daydream-Config": configHeader(candidate),
      },
      body: "{}",
    });
    aiConfig = { ...aiConfig, ...candidate };
    saveAiConfig();
    aiStatus = buildAiStatus();
    $("#setup-key").value = "";
    showAiStatus();
    closeSetup();
    setFeedback(`${providerInfo[setupProvider].label} connected.`);
  } catch (error) {
    setupStatus.classList.add("error");
    setupStatus.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

async function loadAiStatus() {
  await refreshServerStatus();
  showAiStatus();
  if (!aiStatus.configured && !localStorage.getItem("daydream-setup-seen"))
    openSetup(false);
}
loadAiStatus();

// ── News & weather ───────────────────────────────────────────────
const newsKey = "daydream-news";
let newsCountries = [];
let newsPrefs = (() => {
  try {
    return JSON.parse(localStorage.getItem(newsKey)) || {};
  } catch {
    return {};
  }
})();
const tzCountries = {
  "Europe/Amsterdam": "NL",
  "Europe/Brussels": "BE",
  "Europe/Berlin": "DE",
  "Europe/Paris": "FR",
  "Europe/Madrid": "ES",
  "Europe/Rome": "IT",
  "Europe/London": "GB",
  "Europe/Dublin": "IE",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
};
const capitals = {
  NL: "Amsterdam",
  BE: "Brussels",
  DE: "Berlin",
  FR: "Paris",
  ES: "Madrid",
  IT: "Rome",
  GB: "London",
  IE: "Dublin",
  US: "Washington",
  CA: "Ottawa",
  AU: "Canberra",
};

function detectCountry() {
  const region = (navigator.languages || [navigator.language])
    .map((tag) => {
      try {
        return new Intl.Locale(tag).region;
      } catch {
        return "";
      }
    })
    .find(Boolean);
  const zoneName = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const zone =
    tzCountries[zoneName] || (zoneName.startsWith("America/") ? "US" : "");
  const guess = [region, zone].find((code) => code && capitals[code]);
  return guess || "WORLD";
}

async function loadNewsCountries() {
  if (newsCountries.length) return;
  try {
    newsCountries = await getJson("/api/news-countries");
  } catch (error) {
    console.warn("Could not load news countries:", error);
  }
}
function saveNewsPrefs() {
  localStorage.setItem(newsKey, JSON.stringify(newsPrefs));
}

async function openNewsSettings() {
  await loadNewsCountries();
  const select = $("#news-country");
  if (!select.options.length)
    newsCountries.forEach((c) => select.append(new Option(c.name, c.code)));
  const detected = detectCountry();
  select.value = newsPrefs.country || detected;
  $("#news-enabled").checked = !!newsPrefs.enabled;
  const name = newsCountries.find((c) => c.code === detected)?.name;
  $("#news-detected").textContent = name ? `Detected: ${name}.` : "";
  $("#news-status").textContent = "";
}

async function checkNews(initial) {
  if (!newsPrefs.enabled || !newsPrefs.country) return;
  try {
    const articles = await getNews(newsPrefs.country);
    const seen = new Set(newsPrefs.seen || []);
    const fresh = articles.filter((a) => a.url && !seen.has(a.url));
    newsPrefs.seen = [
      ...new Set([...articles.map((a) => a.url), ...seen]),
    ].slice(0, 60);
    saveNewsPrefs();
    if (initial && !seen.size) return;
    const source =
      newsCountries.find((c) => c.code === newsPrefs.country)?.source || "News";
    fresh.slice(0, 3).forEach((article) => {
      if ("Notification" in window && Notification.permission === "granted") {
        const popup = new Notification(`${source}: new headline`, {
          body: article.title,
          tag: article.url,
        });
        popup.onclick = () => {
          window.open(article.url, "_blank", "noopener");
          popup.close();
        };
      } else {
        showToast(`${source}: ${article.title}`, false);
      }
    });
  } catch (error) {
    console.warn("News check failed:", error);
  }
}

$("#news-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = $("#news-status");
  newsPrefs = {
    enabled: $("#news-enabled").checked,
    country: $("#news-country").value,
    seen: [],
  };
  saveNewsPrefs();
  if (!newsPrefs.enabled) {
    status.textContent = "News alerts off.";
    return;
  }
  let note = "";
  if ("Notification" in window && Notification.permission === "default")
    await Notification.requestPermission();
  if (!("Notification" in window) || Notification.permission !== "granted")
    note = " Alerts will appear as pop-ups instead of browser notifications.";
  status.textContent = `Saved.${note}`;
  checkNews(true);
});

loadNewsCountries().then(() => {
  checkNews(true);
  setInterval(checkNews, 5 * 60 * 1000);
});

// ── Image settings ───────────────────────────────────────────────
const imageForm = $("#image-form");
let imageChoice = "off";
function chooseImage(choice) {
  imageChoice = choice;
  imageForm.querySelectorAll(".image-option").forEach((button) => {
    const selected = button.dataset.imageProvider === choice;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-checked", selected);
  });
  $("#image-cf-row").hidden = choice !== "cloudflare";
  $("#image-privacy").hidden = choice !== "pollinations";
  const note = $("#image-ai-note");
  note.hidden = choice !== "ai";
  if (choice === "ai") {
    const name = providerInfo[aiStatus?.provider]?.label || "";
    note.textContent = aiStatus?.configured
      ? `Images come from ${name} (${aiStatus.model?.[aiStatus.provider] || "the model you picked"}), the AI you set up under AI settings.`
      : "No AI is set up yet. Pick one under AI settings first.";
  }
  $("#image-submit").disabled = false;
  const saved = aiStatus?.image;
  $("#image-account").value = saved?.accountId || "";
  $("#image-token").value = "";
  $("#image-token-saved").hidden = !saved?.hasToken;
  $("#image-model").value = saved?.model || "";
}
imageForm.querySelectorAll(".image-option").forEach((button) =>
  button.addEventListener("click", () => {
    $("#image-status").textContent = "";
    chooseImage(button.dataset.imageProvider);
  }),
);
imageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("#image-submit");
  const status = $("#image-status");
  submit.disabled = true;
  status.classList.remove("error");
  status.textContent =
    imageChoice === "off" ? "Saving…" : "Making a test image…";
  try {
    const typedToken = $("#image-token").value.trim();
    const image = { provider: imageChoice };
    if (imageChoice === "cloudflare")
      Object.assign(image, {
        accountId: $("#image-account").value.trim(),
        token: typedToken || aiConfig.image?.token || "",
        model: $("#image-model").value.trim(),
      });
    await getJson("/api/image-setup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Daydream-Config": encodeURIComponent(JSON.stringify({ image })),
      },
      body: "{}",
    });
    aiConfig = { ...aiConfig, image };
    saveAiConfig();
    aiStatus = buildAiStatus();
    status.textContent =
      imageChoice === "off"
        ? "Image generation is off."
        : "Image generation is ready.";
    $("#image-token").value = "";
    $("#image-token-saved").hidden = !aiStatus.image?.hasToken;
  } catch (error) {
    status.classList.add("error");
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

// ── Sidebar weather (now unused in UI but kept for internal logic) ─
async function loadSideWeather(city, manual = false) {
  try {
    const data = await getWeather(city);
    state.sidebarCity = data.city;
    if (manual) state.sidebarCityManual = true;
    save();
  } catch {}
}
function loadDefaultWeather() {
  if (state.sidebarCityManual && state.sidebarCity) return;
  const country = newsPrefs.country || detectCountry();
  loadSideWeather(capitals[country] || "Amsterdam");
}
loadDefaultWeather();
