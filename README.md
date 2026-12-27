# Daydream

A lightweight, command-driven desktop for the browser. The interface uses vanilla JavaScript and a small Node.js server; there are no packages to install.

## Run locally

Requires Node.js 20 or newer.

```sh
npm start
```

Open http://localhost:3000. The server listens only on your computer. Set `PORT` to use a different port.

## What you can ask for

- “Show the news in the Netherlands today” loads the latest NOS headlines.
- News alerts: in the AI settings dialog, pick your country (detected from your browser language and time zone) and tick “Notify me about new headlines”. While Daydream is open it checks that country's news feed every 5 minutes and sends a browser notification, or an in-page toast if notifications are blocked. Feeds: NOS, VRT NWS, Tagesschau, Le Monde, El País, ANSA, BBC, RTÉ, NPR, CBC, ABC News, plus BBC World as a fallback. The choice is stored in your browser only.
- “Show the latest news about birds” opens Google News headlines for any topic (no key needed).
- “Make a study about birds” asks the selected AI for a top-10 list of good-to-know facts, adds the latest topic news and, if an image provider is set up, one generated illustration. It all lands in a new workspace named after the topic.
- Workspaces: the left sidebar lists them. Use + to add one, ✎ (or double-click) to rename, × to delete. Each workspace has its own windows and apps; the theme is shared.
- Language: pick English or Nederlands at the top of the AI settings dialog (the first visit uses your browser language if it is supported). The whole interface switches, dates use that locale, and the AI writes answers, apps, themes and studies in that language. Translations live in `i18n.js`: English text is the key, so adding a language means adding one dictionary there plus its name in `LANG_NAMES` in `server.js`.
- “Show the weather in Rotterdam as a widget” or “Show the weather in Rotterdam in the taskbar” uses Open-Meteo.
- “Add an analog clock widget” adds a local-time clock.
- “Change the theme to blue”, “matrix style”, “Windows XP”, or “default” changes the palette.

Windows and theme preferences are saved in browser local storage. Everything you create from the main prompt (news, weather, clocks, text answers and apps) opens in its own floating window; closing one keeps it as a tile under "A space to make your own" and in the taskbar, and the × on a tile deletes it. The right sidebar has a weather widget with a city box (the city is remembered). Weather and headlines are snapshots from when they were created; taskbar weather refreshes when the page loads. Clear desktop removes windows and taskbar weather.

For other requests, Daydream asks an AI model. On the first visit a setup screen lets you choose **Google Gemini** (free or paid key from [AI Studio](https://aistudio.google.com/apikey)), **OpenAI** (paid API usage), **OpenRouter** (one key, many models) or a local **[Ollama](https://ollama.com)** or **[Strata](https://strataai.io)** model (free and private). Keys are tested, then saved in your browser's local storage (never in a file on the server) and sent along with each request; the server forwards them to the AI service and stores nothing. **AI settings** in the left sidebar lets you switch provider, change the model or **forget your keys**.

**Hosting:** use HTTPS, set `HOST=0.0.0.0` to listen publicly, and set `DISABLE_SERVER_KEYS=1` so visitors can never use keys from the server's environment. Anything that could run script on the page (XSS) could read stored keys, so keep the site free of third-party scripts.

For local use you can still provide a fallback in `.env` (restart the server afterwards):

```
AI_PROVIDER=gemini        # gemini, openai, openrouter, ollama or strata
GEMINI_API_KEY=your-key
OPENAI_API_KEY=your-key
OLLAMA_MODEL=qwen3.5:9b-mtp-q4_K_M
```

**Strata** ([strataai.io](https://strataai.io)) is a local engine app that runs a model on your own machine and answers on an OpenAI-compatible API. Because Strata picks a free port each time it starts, Daydream first looks at Strata's own records (`~/.strata/data/native-instances`) on the machine that runs it, so nothing needs configuring when Daydream and Strata run side by side. If Strata asks for a key, Daydream uses the key from that same record; override it in **AI settings** (Strata server URL + key) or in `.env` when Strata runs elsewhere:

```
AI_PROVIDER=strata
STRATA_HOST=http://127.0.0.1:18500   # the URL Strata shows in its server settings
STRATA_MODEL=qwen3.8-flash-next-iq3_s # optional, otherwise the loaded model is used
STRATA_API_KEY=your-local-key        # optional, only when Strata asks for one
STRATA_MAX_TOKENS=12000              # optional, cap for one answer
STRATA_TIMEOUT_MS=600000             # optional, how long to wait for a slow model
```

Strata needs no billing and keeps everything on your computer; requests fall back to plain JSON (without `response_format`) when a build or model does not support JSON mode, and answers that arrive wrapped in a code fence are unwrapped before use.

Other options: `IMAGE_PROVIDER` (`pollinations` or `cloudflare`, set in AI settings under "Image generation"; with Cloudflare Workers AI you also need `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and optionally `CLOUDFLARE_IMAGE_MODEL`, default `@cf/black-forest-labs/flux-1-schnell`; Pollinations needs no key but allows 1 image per 45 seconds), `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), `GEMINI_SEARCH=1` (Gemini only: look up real-time facts with Google Search before building or changing an app; also a checkbox in AI settings), `OPENAI_MODEL` (default `gpt-4.1-mini`) and `OLLAMA_HOST` (default `http://localhost:11434`). A real environment variable takes priority over `.env`. OpenAI API billing is separate from ChatGPT and needs credit.

Open-ended prompts are sent to the configured AI provider. Questions and writing become text windows. Requests for something usable (a calculator, timer, game, page, widget) become mini apps: the AI writes a self-contained HTML page that opens in a floating window you can drag, resize, minimize, maximize and close. Apps are saved in the **My apps** menu (sidebar, and the taskbar on small screens) and persist in your browser. If an app doesn't work, use its Rebuild button to rebuild and re-test it. To change or improve an app, type what you want in the input in its title bar (for example "add a dark mode toggle"): the AI edits the app's current code, then the same tests and repairs run, and the old version is kept if the change can't be made to work.

**Build, test and repair.** Apps are not opened until they pass an automated test. A progress bar (with Cancel) shows each stage: the AI plans and writes the app, Daydream loads it in a hidden sandbox and uses it like a person would (presses every button, fills inputs, checks for script errors, blank pages, unreadable text, horizontal overflow, and runs a 12+30=42 check on calculator keypads), and the AI repairs whatever failed, up to 3 times. If it is still broken, it starts over with a fresh version, up to 3 tries in total. If no version passes, nothing broken is opened and you get an error instead. This can take several minutes with a local model. A stronger model gives better results (set `OLLAMA_MODEL` or use OpenAI); `OLLAMA_NUM_CTX` (default 16384) controls the context size.

Apps run in a sandboxed iframe: no network access, no access to Daydream or its data, no navigation, and storage that only lasts while the window is open. Generated code can still run scripts and use CPU inside its window, so only keep apps you trust. Requests matching the built-in commands are handled separately. News and weather requests are sent to NOS and Open-Meteo respectively. Fonts are loaded from Google Fonts, with local fallbacks if unavailable. Never put an API key in the browser or commit it to a repository.

This is a browser-first foundation, not a full operating system or an unrestricted app generator. The Windows XP theme is an inspired color palette, not a recreation of Windows.
