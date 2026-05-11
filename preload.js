const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vk', {
  login: (email, password) => ipcRenderer.invoke('login', email, password),
  register: (email, password) => ipcRenderer.invoke('register', email, password),
  logout: () => ipcRenderer.invoke('logout'),
  getState: () => ipcRenderer.invoke('get-state'),
  getUsage: () => ipcRenderer.invoke('get-usage'),
setRemember: (on) => ipcRenderer.invoke('set-remember', on),
  setAutostart: (on) => ipcRenderer.invoke('set-autostart', on),
  getAutostart: () => ipcRenderer.invoke('get-autostart'),
  getHotkeys: () => ipcRenderer.invoke('get-hotkeys'),
  setHotkeys: (ptt, edit) => ipcRenderer.invoke('set-hotkeys', ptt, edit),
  minimize: () => ipcRenderer.invoke('minimize-window'),
  close: () => ipcRenderer.invoke('close-window'),

  getMe: () => ipcRenderer.invoke('get-me'),
  saveConfig: (cfg) => ipcRenderer.invoke('save-config', cfg),
  getConfig: () => ipcRenderer.invoke('get-config'),
  getTrends: () => ipcRenderer.invoke('get-trends'),
  getDistribution: () => ipcRenderer.invoke('get-distribution'),
  getPlans: () => ipcRenderer.invoke('get-plans'),
  getSubscriptionStatus: () => ipcRenderer.invoke('get-subscription-status'),
  createSubscription: (planId) => ipcRenderer.invoke('create-subscription', planId),
  getTutorial: () => ipcRenderer.invoke('get-tutorial'),
  submitFeedback: (cat, content) => ipcRenderer.invoke('submit-feedback', cat, content),
  getFeedbacks: () => ipcRenderer.invoke('get-feedbacks'),

  onCatState: (cb) => ipcRenderer.on('cat-state', (e, s) => cb(s)),
  onLog: (cb) => ipcRenderer.on('log', (e, m) => cb(m)),
  onAgentStatus: (cb) => ipcRenderer.on('agent-status', (e, s) => cb(s)),

  getHistory: (limit) => ipcRenderer.invoke('get-history', limit),
  getMemos: () => ipcRenderer.invoke('get-memos'),
  deleteMemo: (key) => ipcRenderer.invoke('delete-memo', key),
  relaunchAsAdmin: () => ipcRenderer.invoke('relaunch-as-admin'),
  onNeedElevation: (cb) => ipcRenderer.once('need-elevation', cb),
  onElevationFailed: (cb) => ipcRenderer.on('elevation-failed', cb),
});
