'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');

const providers = require('./providers');
const config = require('./configStore');
const keys = require('./secureStore');
const llm = require('./llm');
const { runAgent } = require('./agent');

const isDev = process.argv.includes('--dev');

// Active request controllers so the renderer can cancel them.
const controllers = new Map();       // id -> AbortController
const pendingApprovals = new Map();  // approvalId -> resolve fn

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0d1117',
    title: 'Agentic Coder',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.removeMenu();
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/* ------------------------------- IPC: config ------------------------------ */

ipcMain.handle('providers:list', () => providers.listProviders());
ipcMain.handle('config:get', () => config.getAll());
ipcMain.handle('config:set', (_e, patch) => config.set(patch || {}));
ipcMain.handle('keys:status', () => keys.keyStatus());
ipcMain.handle('keys:encryptionAvailable', () => keys.encryptionAvailable());

ipcMain.handle('keys:set', (_e, { providerId, key }) => {
  keys.setKey(providerId, key);
  return keys.keyStatus();
});

ipcMain.handle('keys:delete', (_e, { providerId }) => {
  keys.setKey(providerId, '');
  return keys.keyStatus();
});

ipcMain.handle('dialog:pickFolder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose a project folder',
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths.length) return null;
  const workspace = res.filePaths[0];
  config.set({ workspace });
  return workspace;
});

ipcMain.handle('shell:open', (_e, { url }) => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
});

/* ------------------------------- IPC: models ------------------------------ */

ipcMain.handle('models:refresh', async (_e, { providerId }) => {
  try {
    const models = await llm.listModels({ provider: providerId, apiKey: keys.getKey(providerId) });
    return { models };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('llm:test', async (_e, { providerId, model }) => {
  const provider = providers.getProvider(providerId);
  if (!provider) return { ok: false, error: 'Unknown provider' };
  const apiKey = keys.getKey(providerId);
  if (!apiKey && !provider.noKey) return { ok: false, error: 'No API key set for this provider.' };
  try {
    const res = await llm.chatOnce({
      provider: providerId,
      model,
      apiKey,
      messages: [{ role: 'user', content: 'Reply with the single word: ok' }],
      temperature: 0,
      maxTokens: 16
    });
    return { ok: true, sample: (res.text || '').trim().slice(0, 60) || '(empty reply)' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

/* -------------------------------- IPC: chat ------------------------------- */

function keyOrThrow(providerId) {
  const provider = providers.getProvider(providerId);
  const apiKey = keys.getKey(providerId);
  if (!apiKey && !provider.noKey) {
    throw new Error(`No API key set for ${provider.name}. Open Settings and add one, or pick a provider that needs no key (e.g. Ollama).`);
  }
  return apiKey;
}

ipcMain.handle('chat:start', async (_e, payload) => {
  const { id, provider, model, messages, temperature, maxTokens } = payload;
  const channel = `chat:event:${id}`;
  const send = (msg) => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.send(channel, msg);

  const controller = new AbortController();
  controllers.set(id, controller);

  try {
    const apiKey = keyOrThrow(provider);
    await llm.streamChat({
      provider,
      model,
      apiKey,
      messages,
      temperature,
      maxTokens,
      signal: controller.signal,
      onDelta: (delta) => send({ type: 'delta', text: delta })
    });
    send({ type: 'done' });
  } catch (err) {
    if (controller.signal.aborted) send({ type: 'error', message: 'Stopped.' });
    else send({ type: 'error', message: err.message });
  } finally {
    controllers.delete(id);
  }
  return { ok: true };
});

ipcMain.handle('chat:stop', (_e, { id }) => {
  const c = controllers.get(id);
  if (c) c.abort();
  return { ok: true };
});

/* -------------------------------- IPC: agent ------------------------------ */

function requestApproval(command) {
  return new Promise((resolve) => {
    if (config.get('autoApproveCommands')) return resolve(true);
    const approvalId = `appr_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    pendingApprovals.set(approvalId, resolve);
    mainWindow.webContents.send('agent:approve', { id: approvalId, command });
    // Safety timeout: auto-decline after 5 minutes.
    setTimeout(() => {
      if (pendingApprovals.has(approvalId)) {
        pendingApprovals.delete(approvalId);
        resolve(false);
      }
    }, 5 * 60 * 1000);
  });
}

ipcMain.handle('agent:approve:response', (_e, { id, approved }) => {
  const resolve = pendingApprovals.get(id);
  if (resolve) {
    pendingApprovals.delete(id);
    resolve(!!approved);
  }
  return { ok: true };
});

ipcMain.handle('agent:start', async (_e, payload) => {
  const { id, provider, model, userMessage, history, workspace, temperature, maxTokens } = payload;
  const channel = `agent:event:${id}`;
  const send = (msg) => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.send(channel, msg);

  const controller = new AbortController();
  controllers.set(id, controller);

  try {
    const apiKey = keyOrThrow(provider);
    if (!workspace) throw new Error('Select a project folder before running the agent.');
    await runAgent({
      provider,
      model,
      apiKey,
      userMessage,
      history: history || [],
      workspace,
      temperature,
      maxTokens,
      signal: controller.signal,
      approve: requestApproval,
      emit: send
    });
  } catch (err) {
    send({ type: 'error', message: err.message });
  } finally {
    controllers.delete(id);
  }
  return { ok: true };
});

ipcMain.handle('agent:stop', (_e, { id }) => {
  const c = controllers.get(id);
  if (c) c.abort();
  return { ok: true };
});
