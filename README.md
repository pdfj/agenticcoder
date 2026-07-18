# Agentic Coder

A clean, cross‑platform **desktop app** (Windows / macOS / Linux) that connects to
**every major AI provider through one interface**. Bring your own API key for each
provider — most have a genuinely free tier — chat with any model, or turn on
**Agent mode** and let the AI read, write, and run code inside a project folder
on your machine.

![mode: chat + agent](https://img.shields.io/badge/mode-chat%20%2B%20agent-4f8cff) ![providers: 15](https://img.shields.io/badge/providers-15-3fb950) ![local: Ollama%20%2F%20LM%20Studio](https://img.shields.io/badge/local-Ollama%20%2F%20LM%20Studio-9d6bff)

---

## ⚠️ About "free unlimited API keys" — read this first

The app is built around a **bring‑your‑own‑key (BYOK)** model, and it has to be,
because *"free unlimited API keys for every model"* does not exist:

- Every provider ties a key to **your account** with **rate limits** or credits.
- Nobody hands out permanent, unlimited keys — and any key that leaked publicly
  would be **revoked within minutes** and could get the account banned.
- Shipping scraped or shared keys inside an app violates **every** provider's
  terms of service.

So Agentic Coder does the honest, sustainable thing instead: **you paste in your
own keys** (free‑tier keys are fine), they're **encrypted on your PC**, and the
app talks to all providers for you. The good news is that a lot of providers have
**real free tiers** — see the table below. For anything with no free tier, you
just add your own paid key in Settings.

---

## Providers & where to get a key

| Provider | What's free | Get a key |
|---|---|---|
| **Google Gemini** | Generous **free** tier, no card | https://aistudio.google.com/apikey |
| **Groq** | **Free**, no card, very fast | https://console.groq.com/keys |
| **Cerebras** | **Free**, no card, very fast | https://cloud.cerebras.ai |
| **OpenRouter** | One key → 100s of models, many `:free` | https://openrouter.ai/keys |
| **NVIDIA NIM** | **Free** eval credits | https://build.nvidia.com |
| **Mistral** | **Free** experiment tier | https://console.mistral.ai/api-keys |
| **Together AI** | Free starter credits | https://api.together.ai/settings/api-keys |
| **Fireworks AI** | Free starter credits | https://fireworks.ai/account/api-keys |
| **Ollama** (local) | **100% free & offline**, no key | https://ollama.com/download |
| **LM Studio** (local) | **100% free & offline**, no key | https://lmstudio.ai |
| **OpenAI (GPT)** | Paid (trial credits sometimes) | https://platform.openai.com/api-keys |
| **Anthropic (Claude)** | Paid (trial credits) | https://console.anthropic.com/settings/keys |
| **xAI (Grok)** | Paid (promo credits sometimes) | https://console.x.ai |
| **DeepSeek** | Paid, very cheap | https://platform.deepseek.com/api_keys |
| **Perplexity** | Paid (Pro gives monthly credit) | https://www.perplexity.ai/settings/api |

> **Want a $0 setup?** Use **Gemini + Groq + Cerebras** (free cloud keys) or
> **Ollama / LM Studio** (free, offline, no key at all). The app works fully with
> just those.

See [`docs/PROVIDERS.md`](docs/PROVIDERS.md) for details on each one.

---

## Features

- **15 providers, one UI** — OpenAI, Anthropic, Gemini, Groq, xAI Grok, NVIDIA,
  Mistral, OpenRouter, DeepSeek, Cerebras, Together, Fireworks, Perplexity, and
  local Ollama / LM Studio.
- **Chat mode** — streaming responses, Markdown + code blocks with copy buttons.
- **Agent mode** — the model works inside a folder you pick, using real tools:
  `list_dir`, `read_file`, `write_file`, `edit_file`, `search_files`, and
  `run_command` (every shell command asks for your approval first).
- **Live model lists** — hit **⟳** to pull the current models straight from a
  provider's API, so new releases show up automatically.
- **Encrypted keys** — stored with your OS secure storage (Keychain / DPAPI /
  libsecret). Raw keys never touch the UI and never leave your machine.
- **Test connection** — one click per provider to confirm a key works.
- **Clean layout** — dark & light themes, no clutter.

---

## Install & run

Requires **Node.js 18+** (Node 22 recommended).

```bash
git clone <this repo>
cd agenticcoder
npm install
npm start
```

That launches the desktop app. Then:

1. Click **⚙️ API Keys & Settings**.
2. Pick a provider (start with a free one — **Gemini** or **Groq**), click
   **↗ Get a key**, paste it in, hit **Save**, then **Test connection**.
3. Close settings, choose your provider + model on the left, and start chatting.
4. For coding tasks, switch to **🛠️ Agent**, choose a project folder, and describe
   what you want built.

### Build a standalone installer (.exe / .dmg / AppImage)

```bash
npm run dist        # builds an installer for your current OS into dist/
npm run dist:dir    # unpacked build (faster, for testing)
```

Uses [electron‑builder](https://www.electron.build/). On Windows you get an
NSIS `.exe`, on macOS a `.dmg`, on Linux an `.AppImage` + `.deb`.

---

## How it works

```
┌────────────────────────────── Electron main process ──────────────────────────────┐
│  providers.js   registry of every provider (endpoints, models, free-tier notes)    │
│  secureStore.js API keys encrypted via OS safeStorage — never sent to the UI       │
│  llm.js         unified adapter: OpenAI-compatible + Anthropic, streaming + tools   │
│  tools.js       sandboxed file/command tools (confined to your chosen folder)       │
│  agent.js       the read → act → repeat agent loop                                  │
│  main.js        window, IPC, command-approval prompts                               │
└─────────────────────────────────────────────────────────────────────────────────┘
                    ▲  IPC (typed, no direct network/FS from the UI)
┌───────────────────┴──────────────── Renderer (sandboxed) ──────────────────────────┐
│  index.html · styles.css · app.js · markdown.js   — the clean UI                    │
└─────────────────────────────────────────────────────────────────────────────────┘
```

Almost every provider now exposes an **OpenAI‑compatible** `/chat/completions`
endpoint, so one adapter covers most of them; Anthropic gets its own adapter.
That's why adding a new provider is usually just a few lines in `providers.js`.

### Adding another provider

Open `electron/providers.js` and add an entry:

```js
{
  id: 'myprovider',
  name: 'My Provider',
  kind: 'openai',                     // 'openai' or 'anthropic'
  baseUrl: 'https://api.example.com/v1',
  keyUrl: 'https://example.com/keys',
  freeTier: 'What is actually free here.',
  supportsTools: true,
  models: [{ id: 'model-name', label: 'Model Name' }]
}
```

Restart the app and it appears in the provider list, Settings, and model picker.

---

## Security notes

- The renderer is **sandboxed** (`contextIsolation` on, `nodeIntegration` off) and
  has **no network or filesystem access** — everything goes through typed IPC.
- Agent file tools are **sandboxed to the folder you select**; paths that try to
  escape it are rejected.
- Every `run_command` requires **explicit approval** (unless you opt into
  auto‑approve in Advanced settings).
- API keys are encrypted at rest and are **never** committed — `.gitignore`
  excludes app data.

---

## License

MIT — see [`LICENSE`](LICENSE).
