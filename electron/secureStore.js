'use strict';

const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');

/**
 * Encrypted storage for API keys.
 *
 * Keys are encrypted with Electron's safeStorage, which is backed by the OS
 * secret service (Keychain on macOS, DPAPI on Windows, libsecret on Linux).
 * The encrypted blobs are written to keys.enc in the app's userData dir as
 * base64. Raw keys are never written to disk in plaintext and are never sent
 * back to the renderer — the UI only ever sees whether a key is set.
 *
 * If OS-level encryption is unavailable (rare, e.g. some headless Linux setups),
 * we fall back to base64 obfuscation and flag `encrypted: false` so the UI can
 * warn the user. This keeps the app functional everywhere.
 */

let filePath = null;
let cache = null; // { providerId: base64String }

function ensureLoaded() {
  if (cache) return cache;
  filePath = path.join(app.getPath('userData'), 'keys.enc');
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    cache = JSON.parse(raw);
  } catch {
    cache = {};
  }
  return cache;
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(cache, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist keys:', err);
  }
}

function encryptionAvailable() {
  try {
    return safeStorage.isEncryptionAvailable();
  } catch {
    return false;
  }
}

function encrypt(plain) {
  if (encryptionAvailable()) {
    return safeStorage.encryptString(plain).toString('base64');
  }
  // Fallback: base64 (obfuscation only). Marked insecure to the UI.
  return 'b64:' + Buffer.from(plain, 'utf8').toString('base64');
}

function decrypt(stored) {
  if (typeof stored !== 'string') return '';
  if (stored.startsWith('b64:')) {
    return Buffer.from(stored.slice(4), 'base64').toString('utf8');
  }
  try {
    return safeStorage.decryptString(Buffer.from(stored, 'base64'));
  } catch (err) {
    console.error('Failed to decrypt key:', err);
    return '';
  }
}

/** Set (or clear) a provider key. Empty/undefined value removes it. */
function setKey(providerId, plainKey) {
  ensureLoaded();
  if (!plainKey) {
    delete cache[providerId];
  } else {
    cache[providerId] = encrypt(String(plainKey).trim());
  }
  persist();
}

/** Returns the decrypted key for internal use (never exposed to renderer). */
function getKey(providerId) {
  ensureLoaded();
  const stored = cache[providerId];
  if (!stored) return '';
  return decrypt(stored);
}

function hasKey(providerId) {
  ensureLoaded();
  return !!cache[providerId];
}

/** Map of providerId -> boolean, for the settings UI. */
function keyStatus() {
  ensureLoaded();
  const out = {};
  for (const id of Object.keys(cache)) out[id] = true;
  return out;
}

module.exports = {
  setKey,
  getKey,
  hasKey,
  keyStatus,
  encryptionAvailable
};
