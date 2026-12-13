'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ask', { submit: v => ipcRenderer.send('ask:result', v) });
