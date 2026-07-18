'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

/**
 * Small JSON config store for non-sensitive settings (selected provider,
 * model, workspace path, UI preferences). Sensitive API keys never live
 * here — see secureStore.js.
 */

let filePath = null;
let cache = null;

const DEFAULTS = {
  provider: 'gemini',
  model: 'gemini-2.0-flash',
  workspace: '',
  temperature: 0.7,
  maxTokens: 4096,
  mode: 'chat', // 'chat' | 'agent'
  theme: 'dark',
  autoApproveCommands: false
};

function ensureLoaded() {
  if (cache) return cache;
  filePath = path.join(app.getPath('userData'), 'config.json');
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    cache = Object.assign({}, DEFAULTS, JSON.parse(raw));
  } catch {
    cache = Object.assign({}, DEFAULTS);
  }
  return cache;
}

function getAll() {
  return Object.assign({}, ensureLoaded());
}

function get(key) {
  return ensureLoaded()[key];
}

function set(patch) {
  const data = ensureLoaded();
  Object.assign(data, patch);
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist config:', err);
  }
  return getAll();
}

module.exports = { getAll, get, set, DEFAULTS };
