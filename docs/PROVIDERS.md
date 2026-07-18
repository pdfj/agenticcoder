# Providers — free tiers & keys

This is the honest breakdown of what's free, what's paid, and exactly where to get
each key. Agentic Coder is **bring‑your‑own‑key**: you create a key on the
provider's site (free tier is fine for most) and paste it into **Settings**.

> There is no such thing as a shared "free unlimited key for every model." Keys are
> tied to your account and rate‑limited, and any public key gets revoked fast. The
> providers below with a real free tier are your best $0 options.

## Best zero‑cost setup

- **Cloud, free keys, no card:** Google **Gemini**, **Groq**, **Cerebras**.
- **Fully offline, no key at all:** **Ollama** or **LM Studio** (run open models
  on your own machine).

Combine those and you can use the app indefinitely without paying anything.

---

## Free tier available

### Google Gemini
- **Free:** Generous free tier through Google AI Studio, no credit card.
- **Key:** https://aistudio.google.com/apikey
- **Endpoint used:** OpenAI‑compatible (`/v1beta/openai`).
- Good models: `gemini-2.0-flash`, `gemini-1.5-pro`.

### Groq
- **Free:** Free tier, no card. Extremely fast inference, generous daily limits.
- **Key:** https://console.groq.com/keys
- Good models: `llama-3.3-70b-versatile`, `deepseek-r1-distill-llama-70b`,
  `qwen-2.5-coder-32b`.

### Cerebras
- **Free:** Free tier, no card. Very fast.
- **Key:** https://cloud.cerebras.ai
- Good models: `llama-3.3-70b`, `qwen-3-32b`.

### OpenRouter
- **Free:** One key unlocks hundreds of models; many are tagged `:free` and cost
  nothing. Great for trying Grok, GPT, Claude, Llama, DeepSeek from a single key.
- **Key:** https://openrouter.ai/keys
- Free models: `deepseek/deepseek-r1:free`, `meta-llama/llama-3.3-70b-instruct:free`,
  `google/gemini-2.0-flash-exp:free`, `qwen/qwen-2.5-coder-32b-instruct:free`.

### NVIDIA NIM
- **Free:** Free evaluation credits at build.nvidia.com. Hosts many open models.
- **Key:** https://build.nvidia.com (click a model → "Get API Key").
- Good models: `meta/llama-3.3-70b-instruct`, `deepseek-ai/deepseek-r1`,
  `qwen/qwen2.5-coder-32b-instruct`.

### Mistral
- **Free:** Free experiment tier ("La Plateforme") with rate limits.
- **Key:** https://console.mistral.ai/api-keys
- Good models: `mistral-large-latest`, `codestral-latest` (coding).

### Together AI
- **Free:** Free starter credits; some models free to run.
- **Key:** https://api.together.ai/settings/api-keys

### Fireworks AI
- **Free:** Free starter credits for new accounts.
- **Key:** https://fireworks.ai/account/api-keys

---

## Local (100% free, offline, no key)

### Ollama
- **Free:** Completely free and offline. Runs open models locally. **No key.**
- **Setup:** Install from https://ollama.com/download, then `ollama pull qwen2.5-coder`.
- The app talks to it at `http://localhost:11434/v1`.

### LM Studio
- **Free:** Completely free and offline. Runs GGUF models with an OpenAI‑style
  local server. **No key.**
- **Setup:** Install from https://lmstudio.ai, load a model, start the local server.
- The app talks to it at `http://localhost:1234/v1`.

---

## Paid (no permanent free tier)

These need a paid key. New accounts sometimes get trial credits, but there is no
free tier — add your own key in Settings when you want to use them.

### OpenAI (GPT)
- **Key:** https://platform.openai.com/api-keys
- Models: `gpt-4o`, `gpt-4o-mini`, `gpt-4.1`, `o3-mini`, `o1`.
- **Note on "GPT‑5.5":** the app pulls the live model list from your account — hit
  the **⟳** button next to the model picker and any model your key can access
  (including newer ones as OpenAI releases them) will appear automatically. If a
  specific model name isn't there, your account doesn't have access to it yet.

### Anthropic (Claude)
- **Key:** https://console.anthropic.com/settings/keys
- Models: `claude-sonnet-4-5`, `claude-opus-4-1`, `claude-3-5-haiku-latest`.

### xAI (Grok)
- **Key:** https://console.x.ai
- Models: `grok-2-latest`, `grok-2-vision-latest`.
- Grok is also reachable **free** via OpenRouter's free models sometimes — check
  OpenRouter first if you want to avoid paying.

### DeepSeek
- **Key:** https://platform.deepseek.com/api_keys
- Very cheap. Models: `deepseek-chat` (V3), `deepseek-reasoner` (R1).
- Also available **free** via OpenRouter and Groq.

### Perplexity
- **Key:** https://www.perplexity.ai/settings/api
- Pro subscribers get a monthly API credit. Models: `sonar`, `sonar-pro`.

---

## "I can't find a key for model X"

Two paths:

1. **Add it yourself in the app.** Every provider card in Settings has a key field.
   If a model lives on a provider already listed, add that provider's key and hit
   **⟳** to refresh the model list.
2. **Add a whole new provider** in `electron/providers.js` (see the README's
   "Adding another provider" section) — it takes about five lines if the provider
   has an OpenAI‑compatible endpoint, which almost all of them do.

If a model has **no public API at all** (some are app‑only), no client can reach
it — that's a provider limitation, not an app one.
