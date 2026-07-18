'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Secure bridge between the sandboxed renderer and the main process.
 * The renderer never touches the network, the filesystem, or raw API keys —
 * it only calls these typed channels.
 */

let seq = 0;
const nextId = () => `req_${Date.now()}_${++seq}`;

contextBridge.exposeInMainWorld('api', {
  // --- Providers & config ---
  getProviders: () => ipcRenderer.invoke('providers:list'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),
  getKeyStatus: () => ipcRenderer.invoke('keys:status'),
  setKey: (providerId, key) => ipcRenderer.invoke('keys:set', { providerId, key }),
  deleteKey: (providerId) => ipcRenderer.invoke('keys:delete', { providerId }),
  encryptionAvailable: () => ipcRenderer.invoke('keys:encryptionAvailable'),

  // --- Workspace ---
  pickFolder: () => ipcRenderer.invoke('dialog:pickFolder'),

  // --- Models ---
  refreshModels: (providerId) => ipcRenderer.invoke('models:refresh', { providerId }),
  testConnection: (providerId, model) => ipcRenderer.invoke('llm:test', { providerId, model }),

  // --- Streaming chat ---
  // onEvent receives { type, ... } messages; returns a stop() function.
  startChat: (payload, onEvent) => {
    const id = nextId();
    const channel = `chat:event:${id}`;
    const listener = (_e, msg) => onEvent(msg);
    ipcRenderer.on(channel, listener);
    ipcRenderer.invoke('chat:start', { id, ...payload }).then((res) => {
      if (res && res.error) onEvent({ type: 'error', message: res.error });
    });
    return {
      stop: () => ipcRenderer.invoke('chat:stop', { id }),
      dispose: () => ipcRenderer.removeListener(channel, listener)
    };
  },

  // --- Agent run ---
  startAgent: (payload, onEvent) => {
    const id = nextId();
    const channel = `agent:event:${id}`;
    const listener = (_e, msg) => onEvent(msg);
    ipcRenderer.on(channel, listener);
    ipcRenderer.invoke('agent:start', { id, ...payload }).then((res) => {
      if (res && res.error) onEvent({ type: 'error', message: res.error });
    });
    return {
      stop: () => ipcRenderer.invoke('agent:stop', { id }),
      dispose: () => ipcRenderer.removeListener(channel, listener)
    };
  },

  // The main process asks the renderer to approve a shell command.
  onApprovalRequest: (handler) => {
    ipcRenderer.on('agent:approve', async (_e, { id, command }) => {
      const approved = await handler(command);
      ipcRenderer.invoke('agent:approve:response', { id, approved });
    });
  },

  openExternal: (url) => ipcRenderer.invoke('shell:open', { url })
});
