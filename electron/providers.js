'use strict';

/**
 * Provider registry.
 *
 * Every provider here is either:
 *   - kind: "openai"    -> uses the OpenAI-compatible /chat/completions API
 *   - kind: "anthropic" -> uses the Anthropic /v1/messages API
 *
 * The vast majority of AI providers now expose an OpenAI-compatible endpoint,
 * so a single adapter covers most of them. Model lists below are sensible
 * defaults; the app can also refresh the live model list from each provider's
 * /models endpoint at runtime, so newly released models appear automatically.
 *
 * `keyUrl`  : where the user creates their own API key.
 * `freeTier`: honest, human-readable note about what is actually free.
 */

const PROVIDERS = [
  {
    id: 'openai',
    name: 'OpenAI (GPT)',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    freeTier: 'Paid only. New accounts sometimes get trial credits. No permanent free tier.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'gpt-4o-mini', label: 'GPT-4o mini' },
      { id: 'gpt-4.1', label: 'GPT-4.1' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
      { id: 'o3-mini', label: 'o3-mini (reasoning)' },
      { id: 'o1', label: 'o1 (reasoning)' }
    ]
  },
  {
    id: 'anthropic',
    name: 'Anthropic (Claude)',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    freeTier: 'Paid only. Free trial credits for new accounts.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5' },
      { id: 'claude-opus-4-1', label: 'Claude Opus 4.1' },
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku' }
    ]
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    kind: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyUrl: 'https://aistudio.google.com/apikey',
    freeTier: 'Generous FREE tier via Google AI Studio. Rate-limited but no card required.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
      { id: 'gemini-2.0-flash-lite', label: 'Gemini 2.0 Flash Lite' },
      { id: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' },
      { id: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' }
    ]
  },
  {
    id: 'groq',
    name: 'Groq',
    kind: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    freeTier: 'FREE tier, no card required. Very fast inference, daily rate limits.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B (instant)' },
      { id: 'deepseek-r1-distill-llama-70b', label: 'DeepSeek R1 Distill 70B' },
      { id: 'qwen-2.5-coder-32b', label: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    kind: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    keyUrl: 'https://console.x.ai',
    freeTier: 'Paid. Promotional free credits are sometimes offered to new teams.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'grok-2-latest', label: 'Grok 2' },
      { id: 'grok-2-vision-latest', label: 'Grok 2 Vision' },
      { id: 'grok-beta', label: 'Grok Beta' }
    ]
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    kind: 'openai',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyUrl: 'https://build.nvidia.com',
    freeTier: 'FREE credits for evaluation via build.nvidia.com. Hosts many open models.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B' },
      { id: 'deepseek-ai/deepseek-r1', label: 'DeepSeek R1' },
      { id: 'qwen/qwen2.5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B' },
      { id: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'Nemotron 70B' }
    ]
  },
  {
    id: 'mistral',
    name: 'Mistral',
    kind: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    freeTier: 'FREE experiment tier ("La Plateforme") with rate limits.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'mistral-large-latest', label: 'Mistral Large' },
      { id: 'mistral-small-latest', label: 'Mistral Small' },
      { id: 'codestral-latest', label: 'Codestral (coding)' },
      { id: 'open-mistral-nemo', label: 'Mistral Nemo' }
    ]
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    freeTier: 'One key, hundreds of models. Many models tagged ":free" cost nothing.',
    local: false,
    supportsTools: true,
    extraHeaders: {
      'HTTP-Referer': 'https://github.com/agentic-coder',
      'X-Title': 'Agentic Coder'
    },
    models: [
      { id: 'deepseek/deepseek-r1:free', label: 'DeepSeek R1 (free)' },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (free)' },
      { id: 'google/gemini-2.0-flash-exp:free', label: 'Gemini 2.0 Flash (free)' },
      { id: 'qwen/qwen-2.5-coder-32b-instruct:free', label: 'Qwen 2.5 Coder (free)' },
      { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5 (paid)' },
      { id: 'openai/gpt-4o', label: 'GPT-4o (paid)' }
    ]
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    freeTier: 'Paid, but very cheap. Occasional free credits for new accounts.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek V3 (chat)' },
      { id: 'deepseek-reasoner', label: 'DeepSeek R1 (reasoner)' }
    ]
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    kind: 'openai',
    baseUrl: 'https://api.cerebras.ai/v1',
    keyUrl: 'https://cloud.cerebras.ai',
    freeTier: 'FREE tier, no card required. Extremely fast inference.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'llama-3.3-70b', label: 'Llama 3.3 70B' },
      { id: 'llama3.1-8b', label: 'Llama 3.1 8B' },
      { id: 'qwen-3-32b', label: 'Qwen 3 32B' }
    ]
  },
  {
    id: 'together',
    name: 'Together AI',
    kind: 'openai',
    baseUrl: 'https://api.together.xyz/v1',
    keyUrl: 'https://api.together.ai/settings/api-keys',
    freeTier: 'Free starter credits. Some models are free to run.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', label: 'Llama 3.3 70B Turbo' },
      { id: 'Qwen/Qwen2.5-Coder-32B-Instruct', label: 'Qwen 2.5 Coder 32B' },
      { id: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek R1' }
    ]
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    kind: 'openai',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    keyUrl: 'https://fireworks.ai/account/api-keys',
    freeTier: 'Free starter credits for new accounts.',
    local: false,
    supportsTools: true,
    models: [
      { id: 'accounts/fireworks/models/llama-v3p3-70b-instruct', label: 'Llama 3.3 70B' },
      { id: 'accounts/fireworks/models/deepseek-r1', label: 'DeepSeek R1' },
      { id: 'accounts/fireworks/models/qwen2p5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B' }
    ]
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    kind: 'openai',
    baseUrl: 'https://api.perplexity.ai',
    keyUrl: 'https://www.perplexity.ai/settings/api',
    freeTier: 'Paid. Pro subscribers get a monthly API credit.',
    local: false,
    supportsTools: false,
    models: [
      { id: 'sonar', label: 'Sonar' },
      { id: 'sonar-pro', label: 'Sonar Pro' },
      { id: 'sonar-reasoning', label: 'Sonar Reasoning' }
    ]
  },
  {
    id: 'ollama',
    name: 'Ollama (local)',
    kind: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    keyUrl: 'https://ollama.com/download',
    freeTier: '100% FREE and offline. Runs open models on your own machine. No key needed.',
    local: true,
    supportsTools: true,
    noKey: true,
    models: [
      { id: 'llama3.2', label: 'Llama 3.2' },
      { id: 'qwen2.5-coder', label: 'Qwen 2.5 Coder' },
      { id: 'deepseek-r1', label: 'DeepSeek R1' },
      { id: 'mistral', label: 'Mistral' }
    ]
  },
  {
    id: 'lmstudio',
    name: 'LM Studio (local)',
    kind: 'openai',
    baseUrl: 'http://localhost:1234/v1',
    keyUrl: 'https://lmstudio.ai',
    freeTier: '100% FREE and offline. Runs GGUF models locally with an OpenAI server.',
    local: true,
    supportsTools: true,
    noKey: true,
    models: [
      { id: 'local-model', label: 'Loaded local model' }
    ]
  }
];

const BY_ID = Object.fromEntries(PROVIDERS.map((p) => [p.id, p]));

function listProviders() {
  // Return a lightweight view (no functions) safe to send to the renderer.
  return PROVIDERS.map((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    keyUrl: p.keyUrl,
    freeTier: p.freeTier,
    local: !!p.local,
    noKey: !!p.noKey,
    supportsTools: !!p.supportsTools,
    baseUrl: p.baseUrl,
    models: p.models
  }));
}

function getProvider(id) {
  return BY_ID[id] || null;
}

module.exports = { PROVIDERS, listProviders, getProvider };
