'use strict';

// Runs inside the sandboxed test frame. It is stringified, so it must not use outer variables.
function appHarness(token) {
  const problems = [];
  const note = (critical, text) => {
    if (problems.length < 20 && !problems.some(item => item.text === text)) problems.push({ critical, text });
  };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  addEventListener('error', event => note(true, `JavaScript error: ${event.message}${event.lineno ? ` (line ${event.lineno})` : ''}`));
  addEventListener('unhandledrejection', event => note(true, `Unhandled promise rejection: ${(event.reason && event.reason.message) || event.reason}`));
  addEventListener('securitypolicyviolation', event => note(true, `Blocked by the security policy (${event.violatedDirective} ${event.blockedURI}). External files and network requests are not allowed.`));
  const originalError = console.error;
  console.error = (...args) => { note(true, `console.error: ${args.map(String).join(' ').slice(0, 200)}`); originalError.apply(console, args); };
  ['alert', 'confirm', 'prompt'].forEach(name => {
    window[name] = () => { note(false, `The app calls ${name}(), which is blocked. Show messages inside the page instead.`); return name === 'confirm' ? true : null; };
  });

  const visible = element => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0';
  };
  const label = element => (element.getAttribute('aria-label') || element.textContent || element.value || element.id || element.tagName).trim().slice(0, 24);
  const signature = () => {
    const fields = [...document.querySelectorAll('input,textarea,select')].map(field => `${field.value}${field.checked}`).join(',');
    const canvases = [...document.querySelectorAll('canvas')].map(canvas => { try { const url = canvas.toDataURL(); return url.length + url.slice(-40); } catch (error) { return ''; } }).join();
    return `${document.title}|${document.body.innerHTML}|${fields}|${canvases}`;
  };
  const fire = (element, type) => element.dispatchEvent(new Event(type, { bubbles: true }));
  const fillInputs = () => {
    const samples = { number: '7', email: 'a@b.co', date: '2024-05-17', time: '10:30', url: 'https://example.com', tel: '0612345678' };
    document.querySelectorAll('input,textarea').forEach(field => {
      const type = (field.getAttribute('type') || 'text').toLowerCase();
      if (field.value || field.disabled || field.readOnly || !visible(field)) return;
      if (['text', 'search', 'password', 'number', 'email', 'date', 'time', 'url', 'tel'].includes(type) || field.tagName === 'TEXTAREA') {
        field.value = samples[type] || 'test';
        fire(field, 'input');
        fire(field, 'change');
      }
    });
  };
  const press = element => {
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
      const Ctor = type.startsWith('pointer') ? PointerEvent : MouseEvent;
      element.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, view: window }));
    });
  };
  const operate = element => {
    if (element.tagName === 'SELECT') {
      if (element.options.length > 1) element.selectedIndex = (element.selectedIndex + 1) % element.options.length;
      fire(element, 'input');
      fire(element, 'change');
    } else if (element.type === 'range') {
      element.value = element.value === element.max ? element.min : element.max;
      fire(element, 'input');
      fire(element, 'change');
    } else {
      press(element);
    }
  };

  const rgba = color => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = '#000';
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const data = context.getImageData(0, 0, 1, 1).data;
    return { r: data[0], g: data[1], b: data[2], a: data[3] / 255 };
  };
  const luminance = ({ r, g, b }) => [r, g, b].map(value => { const channel = value / 255; return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4; }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const checkContrast = () => {
    const bad = [];
    const elements = [...document.body.querySelectorAll('*')].slice(0, 400);
    for (const element of elements) {
      const text = [...element.childNodes].filter(child => child.nodeType === 3).map(child => child.textContent).join('').trim();
      if (!text || !visible(element) || ['SCRIPT', 'STYLE'].includes(element.tagName)) continue;
      const foreground = rgba(getComputedStyle(element).color);
      if (foreground.a < 0.9) continue;
      let background = null;
      let unknown = false;
      for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== 'none') { unknown = true; break; }
        const color = rgba(style.backgroundColor);
        if (color.a >= 0.5) { background = color; break; }
      }
      if (unknown || !background) continue;
      const light = Math.max(luminance(foreground), luminance(background));
      const dark = Math.min(luminance(foreground), luminance(background));
      if ((light + 0.05) / (dark + 0.05) < 3) bad.push(`"${text.slice(0, 20)}" rgb(${foreground.r},${foreground.g},${foreground.b}) on rgb(${background.r},${background.g},${background.b})`);
      if (bad.length >= 3) break;
    }
    if (bad.length) note(false, `Low contrast, text is hard to read: ${bad.join('; ')}. Use var(--text) on var(--bg) or var(--surface), and var(--on-accent) on var(--accent).`);
  };

  const run = async () => {
    const hasContent = document.body.innerText.trim() || document.querySelector('canvas,svg,img,input,button,select,textarea,video');
    if (!hasContent) note(true, 'The page is blank. Nothing is rendered.');
    if (document.documentElement.scrollWidth > innerWidth + 8) note(false, `Content overflows horizontally at ${innerWidth}px width. Make the layout responsive and avoid fixed wide widths.`);
    checkContrast();

    const selector = 'button,[role=button],[onclick],input[type=button],input[type=submit],input[type=reset],input[type=checkbox],input[type=radio],input[type=range],select,summary';
    const controls = [...new Set(document.querySelectorAll(selector))].filter(element => !element.disabled && visible(element)).slice(0, 40);
    const before = signature();
    await sleep(250);
    if (before !== signature() || controls.length === 0) return;
    const find = text => controls.find(control => control.textContent.trim() === text);
    const clearKey = controls.find(control => /^(ac|c|ce|clear)$/i.test(control.textContent.trim()));
    const keypad = controls.filter(control => /^\d$/.test(control.textContent.trim())).length >= 8 && find('+') && find('=');
    if (keypad) {
      const keys = ['1', '2', '+', '3', '0', '='].map(find);
      if (keys.every(Boolean)) {
        if (clearKey) press(clearKey);
        for (const key of keys.slice(0, -1)) { press(key); await sleep(40); }
        const readDisplay = () => [...document.querySelectorAll('body *')].filter(element => !element.closest('button,[role=button],script,style') && !element.children.length).map(element => element.textContent.trim()).filter(Boolean).join(' | ');
        const typed = readDisplay();
        if (typed.includes('12') && typed.includes('30') && !typed.includes('+')) note(true, `The "+" key is wired to the wrong character: after pressing 1 2 + 3 0 the display shows "${typed.slice(0, 40)}" instead of 12+30. Fix the "+" button so it appends "+" (check its data-value or onclick).`);
        press(keys[keys.length - 1]);
        await sleep(40);
        const shown = readDisplay();
        if (!shown.includes('42')) note(true, `Keypad check failed: pressing 1 2 + 3 0 = should show 42, but the page shows "${shown.slice(0, 80)}". Check that every key appends the right character and that = evaluates it correctly.`);
      }
    }
    const dead = [];
    for (const control of controls) {
      fillInputs();
      const start = signature();
      try { operate(control); } catch (error) { note(true, `JavaScript error: ${error.message}`); }
      await sleep(60);
      if (signature() === start && !/^(ac|c|ce|clear|del|delete|reset|âŒ«)$/i.test(label(control))) dead.push(label(control));
    }
    if (dead.length >= Math.max(2, Math.ceil(controls.length / 2))) note(true, `Most controls do nothing when used (${dead.length} of ${controls.length}), for example: ${dead.slice(0, 6).join(', ')}. Wire every control with an event handler that updates the page.`);
    else if (dead.length) note(false, `These controls seemed to do nothing: ${dead.slice(0, 6).join(', ')}.`);
  };

  addEventListener('load', () => setTimeout(async () => {
    try { await run(); } catch (error) { note(true, `The self-test crashed: ${error.message}`); }
    parent.postMessage({ token, problems }, '*');
  }, 400));
}

function testApp(html, signal) {
  return new Promise(resolve => {
    const token = crypto.randomUUID();
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:640px;border:0;opacity:.001;pointer-events:none;z-index:-1';
    const finish = problems => {
      clearTimeout(timer);
      removeEventListener('message', onMessage);
      signal?.removeEventListener('abort', onAbort);
      frame.remove();
      resolve(problems);
    };
    const onMessage = event => { if (event.source === frame.contentWindow && event.data && event.data.token === token) finish(event.data.problems || []); };
    const onAbort = () => finish([]);
    const timer = setTimeout(() => finish(document.hidden ? [] : [{ critical: true, text: 'The app never finished loading or testing. It probably hangs, for example in an endless loop.' }]), 60000);
    addEventListener('message', onMessage);
    signal?.addEventListener('abort', onAbort);
    frame.srcdoc = appDocument(html, `<script>(${appHarness.toString()})(${JSON.stringify(token)})</script>`);
    document.body.append(frame);
  });
}

const MAX_REPAIRS = 3;
const ROUNDS = 3;
const scoreOf = problems => problems.reduce((sum, problem) => sum + (problem.critical ? 10 : 1), 0);
const isHtml = value => typeof value === 'string' && /<\w/.test(value);

function startJob() {
  const box = document.querySelector('#progress');
  const bar = box.querySelector('.progress-bar i');
  const text = box.querySelector('.progress-label');
  const controller = new AbortController();
  let value = 0;
  let ceiling = 0;
  const paint = () => { bar.style.width = `${value}%`; };
  const timer = setInterval(() => { value += (ceiling - value) * 0.012; paint(); }, 300);
  box.querySelector('button').onclick = () => controller.abort();
  box.hidden = false;
  paint();
  return {
    signal: controller.signal,
    stage(label, floor, top) {
      text.textContent = label;
      value = Math.max(value, floor);
      ceiling = top;
      paint();
    },
    async complete() {
      text.textContent = 'Opening. Almost there. Probably.';
      value = 100;
      paint();
      await new Promise(resolve => setTimeout(resolve, 350));
    },
    end() {
      clearInterval(timer);
      box.hidden = true;
    }
  };
}

const requestApp = (prompt, signal) => getJson('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, lang: i18n.lang }), signal });

function generateApp(prompt, job) {
  job.stage('Designing and writing the app. Typing very fast...', 3, 45);
  return requestApp(prompt, job.signal);
}

// Applies a change request to an existing app, then tests and repairs it. Never returns an app with critical problems.
async function improveApp(app, change, job) {
  job.stage('Applying your change. Politely...', 3, 45);
  const candidate = await getJson('/api/improve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: app.prompt || app.title, html: app.html, change }), signal: job.signal });
  if (candidate.kind !== 'app' || !isHtml(candidate.content)) throw new Error('The AI did not return an updated app. Please try again.');
  const result = await repairRound(`${app.prompt || app.title}\n\nRequested change: ${change}`, candidate, job, 0);
  const critical = result.problems.find(problem => problem.critical);
  if (critical) throw new Error(`I couldn't apply that change without breaking the app (${critical.text}). Your app is unchanged and slightly smug about it. Try rephrasing the change.`);
  return result;
}

// Tests a candidate and asks the model to fix what the test found, up to MAX_REPAIRS times.
async function repairRound(prompt, start, job, round) {
  const at = x => 45 + ((round + (x - 45) / 50) / ROUNDS) * 50;
  const tag = ROUNDS > 1 ? ` (try ${round + 1} of ${ROUNDS})` : '';
  let best = { title: start.title, html: start.content, problems: [], score: Infinity };
  let current = start.content;
  for (let attempt = 0; attempt <= MAX_REPAIRS; attempt++) {
    const base = 50 + (attempt - 1) * 12;
    job.stage((attempt ? `Testing fix ${attempt} of ${MAX_REPAIRS}. Optimism remains...` : 'Pressing every button, like a toddler in an elevator...') + tag, at(attempt ? base + 6 : 45), at(attempt ? base + 11 : 50));
    const problems = await testApp(current, job.signal);
    job.signal.throwIfAborted();
    const score = scoreOf(problems);
    if (score < best.score) best = { title: start.title, html: current, problems, score };
    if (!best.problems.length || attempt === MAX_REPAIRS || best.html.length > 80000) break;
    job.stage(`Fixing ${best.problems.length} problem${best.problems.length === 1 ? '' : 's'} (fix ${attempt + 1} of ${MAX_REPAIRS})${tag}...`, at(50 + attempt * 12), at(56 + attempt * 12));
    const issues = [...best.problems].sort((a, b) => b.critical - a.critical).slice(0, 8).map(problem => problem.text.slice(0, 500));
    try {
      const fixed = await getJson('/api/repair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, html: best.html, issues }), signal: job.signal });
      if (fixed.kind === 'app' && isHtml(fixed.content)) current = fixed.content;
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      break;
    }
  }
  return best;
}

// Repairs the first version; if it still has a critical problem, starts over with a fresh version.
async function perfectApp(prompt, first, job) {
  let overall = null;
  let candidate = first;
  for (let round = 0; round < ROUNDS; round++) {
    if (round > 0) {
      const start = 45 + (round / ROUNDS) * 50;
      job.stage(`Still not perfect, starting over with a fresh version (try ${round + 1} of ${ROUNDS})...`, start, start + 3);
      try {
        candidate = await requestApp(prompt, job.signal);
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        break;
      }
      if (candidate.kind !== 'app' || !isHtml(candidate.content)) continue;
    }
    const result = await repairRound(prompt, candidate, job, round);
    if (!overall || result.score < overall.score) overall = result;
    if (!overall.problems.some(problem => problem.critical)) break;
  }
  if (!overall || overall.problems.some(problem => problem.critical)) {
    throw new Error(`I couldn't build a working version after ${ROUNDS} tries (${overall ? overall.problems.find(problem => problem.critical).text : 'no valid app was returned'}). Nothing was opened, so nothing is broken. Try rephrasing or adding detail.`);
  }
  return overall;
}