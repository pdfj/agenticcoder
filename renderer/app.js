'use strict';

/* global MD */

const api = window.api;

const state = {
  providers: [],
  byId: {},
  keyStatus: {},
  config: {},
  mode: 'chat',
  provider: null,
  model: null,
  workspace: '',
  history: [], // provider-neutral message list for the current conversation
  active: null, // current stream/agent handle
  streaming: false
};

/* ------------------------------- Elements -------------------------------- */

const el = {
  transcript: document.getElementById('transcript'),
  welcome: document.getElementById('welcome'),
  welcomeCards: document.getElementById('welcomeCards'),
  input: document.getElementById('input'),
  composer: document.getElementById('composer'),
  sendBtn: document.getElementById('sendBtn'),
  stopBtn: document.getElementById('stopBtn'),
  newChatBtn: document.getElementById('newChatBtn'),
  modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
  providerSelect: document.getElementById('providerSelect'),
  providerNote: document.getElementById('providerNote'),
  modelSelect: document.getElementById('modelSelect'),
  refreshModelsBtn: document.getElementById('refreshModelsBtn'),
  workspaceField: document.getElementById('workspaceField'),
  pickFolderBtn: document.getElementById('pickFolderBtn'),
  workspacePath: document.getElementById('workspacePath'),
  tempRange: document.getElementById('tempRange'),
  tempVal: document.getElementById('tempVal'),
  maxTokens: document.getElementById('maxTokens'),
  autoApprove: document.getElementById('autoApprove'),
  autoApproveLine: document.getElementById('autoApproveLine'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsOverlay: document.getElementById('settingsOverlay'),
  closeSettings: document.getElementById('closeSettings'),
  providerList: document.getElementById('providerList'),
  encNote: document.getElementById('encNote'),
  keyWarn: document.getElementById('keyWarn'),
  approvalOverlay: document.getElementById('approvalOverlay'),
  approvalCmd: document.getElementById('approvalCmd'),
  allowBtn: document.getElementById('allowBtn'),
  denyBtn: document.getElementById('denyBtn')
};

/* -------------------------------- Helpers -------------------------------- */

function scrollDown() {
  el.transcript.scrollTop = el.transcript.scrollHeight;
}

function hideWelcome() {
  if (el.welcome) el.welcome.style.display = 'none';
}

function providerNeedsKey(p) {
  return p && !p.noKey && !state.keyStatus[p.id];
}

function updateKeyWarn() {
  const p = state.byId[state.provider];
  if (providerNeedsKey(p)) {
    el.keyWarn.hidden = false;
    el.keyWarn.textContent = `No API key set for ${p.name}. Open Settings to add one — it's free for many providers.`;
  } else {
    el.keyWarn.hidden = true;
  }
}

/* ----------------------------- Message views ----------------------------- */

function addMessage(role, text) {
  hideWelcome();
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = role === 'user' ? 'U' : '◆';
  const body = document.createElement('div');
  body.className = 'body';
  const roleEl = document.createElement('div');
  roleEl.className = 'role';
  roleEl.textContent = role === 'user' ? 'You' : `${state.byId[state.provider]?.name || 'Assistant'}`;
  const content = document.createElement('div');
  content.className = 'content';
  if (role === 'user') {
    content.textContent = text;
  } else {
    content.innerHTML = text ? MD.render(text) : '<span class="typing"></span>';
  }
  body.appendChild(roleEl);
  body.appendChild(content);
  wrap.appendChild(avatar);
  wrap.appendChild(body);
  el.transcript.appendChild(wrap);
  scrollDown();
  return content;
}

function addToolCard(name, args) {
  hideWelcome();
  const wrap = document.createElement('div');
  wrap.className = 'tool-card';
  const icons = {
    list_dir: '📂', read_file: '📄', write_file: '✏️',
    edit_file: '🩹', search_files: '🔍', run_command: '⚡'
  };
  const argStr = name === 'write_file'
    ? args.path
    : Object.values(args || {}).map((v) => String(v)).join(' ').slice(0, 80);
  wrap.innerHTML =
    '<div class="tool-inner">' +
    '<div class="tool-head"><span class="tool-icon">' + (icons[name] || '🔧') + '</span>' +
    '<span>' + name + '</span>' +
    '<span class="tool-args">' + MD.escapeHtml(argStr || '') + '</span></div>' +
    '<div class="tool-body"><pre></pre></div>' +
    '</div>';
  const head = wrap.querySelector('.tool-head');
  const bodyEl = wrap.querySelector('.tool-body');
  head.addEventListener('click', () => bodyEl.classList.toggle('open'));
  el.transcript.appendChild(wrap);
  scrollDown();
  return wrap.querySelector('.tool-body pre');
}

function addError(message) {
  hideWelcome();
  const wrap = document.createElement('div');
  wrap.className = 'err-msg';
  wrap.innerHTML = '<div class="err-inner"></div>';
  wrap.querySelector('.err-inner').textContent = message;
  el.transcript.appendChild(wrap);
  scrollDown();
}

/* ------------------------------ Send / stream ---------------------------- */

function setStreaming(on) {
  state.streaming = on;
  el.sendBtn.hidden = on;
  el.stopBtn.hidden = !on;
  el.input.disabled = false;
}

function currentParams() {
  return {
    provider: state.provider,
    model: state.model,
    temperature: parseFloat(el.tempRange.value),
    maxTokens: parseInt(el.maxTokens.value, 10) || 4096
  };
}

async function sendChat(text) {
  state.history.push({ role: 'user', content: text });
  addMessage('user', text);
  const contentEl = addMessage('assistant', '');
  let acc = '';

  setStreaming(true);
  const handle = api.startChat(
    { ...currentParams(), messages: state.history },
    (evt) => {
      if (evt.type === 'delta') {
        acc += evt.text;
        contentEl.innerHTML = MD.render(acc);
        scrollDown();
      } else if (evt.type === 'done') {
        state.history.push({ role: 'assistant', content: acc });
        contentEl.innerHTML = acc ? MD.render(acc) : '<em>(no response)</em>';
        finishStream(handle);
      } else if (evt.type === 'error') {
        if (!acc) contentEl.closest('.msg').remove();
        else state.history.push({ role: 'assistant', content: acc });
        addError(evt.message);
        finishStream(handle);
      }
    }
  );
  state.active = handle;
}

async function sendAgent(text) {
  addMessage('user', text);
  const thinking = addMessage('assistant', '');
  thinking.innerHTML = '<span class="typing"></span>';
  const firstAssistant = thinking;
  let used = false;
  const assistantParts = [];

  setStreaming(true);
  const handle = api.startAgent(
    { ...currentParams(), userMessage: text, history: state.history, workspace: state.workspace },
    (evt) => {
      if (evt.type === 'assistant') {
        assistantParts.push(evt.text);
        if (!used) {
          firstAssistant.innerHTML = MD.render(evt.text);
          used = true;
        } else {
          addMessage('assistant', evt.text);
        }
        scrollDown();
      } else if (evt.type === 'tool_call') {
        if (!used) { firstAssistant.closest('.msg').remove(); used = true; }
        const pre = addToolCard(evt.name, evt.args);
        pre.dataset.pending = '1';
        handle._lastPre = pre;
      } else if (evt.type === 'tool_result') {
        if (handle._lastPre) {
          handle._lastPre.textContent = String(evt.result).slice(0, 6000);
          handle._lastPre = null;
        }
        scrollDown();
      } else if (evt.type === 'error') {
        if (!used) { firstAssistant.closest('.msg').remove(); used = true; }
        addError(evt.message);
      } else if (evt.type === 'done') {
        // Persist a compact record of this exchange for follow-up context.
        state.history.push({ role: 'user', content: text });
        if (assistantParts.length) {
          state.history.push({ role: 'assistant', content: assistantParts.join('\n\n') });
        }
        finishStream(handle);
      }
    }
  );
  state.active = handle;
}

function finishStream(handle) {
  setStreaming(false);
  if (handle && handle.dispose) handle.dispose();
  state.active = null;
}

function stopActive() {
  if (state.active) {
    state.active.stop();
  }
}

/* -------------------------------- Compose -------------------------------- */

function autoGrow() {
  el.input.style.height = 'auto';
  el.input.style.height = Math.min(el.input.scrollHeight, 220) + 'px';
}

el.input.addEventListener('input', autoGrow);
el.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    el.composer.requestSubmit();
  }
});

el.composer.addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.streaming) return;
  const text = el.input.value.trim();
  if (!text) return;
  const p = state.byId[state.provider];
  if (providerNeedsKey(p)) {
    openSettings();
    return;
  }
  if (state.mode === 'agent' && !state.workspace) {
    addError('Select a project folder first (Agent mode works inside a folder).');
    return;
  }
  el.input.value = '';
  autoGrow();
  if (state.mode === 'agent') sendAgent(text);
  else sendChat(text);
});

el.stopBtn.addEventListener('click', stopActive);

el.newChatBtn.addEventListener('click', () => {
  if (state.streaming) stopActive();
  state.history = [];
  el.transcript.querySelectorAll('.msg, .tool-card, .err-msg').forEach((n) => n.remove());
  if (el.welcome) el.welcome.style.display = '';
});

/* --------------------------------- Modes --------------------------------- */

function setMode(mode) {
  state.mode = mode;
  el.modeBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  el.workspaceField.hidden = mode !== 'agent';
  el.autoApproveLine.hidden = mode !== 'agent';
  el.input.placeholder = mode === 'agent'
    ? 'Describe a coding task for the agent…  (it can read, write & run in your folder)'
    : 'Ask anything…  (Enter to send, Shift+Enter for a new line)';
  api.setConfig({ mode });
}

el.modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

/* ------------------------------ Provider/model --------------------------- */

function populateProviders() {
  el.providerSelect.innerHTML = '';
  for (const p of state.providers) {
    const opt = document.createElement('option');
    opt.value = p.id;
    const tag = p.noKey ? ' (local, free)' : state.keyStatus[p.id] ? ' ✓' : '';
    opt.textContent = p.name + tag;
    el.providerSelect.appendChild(opt);
  }
  el.providerSelect.value = state.provider;
}

function populateModels(models) {
  el.modelSelect.innerHTML = '';
  const list = models && models.length ? models : (state.byId[state.provider]?.models || []);
  for (const m of list) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.label || m.id;
    el.modelSelect.appendChild(opt);
  }
  // Keep the saved model if present, else pick the first.
  const wanted = list.find((m) => m.id === state.model);
  state.model = wanted ? wanted.id : (list[0] ? list[0].id : '');
  el.modelSelect.value = state.model;
}

function onProviderChange(id) {
  state.provider = id;
  const p = state.byId[id];
  el.providerNote.textContent = p ? p.freeTier : '';
  populateModels(p ? p.models : []);
  api.setConfig({ provider: id, model: state.model });
  updateKeyWarn();
}

el.providerSelect.addEventListener('change', (e) => onProviderChange(e.target.value));
el.modelSelect.addEventListener('change', (e) => {
  state.model = e.target.value;
  api.setConfig({ model: state.model });
});

el.refreshModelsBtn.addEventListener('click', async () => {
  el.refreshModelsBtn.textContent = '…';
  const res = await api.refreshModels(state.provider);
  el.refreshModelsBtn.textContent = '⟳';
  if (res.error) {
    addError(`Could not load models for ${state.byId[state.provider]?.name}: ${res.error}`);
    return;
  }
  populateModels(res.models);
});

/* ------------------------------- Workspace ------------------------------- */

el.pickFolderBtn.addEventListener('click', async () => {
  const dir = await api.pickFolder();
  if (dir) {
    state.workspace = dir;
    el.workspacePath.textContent = dir;
  }
});

/* ------------------------------- Advanced -------------------------------- */

el.tempRange.addEventListener('input', () => {
  el.tempVal.textContent = el.tempRange.value;
});
el.tempRange.addEventListener('change', () => api.setConfig({ temperature: parseFloat(el.tempRange.value) }));
el.maxTokens.addEventListener('change', () => api.setConfig({ maxTokens: parseInt(el.maxTokens.value, 10) || 4096 }));
el.autoApprove.addEventListener('change', () => api.setConfig({ autoApproveCommands: el.autoApprove.checked }));

/* -------------------------------- Settings ------------------------------- */

function badge(p) {
  if (p.noKey) return '<span class="prov-badge badge-local">LOCAL · FREE</span>';
  if (/free/i.test(p.freeTier)) return '<span class="prov-badge badge-free">FREE TIER</span>';
  return '<span class="prov-badge badge-paid">PAID</span>';
}

function renderProviderList() {
  el.providerList.innerHTML = '';
  for (const p of state.providers) {
    const card = document.createElement('div');
    card.className = 'prov';
    const isSet = !!state.keyStatus[p.id];
    card.innerHTML =
      '<div class="prov-top">' +
      '<span class="prov-name">' + MD.escapeHtml(p.name) + '</span>' +
      badge(p) +
      (isSet ? '<span class="prov-badge badge-set">KEY SET ✓</span>' : '') +
      '<span class="prov-status"></span>' +
      '</div>' +
      '<div class="prov-free">' + MD.escapeHtml(p.freeTier) + '</div>' +
      (p.noKey
        ? '<div class="hint">No API key needed — just install and run it locally.</div>'
        : '<div class="prov-keyrow">' +
          '<input type="password" placeholder="Paste API key…" data-key-input="' + p.id + '" />' +
          '<button class="btn" data-save="' + p.id + '">Save</button>' +
          (isSet ? '<button class="btn btn-ghost" data-clear="' + p.id + '">Clear</button>' : '') +
          '</div>') +
      '<div class="prov-links">' +
      '<a data-link="' + p.keyUrl + '">↗ Get a key</a>' +
      '<a data-test="' + p.id + '">Test connection</a>' +
      '</div>';
    el.providerList.appendChild(card);
  }
}

el.providerList.addEventListener('click', async (e) => {
  const t = e.target;
  if (t.dataset.save) {
    const id = t.dataset.save;
    const input = el.providerList.querySelector(`[data-key-input="${id}"]`);
    const val = input.value.trim();
    if (!val) return;
    state.keyStatus = await api.setKey(id, val);
    input.value = '';
    renderProviderList();
    populateProviders();
    el.providerSelect.value = state.provider;
    updateKeyWarn();
  } else if (t.dataset.clear) {
    state.keyStatus = await api.deleteKey(t.dataset.clear);
    renderProviderList();
    populateProviders();
    el.providerSelect.value = state.provider;
    updateKeyWarn();
  } else if (t.dataset.link) {
    api.openExternal(t.dataset.link);
  } else if (t.dataset.test) {
    const id = t.dataset.test;
    const card = t.closest('.prov');
    const status = card.querySelector('.prov-status');
    const model = (state.byId[id].models[0] || {}).id;
    status.textContent = 'Testing…';
    status.className = 'prov-status';
    const res = await api.testConnection(id, model);
    if (res.ok) {
      status.textContent = 'OK: ' + res.sample;
      status.className = 'prov-status status-ok';
    } else {
      status.textContent = 'Failed: ' + res.error;
      status.className = 'prov-status status-err';
    }
  }
});

function openSettings() {
  renderProviderList();
  el.settingsOverlay.hidden = false;
}
function closeSettings() {
  el.settingsOverlay.hidden = true;
}
el.settingsBtn.addEventListener('click', openSettings);
el.closeSettings.addEventListener('click', closeSettings);
el.settingsOverlay.addEventListener('click', (e) => {
  if (e.target === el.settingsOverlay) closeSettings();
});

/* ------------------------------- Approvals ------------------------------- */

let approvalResolver = null;
api.onApprovalRequest((command) => {
  return new Promise((resolve) => {
    approvalResolver = resolve;
    el.approvalCmd.textContent = command;
    el.approvalOverlay.hidden = false;
  });
});
el.allowBtn.addEventListener('click', () => {
  el.approvalOverlay.hidden = true;
  if (approvalResolver) approvalResolver(true);
  approvalResolver = null;
});
el.denyBtn.addEventListener('click', () => {
  el.approvalOverlay.hidden = true;
  if (approvalResolver) approvalResolver(false);
  approvalResolver = null;
});

/* --------------------------- Global click handlers ----------------------- */

document.addEventListener('click', (e) => {
  const copyBtn = e.target.closest('.cb-copy');
  if (copyBtn) {
    const code = decodeURIComponent(copyBtn.dataset.code || '');
    navigator.clipboard.writeText(code).then(() => {
      copyBtn.textContent = 'Copied!';
      setTimeout(() => (copyBtn.textContent = 'Copy'), 1200);
    });
    return;
  }
  const link = e.target.closest('a[data-external]');
  if (link) {
    e.preventDefault();
    api.openExternal(link.getAttribute('data-external'));
  }
});

/* ------------------------------ Welcome cards ---------------------------- */

function renderWelcomeCards() {
  el.welcomeCards.innerHTML = '';
  const featured = ['gemini', 'groq', 'cerebras', 'openrouter', 'nvidia', 'ollama'];
  for (const id of featured) {
    const p = state.byId[id];
    if (!p) continue;
    const card = document.createElement('div');
    const isFree = p.noKey || /free/i.test(p.freeTier);
    card.className = 'welcome-card' + (isFree ? '' : ' paid');
    card.innerHTML =
      '<div class="wc-name">' + MD.escapeHtml(p.name) + '</div>' +
      '<div class="wc-free">' + MD.escapeHtml(p.freeTier) + '</div>';
    el.welcomeCards.appendChild(card);
  }
}

/* --------------------------------- Init ---------------------------------- */

async function init() {
  const [providers, config, keyStatus, encAvailable] = await Promise.all([
    api.getProviders(),
    api.getConfig(),
    api.getKeyStatus(),
    api.encryptionAvailable()
  ]);

  state.providers = providers;
  state.byId = Object.fromEntries(providers.map((p) => [p.id, p]));
  state.config = config;
  state.keyStatus = keyStatus || {};
  state.provider = state.byId[config.provider] ? config.provider : providers[0].id;
  state.model = config.model || '';
  state.workspace = config.workspace || '';

  // Restore UI state.
  el.tempRange.value = config.temperature ?? 0.7;
  el.tempVal.textContent = el.tempRange.value;
  el.maxTokens.value = config.maxTokens ?? 4096;
  el.autoApprove.checked = !!config.autoApproveCommands;
  if (state.workspace) el.workspacePath.textContent = state.workspace;

  populateProviders();
  onProviderChange(state.provider);
  el.providerSelect.value = state.provider;
  el.modelSelect.value = state.model;
  setMode(config.mode === 'agent' ? 'agent' : 'chat');
  renderWelcomeCards();
  updateKeyWarn();

  if (!encAvailable) {
    el.encNote.innerHTML =
      '<div class="warn">Your OS secure storage is unavailable, so keys are only lightly ' +
      'obfuscated on disk. They still never leave this machine, but treat this device as trusted.</div>';
  }
}

init().catch((err) => {
  addError('Failed to start: ' + err.message);
});
