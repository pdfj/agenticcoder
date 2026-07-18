'use strict';

const { getProvider } = require('./providers');

/**
 * Unified LLM layer.
 *
 * Two API shapes are supported:
 *   - "openai"    : POST {baseUrl}/chat/completions   (used by ~90% of providers)
 *   - "anthropic" : POST {baseUrl}/messages
 *
 * Public functions:
 *   streamChat(opts)  -> streams assistant text via onDelta, resolves to full text
 *   chatOnce(opts)    -> single non-streaming turn, returns { text, toolCalls }
 *   listModels(opts)  -> live model list from the provider's /models endpoint
 *
 * Messages use a provider-neutral shape:
 *   { role: 'system'|'user'|'assistant'|'tool', content: string,
 *     tool_calls?: [...], tool_call_id?, name? }
 */

function buildHeaders(provider, apiKey) {
  const headers = { 'Content-Type': 'application/json' };
  if (provider.kind === 'anthropic') {
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
  } else {
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
  }
  if (provider.extraHeaders) Object.assign(headers, provider.extraHeaders);
  return headers;
}

async function readError(res) {
  let detail = '';
  try {
    const body = await res.text();
    try {
      const j = JSON.parse(body);
      detail = j.error?.message || j.message || j.error || body;
    } catch {
      detail = body;
    }
  } catch {
    detail = res.statusText;
  }
  return `${res.status} ${res.statusText}${detail ? ' — ' + String(detail).slice(0, 500) : ''}`;
}

/* --------------------------- OpenAI-compatible ---------------------------- */

async function openaiStream({ provider, apiKey, model, messages, temperature, maxTokens, tools, signal, onDelta }) {
  const url = `${provider.baseUrl}/chat/completions`;
  const body = {
    model,
    messages,
    stream: true,
    temperature
  };
  if (maxTokens) body.max_tokens = maxTokens;
  if (tools && tools.length) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(provider, apiKey),
    body: JSON.stringify(body),
    signal
  });
  if (!res.ok || !res.body) throw new Error(await readError(res));

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  const toolCalls = []; // accumulated by index

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (data === '[DONE]') continue;
      let json;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      const delta = json.choices?.[0]?.delta;
      if (!delta) continue;
      if (typeof delta.content === 'string' && delta.content) {
        fullText += delta.content;
        if (onDelta) onDelta(delta.content);
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const tc of delta.tool_calls) {
          const idx = tc.index ?? 0;
          if (!toolCalls[idx]) {
            toolCalls[idx] = { id: tc.id || `call_${idx}`, type: 'function', function: { name: '', arguments: '' } };
          }
          if (tc.id) toolCalls[idx].id = tc.id;
          if (tc.function?.name) toolCalls[idx].function.name += tc.function.name;
          if (tc.function?.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
        }
      }
    }
  }

  return { text: fullText, toolCalls: toolCalls.filter(Boolean) };
}

async function openaiOnce({ provider, apiKey, model, messages, temperature, maxTokens, tools, signal }) {
  const url = `${provider.baseUrl}/chat/completions`;
  const body = { model, messages, stream: false, temperature };
  if (maxTokens) body.max_tokens = maxTokens;
  if (tools && tools.length) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(provider, apiKey),
    body: JSON.stringify(body),
    signal
  });
  if (!res.ok) throw new Error(await readError(res));
  const json = await res.json();
  const msg = json.choices?.[0]?.message || {};
  return {
    text: msg.content || '',
    toolCalls: Array.isArray(msg.tool_calls) ? msg.tool_calls : []
  };
}

/* ------------------------------- Anthropic -------------------------------- */

function toAnthropicMessages(messages) {
  // Split out the system prompt; convert tool messages to Anthropic content blocks.
  let system = '';
  const out = [];
  for (const m of messages) {
    if (m.role === 'system') {
      system += (system ? '\n\n' : '') + m.content;
      continue;
    }
    if (m.role === 'tool') {
      out.push({
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content }
        ]
      });
      continue;
    }
    if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      const blocks = [];
      if (m.content) blocks.push({ type: 'text', text: m.content });
      for (const tc of m.tool_calls) {
        let input = {};
        try { input = JSON.parse(tc.function.arguments || '{}'); } catch { input = {}; }
        blocks.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input });
      }
      out.push({ role: 'assistant', content: blocks });
      continue;
    }
    out.push({ role: m.role, content: m.content });
  }
  return { system, messages: out };
}

function toAnthropicTools(tools) {
  if (!tools) return undefined;
  return tools.map((t) => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters
  }));
}

async function anthropicStream({ provider, apiKey, model, messages, temperature, maxTokens, tools, signal, onDelta }) {
  const { system, messages: amsgs } = toAnthropicMessages(messages);
  const body = {
    model,
    max_tokens: maxTokens || 4096,
    temperature,
    stream: true,
    messages: amsgs
  };
  if (system) body.system = system;
  const atools = toAnthropicTools(tools);
  if (atools && atools.length) body.tools = atools;

  const res = await fetch(`${provider.baseUrl}/messages`, {
    method: 'POST',
    headers: buildHeaders(provider, apiKey),
    body: JSON.stringify(body),
    signal
  });
  if (!res.ok || !res.body) throw new Error(await readError(res));

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  const toolUses = {}; // index -> { id, name, argsText }

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      let evt;
      try { evt = JSON.parse(data); } catch { continue; }
      if (evt.type === 'content_block_start' && evt.content_block?.type === 'tool_use') {
        toolUses[evt.index] = { id: evt.content_block.id, name: evt.content_block.name, argsText: '' };
      } else if (evt.type === 'content_block_delta') {
        if (evt.delta?.type === 'text_delta') {
          fullText += evt.delta.text;
          if (onDelta) onDelta(evt.delta.text);
        } else if (evt.delta?.type === 'input_json_delta' && toolUses[evt.index]) {
          toolUses[evt.index].argsText += evt.delta.partial_json;
        }
      }
    }
  }

  const toolCalls = Object.values(toolUses).map((tu) => ({
    id: tu.id,
    type: 'function',
    function: { name: tu.name, arguments: tu.argsText || '{}' }
  }));
  return { text: fullText, toolCalls };
}

/* --------------------------------- API ------------------------------------ */

function resolve(providerId) {
  const provider = getProvider(providerId);
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);
  return provider;
}

async function streamChat(opts) {
  const provider = resolve(opts.provider);
  const args = { ...opts, provider };
  if (provider.kind === 'anthropic') return anthropicStream(args);
  return openaiStream(args);
}

async function chatOnce(opts) {
  const provider = resolve(opts.provider);
  const args = { ...opts, provider };
  if (provider.kind === 'anthropic') {
    // Reuse the streaming path but discard deltas.
    return anthropicStream({ ...args, onDelta: null });
  }
  return openaiOnce(args);
}

async function listModels({ provider: providerId, apiKey, signal }) {
  const provider = resolve(providerId);
  if (provider.kind === 'anthropic') {
    // Anthropic has a models endpoint too.
    const res = await fetch(`${provider.baseUrl}/models`, {
      headers: buildHeaders(provider, apiKey),
      signal
    });
    if (!res.ok) throw new Error(await readError(res));
    const json = await res.json();
    return (json.data || []).map((m) => ({ id: m.id, label: m.display_name || m.id }));
  }
  const res = await fetch(`${provider.baseUrl}/models`, {
    headers: buildHeaders(provider, apiKey),
    signal
  });
  if (!res.ok) throw new Error(await readError(res));
  const json = await res.json();
  const data = json.data || json.models || [];
  return data
    .map((m) => ({ id: m.id || m.name, label: m.id || m.name }))
    .filter((m) => m.id)
    .sort((a, b) => a.id.localeCompare(b.id));
}

module.exports = { streamChat, chatOnce, listModels };
