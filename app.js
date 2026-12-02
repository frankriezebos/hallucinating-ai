const $ = selector => document.querySelector(selector);
const windowsEl = $('#windows');
const feedback = $('#feedback');
const form = $('#command-form');
const input = $('#command-input');
const artForm = $('#image-command-form');
const artInput = $('#image-command-input');
const storageKey = 'daydream-desktop-v1';

// The visitor's AI settings, including API keys, live only in this browser's local storage.
// They are attached to requests as a header, so the server stays stateless and stores nothing.
const aiStorageKey = 'daydream-ai';
let aiConfig = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(aiStorageKey));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
})();
function saveAiConfig() {
  try { localStorage.setItem(aiStorageKey, JSON.stringify(aiConfig)); } catch { /* storage blocked */ }
}
function configHeader(config = aiConfig) {
  const out = {};
  const provider = config.provider;
  if (provider) {
    const own = config[provider] || {};
    out.provider = provider;
    if (own.key) out.key = own.key;
    if (own.model) out.model = own.model;
    if (['gemini', 'openai', 'openrouter'].includes(provider) && typeof own.search === 'boolean') out.search = own.search;
  }
  if (config.image?.provider) out.image = config.image;
  return Object.keys(out).length ? encodeURIComponent(JSON.stringify(out)) : '';
}
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  if (typeof input === 'string' && input.startsWith('/api/') && init.method === 'POST' && !init.headers?.['X-Daydream-Config']) {
    const header = configHeader();
    if (header) init = { ...init, headers: { ...init.headers, 'X-Daydream-Config': header } };
  }
  const response = await nativeFetch(input, init);
  if (response.headers.get('X-Daydream-Notice') === 'search-unavailable') {
    setTimeout(() => showToast('Google Search is unavailable for your Gemini key right now (quota reached or not included in the free plan). Live info such as news may be missing.', true), 0);
  }
  return response;
};
let state = { theme: 'default', custom: null, windows: [], taskbarWeather: '', apps: [], spaces: [], activeSpace: '' };
let busy = false;
const newSpaceId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const cleanWindows = list => Array.isArray(list) ? list.filter(item => item && ['clock', 'weather', 'news', 'text', 'image'].includes(item.type) && typeof item.title === 'string').slice(0, 30) : [];
const cleanApps = list => Array.isArray(list) ? list.filter(app => app && typeof app.id === 'string' && typeof app.title === 'string' && typeof app.html === 'string').slice(0, 20) : [];

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && typeof saved === 'object') {
    state.custom = saved.custom && typeof saved.custom === 'object' ? saved.custom : null;
    state.theme = ['default', 'blue', 'matrix', 'xp', '98', 'cyberpunk', 'ubuntu'].includes(saved.theme) || (saved.theme === 'custom' && state.custom) ? saved.theme : 'default';
    state.taskbarWeather = typeof saved.taskbarWeather === 'string' ? saved.taskbarWeather : '';
    state.sidebarCity = typeof saved.sidebarCity === 'string' ? saved.sidebarCity.slice(0, 80) : '';
    state.sidebarCityManual = saved.sidebarCityManual === true;
    if (Array.isArray(saved.spaces) && saved.spaces.length) {
      state.spaces = saved.spaces.filter(space => space && typeof space.id === 'string').slice(0, 12).map(space => ({ id: space.id, name: String(space.name || 'Workspace').slice(0, 30), windows: cleanWindows(space.windows), apps: cleanApps(space.apps) }));
    }
    if (!state.spaces.length) state.spaces = [{ id: newSpaceId(), name: 'My desktop', windows: cleanWindows(saved.windows), apps: cleanApps(saved.apps) }];
    state.activeSpace = state.spaces.some(space => space.id === saved.activeSpace) ? saved.activeSpace : state.spaces[0].id;
  }
} catch (error) {
  console.warn('Could not restore the desktop:', error);
}
if (!state.spaces.length) state.spaces = [{ id: newSpaceId(), name: 'My desktop', windows: [], apps: [] }];
if (!state.activeSpace) state.activeSpace = state.spaces[0].id;
const activeSpace = () => state.spaces.find(space => space.id === state.activeSpace) || state.spaces[0];
state.windows = activeSpace().windows;
state.apps = activeSpace().apps;

function save() {
  try {
    const space = activeSpace();
    space.windows = state.windows;
    space.apps = state.apps;
    const { windows, apps, ...rest } = state;
    localStorage.setItem(storageKey, JSON.stringify(rest));
  }
  catch (error) { setFeedback('Your browser could not save this desktop. Changes may not persist. Browsers have moods.', true); console.warn(error); }
}

function setFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle('error', isError);
}

function setTheme(theme, custom = state.custom) {
  state.theme = theme === 'custom' && !custom ? 'default' : theme;
  if (theme === 'custom' && custom) state.custom = custom;
  const style = document.body.style;
  customThemeVars.forEach(name => style.removeProperty(name));
  document.body.className = state.theme === 'default' ? '' : `theme-${state.theme === 'custom' ? 'custom' : state.theme}`;
  if (state.theme === 'custom') Object.entries(themeVariables(state.custom)).forEach(([name, value]) => style.setProperty(name, value));
  const palette = paletteCss();
  document.querySelectorAll('.float-frame').forEach(frame => frame.contentWindow && frame.contentWindow.postMessage({ ddTheme: palette }, '*'));
  save();
}

const customThemeVars = ['--bg', '--panel', '--panel-2', '--line', '--text', '--muted', '--accent', '--accent-soft', '--hero', '--hero-dark', '--on-accent', '--scheme', '--font', '--ctl-radius', '--t-radius', '--desk-bg', '--title-bg', '--title-text', '--taskbar-bg'];
const fontStacks = {
  system: 'system-ui,"Segoe UI",Roboto,sans-serif',
  serif: 'Georgia,"Times New Roman",serif',
  mono: '"Cascadia Mono",Consolas,"Courier New",monospace',
  rounded: '"Trebuchet MS","Segoe UI",Verdana,sans-serif',
  handwriting: '"Segoe Print","Comic Sans MS","Bradley Hand",cursive',
  retro: 'Tahoma,"MS Sans Serif",Verdana,sans-serif',
  elegant: '"Palatino Linotype",Palatino,Georgia,serif',
  display: 'Impact,"Arial Black","Segoe UI",sans-serif'
};

function colorLum(hex) {
  const channel = i => { const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}
const contrast = (a, b) => { const [hi, lo] = [colorLum(a), colorLum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const readableOn = bg => contrast('#ffffff', bg) >= contrast('#111111', bg) ? '#ffffff' : '#111111';

// Validates an AI-designed theme: only safe colors, gradients and fonts get through, and unreadable pairs are corrected.
function sanitizeTheme(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const dark = data.scheme !== 'light';
  const color = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : fallback;
  const gradient = value => typeof value === 'string' && /^(?:repeating-)?(?:linear|radial)-gradient\([#a-z0-9%,.\s()-]{3,300}\)$/i.test(value.trim()) ? value.trim() : '';
  const theme = {
    name: (typeof data.name === 'string' && data.name.trim().slice(0, 40)) || 'Custom',
    scheme: dark ? 'dark' : 'light',
    bg: color(data.bg, dark ? '#11131b' : '#f4f1ea'),
    panel: color(data.panel, dark ? '#1a1c26' : '#ffffff'),
    panel2: color(data.panel2, dark ? '#20222d' : '#ece8de'),
    line: color(data.line, dark ? '#30313c' : '#cfc9bb'),
    text: color(data.text, dark ? '#f4f0e9' : '#1c1b19'),
    accent: color(data.accent, '#7c6cf0'),
    hero: color(data.hero, '#c0addf'),
    font: fontStacks[data.font] ? data.font : 'system',
    radius: Math.min(22, Math.max(0, Math.round(Number(data.radius)) || 0)),
    desktopBackground: gradient(data.desktopBackground),
    titlebar: gradient(data.titlebar)
  };
  const ensure = (fg, bgs, min) => bgs.every(bg => contrast(fg, bg) >= min) ? fg : readableOn(bgs[0]);
  theme.text = ensure(theme.text, [theme.bg, theme.panel, theme.panel2], 4.5);
  theme.muted = ensure(color(data.muted, theme.text), [theme.bg, theme.panel], 3.2);
  theme.accentText = ensure(color(data.accentText, readableOn(theme.accent)), [theme.accent], 4.5);
  theme.heroText = ensure(color(data.heroText, readableOn(theme.hero)), [theme.hero], 4.5);
  theme.taskbar = color(data.taskbar, theme.panel2);
  const titleBase = (theme.titlebar.match(/#[0-9a-f]{6}/i) || [theme.panel2])[0].toLowerCase();
  theme.titlebarText = ensure(color(data.titlebarText, theme.text), [titleBase], 4.5);
  theme.taskbarText = ensure(theme.text, [theme.taskbar], 4.5);
  return theme;
}

function themeVariables(theme) {
  const vars = {
    '--bg': theme.bg, '--panel': theme.panel, '--panel-2': theme.panel2, '--line': theme.line, '--text': theme.text, '--muted': theme.muted,
    '--accent': theme.accent, '--accent-soft': contrast(theme.accent, theme.bg) >= 3 ? theme.accent : theme.text,
    '--hero': theme.hero, '--hero-dark': theme.heroText, '--on-accent': theme.accentText, '--scheme': theme.scheme,
    '--font': fontStacks[theme.font], '--ctl-radius': `${Math.min(theme.radius, 10)}px`, '--t-radius': `${theme.radius}px`,
    '--title-text': theme.titlebarText, '--taskbar-bg': theme.taskbar
  };
  if (theme.desktopBackground) vars['--desk-bg'] = theme.desktopBackground;
  if (theme.titlebar) vars['--title-bg'] = theme.titlebar;
  return vars;
}

function updateClocks() {
  const now = new Date();
  const time = new Intl.DateTimeFormat(i18n.locale, { hour: '2-digit', minute: '2-digit' }).format(now);
  const day = new Intl.DateTimeFormat(i18n.locale, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
  $('#digital-clock').textContent = time;
  $('#taskbar-clock').textContent = time;
  $('#clock-date').textContent = day;
  $('#top-date').textContent = new Intl.DateTimeFormat(i18n.locale, { weekday: 'long', month: 'short', day: 'numeric' }).format(now);
  document.querySelectorAll('.clock-face').forEach(clock => {
    clock.querySelector('.hour-hand').style.transform = `rotate(${(now.getHours() % 12) * 30 + now.getMinutes() / 2}deg)`;
    clock.querySelector('.minute-hand').style.transform = `rotate(${now.getMinutes() * 6 + now.getSeconds() / 10}deg)`;
    clock.querySelector('.second-hand').style.transform = `rotate(${now.getSeconds() * 6}deg)`;
  });
  document.querySelectorAll('.clock-readout').forEach(el => { el.textContent = `${time} · ${day}`; });
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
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
  if (code === 0) return 'Clear skies. Suspicious.';
  if ([1, 2, 3].includes(code)) return 'Partly cloudy. Commit to something.';
  if ([45, 48].includes(code)) return 'Foggy. Good luck out there';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle. Neither rain nor dry';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rainy. Wet, as predicted';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snowy. Pretty, until Monday';
  if ([95, 96, 99].includes(code)) return 'Thunderstorms. Stay in';
  return 'Weather. Of some kind';
}

function makeClock() {
  const clock = node('div', 'clock-face');
  clock.setAttribute('aria-label', 'Analog clock');
  ['clock-dot', 'hand hour-hand', 'hand minute-hand', 'hand second-hand', 'tick t12', 'tick t3', 'tick t6', 'tick t9'].forEach(name => clock.append(node('span', name)));
  return clock;
}

function fillWindowBody(body, item) {
  if (item.type === 'clock') {
    body.append(makeClock(), node('div', 'clock-readout'));
  } else if (item.type === 'weather' && item.data) {
    body.append(node('div', 'weather-temp', `${Math.round(item.data.temperature)}°`), node('div', 'weather-detail', `${weatherDescription(item.data.code)} · Wind ${Math.round(item.data.wind)} km/h`), node('div', 'weather-detail', `${item.data.city}, ${item.data.country}`));
    const source = node('a', 'source-link', 'Weather by Open-Meteo ↗');
    source.href = 'https://open-meteo.com/';
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    body.append(source);
  } else if (item.type === 'news' && Array.isArray(item.articles)) {
    const list = node('ul');
    item.articles.forEach(article => {
      try {
        const linkUrl = new URL(article.url);
        if (!['http:', 'https:'].includes(linkUrl.protocol)) return;
        const li = node('li');
        const link = node('a', '', article.title);
        link.href = linkUrl.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        if (article.date) link.append(node('small', '', article.date));
        li.append(link);
        list.append(li);
      } catch { console.warn('Skipped an invalid news link'); }
    });
    body.append(node('small', '', `Latest headlines from ${item.source || 'NOS'} · opens original articles · the world continues`), list);
  } else if (item.type === 'image' && /^data:image\//.test(item.src || '')) {
    const wrap = node('div', 'image-win');
    const img = node('img');
    img.src = item.src;
    img.alt = item.prompt || item.title;
    const save = node('a', '', 'Download ↓');
    save.href = item.src;
    save.download = 'daydream-image.jpg';
    wrap.append(img, save);
    body.append(wrap);
  } else if (item.type === 'text') {
    body.textContent = item.content || '';
  }
}

const itemIcons = { clock: 'clock', weather: 'sun', news: 'news', text: 'sparkle', image: 'sparkle' };
const itemHeights = { clock: 360, weather: 300, news: 470, text: 380, image: 520 };

// Everything typed into the main prompt lives in a floating window; this lists them as tiles so they can be reopened.
function render() {
  windowsEl.replaceChildren();
  const items = [...state.apps.map(app => ({ ...app, type: 'app' })), ...state.windows];
  $('#empty-state').hidden = items.length > 0;
  items.forEach(item => {
    const tile = node('div', 'launch-tile');
    const open = node('button', 'launch-open');
    open.type = 'button';
    open.append(icon(itemIcons[item.type] || 'sparkle'), node('span', '', item.title));
    open.addEventListener('click', () => openFloating(item.id));
    tile.append(open, iconButton('close', `Delete ${item.title}`, () => deleteFloating(item.id)));
    windowsEl.append(tile);
  });
  updateClocks();
  renderApps();
}

const openApps = new Map();
let topZ = 20;
const appPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">`;

const storageShim = `<script>try{localStorage.getItem('x')}catch(e){for(const n of['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,n,{configurable:true,value:{getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>void m.set(String(k),String(v)),removeItem:k=>void m.delete(String(k)),clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}})}}</script>`;

// Runs inside the app frame: re-tags light backgrounds, dark text and light borders so CSS can swap them for the desktop palette.
function themeScript() {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const parse = color => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = color; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
  const lum = ({ r, g, b }) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const sat = ({ r, g, b }) => Math.max(r, g, b) - Math.min(r, g, b);
  const levels = ['page', 'surface', 'raised'];
  const skip = new Set(['SCRIPT', 'STYLE', 'SVG', 'CANVAS', 'IMG', 'VIDEO', 'HEAD', 'META', 'LINK', 'TITLE', 'PATH']);
  let queued = false;
  const apply = () => {
    queued = false;
    document.documentElement.dataset.tb = document.body.dataset.tb = 'page';
    const all = [document.documentElement, document.body, ...document.body.querySelectorAll('*')].slice(0, 2000);
    for (const el of all) {
      if (skip.has(el.tagName.toUpperCase()) || el.closest('svg')) continue;
      const style = getComputedStyle(el);
      const interactive = el.matches('button,[role=button],input[type=button],input[type=submit]');
      if (!el.dataset.tb && style.backgroundImage === 'none') {
        const bg = parse(style.backgroundColor);
        if (bg.a > 0.3) {
          if (interactive && sat(bg) > 35) { el.dataset.tb = 'accent'; el.dataset.tc = 'onaccent'; }
          else if (lum(bg) > 0.45 && sat(bg) <= 35 + (interactive ? 0 : 25)) {
            const parent = el === document.documentElement || el === document.body ? null : el.parentElement && el.parentElement.closest('[data-tb]');
            const above = parent ? levels.indexOf(parent.dataset.tb) : -1;
            el.dataset.tb = el === document.documentElement || el === document.body ? 'page' : levels[above < 0 ? 1 : above === 1 ? 2 : above === 2 ? 1 : 1];
          }
        }
      }
      if (!el.dataset.tc) {
        const color = parse(style.color);
        if (color.a > 0.5 && lum(color) < 0.45 && sat(color) <= 90) el.dataset.tc = lum(color) < 0.2 ? 'text' : 'muted';
      }
      if (!el.dataset.tr) {
        const border = parse(style.borderTopColor);
        if (parseFloat(style.borderTopWidth) > 0 && border.a > 0.3 && lum(border) > 0.5) el.dataset.tr = '1';
      }
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(apply); } };
  document.addEventListener('DOMContentLoaded', () => { apply(); new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] }); });
}

// The theme-dependent part of the app stylesheet; re-sent to open apps when the desktop theme changes.
function paletteCss() {
  const css = getComputedStyle(document.body);
  const value = (name, fallback = '') => css.getPropertyValue(name).trim() || fallback;
  const font = value('--font');
  const radius = value('--ctl-radius');
  const border = value('--btn-border');
  return `:root{--bg:${value('--bg')}!important;--surface:${value('--panel')}!important;--surface-2:${value('--panel-2')}!important;--text:${value('--text')}!important;--muted:color-mix(in srgb,${value('--text')} 65%,${value('--bg')})!important;--accent:${value('--accent')}!important;--on-accent:${value('--on-accent', '#1d1a24')}!important;--border:${value('--line')}!important;--radius:12px;color-scheme:${value('--scheme', 'dark')}}`
    + `[data-tb=accent]{background-image:${value('--btn-img', 'none')}!important${border ? `;border:1px solid ${border}!important` : ''}}`
    + (font ? `*{font-family:${font}!important}` : '')
    + (radius ? `button,input,select,textarea{border-radius:${radius}!important}` : '');
}

function appStyles() {
  return `<style id="dd-theme">${paletteCss()}</style><style>:where(*,*::before,*::after){box-sizing:border-box}:where(body){margin:0;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.45}  :where(button,input,select,textarea){font:inherit}[data-tb=page]{background-color:var(--bg)!important}[data-tb=surface]{background-color:var(--surface)!important}[data-tb=raised]{background-color:var(--surface-2)!important}[data-tb=accent]{background-color:var(--accent)!important}[data-tc=text]{color:var(--text)!important}[data-tc=muted]{color:var(--muted)!important}[data-tc=onaccent]{color:var(--on-accent)!important}[data-tr]{border-color:var(--border)!important}:where(button,[role=button]):hover{filter:brightness(1.15)}::placeholder{color:var(--muted)!important}</style><script>addEventListener('message',e=>{if(e.data&&typeof e.data.ddTheme==='string'){const s=document.getElementById('dd-theme');if(s)s.textContent=e.data.ddTheme}})</script><script>(${themeScript.toString()})()</script>`;
}

function appDocument(html, extra = '') {
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${appPolicy}${storageShim}${appStyles()}${extra}`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, match => match + head);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, match => `${match}<head>${head}</head>`);
  if (/<body[^>]*>/i.test(html)) return html.replace(/<body[^>]*>/i, match => `<head>${head}</head>${match}`);
  return `<!doctype html><html><head>${head}</head><body>${html}</body></html>`;
}

function iconButton(name, label, onClick) {
  const button = node('button', 'float-button');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.append(icon(name));
  button.addEventListener('click', onClick);
  return button;
}

function focusApp(win) {
  win.style.zIndex = ++topZ;
}

function makeFloating({ id, title, iconName = 'sparkle', body, height = 600, width = 520, controls, headerExtra }) {
  const win = node('section', 'float-window');
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-label', title);
  const w = Math.min(width, window.innerWidth - 24);
  const h = Math.min(height, window.innerHeight - 110);
  const offset = (openApps.size % 6) * 28;
  win.style.cssText = `width:${w}px;height:${h}px;left:${Math.max(12, (window.innerWidth - w) / 2 - 120 + offset)}px;top:${Math.max(12, 70 + offset)}px;z-index:${++topZ}`;
  const header = node('div', 'float-header');
  header.append(icon(iconName), node('strong', '', title));
  if (headerExtra) header.append(headerExtra(win));
  const bar = node('div', 'float-controls');
  bar.append(
    ...(controls ? controls(win) : []),
    iconButton('minimize', 'Minimize', () => { win.hidden = true; renderApps(); }),
    iconButton('maximize', 'Maximize or restore', () => win.classList.toggle('maximized')),
    iconButton('close', 'Close', () => { win.remove(); openApps.delete(id); renderApps(); })
  );
  header.append(bar);
  win.append(header, body);
  win.addEventListener('pointerdown', () => focusApp(win));
  header.addEventListener('pointerdown', event => {
    if (event.target.closest('button,input,form') || win.classList.contains('maximized')) return;
    const startX = event.clientX - win.offsetLeft;
    const startY = event.clientY - win.offsetTop;
    header.setPointerCapture(event.pointerId);
    const move = moveEvent => {
      win.style.left = `${Math.min(Math.max(0, moveEvent.clientX - startX), window.innerWidth - 80)}px`;
      win.style.top = `${Math.min(Math.max(0, moveEvent.clientY - startY), window.innerHeight - 80)}px`;
    };
    const stop = () => { header.removeEventListener('pointermove', move); header.removeEventListener('pointerup', stop); header.removeEventListener('pointercancel', stop); };
    header.addEventListener('pointermove', move);
    header.addEventListener('pointerup', stop);
    header.addEventListener('pointercancel', stop);
  });
  header.addEventListener('dblclick', event => { if (!event.target.closest('button,input,form')) win.classList.toggle('maximized'); });
  $('#floating').append(win);
  openApps.set(id, win);
  renderApps();
  updateClocks();
  return win;
}

function reuseFloating(id) {
  const existing = openApps.get(id);
  if (!existing) return false;
  existing.hidden = false;
  focusApp(existing);
  renderApps();
  return true;
}

function openFloating(id) {
  if (state.apps.some(app => app.id === id)) return openApp(id);
  const item = state.windows.find(entry => entry.id === id);
  if (!item || reuseFloating(id)) return;
  const body = node('div', 'window-body float-body');
  fillWindowBody(body, item);
  const actions = windowActions(item, body);
  makeFloating({
    id, title: item.title, iconName: itemIcons[item.type], body, width: 400, height: itemHeights[item.type] || 380,
    headerExtra: () => improveForm(actions.placeholder, change => runWindowTask('Improving this window...', async () => { const message = await actions.improve(change); deleteFloating(item.id); return message; })),
    controls: () => [iconButton('refresh', 'Not what you wanted? Rebuild this window', () => runWindowTask('Trying again. Optimism restored...', async () => {
      const message = await actions.rebuild();
      if (actions.replaces) deleteFloating(item.id);
      return message;
    }))]
  });
}

// The "change or improve" input shown in a window header.
function improveForm(placeholder, onSubmit) {
  const formEl = node('form', 'float-improve');
  const field = node('input');
  field.type = 'text';
  field.placeholder = placeholder;
  field.maxLength = 300;
  field.setAttribute('aria-label', placeholder);
  const send = iconButton('arrow', 'Apply change', () => {});
  send.type = 'submit';
  formEl.append(field, send);
  formEl.addEventListener('submit', event => {
    event.preventDefault();
    const change = field.value.trim();
    if (!change) return;
    field.value = '';
    onSubmit(change);
  });
  return formEl;
}

// What "rebuild" and "improve" mean for each kind of window. A new window only replaces the old one if building it worked.
function windowActions(item, body) {
  const original = (item.prompt || item.title || '').slice(0, 1500);
  const refill = () => { body.replaceChildren(); fillWindowBody(body, item); save(); updateClocks(); };
  if (item.type === 'weather') {
    return {
      placeholder: 'Another city…',
      rebuild: async () => { item.data = await getWeather(item.data.city); refill(); return `Weather in ${item.data.city} is up to date.`; },
      improve: change => runCommand(`weather in ${change}`)
    };
  }
  if (item.type === 'news') {
    return {
      placeholder: 'Another topic…',
      rebuild: async () => {
        if (!item.topic && !item.country) throw new Error('This news window is too old to refresh. Ask for the news again.');
        item.articles = item.topic ? await getTopicNews(item.topic) : await getNews(item.country);
        refill();
        return 'The headlines are fresh. The world is not.';
      },
      improve: change => runCommand(`latest news about ${change}`)
    };
  }
  if (item.type === 'clock') {
    return {
      placeholder: 'Change or improve this clock…',
      rebuild: async () => { refill(); return 'Clock refreshed. Time marches on.'; },
      improve: change => generateFromAi(`Build a clock widget. ${change}`)
    };
  }
  if (item.type === 'image') {
    return {
      placeholder: 'Change this image…',
      replaces: true,
      rebuild: () => makeImage(original),
      improve: change => makeImage(`${original}, ${change}`)
    };
  }
  return {
    placeholder: 'Change or improve this…',
    replaces: true,
    rebuild: () => runCommand(original),
    improve: change => generateFromAi(`${original}\n\nChange requested: ${change}`)
  };
}

async function runWindowTask(startMessage, work) {
  if (busy) { setFeedback('Another build is still running. Patience is a virtue. Or cancel it.', true); return; }
  busy = true;
  form.querySelector('button').disabled = true;
  setFeedback(startMessage);
  try {
    setFeedback(await work());
  } catch (error) {
    const text = error.name === 'AbortError' ? 'Cancelled. We never speak of it.' : error.message || 'Could not rebuild the window.';
    setFeedback(text, true);
    showToast(text, error.name !== 'AbortError');
  } finally {
    busy = false;
    form.querySelector('button').disabled = false;
  }
}

function deleteFloating(id) {
  if (state.apps.some(app => app.id === id)) return deleteApp(id);
  openApps.get(id)?.remove();
  openApps.delete(id);
  state.windows = state.windows.filter(item => item.id !== id);
  save();
  render();
}

function openApp(id) {
  const app = state.apps.find(item => item.id === id);
  if (!app || reuseFloating(id)) return;
  const frame = document.createElement('iframe');
  frame.className = 'float-frame';
  frame.title = app.title;
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.srcdoc = appDocument(app.html);
  makeFloating({
    id, title: app.title, body: frame,
    headerExtra: win => {
      const improveForm = node('form', 'float-improve');
      const field = node('input');
      field.type = 'text';
      field.placeholder = 'Change or improve this app…';
      field.maxLength = 300;
      field.setAttribute('aria-label', `Change or improve ${app.title}`);
      const send = iconButton('arrow', 'Apply change', () => {});
      send.type = 'submit';
      improveForm.append(field, send);
      improveForm.addEventListener('submit', event => {
        event.preventDefault();
        const change = field.value.trim();
        if (!change) return;
        runBuild(win, `Improving ${app.title}...`, job => improveApp(app, change, job), result => {
          if (app.prompt && app.prompt.length + change.length < 1800) app.prompt += `\nChange: ${change}`;
          field.value = '';
          return `${app.title} was updated and tested. It survived.`;
        }, frame, app);
      });
      return improveForm;
    },
    controls: win => [iconButton('refresh', 'Not working? Rebuild and re-test this app', () => {
      if (!app.prompt) return;
      runBuild(win, `Rebuilding ${app.title}...`, async job => {
        const result = await generateApp(`${app.prompt}\n\n(Rebuild this app from scratch. Make sure every button and control works.)`, job);
        if (result.kind !== 'app') throw new Error('The AI did not return an app. Please try again.');
        return perfectApp(app.prompt, result, job);
      }, () => `${app.title} was rebuilt and tested.`, frame, app);
    })]
  });
}

// Runs a build job for an open app and swaps in the new version only if it passed the tests.
async function runBuild(win, startMessage, build, done, frame, app) {
  if (busy) { setFeedback('Another build is still running. Patience is a virtue. Or cancel it.', true); return; }
  busy = true;
  form.querySelector('button').disabled = true;
  win.classList.add('busy');
  setFeedback(startMessage);
  const job = startJob();
  try {
    const built = await build(job);
    await job.complete();
    app.html = built.html;
    frame.srcdoc = appDocument(app.html);
    const message = done(built);
    save();
    setFeedback(message);
  } catch (error) {
    const cancelled = error.name === 'AbortError';
    const text = cancelled ? 'Cancelled. Your app is unchanged.' : error.message || 'Could not update the app.';
    setFeedback(text, true);
    showToast(text, !cancelled);
  } finally {
    job.end();
    busy = false;
    form.querySelector('button').disabled = false;
    win.classList.remove('busy');
  }
}

function showToast(text, isError) {
  let stack = $('#toasts');
  if (!stack) {
    stack = node('div', 'toasts');
    stack.id = 'toasts';
    stack.setAttribute('role', 'status');
    stack.setAttribute('aria-live', 'polite');
    document.body.append(stack);
  }
  const toast = node('div', `toast${isError ? ' error' : ''}`, text);
  const close = node('button', 'toast-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss');
  const remove = () => toast.remove();
  close.addEventListener('click', remove);
  toast.append(close);
  stack.append(toast);
  setTimeout(remove, 8000);
}

function toggleApp(id) {
  const win = openApps.get(id);
  if (win && !win.hidden && Number(win.style.zIndex) === topZ) { win.hidden = true; renderApps(); } else openFloating(id);
}

function deleteApp(id) {
  openApps.get(id)?.remove();
  openApps.delete(id);
  state.apps = state.apps.filter(app => app.id !== id);
  save();
  renderApps();
}

function renderApps() {
  const list = $('#app-list');
  list.replaceChildren();
  $('#app-section').hidden = state.apps.length === 0;
  document.querySelectorAll('.app-task').forEach(el => el.remove());
  state.apps.forEach(app => {
    const row = node('div', 'app-row');
    const open = node('button', 'app-open', app.title);
    open.type = 'button';
    open.prepend(icon('sparkle'));
    open.addEventListener('click', () => openApp(app.id));
    const remove = iconButton('close', `Delete ${app.title}`, () => deleteApp(app.id));
    row.append(open, remove);
    list.append(row);
    const win = openApps.get(app.id);
    const task = node('button', `app-task${win && !win.hidden ? ' open' : ''}`, app.title);
    task.type = 'button';
    task.addEventListener('click', () => toggleApp(app.id));
    $('#taskbar-items').append(task);
  });
  state.windows.forEach(item => {
    const win = openApps.get(item.id);
    if (!win) return;
    const task = node('button', `app-task${!win.hidden ? ' open' : ''}`, item.title);
    task.type = 'button';
    task.addEventListener('click', () => toggleApp(item.id));
    $('#taskbar-items').append(task);
  });
}

function addApp(title, html, prompt) {
  const app = { id: crypto.randomUUID(), title, html, prompt };
  state.apps.unshift(app);
  state.apps.slice(20).forEach(old => { openApps.get(old.id)?.remove(); openApps.delete(old.id); });
  state.apps = state.apps.slice(0, 20);
  save();
  openApp(app.id);
}

function addWindow(item) {
  state.windows.unshift({ ...item, id: crypto.randomUUID() });
  state.windows.slice(30).forEach(old => { openApps.get(old.id)?.remove(); openApps.delete(old.id); });
  state.windows = state.windows.slice(0, 30);
  save();
  render();
  openFloating(state.windows[0].id);
}

const sideWeather = $('#side-weather');
async function loadSideWeather(city, manual = false) {
  const out = $('#side-weather-out');
  out.textContent = 'Looking at the sky…';
  try {
    const data = await getWeather(city);
    state.sidebarCity = data.city;
    if (manual) state.sidebarCityManual = true;
    $('#side-city').value = data.city;
    save();
    out.replaceChildren(node('strong', 'side-temp', `${Math.round(data.temperature)}°`), node('span', '', `${weatherDescription(data.code)} · ${data.city}, ${data.country}`), node('small', '', `Wind ${Math.round(data.wind)} km/h`));
  } catch (error) {
    out.textContent = error.message || 'Could not load the weather.';
  }
}
sideWeather.addEventListener('submit', event => {
  event.preventDefault();
  const city = $('#side-city').value.trim();
  if (city) loadSideWeather(city, true);
});

async function getJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The request failed.');
  return data;
}

async function getWeather(city) {
  return getJson(`/api/weather?city=${encodeURIComponent(city)}`);
}

async function fetchNewsXml(url) {
  const response = await fetch(url);
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || 'Could not load the news.');
  }
  return response.text();
}

function parseNews(source) {
  const xml = new DOMParser().parseFromString(source, 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('Could not read the news feed.');
  const text = (el, sel) => el.querySelector(sel)?.textContent || '';
  const articles = [...xml.querySelectorAll('item, entry')].slice(0, 8).map(item => {
    const date = new Date(text(item, 'pubDate') || text(item, 'published') || text(item, 'updated'));
    return {
      title: text(item, 'title').trim() || 'Untitled article',
      url: text(item, 'link') || item.querySelector('link[href]')?.getAttribute('href') || '',
      date: Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(i18n.locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
    };
  });
  if (!articles.length) throw new Error('No headlines are available right now.');
  return articles;
}

async function getNews(country = 'NL') {
  return parseNews(await fetchNewsXml(`/api/news?country=${encodeURIComponent(country)}`));
}

function extractCity(prompt) {
  const match = prompt.match(/\b(?:in|of|for)\s+([^,?.!]+?)(?=\s+(?:as|on|in|to|please|today|right now)\b|$)/i);
  return match ? match[1].trim() : '';
}

const themeNames = { default: 'original', xp: 'Windows XP-inspired', 98: 'Windows 98-inspired', blue: 'blue', matrix: 'matrix', cyberpunk: 'cyberpunk', ubuntu: 'Ubuntu-inspired' };
const presetWords = { default: ['original', 'default', 'reset', 'purple', 'lavender', 'normal'], blue: ['blue'], matrix: ['matrix', 'hacker'], cyberpunk: ['cyberpunk', 'cyberpunk 2077', 'neon'], ubuntu: ['ubuntu', 'linux', 'gnome'], xp: ['xp', 'windows xp', 'windows'], 98: ['98', 'windows 98', 'windows 95', '95', 'classic'] };

function presetFor(text) {
  const core = text.toLowerCase().replace(/\b(change|switch|make|set|turn|the|a|an|my|it|to|into|theme|style|look|vibe|of|website|desktop|site|page|please|like|use|apply|me|with)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return Object.keys(presetWords).find(theme => presetWords[theme].includes(core)) || '';
}

async function applyThemeRequest(text) {
  const preset = presetFor(text);
  if (preset) {
    setTheme(preset);
    return `Your ${themeNames[preset]} theme is ready. Everything looks different. You're welcome.`;
  }
  let response;
  try {
    response = await fetch('/api/theme', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: text, lang: i18n.lang }) });
  } catch {
    throw new Error('Could not reach the server. Is it running? It does enjoy a nap.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Could not design that theme. Please try again.');
  const custom = sanitizeTheme(data);
  setTheme('custom', custom);
  return `Your “${custom.name}” theme is ready. Bold choice.`;
}

// Re-encodes the picture as a smaller JPEG so many images fit in the browser's storage.
function shrinkImage(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 768 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

const imageWords = '(?:image|picture|photo|photograph|illustration|drawing|painting|artwork|logo|poster|wallpaper|portrait|sketch)';
const imageRequest = new RegExp(`^\\s*(?:please\\s+)?(?:(?:generate|create|make|draw|paint|render|design|show|give|get|produce)(?:\\s+me)?\\s+(?:an?\\s+|the\\s+|some\\s+)?(?:[\\w-]+\\s+){0,2}?${imageWords}\\b|draw\\b|paint\\b|imagine\\b)`, 'i');

function imageSubject(prompt) {
  const subject = prompt.replace(new RegExp(`^\\s*(?:please\\s+)?(?:(?:generate|create|make|draw|paint|render|design|show|give|get|produce)(?:\\s+me)?\\s+(?:an?\\s+|the\\s+|some\\s+)?(?:[\\w-]+\\s+){0,2}?${imageWords}\\s*(?:of|with|showing|about|depicting)?\\s*|(?:draw|paint|imagine)\\s+(?:me\\s+)?)`, 'i'), '').trim();
  return subject || prompt.trim();
}

async function makeImage(prompt) {
  const subject = imageSubject(prompt);
  const data = await getJson('/api/image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: subject }) });
  const src = await shrinkImage(data.image);
  addWindow({ type: 'image', title: subject.length > 40 ? `${subject.slice(0, 37)}…` : subject, src, prompt: subject });
  return 'Your image is ready. Frame it or don\'t.';
}

async function getTopicNews(topic) {
  const lang = i18n.lang;
  return parseNews(await fetchNewsXml(`/api/news-topic?q=${encodeURIComponent(topic)}&lang=${encodeURIComponent(lang)}`));
}

const titleCase = text => text.replace(/\b\p{L}/gu, letter => letter.toUpperCase());
const cleanTopic = text => text.replace(/[?!.]+$/, '').replace(/^(?:the|a|an)\s+/i, '').trim().slice(0, 100);

async function makeStudy(topic) {
  setFeedback(`Studying ${topic}… reading things so you don't have to.`);
  const [study, news] = await Promise.all([
    getJson('/api/study', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, lang: i18n.lang }) }),
    getTopicNews(topic).catch(() => [])
  ]);
  const name = titleCase(topic).slice(0, 30);
  const space = createSpace(`Study: ${name}`.slice(0, 30));
  renderSpaces();
  const here = () => state.activeSpace === space.id;
  addWindow({ type: 'text', title: `Top 10: ${study.title || name}`.slice(0, 60), content: study.facts.map((fact, index) => `${index + 1}. ${fact}`).join('\n\n'), prompt: `Give me a top 10 of good-to-know facts about ${topic}` });
  if (news.length) addWindow({ type: 'news', title: `Latest news: ${name}`.slice(0, 60), source: 'Google News', articles: news, topic });
  let note = '';
  const status = aiStatus;
  if (status?.image?.provider && study.images[0]) {
    setFeedback(`Study on ${topic} is open. Painting an illustration…`);
    try {
      const data = await getJson('/api/image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: study.images[0] }) });
      const src = await shrinkImage(data.image);
      if (here()) addWindow({ type: 'image', title: name.slice(0, 40), src, prompt: study.images[0] });
    } catch (error) {
      note = ` The illustration failed: ${error.message}`;
    }
  }
  return `Your study on ${topic} is ready in its own workspace.${note}`;
}

async function runCommand(prompt) {
  const lower = prompt.toLowerCase();
  const study = prompt.match(/^\s*(?:please\s+)?(?:make|create|build|do|write)\s+(?:me\s+)?an?\s+(?:study|studie)\s+(?:about|on|of|over)\s+(.+)$/i);
  if (study && cleanTopic(study[1])) return await makeStudy(cleanTopic(study[1]));
  const topicNews = prompt.match(/^\s*(?:please\s+)?(?:show|get|give|find|open)?\s*(?:me\s+)?(?:the\s+)?(?:latest|newest|recent|current|top)?\s*(?:news|headlines)\s+(?:about|on|regarding|over)\s+(.+)$/i);
  if (topicNews && cleanTopic(topicNews[1]) && !/\b(netherlands|dutch|nos|holland)\b/i.test(topicNews[1])) {
    const topic = cleanTopic(topicNews[1]);
    addWindow({ type: 'news', title: `Latest news: ${titleCase(topic)}`.slice(0, 60), source: 'Google News', articles: await getTopicNews(topic), topic });
    return `Here's the latest on ${topic}. Opinions not included.`;
  }
  const topicFirst = prompt.match(/\b(?:latest|newest|recent|laatste|nieuwste|actuele)\s+([\w&+.\- ]{2,40}?)\s+(?:news|headlines|nieuws)\b/i);
  if (topicFirst && cleanTopic(topicFirst[1]) && !/\b(netherlands|dutch|nos|holland|nederland)\b/i.test(topicFirst[1])) {
    const topic = cleanTopic(topicFirst[1]);
    addWindow({ type: 'news', title: `Latest news: ${titleCase(topic)}`.slice(0, 60), source: 'Google News', articles: await getTopicNews(topic), topic });
    return `Here's the latest on ${topic}. Opinions not included.`;
  }
  if (imageRequest.test(prompt) && !/\b(app|website|web page|game|tool|editor|viewer|gallery|generator|calculator|widget|dashboard)\b/.test(lower)) {
    setFeedback('Painting your image… art takes time. This is mostly waiting.');
    return await makeImage(prompt);
  }
  if (/\b(theme|vibe)\b/.test(lower) || /\b(change|switch|restyle)\b.*\b(looks?|style)\b/.test(lower)) return await applyThemeRequest(prompt);
  if (/\bweather\b/.test(lower)) {
    const city = extractCity(prompt);
    if (!city) throw new Error('Tell me a city, for example: “show the weather in Rotterdam”. I can\'t guess. I tried.');
    const data = await getWeather(city);
    if (/\btaskbar\b/.test(lower)) {
      state.taskbarWeather = data.city;
      $('#taskbar-weather').textContent = `${data.city} ${Math.round(data.temperature)}°`;
      save();
      return `Weather for ${data.city} is in your taskbar. Glance at it nervously.`;
    }
    addWindow({ type: 'weather', title: `Weather in ${data.city}`, data });
    return `Here's the weather in ${data.city}. We didn't make it. We just report it.`;
  }
  if (/\b(news|headlines)\b/.test(lower) && /\b(netherlands|dutch|nos|holland)\b/.test(lower)) {
    addWindow({ type: 'news', title: 'News from the Netherlands', source: 'NOS', articles: await getNews('NL'), country: 'NL' });
    return 'Here are the latest headlines from NOS. Brace yourself.';
  }
  if (/\b(clock|timepiece)\b/.test(lower) && /\b(add|show|create|make|widget|clock)\b/.test(lower)) {
    addWindow({ type: 'clock', title: 'Local time' });
    return 'A clock for your desktop. Time will now be visible. Sorry.';
  }
  return generateFromAi(prompt);
}

async function generateFromAi(prompt) {
  const job = startJob();
  try {
    const result = await generateApp(prompt, job);
    if (result.kind === 'app') {
      const built = await perfectApp(prompt, result, job);
      await job.complete();
      addApp(built.title, built.html, prompt);
      return `${built.title} is tested and open. It's in My apps, should you need it again.`;
    }
    addWindow({ type: 'text', title: result.title, content: result.content, prompt: prompt.slice(0, 2000) });
    return 'Your new window is ready. It has opinions.';
  } finally {
    job.end();
  }
}

async function submit(prompt, run = runCommand, field = input) {
  if (busy || !prompt.trim()) return;
  busy = true;
  form.querySelector('button').disabled = true;
  artForm.querySelector('button').disabled = true;
  setFeedback(run === makeImage ? 'Painting your image… art takes time. This is mostly waiting.' : 'Making a little magic. Mostly arithmetic...');
  try {
    const message = await run(prompt.trim());
    field.value = '';
    setFeedback(message);
  } catch (error) {
    setFeedback(error.name === 'AbortError' ? 'Cancelled. We never speak of it.' : error.message || 'Something went wrong. Please try again. Or don\'t. Your call.', true);
  } finally {
    busy = false;
    form.querySelector('button').disabled = false;
    artForm.querySelector('button').disabled = false;
  }
}

form.addEventListener('submit', event => { event.preventDefault(); submit(input.value); });
artForm.addEventListener('submit', event => { event.preventDefault(); submit(artInput.value, makeImage, artInput); });
document.querySelectorAll('[data-command]').forEach(button => button.addEventListener('click', () => {
  const prompt = button.dataset.command;
  if (button.dataset.image !== undefined) {
    artInput.value = prompt;
    submit(prompt, makeImage, artInput);
    return;
  }
  input.value = prompt;
  submit(prompt);
}));
$('#clear-button').addEventListener('click', () => {
  state.windows.forEach(item => { openApps.get(item.id)?.remove(); openApps.delete(item.id); });
  state.windows = [];
  state.taskbarWeather = '';
  $('#taskbar-weather').textContent = '';
  save();
  render();
  setFeedback('Your desktop is clear. Very zen. Very empty.');
});
function closeAllFloating() {
  openApps.forEach(win => win.remove());
  openApps.clear();
}

function renderSpaces(editing = '') {
  const list = $('#space-list');
  list.replaceChildren();
  const name = activeSpace().name;
  $('#crumb-name').textContent = name;
  $('#task-name').textContent = name.toUpperCase();
  state.spaces.forEach(space => {
    const row = node('div', `nav-item space-row${space.id === state.activeSpace ? ' active' : ''}`);
    if (space.id === editing) {
      const field = node('input', 'space-edit');
      field.value = space.name;
      field.maxLength = 30;
      field.setAttribute('aria-label', 'Workspace name');
      let done = false;
      const finish = commit => {
        if (done) return;
        done = true;
        const value = field.value.trim();
        if (commit && value) { space.name = value; save(); }
        renderSpaces();
      };
      field.addEventListener('keydown', event => {
        if (event.key === 'Enter') finish(true);
        if (event.key === 'Escape') finish(false);
      });
      field.addEventListener('blur', () => finish(true));
      row.append(field);
      list.append(row);
      field.focus();
      field.select();
      return;
    }
    const open = node('button', 'space-open');
    open.type = 'button';
    open.append(icon('grid'), node('span', '', space.name));
    open.addEventListener('click', () => switchSpace(space.id));
    row.append(open, node('span', 'nav-indicator'));
    const rename = node('button', 'space-rename', '✎');
    rename.type = 'button';
    rename.title = `Rename ${space.name}`;
    rename.setAttribute('aria-label', `Rename ${space.name}`);
    rename.addEventListener('click', () => renderSpaces(space.id));
    open.addEventListener('dblclick', () => renderSpaces(space.id));
    row.append(rename);
    if (state.spaces.length > 1) row.append(iconButton('close', `Delete ${space.name}`, () => deleteSpace(space.id)));
    list.append(row);
  });
}

function switchSpace(id) {
  if (id === state.activeSpace || !state.spaces.some(space => space.id === id)) return;
  save();
  closeAllFloating();
  state.activeSpace = id;
  state.windows = activeSpace().windows;
  state.apps = activeSpace().apps;
  save();
  render();
  renderSpaces();
}

function createSpace(name) {
  if (state.spaces.length >= 12) throw new Error('Twelve workspaces is the limit. Even desks have boundaries.');
  const space = { id: newSpaceId(), name: name.slice(0, 30), windows: [], apps: [] };
  state.spaces.push(space);
  switchSpace(space.id);
  return space;
}

function deleteSpace(id) {
  const space = state.spaces.find(item => item.id === id);
  if (!space || state.spaces.length < 2) return;
  const count = space.windows.length + space.apps.length;
  if (count && !confirm(`Delete "${space.name}" and its ${count} item${count === 1 ? '' : 's'}?`)) return;
  if (id === state.activeSpace) {
    const next = state.spaces.find(item => item.id !== id);
    switchSpace(next.id);
  }
  state.spaces = state.spaces.filter(item => item.id !== id);
  save();
  renderSpaces();
}

$('#new-space').addEventListener('click', () => {
  try {
    const space = createSpace(`Workspace ${state.spaces.length + 1}`);
    renderSpaces(space.id);
  } catch (error) { showToast(error.message); }
});
renderSpaces();

const themeForm = $('#theme-form');
const themeInput = $('#theme-input');
const themeFeedback = $('#theme-feedback');
let themeBusy = false;
function changeLook(text) {
  if (themeBusy) return;
  themeBusy = true;
  themeForm.classList.add('busy');
  themeFeedback.classList.remove('error');
  themeFeedback.textContent = 'Designing your theme. Taste is subjective…';
  applyThemeRequest(text).then(message => {
    themeFeedback.textContent = message;
    themeInput.value = '';
  }).catch(error => {
    themeFeedback.textContent = error.message;
    themeFeedback.classList.add('error');
  }).finally(() => { themeBusy = false; themeForm.classList.remove('busy'); });
}
themeForm.addEventListener('submit', event => { event.preventDefault(); if (themeInput.value.trim()) changeLook(themeInput.value); });
document.querySelectorAll('[data-theme-choice]').forEach(button => button.addEventListener('click', () => changeLook(button.dataset.themeChoice)));

if (state.custom) state.custom = sanitizeTheme(state.custom);
setTheme(state.theme);
render();
$('#side-city').value = state.sidebarCity || '';
setInterval(updateClocks, 1000);
if (state.taskbarWeather) {
  const savedCity = state.taskbarWeather;
  getWeather(savedCity).then(data => {
    if (state.taskbarWeather === savedCity) $('#taskbar-weather').textContent = `${data.city} ${Math.round(data.temperature)}°`;
  }).catch(error => {
    if (state.taskbarWeather === savedCity) setFeedback(`Couldn't refresh taskbar weather: ${error.message}`, true);
  });
}

// First-visit setup: choose Gemini, OpenAI or a local Ollama model. Keys go to the server, never back to the page.
const setup = $('#setup');
const setupForm = $('#setup-form');
const setupStatus = $('#setup-status');
const providerInfo = {
  gemini: { label: 'Google Gemini', name: 'Gemini API key', link: 'https://aistudio.google.com/apikey', linkText: 'Get a free Gemini key' },
  openai: { label: 'OpenAI', name: 'OpenAI API key', link: 'https://platform.openai.com/api-keys', linkText: 'Get an OpenAI key (needs billing credit)' },
  openrouter: { label: 'OpenRouter', name: 'OpenRouter API key', link: 'https://openrouter.ai/keys', linkText: 'Get an OpenRouter key' },
  ollama: { label: 'Ollama', name: '', link: '', linkText: '' }
};
let setupProvider = '';
const suggestedModels = {
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-pro-latest'],
  openai: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o', 'gpt-4o-mini'],
  openrouter: ['openrouter/free', 'google/gemma-4-31b-it:free', 'openai/gpt-4.1-mini', 'anthropic/claude-sonnet-4.5', 'google/gemini-2.5-flash']
};
let aiStatus = null;
let serverStatus = null;

// Merges the settings saved in this browser with what the server offers as an optional fallback.
function buildAiStatus() {
  const server = serverStatus || {};
  const own = name => aiConfig[name] || {};
  const provider = aiConfig.provider || server.provider || '';
  const hasKey = { gemini: Boolean(own('gemini').key || server.hasKey?.gemini), openai: Boolean(own('openai').key || server.hasKey?.openai), openrouter: Boolean(own('openrouter').key || server.hasKey?.openrouter) };
  const image = aiConfig.image;
  return {
    provider,
    configured: Boolean(provider) && (provider === 'ollama' || hasKey[provider]),
    model: { ollama: own('ollama').model || server.model?.ollama || '', gemini: own('gemini').model || server.model?.gemini || '', openai: own('openai').model || server.model?.openai || '', openrouter: own('openrouter').model || server.model?.openrouter || '' },
    hasKey,
    search: typeof own(provider).search === 'boolean' ? own(provider).search : Boolean(server.search),
    image: { provider: image ? (image.provider === 'off' ? '' : image.provider) : server.image?.provider || '', accountId: image?.accountId || server.image?.accountId || '', hasToken: Boolean(image?.token || server.image?.hasToken), model: image?.model || server.image?.model || '' },
    ollama: server.ollama
  };
}

const isFreeModel = name => name === 'openrouter/free' || name.endsWith(':free');
function syncFreeToggle() { $('#setup-free').checked = isFreeModel($('#setup-cloud-model').value.trim()); }
$('#setup-free').addEventListener('change', event => {
  $('#setup-cloud-model').value = event.target.checked ? 'openrouter/free' : 'openai/gpt-4.1-mini';
});
$('#setup-cloud-model').addEventListener('input', syncFreeToggle);

function chooseProvider(provider) {
  setupProvider = provider;
  setupStatus.textContent = '';
  setupStatus.classList.remove('error');
  document.querySelectorAll('.setup-option').forEach(button => {
    const selected = button.dataset.provider === provider;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-checked', selected);
  });
  const info = providerInfo[provider];
  const local = provider === 'ollama';
  setupForm.hidden = false;
  $('#setup-key-row').hidden = local;
  $('#setup-cloud-model-row').hidden = local;
  $('#setup-ollama-row').hidden = !local;
  $('#setup-search-row').hidden = provider !== 'gemini';
  $('#setup-search').checked = Boolean(aiStatus?.search);
  $('#setup-web-row').hidden = !['openai', 'openrouter'].includes(provider);
  $('#setup-web').checked = Boolean(aiStatus?.search);
  $('#setup-free-row').hidden = provider !== 'openrouter';
  const hasKey = Boolean(aiStatus?.hasKey?.[provider]);
  $('#setup-key').required = !local && !hasKey;
  $('#setup-key-saved').hidden = !hasKey;
  $('#setup-key').value = '';
  if (!local) {
    $('#setup-cloud-model').value = aiStatus?.model?.[provider] || '';
    syncFreeToggle();
    $('#setup-model-list').replaceChildren(...suggestedModels[provider].map(name => { const option = node('option'); option.value = name; return option; }));
  }
  if (local) {
    const { running, models } = aiStatus?.ollama || { running: false, models: [] };
    const select = $('#setup-model');
    select.replaceChildren(...models.map(name => { const option = node('option', '', name); option.value = name; return option; }));
    if (aiStatus?.model?.ollama && models.includes(aiStatus.model.ollama)) select.value = aiStatus.model.ollama;
    select.disabled = !models.length;
    $('#setup-ollama-help').replaceChildren(document.createTextNode(running
      ? (models.length ? 'Ollama is running. Everything stays on your computer.' : 'Ollama is running but has no models. Run "ollama pull qwen3" in a terminal, then reopen this screen.')
      : 'Ollama was not found. '), ...(running ? [] : [Object.assign(node('a', '', 'Install and start Ollama'), { href: 'https://ollama.com/download', target: '_blank', rel: 'noopener noreferrer' }), document.createTextNode(', then reopen this screen.')]));
  } else {
    $('#setup-key-label').textContent = info.name;
    const link = $('#setup-link');
    link.href = info.link;
    link.textContent = info.linkText;
  }
  $('#setup-submit').textContent = local ? 'Use this model' : 'Save and connect';
}

function showSetupTab(tab) {
  setup.querySelector('.setup-card').dataset.tab = tab;
  setup.querySelectorAll('.setup-tab').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === tab)));
}

setup.querySelectorAll('.setup-tab').forEach(button => button.addEventListener('click', () => showSetupTab(button.dataset.tab)));

function openSetup(closable) {
  setup.hidden = false;
  showSetupTab('ai');
  setup.dataset.closable = closable ? '1' : '';
  const languageSelect = $('#language-select');
  languageSelect.replaceChildren(...Object.entries(i18n.languages).map(([code, info]) => Object.assign(node('option', '', info.name), { value: code })));
  languageSelect.value = i18n.lang;
  $('#setup-skip').textContent = closable ? 'Close' : 'Skip for now';
  chooseProvider(aiStatus?.provider && providerInfo[aiStatus.provider] ? aiStatus.provider : '');
  if (!aiStatus?.provider) setupForm.hidden = true;
  $('#image-status').textContent = '';
  chooseImage(aiStatus?.image?.provider || 'off');
  $('#image-submit').disabled = true;
  openNewsSettings();
  setup.querySelector('.setup-option').focus();
}

function closeSetup() {
  setup.hidden = true;
  localStorage.setItem('daydream-setup-seen', '1');
}

$('#language-select').addEventListener('change', event => {
  i18n.set(event.target.value);
  updateClocks();
  renderSpaces();
});

function showAiStatus() {
  const model = aiStatus?.configured ? aiStatus.model?.[aiStatus.provider] || providerInfo[aiStatus.provider].label : '';
  $('#ai-settings-label').textContent = aiStatus?.configured ? 'Settings' : 'Set up AI';
  $('#ai-settings-label').title = aiStatus?.configured ? `AI: ${model}` : '';
  $('#ai-settings').classList.toggle('needs-setup', !aiStatus?.configured);
}

async function refreshServerStatus() {
  try { serverStatus = await getJson('/api/setup'); } catch (error) { console.warn('Could not read the server setup:', error); }
  aiStatus = buildAiStatus();
}

const quoteAngles = ['Mondays', 'coffee', 'tiny wins', 'procrastination', 'curiosity', 'bugs', 'weekends', 'courage', 'naps', 'starting before you are ready', 'plants', 'mistakes', 'patience', 'cats', 'deadlines'];
const quoteBox = $('#quote-text');
async function loadQuote() {
  if (!aiStatus?.configured) return;
  const button = $('#quote-refresh');
  button.disabled = true;
  try {
    const angle = quoteAngles[Math.floor(Math.random() * quoteAngles.length)];
    const { quote } = await getJson('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: i18n.lang, angle }) });
    quoteBox.setAttribute('data-no-i18n', '');
    quoteBox.textContent = quote;
  } catch (error) {
    console.warn('No fresh quote today:', error.message);
  } finally {
    button.disabled = false;
  }
}
$('#quote-refresh').addEventListener('click', loadQuote);

async function loadAiStatus() {
  await refreshServerStatus();
  showAiStatus();
  if (!aiStatus.configured && !localStorage.getItem('daydream-setup-seen')) openSetup(false);
  loadQuote();
}

document.querySelectorAll('.setup-option').forEach(button => button.addEventListener('click', () => chooseProvider(button.dataset.provider)));
$('#setup-skip').addEventListener('click', closeSetup);
$('#ai-settings').addEventListener('click', async () => {
  await refreshServerStatus();
  openSetup(true);
});
$('#forget-keys').addEventListener('click', () => {
  localStorage.removeItem(aiStorageKey);
  aiConfig = {};
  aiStatus = buildAiStatus();
  showAiStatus();
  $('#forget-status').textContent = 'Done. Your keys and AI settings are gone from this browser.';
  chooseProvider('');
  setupForm.hidden = true;
  chooseImage('off');
});
setup.addEventListener('keydown', event => { if (event.key === 'Escape') closeSetup(); });
setupForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = $('#setup-submit');
  submit.disabled = true;
  setupStatus.classList.remove('error');
  setupStatus.textContent = setupProvider === 'ollama' ? 'Checking Ollama…' : 'Testing your key…';
  try {
    const local = setupProvider === 'ollama';
    const entry = { ...aiConfig[setupProvider], model: $(local ? '#setup-model' : '#setup-cloud-model').value.trim() };
    if (!local) {
      const typed = $('#setup-key').value.trim().replace(/^(["'])(.*)\1$/, '$2').trim();
      if (typed) entry.key = typed;
      if (!entry.key && !aiStatus?.hasKey?.[setupProvider]) throw new Error('Please paste your API key.');
    }
    if (setupProvider === 'gemini') entry.search = $('#setup-search').checked;
    if (['openai', 'openrouter'].includes(setupProvider)) entry.search = $('#setup-web').checked;
    const candidate = { provider: setupProvider, [setupProvider]: entry };
    await getJson('/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Daydream-Config': configHeader(candidate) }, body: '{}' });
    aiConfig = { ...aiConfig, ...candidate };
    saveAiConfig();
    aiStatus = buildAiStatus();
    $('#setup-key').value = '';
    showAiStatus();
    closeSetup();
    setFeedback(`${providerInfo[setupProvider].label} is connected. Ask for anything. Within reason.`);
  } catch (error) {
    setupStatus.classList.add('error');
    setupStatus.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});
loadAiStatus();

const newsKey = 'daydream-news';
let newsCountries = [];
let newsPrefs = (() => { try { return JSON.parse(localStorage.getItem(newsKey)) || {}; } catch { return {}; } })();
const tzCountries = { 'Europe/Amsterdam': 'NL', 'Europe/Brussels': 'BE', 'Europe/Berlin': 'DE', 'Europe/Paris': 'FR', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU' };

const capitals = { NL: 'Amsterdam', BE: 'Brussels', DE: 'Berlin', FR: 'Paris', ES: 'Madrid', IT: 'Rome', GB: 'London', IE: 'Dublin', US: 'Washington', CA: 'Ottawa', AU: 'Canberra' };

function detectCountry() {
  const region = (navigator.languages || [navigator.language]).map(tag => { try { return new Intl.Locale(tag).region; } catch { return ''; } }).find(Boolean);
  const zoneName = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const zone = tzCountries[zoneName] || (zoneName.startsWith('America/') ? 'US' : '');
  const guess = [region, zone].find(code => code && capitals[code]);
  return guess || 'WORLD';
}

// The sidebar weather follows the chosen country's capital until the visitor types their own city.
function loadDefaultWeather() {
  if (state.sidebarCityManual && state.sidebarCity) return loadSideWeather(state.sidebarCity);
  const country = newsPrefs.country || detectCountry();
  return loadSideWeather(capitals[country] || state.sidebarCity || 'Rotterdam');
}
loadDefaultWeather();

async function loadNewsCountries() {
  if (newsCountries.length) return;
  try { newsCountries = await getJson('/api/news-countries'); } catch (error) { console.warn('Could not load the news countries:', error); }
}

function saveNewsPrefs() { localStorage.setItem(newsKey, JSON.stringify(newsPrefs)); }

async function openNewsSettings() {
  await loadNewsCountries();
  const select = $('#news-country');
  if (!select.options.length) newsCountries.forEach(c => select.append(new Option(c.name, c.code)));
  const detected = detectCountry();
  select.value = newsPrefs.country || detected;
  $('#news-enabled').checked = !!newsPrefs.enabled;
  const name = newsCountries.find(c => c.code === detected)?.name;
  $('#news-detected').textContent = name ? `Detected from your browser: ${name}. Change it if we guessed wrong.` : '';
  $('#news-status').textContent = '';
}

async function checkNews(initial) {
  if (!newsPrefs.enabled || !newsPrefs.country) return;
  try {
    const articles = await getNews(newsPrefs.country);
    const seen = new Set(newsPrefs.seen || []);
    const fresh = articles.filter(a => a.url && !seen.has(a.url));
    newsPrefs.seen = [...new Set([...articles.map(a => a.url), ...seen])].slice(0, 60);
    saveNewsPrefs();
    if (initial && !seen.size) return;
    const source = newsCountries.find(c => c.code === newsPrefs.country)?.source || 'News';
    fresh.slice(0, 3).forEach(article => {
      if ('Notification' in window && Notification.permission === 'granted') {
        const popup = new Notification(`${source}: new headline`, { body: article.title, tag: article.url });
        popup.onclick = () => { window.open(article.url, '_blank', 'noopener'); popup.close(); };
      } else {
        showToast(`${source}: ${article.title}`, false);
      }
    });
  } catch (error) {
    console.warn('News check failed:', error);
  }
}

async function renderSideNews() {
  const out = $('#side-news-out');
  const more = $('#side-news-more');
  const code = newsPrefs.country || detectCountry();
  const info = newsCountries.find(c => c.code === code);
  $('#side-news-title').textContent = `NEWS · ${(info?.source || 'NEWS').toUpperCase()}`;
  out.replaceChildren();
  more.hidden = true;
  try {
    const all = await getNews(code);
    const articles = all.slice(0, 3);
    more.onclick = () => addWindow({ type: 'news', title: `News from ${info?.name || 'the world'}`, source: info?.source, articles: all, country: code });
    more.hidden = all.length <= 3;
    articles.forEach(article => {
      try {
        const href = new URL(article.url);
        if (!['http:', 'https:'].includes(href.protocol)) return;
        const li = node('li');
        const link = node('a', '', article.title);
        link.href = href.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        if (article.date) link.append(node('small', '', article.date));
        li.append(link);
        out.append(li);
      } catch { console.warn('Skipped an invalid news link'); }
    });
  } catch (error) {
    out.append(node('li', 'side-news-note', 'No news right now. Enjoy the silence.'));
  }
}

$('#news-form').addEventListener('submit', async event => {
  event.preventDefault();
  const status = $('#news-status');
  newsPrefs = { enabled: $('#news-enabled').checked, country: $('#news-country').value, seen: [] };
  saveNewsPrefs();
  renderSideNews();
  loadDefaultWeather();
  if (!newsPrefs.enabled) { status.textContent = 'News alerts are off. Ignorance is bliss.'; return; }
  let note = '';
  if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  if (!('Notification' in window) || Notification.permission !== 'granted') note = ' Browser notifications are blocked, so alerts will appear as pop-ups inside Daydream instead.';
  status.textContent = `Saved. You'll hear about new headlines while Daydream is open.${note}`;
  checkNews(true);
});

loadNewsCountries().then(() => { renderSideNews(); checkNews(true); setInterval(checkNews, 5 * 60 * 1000); setInterval(renderSideNews, 10 * 60 * 1000); });

const imageForm = $('#image-form');
let imageChoice = 'off';
function chooseImage(choice) {
  imageChoice = choice;
  imageForm.querySelectorAll('.image-option').forEach(button => {
    const selected = button.dataset.imageProvider === choice;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-checked', selected);
  });
  $('#image-cf-row').hidden = choice !== 'cloudflare';
  $('#image-privacy').hidden = choice !== 'pollinations';
  $('#image-submit').disabled = false;
  const saved = aiStatus?.image;
  $('#image-account').value = saved?.accountId || '';
  $('#image-token').value = '';
  $('#image-token-saved').hidden = !saved?.hasToken;
  $('#image-model').value = saved?.model || '';
}
imageForm.querySelectorAll('.image-option').forEach(button => button.addEventListener('click', () => { $('#image-status').textContent = ''; chooseImage(button.dataset.imageProvider); }));
imageForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = $('#image-submit');
  const status = $('#image-status');
  submit.disabled = true;
  status.classList.remove('error');
  status.textContent = imageChoice === 'off' ? 'Saving…' : 'Making a test image…';
  try {
    const typedToken = $('#image-token').value.trim();
    const image = { provider: imageChoice };
    if (imageChoice === 'cloudflare') Object.assign(image, { accountId: $('#image-account').value.trim(), token: typedToken || aiConfig.image?.token || '', model: $('#image-model').value.trim() });
    await getJson('/api/image-setup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Daydream-Config': encodeURIComponent(JSON.stringify({ image })) }, body: '{}' });
    aiConfig = { ...aiConfig, image };
    saveAiConfig();
    aiStatus = buildAiStatus();
    status.textContent = imageChoice === 'off' ? 'Image generation is off.' : 'Image generation is ready. Try “draw a lighthouse at sunset”.';
    $('#image-token').value = '';
    $('#image-token-saved').hidden = !aiStatus.image?.hasToken;
  } catch (error) {
    status.classList.add('error');
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

