'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Set();
ipcRenderer.on('session:event', (_event, payload) => {
  for (const fn of listeners) { try { fn(payload); } catch (e) { console.error(e); } }
});

const api = {
  isElectron: true,
  platform: process.platform,
  // 基础
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openPath: (p) => ipcRenderer.invoke('app:openPath', p),
  // 设置
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  testLLM: (llm) => ipcRenderer.invoke('settings:testLLM', llm),
  // 会议
  listMeetings: () => ipcRenderer.invoke('meetings:list'),
  getMeeting: (id) => ipcRenderer.invoke('meetings:get', id),
  deleteMeeting: (id) => ipcRenderer.invoke('meetings:delete', id),
  patchMeeting: (id, patch) => ipcRenderer.invoke('meetings:patch', id, patch),
  renameMeetingSpeaker: (id, speakerId, name) => ipcRenderer.invoke('meetings:renameSpeaker', id, speakerId, name),
  regenerateSummary: (id) => ipcRenderer.invoke('meetings:regenerateSummary', id),
  exportMeeting: (id, format, saveAs) => ipcRenderer.invoke('meetings:export', id, format, saveAs),
  showInFolder: (p) => ipcRenderer.invoke('meetings:showInFolder', p),
  // 声纹库
  listVoices: () => ipcRenderer.invoke('voices:list'),
  registerVoice: (meetingId, speakerId, name) => ipcRenderer.invoke('voices:register', meetingId, speakerId, name),
  removeVoice: (id) => ipcRenderer.invoke('voices:remove', id),
  renameVoice: (id, name) => ipcRenderer.invoke('voices:rename', id, name),
  // 录音会话
  startSession: (opts) => ipcRenderer.invoke('session:start', opts),
  stopSession: () => ipcRenderer.invoke('session:stop'),
  cancelSession: () => ipcRenderer.invoke('session:cancel'),
  renameSpeaker: (id, name) => ipcRenderer.invoke('session:rename', id, name),
  mergeSpeakers: (sourceId, targetId) => ipcRenderer.invoke('session:merge', sourceId, targetId),
  sendAudio: (float32) => {
    // 复制一份以避免 detach 渲染层 buffer；以 ArrayBuffer 传递
    const copy = new Float32Array(float32.length);
    copy.set(float32);
    ipcRenderer.send('session:audio', copy.buffer);
  },
  importAudio: () => ipcRenderer.invoke('audio:import'),
  runDemo: () => ipcRenderer.invoke('demo:run'),
  resetDemo: () => ipcRenderer.invoke('demo:reset'),
  // 事件订阅
  onEvent: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  // 录音权限状态 / 打开 Windows 麦克风隐私设置
  getMediaStatus: () => ipcRenderer.invoke('media:status'),
  openMicSettings: () => ipcRenderer.invoke('app:openMicSettings'),
  // 注意：系统声音采集不再经过 preload。contextBridge 不能传递 MediaStream，
  // 由渲染层主世界直接调用 navigator.mediaDevices.getDisplayMedia({ video: false, audio: true })。
};

contextBridge.exposeInMainWorld('yanlu', api);
