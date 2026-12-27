const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

try {
  for (const line of require("node:fs")
    .readFileSync(path.join(__dirname, ".env"), "utf8")
    .split(/\r?\n/)) {
    const match = line.match(
      /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/,
    );
    if (!match || line.trim().startsWith("#")) continue;
    const value = match[2].replace(/^(["'])(.*)\1$/, "$2");
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
} catch (error) {
  if (error.code !== "ENOENT")
    console.warn("Could not read .env:", error.message);
}

const PORT = Number(process.env.PORT || 3000);
if (!process.env.GEMINI_API_KEY && process.env.GOOGLE_GEMINI_KEY)
  process.env.GEMINI_API_KEY = process.env.GOOGLE_GEMINI_KEY;
const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/themes.css": ["themes.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/builder.js": ["builder.js", "text/javascript; charset=utf-8"],
  "/i18n.js": ["i18n.js", "text/javascript; charset=utf-8"],
  "/disclaimer": ["disclaimer.html", "text/html; charset=utf-8"],
};

const { AsyncLocalStorage } = require("node:async_hooks");
const requestConfig = new AsyncLocalStorage();
const KEY_NAMES = {
  gemini: "GEMINI_API_KEY",
  openai: "OPENAI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};
const AI_PROVIDER_LABELS = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  ollama: "Ollama",
  strata: "Strata",
};
const SECRET_NAMES = new Set([
  "GEMINI_API_KEY",
  "OPENAI_API_KEY",
  "OPENROUTER_API_KEY",
  "STRATA_API_KEY",
  "CLOUDFLARE_API_TOKEN",
]);

// Strata is a local OpenAI-compatible server (https://strataai.io).
// It picks a free port when it starts, so when STRATA_HOST is not set we look at
// Strata's own records of the engine it is running right now.
const STRATA_DEFAULT_HOST = "http://localhost:1234";
const strataHostPattern = /^https?:\/\/[\w.\-]+(:\d{1,5})?(\/[^\s]*)?$/;

// Reads the running Strata engine (host, port and local key) from Strata's data
// folder. Only used on the machine that runs Strata; returns null anywhere else.
function strataInstance() {
  if (process.env.DISABLE_SERVER_KEYS === "1") return null;
  try {
    const dir = path.join(
      require("node:os").homedir(),
      ".strata",
      "data",
      "native-instances",
    );
    const latest = require("node:fs")
      .readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => {
        const file = path.join(dir, name);
        try {
          const data = JSON.parse(require("node:fs").readFileSync(file, "utf8"));
          return {
            when: require("node:fs").statSync(file).mtimeMs,
            host: data.host || "127.0.0.1",
            port: Number(data.port),
            key: typeof data.api_key === "string" ? data.api_key : "",
            model: typeof data.model_name === "string" ? data.model_name : "",
          };
        } catch {
          return null;
        }
      })
      .filter((entry) => entry && entry.port > 0)
      .sort((a, b) => b.when - a.when)[0];
    return latest || null;
  } catch {
    return null;
  }
}

// Where to reach Strata and how: the visitor's settings win, then .env, then the
// Strata engine this machine is running.
function strataTarget() {
  const instance = strataInstance();
  const rawHost =
    cfg("STRATA_HOST") ||
    (instance ? `http://${instance.host}:${instance.port}` : "") ||
    STRATA_DEFAULT_HOST;
  const host = rawHost.replace(/\/+$/, "");
  if (!strataHostPattern.test(host)) return { host: STRATA_DEFAULT_HOST, key: "" };
  const key = cfg("STRATA_API_KEY") || (instance ? instance.key : "");
  return { host, key, model: instance?.model || "" };
}

// Settings sent by the visitor's browser (their own keys) win over the optional server-side .env fallback.
// Set DISABLE_SERVER_KEYS=1 on a public host so visitors can never spend keys that live in the server's environment.
function cfg(name) {
  const store = requestConfig.getStore();
  if (store && name in store) return store[name];
  if (process.env.DISABLE_SERVER_KEYS === "1" && SECRET_NAMES.has(name))
    return undefined;
  return process.env[name];
}

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

// Reads and strictly validates the X-Daydream-Config header. Nothing from it is ever logged, stored or echoed back.
function parseClientConfig(req) {
  const raw = req.headers["x-daydream-config"];
  if (raw === undefined) return {};
  if (typeof raw !== "string" || raw.length > 2000)
    throw badRequest("Invalid AI settings.");
  let data;
  try {
    data = JSON.parse(decodeURIComponent(raw));
  } catch {
    throw badRequest("Invalid AI settings.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw badRequest("Invalid AI settings.");
  const out = {};
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  if (data.provider !== undefined) {
    if (
      !["gemini", "openai", "openrouter", "ollama", "strata"].includes(
        data.provider,
      )
    )
      throw badRequest("Unknown provider.");
    out.AI_PROVIDER = data.provider;
    const key = text(data.key);
    if (key && data.provider === "strata") {
      if (!/^[A-Za-z0-9_\-.:~+\/=]{8,200}$/.test(key))
        throw badRequest(
          "That does not look like a Strata key. Paste the key Strata shows in its server settings.",
        );
      out.STRATA_API_KEY = key;
    } else if (key && !["ollama"].includes(data.provider)) {
      if (!/^[A-Za-z0-9_\-.:~+\/=]{10,400}$/.test(key))
        throw badRequest(
          "That does not look like a valid API key. Paste only the key itself, without spaces or extra text.",
        );
      out[KEY_NAMES[data.provider]] = key;
    }
    const model = text(data.model);
    if (model) {
      if (!/^[\w.:\/-]{1,100}$/.test(model))
        throw badRequest("Invalid model name.");
      out[
        {
          gemini: "GEMINI_MODEL",
          openai: "OPENAI_MODEL",
          openrouter: "OPENROUTER_MODEL",
          ollama: "OLLAMA_MODEL",
          strata: "STRATA_MODEL",
        }[data.provider]
      ] = model;
    }
    if (
      typeof data.search === "boolean" &&
      ["gemini", "openai", "openrouter"].includes(data.provider)
    )
      out[data.provider === "gemini" ? "GEMINI_SEARCH" : "WEB_SEARCH"] =
        data.search ? "1" : "0";
    // Strata: optional host URL override from client settings
    if (data.provider === "strata" && data.host) {
      const host = text(data.host);
      if (host && strataHostPattern.test(host)) out.STRATA_HOST = host;
    }
  }
  const image = data.image;
  if (image !== undefined) {
    if (
      !image ||
      typeof image !== "object" ||
      !["off", "pollinations", "cloudflare", "ai"].includes(image.provider)
    )
      throw badRequest("Unknown image provider.");
    out.IMAGE_PROVIDER = image.provider === "off" ? "" : image.provider;
    if (image.provider === "cloudflare") {
      const accountId = text(image.accountId);
      const token = text(image.token);
      const model = text(image.model);
      if (accountId) {
        if (!/^[a-f0-9]{32}$/i.test(accountId))
          throw badRequest(
            "The Cloudflare account ID should be 32 letters and numbers. Find it on the Workers AI page in your dashboard.",
          );
        out.CLOUDFLARE_ACCOUNT_ID = accountId;
      }
      if (token) {
        if (!/^[A-Za-z0-9_\-]{20,200}$/.test(token))
          throw badRequest(
            "That does not look like a Cloudflare API token. Paste only the token itself.",
          );
        out.CLOUDFLARE_API_TOKEN = token;
      }
      if (model) {
        if (!/^@cf\/[\w.\-\/]{1,100}$/.test(model))
          throw badRequest(
            "Invalid Cloudflare model name. It looks like @cf/black-forest-labs/flux-1-schnell.",
          );
        out.CLOUDFLARE_IMAGE_MODEL = model;
      }
    }
  }
  return out;
}

// A request may only come from this site itself (works for http and https hosting).
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function sendJson(res, status, value) {
  const notice = requestConfig.getStore()?.NOTICE;
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    ...(notice ? { "X-Daydream-Notice": notice } : {}),
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(value));
}

async function fetchJson(url, options, timeout = 15000) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    const error = new Error(`Upstream service returned ${response.status}`);
    error.upstreamStatus = response.status;
    throw error;
  }
  return response.json();
}

async function weather(city) {
  const locations = await fetchJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
  );
  const location = locations.results?.[0];
  if (!location) {
    const error = new Error(
      `Couldn't find a place called "${city}". Try a different city.`,
    );
    error.status = 404;
    throw error;
  }
  const forecast = await fetchJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`,
  );
  if (!forecast.current || !Number.isFinite(forecast.current.temperature_2m))
    throw new Error(
      "Weather data is unavailable right now. The sky is keeping it to itself.",
    );
  return {
    city: location.name,
    country: location.country || "",
    temperature: forecast.current.temperature_2m,
    code: forecast.current.weather_code,
    wind: forecast.current.wind_speed_10m,
  };
}

async function readBody(req, limit = 10000) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > limit) {
      const error = new Error("Request is too large.");
      error.status = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("Invalid JSON request.");
    error.status = 400;
    throw error;
  }
}

// Which provider is active: an explicit AI_PROVIDER wins, otherwise a lone key from an older .env decides.
function activeProvider() {
  const chosen = cfg("AI_PROVIDER");
  if (["gemini", "openai", "openrouter", "ollama", "strata"].includes(chosen))
    return chosen;
  if (cfg("OPENAI_API_KEY")) return "openai";
  if (cfg("GEMINI_API_KEY")) return "gemini";
  return "";
}

function providerComplete(
  system,
  user,
  schema = WINDOW_SCHEMA,
  parse = parseWindow,
  options = {},
) {
  const provider = activeProvider();
  if (!provider) {
    const error = new Error(
      'Choose an AI provider first: open "AI settings" in the left sidebar. The AI cannot read minds. Yet.',
    );
    error.status = 503;
    throw error;
  }
  const keyName = KEY_NAMES[provider];
  if (keyName && !cfg(keyName)) {
    const error = new Error(
      'The API key is missing. Open "AI settings" in the left sidebar to add it. Keys do not grow on trees.',
    );
    error.status = 503;
    throw error;
  }
  return {
    gemini: generateWithGemini,
    openai: generateWithOpenAI,
    openrouter: generateWithOpenRouter,
    ollama: generateWithOllama,
    strata: generateWithStrata,
  }[provider](system, user, schema, parse, options);
}

async function ollamaStatus() {
  const host = (cfg("OLLAMA_HOST") || "http://localhost:11434").replace(
    /\/$/,
    "",
  );
  try {
    const tags = await fetchJson(`${host}/api/tags`, undefined, 3000);
    return {
      running: true,
      models: (tags.models || []).map((model) => model.name),
    };
  } catch {
    return { running: false, models: [] };
  }
}

// Strata: OpenAI-compatible local server (https://strataai.io).
async function strataStatus() {
  const { host, key } = strataTarget();
  try {
    const data = await fetchJson(
      `${host}/v1/models`,
      key ? { headers: { Authorization: `Bearer ${key}` } } : undefined,
      3000,
    );
    const loaded = [];
    for (const model of data.data || []) {
      const id = model?.id;
      if (!id || loaded.includes(id)) continue;
      const status = model?.status?.value;
      if (status && status !== "loaded") continue;
      loaded.push(id);
    }
    return { running: true, models: loaded, host, needsKey: !key };
  } catch (error) {
    return {
      running: false,
      models: [],
      host,
      needsKey: error.upstreamStatus === 401,
    };
  }
}

// Local models sometimes wrap JSON in a code fence or add a short note around it.
function extractJson(text) {
  if (typeof text !== "string") return "";
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : text).trim();
  if (!body) return "";
  try {
    JSON.parse(body);
    return body;
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    return start >= 0 && end > start ? body.slice(start, end + 1) : body;
  }
}

async function generateWithStrata(system, user, schema, parse, options = {}) {
  const { host, key } = strataTarget();
  const model =
    cfg("STRATA_MODEL") ||
    (await strataStatus()
      .then((status) => status.models[0])
      .catch(() => ""));
  if (!model) {
    const error = new Error(
      "Strata has no models loaded. Open Strata, load a model, then try again.",
    );
    error.status = 503;
    throw error;
  }
  // JSON mode is widely supported, but the schema also goes into the prompt as a
  // fallback for models and builds that ignore response_format.
  const headers = {
    "Content-Type": "application/json",
    ...(key ? { Authorization: `Bearer ${key}` } : {}),
  };
  const body = (jsonMode) =>
    JSON.stringify({
      model,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      temperature: 0.4,
      max_tokens: Number(cfg("STRATA_MAX_TOKENS")) || 12000,
      messages: [
        {
          role: "system",
          content: `${system}\n\nReply with a single JSON object that matches this JSON schema exactly, and nothing else:\n${JSON.stringify(schema)}`,
        },
        { role: "user", content: user },
      ],
    });
  const call = (jsonMode) =>
    fetchJson(
      `${host}/v1/chat/completions`,
      { method: "POST", headers, body: body(jsonMode) },
      Number(cfg("STRATA_TIMEOUT_MS")) || 600000,
    );
  let result;
  try {
    try {
      result = await call(true);
    } catch (error) {
      if (error.upstreamStatus && error.upstreamStatus !== 400) throw error;
      if (error.upstreamStatus === 400) result = await call(false);
      else {
        console.warn(
          "Strata connection failed, retrying once:",
          error.cause?.code || error.message,
        );
        result = await call(true);
      }
    }
  } catch (error) {
    if (error.status) throw error;
    const friendly = new Error(
      error.upstreamStatus === 401
        ? "Strata needs its key. Open AI settings and paste the key from Strata's server settings."
        : error.upstreamStatus === 404
          ? `Strata could not find the model "${model}". Load a model in Strata, then pick it in AI settings.`
          : error.name === "TimeoutError"
            ? "The local model took too long to answer. Try a shorter request."
            : error.upstreamStatus
              ? `Strata returned an error (${error.upstreamStatus}).`
              : `Could not reach Strata at ${host}. Make sure it is running and try again.`,
    );
    friendly.status = 503;
    throw friendly;
  }
  const choice = result.choices?.[0]?.message;
  return parse(extractJson(choice?.content || choice?.reasoning_content));
}

// What the server itself offers as a fallback (optional .env). Never contains key values.
async function setupStatus() {
  const provider = activeProvider();
  const keyName = KEY_NAMES[provider];
  return {
    provider,
    configured: Boolean(provider) && (!keyName || Boolean(cfg(keyName))),
    model: {
      ollama: cfg("OLLAMA_MODEL") || "",
      strata: cfg("STRATA_MODEL") || "",
      gemini: cfg("GEMINI_MODEL") || "gemini-3.5-flash-lite",
      openai: cfg("OPENAI_MODEL") || "gpt-4.1-mini",
      openrouter: cfg("OPENROUTER_MODEL") || "openai/gpt-4.1-mini",
    },
    hasKey: {
      gemini: Boolean(cfg("GEMINI_API_KEY")),
      openai: Boolean(cfg("OPENAI_API_KEY")),
      openrouter: Boolean(cfg("OPENROUTER_API_KEY")),
      strata: Boolean(strataTarget().key),
    },
    search:
      (provider === "gemini" ? cfg("GEMINI_SEARCH") : cfg("WEB_SEARCH")) ===
      "1",
    image: {
      provider:
        imageProvider() ||
        (cfg("IMAGE_PROVIDER") === "cloudflare" ? "cloudflare" : ""),
      accountId: cfg("CLOUDFLARE_ACCOUNT_ID") || "",
      hasToken: Boolean(cfg("CLOUDFLARE_API_TOKEN")),
      model: cfg("CLOUDFLARE_IMAGE_MODEL") || CLOUDFLARE_IMAGE_MODEL,
    },
    ollama: await ollamaStatus(),
    strata: await strataStatus(),
  };
}

// Proves the settings in the request header work, with a tiny request. Nothing is stored on the server.
async function testSetup() {
  if (activeProvider() === "ollama") {
    const status = await ollamaStatus();
    if (!status.running) {
      const error = new Error(
        "Could not reach Ollama. Install and start it from ollama.com, then try again.",
      );
      error.status = 503;
      throw error;
    }
    if (!status.models.length) {
      const error = new Error(
        'Ollama is running but has no models. Run "ollama pull qwen3" in a terminal, then try again.',
      );
      error.status = 503;
      throw error;
    }
    return;
  }
  if (activeProvider() === "strata") {
    const status = await strataStatus();
    if (!status.running) {
      const error = new Error(
        status.needsKey
          ? `Strata is running at ${status.host} but needs its key. Paste the key from Strata's server settings below.`
          : `Could not reach Strata at ${status.host}. Make sure Strata is running, then try again.`,
      );
      error.status = 503;
      throw error;
    }
    if (!status.models.length) {
      const error = new Error(
        "Strata is running but has no models loaded. Load a model in Strata, then try again.",
      );
      error.status = 503;
      throw error;
    }
    return;
  }
  await providerComplete(
    "Reply with JSON.",
    'Reply with {"ok":"yes"}.',
    {
      type: "object",
      properties: { ok: { type: "string" } },
      required: ["ok"],
      additionalProperties: false,
    },
    (text) => text,
  );
}

// Gemini's schema dialect does not accept additionalProperties.
function geminiSchema(schema) {
  if (Array.isArray(schema)) return schema.map(geminiSchema);
  if (schema && typeof schema === "object") {
    return Object.fromEntries(
      Object.entries(schema)
        .filter(([name]) => name !== "additionalProperties")
        .map(([name, value]) => [name, geminiSchema(value)]),
    );
  }
  return schema;
}

const RESEARCH_INSTRUCTIONS =
  "You are a research assistant with Google Search. Look up the current, factual, real-time information that the request below needs (news, weather, prices, scores, schedules, recent events, facts). Reply with concise plain-text notes of at most 400 words: key facts, figures, dates and source names. If the request needs no up-to-date information, reply with exactly NONE.";

// Optional Google Search grounding. Search can't be combined with a JSON schema on every model,
// so it runs as a separate research step whose notes are handed to the main request.
async function geminiResearch(user) {
  try {
    const result = await geminiRequest(
      {
        systemInstruction: { parts: [{ text: RESEARCH_INSTRUCTIONS }] },
        contents: [{ role: "user", parts: [{ text: user.slice(0, 4000) }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 2000 },
      },
      90000,
    );
    const notes = (result.candidates?.[0]?.content?.parts || [])
      .filter((part) => !part.thought)
      .map((part) => part.text || "")
      .join("")
      .trim();
    return notes && !/^NONE\b/i.test(notes) ? notes : "";
  } catch (error) {
    console.warn("Google Search step skipped:", error.message);
    const store = requestConfig.getStore();
    if (store) store.NOTICE = "search-unavailable";
    return "";
  }
}

function geminiRequest(body, timeout) {
  const model = cfg("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  return fetchJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "x-goog-api-key": cfg("GEMINI_API_KEY"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    timeout,
  );
}

async function generateWithGemini(system, user, schema, parse, options = {}) {
  if (options.research && cfg("GEMINI_SEARCH") === "1") {
    const notes = await geminiResearch(user);
    if (notes)
      user = `${user}\n\nREAL-TIME RESEARCH FROM GOOGLE SEARCH (current facts; use them as the data for the app, show the date they are from, and do not invent more):\n${notes}`;
    else if (requestConfig.getStore()?.NOTICE === "search-unavailable")
      user = `${user}\n\nLIVE SEARCH FAILED: you have no access to current information right now. If this request depends on current real-world data (news, prices, weather, scores, recent events), do NOT invent any. Build the app so it clearly tells the visitor, in their language, that live data is unavailable at the moment and suggests trying again later.`;
  }
  let result;
  try {
    result = await geminiRequest(
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: geminiSchema(schema),
          temperature: 0.4,
          maxOutputTokens: 16000,
        },
      },
      300000,
    );
  } catch (error) {
    const messages = {
      400: "Google rejected the request or the API key. Check your Gemini key in AI settings.",
      401: "Google rejected the API key. Check your Gemini key in AI settings.",
      403: "Google rejected the API key. Check your Gemini key in AI settings.",
      404: "Google says this Gemini model is not available to your account. Open AI settings and pick another model, for example gemini-3.5-flash-lite.",
      429: "Gemini is rate limited or out of quota right now. Wait a minute and try again.",
    };
    if (messages[error.upstreamStatus]) {
      const friendly = new Error(messages[error.upstreamStatus]);
      friendly.status = 502;
      throw friendly;
    }
    throw error;
  }
  return parse(
    result.candidates?.[0]?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text || "")
      .join(""),
  );
}

const THEME_INSTRUCTIONS =
  'You are a visual designer. Turn the user\'s description (any style, era, brand, place, mood, movie, color, material or operating system) into a theme for a personal desktop website. Capture the feel faithfully and make it look good. All colors are #rrggbb. Decide scheme "dark" or "light" to fit the theme. bg is the main desktop color, panel is the color of cards and sidebars, panel2 a slightly different raised/hover color, line is for borders, text must have strong contrast on both bg and panel, muted is secondary text (still readable), accent is the signature color for buttons and highlights, accentText is readable text on accent, hero is a large banner color with heroText readable on it. font is one of: system, serif, mono, rounded, handwriting, retro, elegant, display. radius is the corner roundness in px from 0 (sharp, retro) to 22 (very round). desktopBackground is an optional CSS linear-gradient(...) or radial-gradient(...) using only #rrggbb colors and percentages for the area behind the panels, or an empty string. titlebar is an optional CSS gradient for window title bars, or an empty string, and titlebarText is the readable text color on it (use text color if titlebar is empty). taskbar is the taskbar color. name is a short name for the theme.';
const THEME_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    scheme: { type: "string", enum: ["light", "dark"] },
    bg: { type: "string" },
    panel: { type: "string" },
    panel2: { type: "string" },
    line: { type: "string" },
    text: { type: "string" },
    muted: { type: "string" },
    accent: { type: "string" },
    accentText: { type: "string" },
    hero: { type: "string" },
    heroText: { type: "string" },
    font: {
      type: "string",
      enum: [
        "system",
        "serif",
        "mono",
        "rounded",
        "handwriting",
        "retro",
        "elegant",
        "display",
      ],
    },
    radius: { type: "integer" },
    desktopBackground: { type: "string" },
    titlebar: { type: "string" },
    titlebarText: { type: "string" },
    taskbar: { type: "string" },
  },
  required: [
    "name",
    "scheme",
    "bg",
    "panel",
    "panel2",
    "line",
    "text",
    "muted",
    "accent",
    "accentText",
    "hero",
    "heroText",
    "font",
    "radius",
    "desktopBackground",
    "titlebar",
    "titlebarText",
    "taskbar",
  ],
  additionalProperties: false,
};

function parseTheme(text) {
  let theme;
  try {
    theme = JSON.parse(text);
  } catch {
    theme = null;
  }
  if (!theme || typeof theme !== "object" || typeof theme.bg !== "string")
    throw new Error("The AI returned an unusable theme. Please try again.");
  return theme;
}

const LANG_NAMES = { en: "English", nl: "Dutch" };
const cleanLang = (lang) =>
  typeof lang === "string" && LANG_NAMES[lang] ? lang : "en";
const withLang = (text, lang) =>
  cleanLang(lang) === "en"
    ? text
    : `${text}\n\nLANGUAGE: write all text the visitor will read (window title, answers, labels, buttons, placeholders, messages) in ${LANG_NAMES[lang]}. Keep code, CSS and identifiers in English.`;

const designTheme = (description, lang) =>
  providerComplete(
    THEME_INSTRUCTIONS,
    `Theme request: ${description}${cleanLang(lang) === "en" ? "" : `\n\nWrite the theme name in ${LANG_NAMES[lang]}.`}`,
    THEME_SCHEMA,
    parseTheme,
  );

const STUDY_INSTRUCTIONS =
  "You write a short study guide. For the topic you receive, give a short title, a list of exactly 10 good-to-know facts (each one or two plain sentences, accurate, most interesting first, a light touch of dry humor allowed but never at the expense of accuracy) and 2 image prompts: vivid, concrete descriptions of two different illustrations of the topic, without any text in the image. Plain text only, no markdown.";
const STUDY_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    facts: { type: "array", items: { type: "string" } },
    images: { type: "array", items: { type: "string" } },
  },
  required: ["title", "facts", "images"],
  additionalProperties: false,
};

function parseStudy(text) {
  let study;
  try {
    study = JSON.parse(text);
  } catch {
    study = null;
  }
  if (!study || !Array.isArray(study.facts) || !study.facts.length)
    throw new Error("The AI returned an unusable study. Please try again.");
  return {
    title: String(study.title || "").slice(0, 80),
    facts: study.facts.slice(0, 10).map((fact) => String(fact).slice(0, 400)),
    images: (Array.isArray(study.images) ? study.images : [])
      .slice(0, 2)
      .map((prompt) => String(prompt).slice(0, 700)),
  };
}

const study = (topic, lang) =>
  providerComplete(
    STUDY_INSTRUCTIONS,
    withLang(`Topic: ${topic}`, lang),
    STUDY_SCHEMA,
    parseStudy,
    { research: true },
  );

const QUOTE_INSTRUCTIONS =
  "You write one short, original, positive or funny encouragement for a visitor opening their personal desktop website. One or two sentences, at most 140 characters, warm, dry humor welcome, no hashtags, no emojis, no quotation marks, no attribution. Plain text only.";
const QUOTE_SCHEMA = {
  type: "object",
  properties: { quote: { type: "string" } },
  required: ["quote"],
  additionalProperties: false,
};
function parseQuote(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  const quote =
    typeof data?.quote === "string"
      ? data.quote.replace(/^["“”\s]+|["“”\s]+$/g, "").slice(0, 200)
      : "";
  if (!quote)
    throw new Error("The AI returned an unusable quote. Please try again.");
  return { quote };
}
const quote = (lang, angle) =>
  providerComplete(
    QUOTE_INSTRUCTIONS,
    withLang(`Angle for this one: ${angle}`, lang),
    QUOTE_SCHEMA,
    parseQuote,
  );

const generate = (prompt, lang) =>
  providerComplete(
    INSTRUCTIONS,
    withLang(prompt, lang),
    WINDOW_SCHEMA,
    parseWindow,
    { research: true },
  );

function repair(prompt, html, issues) {
  const report = issues
    .map((issue, index) => `${index + 1}. ${issue}`)
    .join("\n");
  return providerComplete(
    REPAIR_INSTRUCTIONS,
    `ORIGINAL REQUEST:\n${prompt}\n\nAUTOMATED TEST REPORT (problems found):\n${report}\n\nCURRENT HTML:\n${html}`,
  );
}

const DESIGN_RULES =
  "Design: the page runs in a small window (about 320 to 700 px wide), so it must be fully responsive, never scroll horizontally, and use flexbox or grid with relative sizes instead of wide fixed widths. Use these CSS variables, which are already defined for you, for every color: var(--bg) page background, var(--surface) cards and panels, var(--surface-2) raised elements, var(--text) text, var(--muted) secondary text, var(--accent) primary buttons and highlights, var(--on-accent) text on accent, var(--border) borders, var(--radius) corners. Never hard-code colors such as white or #fff: the app must match the dark desktop theme, so use only the variables above (and rgba of them for shadows). Make it look polished and modern: a clear visual hierarchy, a centered main card or layout with generous padding, rounded corners, soft shadows, system-ui font, comfortable font sizes (at least 14px), smooth hover, active and focus states with transitions, and good contrast. Buttons must look like buttons and be large enough to tap. Include sensible empty, error and success states.";
const CODE_RULES =
  "Code: one complete HTML document with inline CSS and JavaScript only, in plain vanilla JavaScript, no external files, fonts, images, libraries or network requests, and no alert, confirm or prompt. Every button and control must be wired with an event handler (addEventListener or onclick), must visibly change the page when used, and must work correctly, including edge cases (empty input, division by zero, repeated clicks). Initialize all state at load, avoid errors in the console, and read the code back once to check the logic before answering. Output only the HTML in content, with no explanation and no markdown fences.";
const INSTRUCTIONS = `You are the engine of a personal desktop that shows your answer in a window. Choose a kind. Use kind "app" when the user wants something to use or see: a tool, calculator, timer, game, form, animation, page, or widget. Use kind "text" for questions, explanations and writing; content is then plain text, not markdown or HTML, and plan is empty. Give the window a short title. For "app", first write plan: a short list of the exact features, controls, states and edge cases the app needs, and its layout. Then write content following that plan. ${CODE_RULES} ${DESIGN_RULES} Do not claim access to current information. Tone: add a light touch of dry, deadpan humor to text answers and to small bits of app microcopy such as empty states, placeholders and button hints (one or two short lines, never in labels that need to be clear, never at the expense of accuracy or usability). Window titles stay plain and descriptive.`;
const REPAIR_INSTRUCTIONS = `You fix HTML apps that failed an automated test. You receive the original request, a test report and the current HTML. Fix every reported problem without removing working features or changing the look unnecessarily, and check the whole app again for other bugs. Return kind "app", the same title, in plan a short list of what you fixed, and in content the complete corrected HTML document. ${CODE_RULES} ${DESIGN_RULES}`;
const IMPROVE_INSTRUCTIONS = `You improve an existing HTML app. You receive the app's original request, its current HTML and a change request from the user. Apply exactly the requested change or improvement, keep everything else that works (features, layout, look) unless the change requires otherwise, and check the whole app again for bugs. Return kind "app", the same title unless the change calls for a new one, in plan a short list of what you changed, and in content the complete updated HTML document. ${CODE_RULES} ${DESIGN_RULES}`;
const improve = (prompt, html, change) =>
  providerComplete(
    IMPROVE_INSTRUCTIONS,
    `ORIGINAL REQUEST:\n${prompt}\n\nCHANGE REQUESTED BY THE USER:\n${change}\n\nCURRENT HTML:\n${html}`,
    WINDOW_SCHEMA,
    parseWindow,
    { research: true },
  );
const WINDOW_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    kind: { type: "string", enum: ["text", "app"] },
    plan: { type: "string" },
    content: { type: "string" },
  },
  required: ["title", "kind", "plan", "content"],
  additionalProperties: false,
};

function parseWindow(text) {
  let window;
  try {
    window = JSON.parse(text);
  } catch {
    window = null;
  }
  if (
    !window ||
    typeof window.title !== "string" ||
    typeof window.content !== "string" ||
    !window.content.trim()
  )
    throw new Error(
      "The AI returned an unusable answer. Please try again. It means well.",
    );
  let content = window.content.trim();
  const fenced = content.match(/^```(?:html)?\s*\n([\s\S]*?)\n```$/i);
  if (fenced) content = fenced[1];
  const isApp =
    window.kind === "app" || /^\s*(?:<!doctype html|<html[\s>])/i.test(content);
  const title = window.title.trim().slice(0, 100) || (isApp ? "App" : "Answer");
  if (isApp && !/<\w+[\s>]/.test(content))
    throw new Error(
      "The AI returned an unusable app. Please try again. It means well.",
    );
  return {
    title,
    kind: isApp ? "app" : "text",
    content: content.slice(0, isApp ? 80000 : 12000),
  };
}

async function generateWithOllama(system, user, schema, parse) {
  const host = (cfg("OLLAMA_HOST") || "http://localhost:11434").replace(
    /\/$/,
    "",
  );
  try {
    const model =
      cfg("OLLAMA_MODEL") ||
      (await fetchJson(`${host}/api/tags`)).models?.[0]?.name;
    if (!model) {
      const error = new Error(
        'Ollama has no models yet. Run "ollama pull <model>", or set OLLAMA_MODEL in your .env file.',
      );
      error.status = 503;
      throw error;
    }
    const chat = () =>
      fetchJson(
        `${host}/api/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            stream: false,
            think: false,
            format: schema,
            options: {
              num_ctx: Number(process.env.OLLAMA_NUM_CTX) || 16384,
              num_predict: 9000,
              temperature: 0.4,
            },
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
          }),
        },
        600000,
      );
    let result;
    try {
      result = await chat();
    } catch (error) {
      if (error.upstreamStatus || error.name === "TimeoutError") throw error;
      console.warn(
        "Ollama connection failed, retrying once:",
        error.cause?.code || error.message,
      );
      result = await chat();
    }
    return parse(result.message?.content);
  } catch (error) {
    if (error.status) throw error;
    const friendly = new Error(
      error.upstreamStatus === 404
        ? 'Ollama could not find that model. Check OLLAMA_MODEL in your .env file, or run "ollama list".'
        : error.name === "TimeoutError"
          ? "The local model took too long to answer. Try a shorter request."
          : error.upstreamStatus
            ? `Ollama returned an error (${error.upstreamStatus}).`
            : "Could not reach Ollama. Start it, or pick another provider in AI settings.",
    );
    friendly.status = 503;
    throw friendly;
  }
}

async function generateWithOpenAI(system, user, schema, parse) {
  let result;
  try {
    result = await requestOpenAI(system, user, schema);
  } catch (error) {
    const messages = {
      401: "OpenAI rejected the API key. Check your OpenAI key in AI settings.",
      429: "OpenAI reports no credit on this API key. Add credit at platform.openai.com/settings/organization/billing (API billing is separate from ChatGPT), then try again.",
      404: "OpenAI could not find the model. Open AI settings and pick another model.",
    };
    if (messages[error.upstreamStatus]) {
      const friendly = new Error(messages[error.upstreamStatus]);
      friendly.status = 502;
      throw friendly;
    }
    throw error;
  }
  return parse(
    result.output
      ?.flatMap((item) => item.content || [])
      .find((item) => item.type === "output_text")?.text,
  );
}

// OpenRouter speaks the chat-completions dialect. JSON mode plus the schema in the prompt works on far more models than strict schemas.
async function generateWithOpenRouter(system, user, schema, parse) {
  let result;
  try {
    result = await fetchJson(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg("OPENROUTER_API_KEY")}`,
          "Content-Type": "application/json",
          "X-Title": "Daydream",
        },
        body: JSON.stringify({
          model: cfg("OPENROUTER_MODEL") || "openai/gpt-4.1-mini",
          ...(cfg("WEB_SEARCH") === "1"
            ? { plugins: [{ id: "web", max_results: 3 }] }
            : {}),
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `${system}\n\nReply with a single JSON object that matches this JSON schema, and nothing else:\n${JSON.stringify(schema)}`,
            },
            { role: "user", content: user },
          ],
        }),
      },
      300000,
    );
  } catch (error) {
    const messages = {
      401: "OpenRouter rejected the API key. Check your OpenRouter key in AI settings.",
      402: "OpenRouter reports no credit on this account. Add credit at openrouter.ai/credits, or pick a free model, then try again.",
      404: "OpenRouter could not find the model. Open AI settings and pick another model.",
      429: "OpenRouter is rate limiting this model. Wait a moment, or pick another model.",
    };
    if (messages[error.upstreamStatus]) {
      const friendly = new Error(messages[error.upstreamStatus]);
      friendly.status = 502;
      throw friendly;
    }
    throw error;
  }
  return parse(result.choices?.[0]?.message?.content);
}

async function requestOpenAI(system, user, schema) {
  return fetchJson(
    "https://api.openai.com/v1/responses",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg("OPENAI_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cfg("OPENAI_MODEL") || "gpt-4.1-mini",
        instructions: system,
        input: user,
        ...(cfg("WEB_SEARCH") === "1"
          ? { tools: [{ type: "web_search_preview" }] }
          : {}),
        text: {
          format: {
            type: "json_schema",
            name: "desktop_window",
            strict: true,
            schema,
          },
        },
      }),
    },
    300000,
  );
}

// Image generation is separate from the text AI: Pollinations needs no key, Cloudflare Workers AI needs an account ID and API token,
// and "ai" reuses the provider that is already turned on under AI settings.
const IMAGE_PROVIDER_NAMES = ["pollinations", "cloudflare", "ai"];
const CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const GEMINI_IMAGE_MODEL = "gemini-2.5-flash-image";
const OPENAI_IMAGE_MODEL = "gpt-image-1";
const OPENROUTER_IMAGE_MODEL = "google/gemini-2.5-flash-image";

function imageProvider() {
  const chosen = cfg("IMAGE_PROVIDER");
  if (chosen === "ai") return "ai";
  if (
    chosen === "cloudflare" &&
    cfg("CLOUDFLARE_ACCOUNT_ID") &&
    cfg("CLOUDFLARE_API_TOKEN")
  )
    return "cloudflare";
  return chosen === "pollinations" ? "pollinations" : "";
}

function imageError(message, status = 502) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Images through the provider that is already turned on for text under AI settings.
function aiImageTarget() {
  const provider = activeProvider();
  if (!provider || ["ollama", "strata"].includes(provider))
    throw imageError(
      provider
        ? "Local AI cannot draw pictures yet. Pick Pollinations or Cloudflare Workers AI for images."
        : "Choose an AI provider under AI settings first, then pick \"Use my AI\" for images.",
      503,
    );
  const keyName = KEY_NAMES[provider];
  if (keyName && !cfg(keyName))
    throw imageError(
      'The API key for your AI provider is missing. Open "AI settings" and add it.',
      503,
    );
  return provider;
}

function imageFromBase64(base64, declaredMime) {
  const bytes = Buffer.from(base64, "base64");
  const mime =
    declaredMime && /^image\/(png|jpeg|webp)$/.test(declaredMime)
      ? declaredMime
      : bytes[0] === 0x89
        ? "image/png"
        : "image/jpeg";
  return { bytes, mime };
}

async function generateImageWithAi(prompt) {
  const provider = aiImageTarget();
  let response;
  if (provider === "gemini") {
    response = await fetchJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg("GEMINI_IMAGE_MODEL") || GEMINI_IMAGE_MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": cfg("GEMINI_API_KEY"),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      },
      120000,
    );
    const parts = response.candidates?.[0]?.content?.parts || [];
    const inline = parts.find((part) => part.inlineData?.data)?.inlineData;
    if (!inline)
      throw imageError(
        `${cfg("GEMINI_IMAGE_MODEL") || GEMINI_IMAGE_MODEL} did not return an image. Open AI settings and pick an image model such as gemini-2.5-flash-image.`,
      );
    return imageFromBase64(inline.data, inline.mimeType);
  }
  if (provider === "openai") {
    const model = cfg("OPENAI_IMAGE_MODEL") || OPENAI_IMAGE_MODEL;
    const data = await fetchJson(
      "https://api.openai.com/v1/images/generations",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg("OPENAI_API_KEY")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, prompt, n: 1, size: "1024x1024" }),
      },
      120000,
    );
    const item = data.data?.[0];
    if (item?.b64_json) return imageFromBase64(item.b64_json);
    if (item?.url) {
      const image = await fetch(item.url, { signal: AbortSignal.timeout(60000) });
      if (!image.ok) throw new Error("could not download the image");
      return imageFromBase64(
        Buffer.from(await image.arrayBuffer()).toString("base64"),
        (image.headers.get("content-type") || "").split(";")[0],
      );
    }
    throw imageError(`OpenAI did not return an image. Model: ${model}.`);
  }
  const model = cfg("OPENROUTER_IMAGE_MODEL") || OPENROUTER_IMAGE_MODEL;
  const data = await fetchJson(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg("OPENROUTER_API_KEY")}`,
        "Content-Type": "application/json",
        "X-Title": "Daydream",
      },
      body: JSON.stringify({
        model,
        modalities: ["image", "text"],
        messages: [{ role: "user", content: prompt }],
      }),
    },
    120000,
  );
  const url = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (typeof url !== "string")
    throw imageError(
      `OpenRouter did not return an image. Pick an image model such as ${OPENROUTER_IMAGE_MODEL} in AI settings.`,
    );
  if (!url.startsWith("data:image/")) {
    const image = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!image.ok) throw new Error("could not download the image");
    return imageFromBase64(
      Buffer.from(await image.arrayBuffer()).toString("base64"),
      (image.headers.get("content-type") || "").split(";")[0],
    );
  }
  const [head, base64] = url.split(",");
  return imageFromBase64(base64, head.slice(5).split(";")[0]);
}

async function generateImage(prompt) {
  const provider = imageProvider();
  if (!provider)
    throw imageError(
      'Image generation is off. Open "AI settings" and pick "Use my AI", Pollinations or Cloudflare Workers AI.',
      503,
    );
  let mime = "image/jpeg";
  let bytes;
  try {
    if (provider === "ai") {
      const made = await generateImageWithAi(prompt);
      mime = made.mime;
      bytes = made.bytes;
    } else if (provider === "pollinations") {
      const seed = Math.floor(Math.random() * 1e9);
      const response = await fetch(
        `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=768&nologo=true&model=flux&seed=${seed}`,
        { signal: AbortSignal.timeout(120000) },
      );
      if (!response.ok) {
        const error = new Error("upstream");
        error.upstreamStatus = response.status;
        error.retryAfter = Number(response.headers.get("retry-after")) || 0;
        throw error;
      }
      mime = (response.headers.get("content-type") || "").split(";")[0];
      bytes = Buffer.from(await response.arrayBuffer());
    } else {
      const model = cfg("CLOUDFLARE_IMAGE_MODEL") || CLOUDFLARE_IMAGE_MODEL;
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${cfg("CLOUDFLARE_ACCOUNT_ID")}/ai/run/${model}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfg("CLOUDFLARE_API_TOKEN")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt, steps: 4 }),
          signal: AbortSignal.timeout(120000),
        },
      );
      if (!response.ok) {
        const error = new Error("upstream");
        error.upstreamStatus = response.status;
        throw error;
      }
      const type = (response.headers.get("content-type") || "").split(";")[0];
      if (type.startsWith("image/")) {
        mime = type;
        bytes = Buffer.from(await response.arrayBuffer());
      } else {
        const data = await response.json();
        const base64 = data.result?.image;
        if (typeof base64 !== "string")
          throw new Error("Cloudflare did not return an image.");
        bytes = Buffer.from(base64, "base64");
        mime = bytes[0] === 0x89 ? "image/png" : "image/jpeg";
      }
    }
  } catch (error) {
    if (error.status) throw error;
    const name =
      provider === "cloudflare"
        ? "Cloudflare"
        : provider === "ai"
          ? (AI_PROVIDER_LABELS[activeProvider()] || "Your AI")
          : "Pollinations";
    const messages = {
      401: "Cloudflare rejected the API token. Check it in AI settings.",
      403: "Cloudflare rejected the API token. Check it and its Workers AI permission in AI settings.",
      404: "Cloudflare could not find that image model. Check the account ID and model in AI settings.",
      429: `${name} is rate limited right now. Wait a minute and try again.`,
      402: `Pollinations' free tier allows 1 image every 45 seconds. Wait${error.retryAfter ? ` about ${error.retryAfter} seconds` : " a minute"} and try again, or switch to Cloudflare Workers AI in AI settings.`,
    };
    throw imageError(
      messages[error.upstreamStatus] ||
        (error.name === "TimeoutError"
          ? `${name} took too long. Try again.`
          : `${name} could not make that image. Try again or change the request.`),
    );
  }
  if (
    !/^image\/(png|jpeg|webp)$/.test(mime) ||
    bytes.length < 200 ||
    bytes.length > 8e6
  )
    throw imageError(
      "The image service did not return a usable image. Try again.",
    );
  return { image: `data:${mime};base64,${bytes.toString("base64")}` };
}

// Proves the image settings in the request header work. Nothing is stored on the server.
async function testImageSetup() {
  if (cfg("IMAGE_PROVIDER") === "ai") {
    aiImageTarget();
    return;
  }
  if (cfg("IMAGE_PROVIDER") === "cloudflare") {
    if (!cfg("CLOUDFLARE_ACCOUNT_ID"))
      throw imageError("Please enter your Cloudflare account ID.", 400);
    if (!cfg("CLOUDFLARE_API_TOKEN"))
      throw imageError("Please paste your Cloudflare API token.", 400);
    await generateImage("a small blue circle on a white background");
  }
}

const NEWS_FEEDS = {
  NL: {
    name: "Netherlands",
    source: "NOS",
    url: "https://feeds.nos.nl/nosnieuwsalgemeen",
  },
  BE: {
    name: "Belgium",
    source: "VRT NWS",
    url: "https://www.vrt.be/vrtnws/nl.rss.articles.xml",
  },
  DE: {
    name: "Germany",
    source: "Tagesschau",
    url: "https://www.tagesschau.de/index~rss2.xml",
  },
  FR: {
    name: "France",
    source: "Le Monde",
    url: "https://www.lemonde.fr/rss/une.xml",
  },
  ES: {
    name: "Spain",
    source: "El País",
    url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada",
  },
  IT: {
    name: "Italy",
    source: "ANSA",
    url: "https://www.ansa.it/sito/ansait_rss.xml",
  },
  GB: {
    name: "United Kingdom",
    source: "BBC News",
    url: "https://feeds.bbci.co.uk/news/rss.xml",
  },
  IE: {
    name: "Ireland",
    source: "RTÉ",
    url: "https://www.rte.ie/news/rss/news-headlines.xml",
  },
  US: {
    name: "United States",
    source: "NPR",
    url: "https://feeds.npr.org/1001/rss.xml",
  },
  CA: {
    name: "Canada",
    source: "CBC",
    url: "https://www.cbc.ca/webfeed/rss/rss-topstories",
  },
  AU: {
    name: "Australia",
    source: "ABC News",
    url: "https://www.abc.net.au/news/feed/51120/rss.xml",
  },
  WORLD: {
    name: "Rest of the world",
    source: "BBC World",
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
  },
};

async function handleRequest(req, res) {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET" && files[url.pathname]) {
      const [file, type] = files[url.pathname];
      const data = await fs.readFile(path.join(__dirname, file));
      res.writeHead(200, { ...SECURITY_HEADERS, "Content-Type": type });
      return res.end(data);
    }
    if (req.method === "POST" && !sameOrigin(req))
      return sendJson(res, 403, { error: "Request origin is not allowed." });
    if (req.method === "GET" && url.pathname === "/api/weather") {
      const city = (url.searchParams.get("city") || "").trim();
      if (!city || city.length > 100)
        return sendJson(res, 400, { error: "Please provide a city name." });
      return sendJson(res, 200, await weather(city));
    }
    if (req.method === "GET" && url.pathname === "/api/news-countries") {
      return sendJson(
        res,
        200,
        Object.entries(NEWS_FEEDS).map(([code, feed]) => ({
          code,
          name: feed.name,
          source: feed.source,
        })),
      );
    }
    if (req.method === "GET" && url.pathname === "/api/news") {
      const feed =
        NEWS_FEEDS[(url.searchParams.get("country") || "NL").toUpperCase()];
      if (!feed)
        return sendJson(res, 400, {
          error: "That country is not on the list yet.",
        });
      const response = await fetch(feed.url, {
        signal: AbortSignal.timeout(15000),
        headers: { "User-Agent": "Daydream/1.0" },
      });
      if (!response.ok)
        throw new Error(`News service returned ${response.status}`);
      const xml = await response.text();
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "no-store",
      });
      return res.end(xml);
    }
    if (req.method === "GET" && url.pathname === "/api/news-topic") {
      const topic = (url.searchParams.get("q") || "").trim().slice(0, 100);
      if (!topic)
        return sendJson(res, 400, {
          error: "News about what? Give me a topic.",
        });
      const lang = ["nl", "en", "de", "fr", "es", "it"].includes(
        url.searchParams.get("lang"),
      )
        ? url.searchParams.get("lang")
        : "en";
      const region = {
        nl: "NL",
        en: "US",
        de: "DE",
        fr: "FR",
        es: "ES",
        it: "IT",
      }[lang];
      const response = await fetch(
        `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&hl=${lang}&gl=${region}&ceid=${region}:${lang}`,
        {
          signal: AbortSignal.timeout(15000),
          headers: { "User-Agent": "Daydream/1.0" },
        },
      );
      if (!response.ok)
        throw new Error(`News service returned ${response.status}`);
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "no-store",
      });
      return res.end(await response.text());
    }
    if (req.method === "POST" && url.pathname === "/api/study") {
      const body = await readBody(req);
      if (
        typeof body.topic !== "string" ||
        !body.topic.trim() ||
        body.topic.length > 100
      )
        return sendJson(res, 400, {
          error: "Study what? Give me a topic of up to 100 characters.",
        });
      return sendJson(res, 200, await study(body.topic.trim(), body.lang));
    }
    if (url.pathname === "/api/setup") {
      if (req.method === "GET") return sendJson(res, 200, await setupStatus());
      if (req.method === "POST") {
        await testSetup();
        return sendJson(res, 200, { ok: true });
      }
    }
    if (req.method === "POST" && url.pathname === "/api/image-setup") {
      await testImageSetup();
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/api/image") {
      const body = await readBody(req);
      if (
        typeof body.prompt !== "string" ||
        !body.prompt.trim() ||
        body.prompt.length > 800
      )
        return sendJson(res, 400, {
          error: "Please describe the image in up to 800 characters.",
        });
      return sendJson(res, 200, await generateImage(body.prompt.trim()));
    }
    if (req.method === "POST" && url.pathname === "/api/generate") {
      const body = await readBody(req);
      if (
        typeof body.prompt !== "string" ||
        !body.prompt.trim() ||
        body.prompt.length > 2000
      )
        return sendJson(res, 400, {
          error: "Please provide a prompt of up to 2,000 characters.",
        });
      return sendJson(res, 200, await generate(body.prompt.trim(), body.lang));
    }
    if (req.method === "POST" && url.pathname === "/api/quote") {
      const body = await readBody(req);
      const angle =
        typeof body.angle === "string"
          ? body.angle.replace(/[^\w ,-]/g, "").slice(0, 40)
          : "anything";
      return sendJson(res, 200, await quote(body.lang, angle || "anything"));
    }
    if (req.method === "POST" && url.pathname === "/api/theme") {
      const body = await readBody(req);
      if (
        typeof body.prompt !== "string" ||
        !body.prompt.trim() ||
        body.prompt.length > 500
      )
        return sendJson(res, 400, {
          error: "Please describe a theme in up to 500 characters.",
        });
      return sendJson(
        res,
        200,
        await designTheme(body.prompt.trim(), body.lang),
      );
    }
    if (req.method === "POST" && url.pathname === "/api/improve") {
      const body = await readBody(req, 200000);
      if (
        typeof body.change !== "string" ||
        !body.change.trim() ||
        body.change.length > 1000 ||
        typeof body.html !== "string" ||
        !body.html.trim() ||
        body.html.length > 80000 ||
        (body.prompt !== undefined &&
          (typeof body.prompt !== "string" || body.prompt.length > 2000))
      )
        return sendJson(res, 400, { error: "Invalid improve request." });
      return sendJson(
        res,
        200,
        await improve(
          (body.prompt || "").trim(),
          body.html,
          body.change.trim(),
        ),
      );
    }
    if (req.method === "POST" && url.pathname === "/api/repair") {
      const body = await readBody(req, 200000);
      const validIssues =
        Array.isArray(body.issues) &&
        body.issues.length > 0 &&
        body.issues.length <= 12 &&
        body.issues.every(
          (issue) => typeof issue === "string" && issue.length <= 600,
        );
      if (
        typeof body.prompt !== "string" ||
        !body.prompt.trim() ||
        body.prompt.length > 2000 ||
        typeof body.html !== "string" ||
        !body.html.trim() ||
        body.html.length > 80000 ||
        !validIssues
      )
        return sendJson(res, 400, { error: "Invalid repair request." });
      return sendJson(
        res,
        200,
        await repair(body.prompt.trim(), body.html, body.issues),
      );
    }
    return sendJson(res, 404, { error: "Not found." });
  } catch (error) {
    console.error(error.message);
    return sendJson(res, error.status || 502, {
      error: error.status
        ? error.message
        : "Something went wrong while contacting the service. Please try again.",
    });
  }
}

const handler = (req, res) => {
  let store;
  try {
    store = parseClientConfig(req);
  } catch (error) {
    return sendJson(res, error.status || 400, { error: error.message });
  }
  requestConfig.run(store, () => handleRequest(req, res));
};

// Imported by a serverless host (Vercel): export the handler. Run directly (node server.js): start the local server.
if (require.main === module) {
  // Local use stays on 127.0.0.1. For web hosting set HOST=0.0.0.0 and put the site behind HTTPS.
  const HOST = process.env.HOST || "127.0.0.1";
  http
    .createServer(handler)
    .listen(PORT, HOST, () =>
      console.log(
        `Daydream is running at http://${["127.0.0.1", "0.0.0.0"].includes(HOST) ? "localhost" : HOST}:${PORT}`,
      ),
    );
}
module.exports = handler;
