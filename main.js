const { app, BrowserWindow, globalShortcut, ipcMain, Tray, nativeImage, Menu, dialog, safeStorage } = require('electron');
const path = require('path');
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const { uIOhook } = require('uiohook-napi');

function isAdmin() {
  try { execSync('net session', { stdio: 'pipe' }); return true; }
  catch { return false; }
}

// ═══════════════════════════════════════════════════════════
// 配置（API Key 从 secrets.js 读取，勿硬编码）
// ═══════════════════════════════════════════════════════════
const CLOUD_BASE = 'http://150.158.146.192';

const DEFAULT_PTT_KEY  = 'alt_l';
const DEFAULT_EDIT_KEY = 'alt_r';

// secrets.js 位于 app.asar 内（electron-builder files 已显式包含）
let _secrets = { xunfei: {}, zhipuai: {} };
try {
  _secrets = require('./secrets.js');
} catch (e) {
  // 开发环境缺少 secrets.js 时给出提示，不崩溃
  console.warn('[secrets] secrets.js not found — API keys will be empty');
}

function buildYaml(pttKey, editKey) {
  const x = _secrets.xunfei;
  const z = _secrets.zhipuai;
  return `stt:
  provider: xunfei
  app_id: "${x.app_id || ''}"
  api_key: "${x.api_key || ''}"
  api_secret: "${x.api_secret || ''}"
  language: ${x.language || 'zh_cn'}
llm:
  provider: zhipuai
  api_key: "${z.api_key || ''}"
  model: ${z.model || 'glm-4-flash'}
audio:
  mode: ptt
  ptt_key: ${pttKey || DEFAULT_PTT_KEY}
  edit_key: ${editKey || DEFAULT_EDIT_KEY}
  device: auto
typing:
  method: unicode
`;
}

// agentKey -> uIOhook keycode 集合（用于 UI 猫咪状态识别）
// 数字来自 uiohook-napi 的 keycode（基于 PS/2 scancode）
const AGENT_KEY_TO_UIOHOOK = {
  alt_l:     [56],
  alt_r:     [3640],
  alt:       [56, 3640],
  ctrl_l:    [29],
  ctrl_r:    [3613],
  ctrl:      [29, 3613],
  shift_l:   [42],
  shift_r:   [54],
  caps_lock: [58],
  f1:[59], f2:[60], f3:[61], f4:[62], f5:[63], f6:[64],
  f7:[65], f8:[66], f9:[67], f10:[68], f11:[87], f12:[88],
};
function keycodesFor(agentKey) {
  return AGENT_KEY_TO_UIOHOOK[agentKey] || [];
}

// ═══════════════════════════════════════════════════════════
// 路径
// ═══════════════════════════════════════════════════════════
const USER_DATA = path.join(os.homedir(), '.voxtype');
const CONFIG_DIR = path.join(os.homedir(), 'voxtype-config');
const CONFIG_YAML = path.join(CONFIG_DIR, 'config.yaml');
const STATE_JSON = path.join(USER_DATA, 'state.json');
// Agent 可执行文件所在目录（PyInstaller 从这里读 config.yaml）
// asar 打包时需指向 unpacked 目录，开发模式下 replace 无效但路径相同
const AGENT_DIR = path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'agent');
const AGENT_CONFIG_YAML = path.join(AGENT_DIR, 'config.yaml');

// ═══════════════════════════════════════════════════════════
// 状态
// ═══════════════════════════════════════════════════════════
let mainWin = null;
let agentProc = null;
let agentRunning = false;   // Windows 下 agentProc 永远是 null，用此变量追踪真实状态
let tray = null;
let state = loadState();
let isQuitting = false;

function loadState() {
  try {
    if (fs.existsSync(STATE_JSON)) {
      const s = JSON.parse(fs.readFileSync(STATE_JSON, 'utf-8'));
      // 密码解密在 app.whenReady() 后调用 decryptStatePassword()
      return s;
    }
  } catch(e) {}
  return { email: '', token: '', password: '', remember: false, pttKey: DEFAULT_PTT_KEY, editKey: DEFAULT_EDIT_KEY };
}

function decryptStatePassword() {
  if (!state.password_enc) return;
  try {
    if (safeStorage.isEncryptionAvailable()) {
      state.password = safeStorage.decryptString(Buffer.from(state.password_enc, 'base64'));
    }
  } catch(e) {}
}

function saveState() {
  try {
    fs.mkdirSync(USER_DATA, { recursive: true });
    const toSave = { ...state };
    if (state.remember && state.password && safeStorage.isEncryptionAvailable()) {
      toSave.password_enc = safeStorage.encryptString(state.password).toString('base64');
      toSave.password = '';  // 不以明文落盘
    }
    fs.writeFileSync(STATE_JSON, JSON.stringify(toSave));
  } catch(e) {}
}

// ═══════════════════════════════════════════════════════════
// config.yaml
// ═══════════════════════════════════════════════════════════
function ensureYaml() {
  try {
    let y = buildYaml(state.pttKey, state.editKey);
    if (state.email && state.password) {
      y += `\ncloud:\n  email: "${state.email}"\n  password: "${state.password}"\n  base_url: "${CLOUD_BASE}"\n`;
    }
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_YAML, y);
    fs.mkdirSync(AGENT_DIR, { recursive: true });
    fs.writeFileSync(AGENT_CONFIG_YAML, y);
    return true;
  } catch(e) { return false; }
}

// ═══════════════════════════════════════════════════════════
// Agent
// ═══════════════════════════════════════════════════════════
function getAgentPath() {
  // asar 打包时 __dirname 指向 app.asar 内部，可执行文件需在 unpacked 目录
  const appDir = __dirname.replace('app.asar', 'app.asar.unpacked');
  const packaged = path.join(appDir, 'agent', 'voice-keyboard-agent.exe');
  if (fs.existsSync(packaged)) return { exe: packaged, args: ['--no-serial'] };
  // 开发模式回退 — Windows Python venv
  const devPython = 'C:\\Users\\10990\\voice-keyboard\\.venv\\Scripts\\python.exe';
  if (fs.existsSync(devPython)) return { exe: devPython, args: ['-m', 'agent.main', '--no-serial'] };
  return { exe: packaged, args: ['--no-serial'] };
}

function rebuildTrayMenu() {
  if (!tray) return;
  const running = agentRunning || !!agentProc;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开 VoxType', click: () => { if(mainWin) mainWin.show(); else createWindow(); } },
    { type: 'separator' },
    { label: '退出', click: () => { isQuitting=true; stopAgent(); globalShortcut.unregisterAll(); mainWin.close(); app.quit(); } },
  ]));
}

function startAgent() {
  if (agentProc || agentRunning) return;
  if (!ensureYaml()) { send('log', '❌ 配置写入失败'); return; }

  const info = getAgentPath();
  const exe = typeof info === 'string' ? info : info.exe;
  const args = typeof info === 'string' ? ['--no-serial'] : info.args;

  if (!fs.existsSync(exe)) {
    send('log', `❌ Agent 未找到: ${exe}`);
    return;
  }

  try {
    const logPath = path.join(USER_DATA, 'agent.log');
    fs.mkdirSync(USER_DATA, { recursive: true });
    const logStream = fs.createWriteStream(logPath, { flags: 'a' });
    logStream.write(`\n[${new Date().toISOString()}] === Agent Start: ${exe} ${args.join(' ')} ===\n`);

    const agentEnv = {
      ...process.env,
      PYTHONUNBUFFERED: '1',
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
    };

    if (false) {
      // 占位，保持 else 结构不变
    } else {
      const spawnArgs = process.platform === 'win32' ? [...args, '--no-elevate'] : args;
      agentProc = spawn(exe, spawnArgs, {
        cwd: AGENT_DIR,
        stdio: ['pipe','pipe','pipe'],
        env: agentEnv,
      });
      agentRunning = true;
      send('agent-status','running');
      rebuildTrayMenu();

      agentProc.stdout.on('data', d => {
        const m = d.toString().trim();
        if (m) { logStream.write(`[OUT] ${m}\n`); send('log', m); }
        if (m.includes('[stt]')) send('cat-state', 'done');
        if (m.includes('[edit]') && m.includes('指令:')) send('cat-state', 'listening');
      });
      agentProc.stderr.on('data', d => {
        const m = d.toString().trim();
        if (m) { logStream.write(`[ERR] ${m}\n`); send('log', `⚠️ ${m}`); }
      });
      agentProc.on('error', err => {
        logStream.write(`[SPAWN ERROR] ${err.message}\n`);
        send('log', `❌ Agent 启动失败: ${err.message}`);
        agentProc = null; agentRunning = false; send('agent-status','stopped'); rebuildTrayMenu();
      });
      agentProc.on('close', (code) => {
        logStream.write(`[EXIT] code=${code}\n`);
        agentProc = null; agentRunning = false; send('agent-status','stopped'); rebuildTrayMenu();
        if (code !== 0) send('log', `⚠️ Agent 退出码: ${code}`);
        // 非主动退出时自动重启
        if (!isQuitting && state.token) setTimeout(startAgent, 2000);
      });
    }
  } catch (err) {
    send('log', `❌ Agent 启动异常: ${err.message}`);
  }
}

function stopAgent() {
  if (!agentProc) return;
  try { agentProc.kill(); } catch(e){}
  agentProc = null;
  agentRunning = false;
  send('agent-status','stopped');
  rebuildTrayMenu();
}

function send(ch, data) { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(ch, data); }

// ═══════════════════════════════════════════════════════════
// 全局快捷键 — 底层键盘钩子 (uIOhook)
// ═══════════════════════════════════════════════════════════
//
// 职责：仅驱动 UI 状态（猫咪表情/状态文字）。
// 真正的录音由 Python agent 用 pynput 钩子处理，与此独立。
// 热键变更通过 refreshHotkeyKeycodes() 实时同步，无需重启进程。
//
let pttHeld = false;
let editHeld = false;
let pttKeycodes  = new Set();
let editKeycodes = new Set();

function refreshHotkeyKeycodes() {
  pttKeycodes  = new Set(keycodesFor(state.pttKey  || DEFAULT_PTT_KEY));
  editKeycodes = new Set(keycodesFor(state.editKey || DEFAULT_EDIT_KEY));
}

function initKeyboardHooks() {
  refreshHotkeyKeycodes();

  uIOhook.on('keydown', (e) => {
    if (pttKeycodes.has(e.keycode) && !pttHeld) {
      pttHeld = true;
      send('cat-state', 'recording');
      return;
    }
    if (editKeycodes.has(e.keycode) && !editHeld && !pttHeld) {
      editHeld = true;
      send('cat-state', 'listening');
    }
  });

  uIOhook.on('keyup', (e) => {
    if (pttKeycodes.has(e.keycode) && pttHeld) {
      pttHeld = false;
      send('cat-state', 'processing');
      setTimeout(() => send('cat-state', 'idle'), 1500);
      return;
    }
    if (editKeycodes.has(e.keycode) && editHeld) {
      editHeld = false;
      send('cat-state', 'processing');
      setTimeout(() => send('cat-state', 'idle'), 1500);
    }
  });

  uIOhook.start();
}

// ═══════════════════════════════════════════════════════════
// 窗口
// ═══════════════════════════════════════════════════════════
function createWindow() {
  mainWin = new BrowserWindow({
    width: 960, height: 680,
    minWidth: 800, minHeight: 560,
    resizable: true,
    frame: false,
    backgroundColor: '#FFFDF5',
    show: true,
    alwaysOnTop: false,
    focusable: true,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin.once('ready-to-show', () => {
    mainWin.show();
    mainWin.focus();
    mainWin.moveTop();
  });
  mainWin.on('close', e => { if(!isQuitting){ e.preventDefault(); mainWin.hide(); } });
}

// ═══════════════════════════════════════════════════════════
// 托盘
// ═══════════════════════════════════════════════════════════
function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png'));
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('VoxType — 按住说话');
  tray.on('double-click', () => { if(mainWin) mainWin.show(); else createWindow(); });
  rebuildTrayMenu();
}

// ═══════════════════════════════════════════════════════════
// IPC
// ═══════════════════════════════════════════════════════════

// 通用 HTTP POST 辅助
function apiPost(path, body, token) {
  return new Promise(resolve => {
    const http = require('http');
    const b = JSON.stringify(body);
    const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const req = http.request({
      hostname: '150.158.146.192', port: 80, path,
      method: 'POST', headers,
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); }
        catch(e) { resolve({ detail: '服务器响应异常' }); }
      });
    });
    req.on('error', () => resolve({ detail: '网络连接失败' }));
    req.write(b);
    req.end();
  });
}

ipcMain.handle('login', async (e, email, password) => {
  try {
    const j = await apiPost('/api/v1/auth/login', { email, password });
    if (j.token) {
      state = { email, token: j.token, password, remember: state.remember };
      if (state.remember) saveState(); else { state.password = ''; saveState(); }
      ensureYaml();
      setTimeout(startAgent, 500);
      return { ok: true, user: { email, tier: j.subscription_tier } };
    }
    return { ok: false, error: j.detail || '登录失败' };
  } catch(e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('register', async (e, email, password) => {
  try {
    const j = await apiPost('/api/v1/auth/register', { email, password });
    if (j.token) {
      state = { email, token: j.token, password, remember: state.remember };
      if (state.remember) saveState(); else { state.password = ''; saveState(); }
      ensureYaml();
      setTimeout(startAgent, 500);
      return { ok: true, user: { email, tier: j.subscription_tier } };
    }
    return { ok: false, error: j.detail || '注册失败' };
  } catch(e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('logout', () => {
  state = { email: '', token: '', password: '', remember: false };
  saveState();
  stopAgent();
  return { ok: true };
});

ipcMain.handle('get-state', () => ({
  loggedIn: !!state.token,
  email: state.email,
  agentRunning: agentRunning || !!agentProc,
  remember: state.remember,
}));

ipcMain.handle('set-remember', (e, enabled) => {
  state.remember = enabled;
  if (!enabled) { state.password = ''; }
  saveState();
  return { ok: true };
});

ipcMain.handle('get-hotkeys', () => ({
  pttKey:  state.pttKey  || DEFAULT_PTT_KEY,
  editKey: state.editKey || DEFAULT_EDIT_KEY,
}));

ipcMain.handle('set-hotkeys', async (e, pttKey, editKey) => {
  state.pttKey  = pttKey;
  state.editKey = editKey;
  saveState();
  ensureYaml();
  refreshHotkeyKeycodes();
  // 重启 agent 使新热键生效，等待启动完成再返回
  stopAgent();
  await new Promise(r => setTimeout(r, 600));
  startAgent();
  return { ok: true, pttKey, editKey };
});

ipcMain.handle('set-autostart', (e, enabled) => {
  try {
    app.setLoginItemSettings({ openAtLogin: enabled });
    return { ok: true, enabled };
  } catch(err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('get-autostart', () => {
  try {
    return { ok: true, enabled: app.getLoginItemSettings().openAtLogin };
  } catch(e) {
    return { ok: false };
  }
});

ipcMain.handle('get-usage', async () => {
  if (!state.token) return { ok: false };
  try {
    const http = require('http');
    return new Promise(resolve => {
      const req = http.get('http://150.158.146.192/api/v1/usage/summary', {
        headers: { 'Authorization': `Bearer ${state.token}` },
      }, res => {
        let d = ''; res.on('data', c => d += c);
        res.on('end', () => { try { resolve({ ok: true, data: JSON.parse(d) }); } catch(e) { resolve({ ok: false }); } });
      });
      req.on('error', () => resolve({ ok: false }));
    });
  } catch(e) { return { ok: false }; }
});


// ═══════════════════════════════════════════════════════════
// Dashboard API — 用户信息
// ═══════════════════════════════════════════════════════════

ipcMain.handle('get-me', async () => {
  if (!state.token) return { ok: false };
  try {
    const j = await apiPost('/api/v1/auth/me', {}, state.token);
    return { ok: true, user: j };
  } catch(e) { return { ok: false }; }
});

ipcMain.handle('save-config', async (e, cfg) => {
  if (!state.token) return { ok: false };
  try {
    await apiPost('/api/v1/auth/config', cfg, state.token);
    return { ok: true };
  } catch(e) { return { ok: false }; }
});

ipcMain.handle('get-config', async () => {
  if (!state.token) return { ok: false };
  try {
    const j = await apiPost('/api/v1/auth/config', {}, state.token);
    return { ok: true, config: j };
  } catch(e) { return { ok: false }; }
});

// ═══════════════════════════════════════════════════════════
// Dashboard API — 使用统计
// ═══════════════════════════════════════════════════════════

ipcMain.handle('get-trends', async () => {
  if (!state.token) return { ok: false };
  try {
    const http = require('http');
    return new Promise(resolve => {
      const req = http.get('http://150.158.146.192/api/v1/usage/trends', {
        headers: { 'Authorization': `Bearer ${state.token}` },
      }, res => {
        let d = ''; res.on('data', c => d += c);
        res.on('end', () => { try { resolve({ ok: true, data: JSON.parse(d) }); } catch(e) { resolve({ ok: false }); } });
      });
      req.on('error', () => resolve({ ok: false }));
    });
  } catch(e) { return { ok: false }; }
});

ipcMain.handle('get-distribution', async () => {
  if (!state.token) return { ok: false };
  try {
    const http = require('http');
    return new Promise(resolve => {
      const req = http.get('http://150.158.146.192/api/v1/usage/distribution', {
        headers: { 'Authorization': `Bearer ${state.token}` },
      }, res => {
        let d = ''; res.on('data', c => d += c);
        res.on('end', () => { try { resolve({ ok: true, data: JSON.parse(d) }); } catch(e) { resolve({ ok: false }); } });
      });
      req.on('error', () => resolve({ ok: false }));
    });
  } catch(e) { return { ok: false }; }
});

// ═══════════════════════════════════════════════════════════
// Dashboard API — 订阅
// ═══════════════════════════════════════════════════════════

ipcMain.handle('get-plans', async () => {
  try {
    const http = require('http');
    return new Promise(resolve => {
      const req = http.get('http://150.158.146.192/api/v1/subscription/plans', {}, res => {
        let d = ''; res.on('data', c => d += c);
        res.on('end', () => { try { resolve({ ok: true, plans: JSON.parse(d) }); } catch(e) { resolve({ ok: false }); } });
      });
      req.on('error', () => resolve({ ok: false }));
    });
  } catch(e) { return { ok: false }; }
});

ipcMain.handle('get-subscription-status', async () => {
  if (!state.token) return { ok: false };
  try {
    const j = await apiPost('/api/v1/subscription/status', {}, state.token);
    return { ok: true, subscription: j };
  } catch(e) { return { ok: false }; }
});

ipcMain.handle('create-subscription', async (e, plan_id) => {
  if (!state.token) return { ok: false };
  try {
    const j = await apiPost('/api/v1/subscription/create', { plan_id }, state.token);
    return { ok: true, subscription: j };
  } catch(e) { return { ok: false }; }
});

// ═══════════════════════════════════════════════════════════
// Dashboard API — 教程 & 反馈
// ═══════════════════════════════════════════════════════════

ipcMain.handle('get-tutorial', async () => {
  try {
    const http = require('http');
    return new Promise(resolve => {
      const req = http.get('http://150.158.146.192/api/v1/tutorial/content?lang=zh-CN', {}, res => {
        let d = ''; res.on('data', c => d += c);
        res.on('end', () => { try { resolve({ ok: true, tutorial: JSON.parse(d) }); } catch(e) { resolve({ ok: false }); } });
      });
      req.on('error', () => resolve({ ok: false }));
    });
  } catch(e) { return { ok: false }; }
});

ipcMain.handle('submit-feedback', async (e, category, content) => {
  if (!state.token) return { ok: false };
  try {
    await apiPost('/api/v1/feedback/submit', { category, content }, state.token);
    return { ok: true };
  } catch(e) { return { ok: false }; }
});

ipcMain.handle('get-feedbacks', async () => {
  if (!state.token) return { ok: false };
  try {
    const j = await apiPost('/api/v1/feedback/list', {}, state.token);
    return { ok: true, feedbacks: j };
  } catch(e) { return { ok: false }; }
});

// 窗口控制
ipcMain.handle('minimize-window', () => {
  if (mainWin) mainWin.minimize();
});
ipcMain.handle('close-window', () => {
  if (mainWin) mainWin.close();
});

// ── 历史记录 ──────────────────────────────────────────────────
const HISTORY_PATH = path.join(os.homedir(), '.voice-keyboard', 'history.jsonl');
ipcMain.handle('get-history', (e, limit = 200) => {
  try {
    if (!fs.existsSync(HISTORY_PATH)) return { ok: true, data: [] };
    const lines = fs.readFileSync(HISTORY_PATH, 'utf-8').split('\n');
    const entries = lines
      .filter(l => l.trim())
      .slice(-limit)
      .map(l => { try { return JSON.parse(l); } catch { return null; } })
      .filter(Boolean)
      .reverse();
    return { ok: true, data: entries };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ── 备忘录 ────────────────────────────────────────────────────
const MEMOS_PATH = path.join(os.homedir(), '.voice-keyboard', 'memos.json');
ipcMain.handle('get-memos', () => {
  try {
    if (!fs.existsSync(MEMOS_PATH)) return { ok: true, data: {} };
    const data = JSON.parse(fs.readFileSync(MEMOS_PATH, 'utf-8'));
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
ipcMain.handle('delete-memo', (e, key) => {
  try {
    if (!fs.existsSync(MEMOS_PATH)) return { ok: false, error: '无备忘录文件' };
    const data = JSON.parse(fs.readFileSync(MEMOS_PATH, 'utf-8'));
    delete data[key];
    fs.writeFileSync(MEMOS_PATH, JSON.stringify(data, null, 2), 'utf-8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ═══════════════════════════════════════════════════════════
// 启动
// ═══════════════════════════════════════════════════════════
app.whenReady().then(() => {
  decryptStatePassword();
  createTray();
  createWindow();
  if (!isAdmin()) {
    // 无管理员权限：窗口打开后通知渲染层显示提权提示，不启动引擎
    mainWin.once('ready-to-show', () => {
      mainWin.show();
      setTimeout(() => mainWin.webContents.send('need-elevation'), 500);
    });
    return;
  }
  initKeyboardHooks();
  ensureYaml();
  if (state.token) { ensureYaml(); setTimeout(startAgent, 1500); }
});

ipcMain.handle('relaunch-as-admin', () => {
  const { exec } = require('child_process');
  const os = require('os');
  const tmpVbs = path.join(os.tmpdir(), 'voxtype_elevate.vbs');

  // 打包后直接启动 exe；开发模式传 app 目录作为参数
  const exePath = process.execPath.replace(/"/g, '""');
  const appArg  = app.isPackaged ? '' : app.getAppPath().replace(/"/g, '""');
  const vbs = [
    'Set oShell = CreateObject("Shell.Application")',
    `oShell.ShellExecute "${exePath}", "${appArg}", "", "runas", 1`,
  ].join('\r\n');

  fs.writeFileSync(tmpVbs, vbs, 'utf-8');

  exec(`cscript //NoLogo //B "${tmpVbs}"`, (err) => {
    try { fs.unlinkSync(tmpVbs); } catch {}
    if (err) {
      // 用户点了"否"或其他错误，不退出，按钮恢复
      mainWin && mainWin.webContents.send('elevation-failed');
    } else {
      setTimeout(() => app.quit(), 800);
    }
  });
});

app.on('will-quit', () => { stopAgent(); uIOhook.stop(); globalShortcut.unregisterAll(); });
app.on('window-all-closed', () => {});
app.on('activate', () => { if(mainWin) mainWin.show(); else createWindow(); });
