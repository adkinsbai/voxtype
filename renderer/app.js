// VoxType — App Controller

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
let isRegister = false;

// ── Toast ──────────────────────────────────────────────────
function toast(msg, type = 'info') {
  const t = $('#toast');
  t.textContent = msg; t.className = type; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

// ── Login ──────────────────────────────────────────────────
function toggleRegister() {
  isRegister = !isRegister;
  $('#login-title').textContent    = isRegister ? '创建账号'           : '欢迎回来';
  $('#login-sub').textContent      = isRegister ? '注册以开始使用语音键盘' : '登录以继续使用语音键盘';
  $('#login-btn-text').textContent = isRegister ? '注册'               : '登录';
  $('#register-toggle').textContent= isRegister ? '已有账号？直接登录' : '没有账号？立即注册';
  $('#login-error').textContent    = '';
}

async function doLogin() {
  const email = $('#login-email').value.trim();
  const pw    = $('#login-password').value;
  const err   = $('#login-error'), btn = $('#login-btn');
  const rem   = $('#remember-me').checked;
  if (!email || !pw) { err.textContent = '请输入邮箱和密码'; return; }
  err.textContent = '';
  btn.disabled = true;
  $('#login-btn-text').textContent = '连接中...';
  await window.vk.setRemember(rem);
  const r = isRegister ? await window.vk.register(email, pw) : await window.vk.login(email, pw);
  if (r.ok) {
    enterMain(email);
  } else {
    err.textContent = r.error || '操作失败';
    btn.disabled = false;
    $('#login-btn-text').textContent = isRegister ? '注册' : '登录';
  }
}

$('#login-password').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
$('#login-email').addEventListener('keydown',    e => { if (e.key === 'Enter') $('#login-password').focus(); });

async function enterMain(email) {
  $('#login-screen').style.display  = 'none';
  $('#main-screen').style.display   = 'flex';
  setConn(true);
  await initUser();
  navigate('home');
}

$('#logout-btn').addEventListener('click', async () => {
  await window.vk.logout();
  $('#login-screen').style.display = 'flex';
  $('#main-screen').style.display  = 'none';
  setConn(false);
  isRegister = false;
  $('#login-title').textContent     = '欢迎回来';
  $('#login-sub').textContent       = '登录以继续使用语音键盘';
  $('#login-btn-text').textContent  = '登录';
  $('#register-toggle').textContent = '没有账号？立即注册';
});

function setConn(on) {
  const d = $('#conn-dot'), t = $('#conn-text');
  if (on) { d.classList.add('online');    t.textContent = '已连接'; }
  else    { d.classList.remove('online'); t.textContent = '离线';   }
}

// ── User ───────────────────────────────────────────────────
async function initUser() {
  const r = await window.vk.getMe();
  if (r.ok && r.user) {
    const u = r.user;
    $('#nav-avatar').textContent = (u.email || 'U')[0].toUpperCase();
    $('#nav-name').textContent   = u.name || u.email || 'User';
    $('#nav-email').textContent  = u.email || '-';
  }
  loadHome();
}

// ── Router ─────────────────────────────────────────────────
const PAGE_TITLES = {
  home:'语音输入', stats:'使用统计', sub:'订阅套餐',
  settings:'设置', help:'帮助', feedback:'反馈',
};

$$('.nav-item').forEach(el => {
  el.addEventListener('click', () => navigate(el.dataset.page));
});

function navigate(page) {
  $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
  $$('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + page));
  $('#page-title').textContent = PAGE_TITLES[page] || page;
  if (page === 'stats')    loadStats();
  if (page === 'sub')      loadSub();
  if (page === 'history')  loadHistory();
  if (page === 'memos')    loadMemos();
  if (page === 'settings') loadSettings();
  if (page === 'help')     loadHelp();
  if (page === 'feedback') loadFeedback();
}

// ── Home ───────────────────────────────────────────────────
async function loadHome() {
  const [usageR, stateR] = await Promise.all([window.vk.getUsage(), window.vk.getState()]);

  if (usageR.ok && usageR.data) {
    const d = usageR.data;
    $('#stat-stt').textContent   = (d.total_stt_minutes || 0) + 'min';
    $('#stat-ai').textContent    = d.total_ai_calls || 0;
    $('#stat-chars').textContent = fmtNum(d.total_chars_processed || 0);
    $('#stat-saved').textContent = d.estimated_time_saved || '0min';
    const sttUsed = d.stt_used ?? 0;
    const aiUsed  = d.ai_used  ?? 0;
    const sttLim  = d.stt_limit;
    const aiLim   = d.ai_limit;
    $('#credit-stt-used').textContent  = sttUsed;
    $('#credit-stt-total').textContent = sttLim ?? '—';
    $('#credit-ai-used').textContent   = aiUsed;
    $('#credit-ai-total').textContent  = aiLim ?? '—';
    $('#credit-stt-bar').style.width = (sttLim ? Math.min(100, sttUsed / sttLim * 100) : 0) + '%';
    $('#credit-ai-bar').style.width  = (aiLim  ? Math.min(100, aiUsed  / aiLim  * 100) : 0) + '%';
  } else {
    // 网络/Token 异常时不展示假数据，保持占位
    ['#stat-stt','#stat-ai','#stat-chars','#stat-saved'].forEach(s => $(s).textContent = '—');
  }

  setEngineStatus(stateR.agentRunning);
}

function setEngineStatus(running) {
  const el = $('#engine-status');
  const txt = $('#engine-status-text');
  if (!el) return;
  el.className = 'engine-btn ' + (running ? 'engine-on' : 'engine-off');
  if (txt) txt.textContent = running ? '引擎运行中' : '引擎连接中…';
}

// ── Stats ──────────────────────────────────────────────────
let trendsChart = null, distChart = null;

async function loadStats() {
  const trends = await window.vk.getTrends();
  if (trends.ok && trends.data && trends.data.dates) {
    const d = trends.data;
    if (trendsChart) trendsChart.destroy();
    trendsChart = new Chart($('#trends-chart'), {
      type: 'line',
      data: {
        labels: d.dates,
        datasets: [
          { label:'STT (min)', data:d.stt_minutes||[], borderColor:'#2563eb', backgroundColor:'rgba(37,99,235,.06)', tension:.3, fill:true, pointRadius:2, borderWidth:1.5 },
          { label:'AI (次)',   data:d.ai_calls||[],   borderColor:'#7c3aed', backgroundColor:'rgba(124,58,237,.06)', tension:.3, fill:true, pointRadius:2, borderWidth:1.5 },
        ],
      },
      options: {
        responsive:true, maintainAspectRatio:false,
        plugins:{ legend:{ labels:{ color:'#64748b', font:{size:10}, boxWidth:10 } } },
        scales:{
          x:{ ticks:{ color:'#94a3b8', font:{size:9} }, grid:{ color:'rgba(0,0,0,.04)' } },
          y:{ ticks:{ color:'#94a3b8', font:{size:9} }, grid:{ color:'rgba(0,0,0,.04)' } },
        },
      },
    });
  }

  const dist = await window.vk.getDistribution();
  if (dist.ok && dist.data) {
    if (distChart) distChart.destroy();
    distChart = new Chart($('#dist-chart'), {
      type: 'doughnut',
      data: {
        labels: dist.data.labels || [],
        datasets: [{ data:dist.data.values||[], backgroundColor:['#2563eb','#7c3aed','#0d9488','#f59e0b','#ec4899'], borderWidth:0 }],
      },
      options: {
        responsive:true, maintainAspectRatio:false,
        plugins:{ legend:{ position:'bottom', labels:{ color:'#64748b', font:{size:10}, boxWidth:10, padding:8 } } },
      },
    });
  }

  const subR = await window.vk.getSubscriptionStatus();
  const ss   = $('#sub-summary'), sl = $('#sub-summary-loading');
  if (subR.ok && subR.subscription) {
    sl.style.display = 'none'; ss.style.display = 'block';
    const s = subR.subscription;
    ss.innerHTML = `
      <div style="font-size:15px;font-weight:700;color:var(--text);margin-bottom:8px">${s.tier||'FREE'}</div>
      <div style="font-size:12px;color:var(--text-2);margin-bottom:4px">STT: ${s.stt_used??0} / ${s.stt_limit??'—'} min</div>
      <div style="font-size:12px;color:var(--text-2)">AI: ${s.ai_used??0} / ${s.ai_limit??'—'} 次</div>`;
  }
}

// ── Subscription ───────────────────────────────────────────
async function loadSub() {
  const cur = await window.vk.getSubscriptionStatus();
  const cs  = $('#current-sub');
  if (cur.ok && cur.subscription) {
    const s = cur.subscription;
    cs.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <div style="font-size:16px;font-weight:700;color:var(--text)">${s.tier||'FREE'}</div>
          <div style="font-size:12px;color:var(--text-3);margin-top:2px">
            状态: ${s.status||'active'}${s.expires_at?' · 到期: '+s.expires_at:''}
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:12px;color:var(--text-2)">STT: ${s.stt_used??0} / ${s.stt_limit??'—'} min</div>
          <div style="font-size:12px;color:var(--text-2);margin-top:2px">AI: ${s.ai_used??0} / ${s.ai_limit??'—'} 次</div>
        </div>
      </div>`;
  } else {
    cs.innerHTML = '<div class="loading-state"><div class="spinner"></div>加载中</div>';
  }

  const plans = await window.vk.getPlans();
  const pg    = $('#plans-grid');
  if (plans.ok && plans.plans) {
    const curTier = cur.ok ? cur.subscription?.tier : null;
    pg.innerHTML = plans.plans.map((p, i) => {
      const isCurrent = p.name === curTier;
      const isFree = p.price === 0 || p.id === 'free';
      const price = isFree ? 0 : (p.price_monthly != null ? p.price_monthly / 100 : p.price || 0);
      // 从 stt_minutes / ai_calls 合成功能列表
      const features = p.features || [
        `语音转文字：${p.stt_minutes ?? '—'} 分钟/月`,
        `AI 编辑：${p.ai_calls ?? '—'} 次/月`,
      ];
      return `<div class="plan-card${isCurrent ? ' current' : ''}">
        ${isCurrent ? '<div class="plan-badge">当前</div>' : ''}
        <div class="plan-name">${p.name||'FREE'}</div>
        <div class="plan-price">${isFree ? '免费' : ('¥'+price)}<span>${isFree ? '' : ' /月'}</span></div>
        <div class="plan-desc">${p.description||''}</div>
        ${features.map(f=>`<div class="plan-feat"><span class="check">✓</span>${f}</div>`).join('')}
        <button class="plan-btn${isCurrent?' current-btn':''}" ${isCurrent?'disabled':''} onclick="${isCurrent?'':('upgrade('+(i+1)+')')}">
          ${isCurrent ? '当前套餐' : isFree ? '免费使用' : '升级套餐'}
        </button>
      </div>`;
    }).join('');
  }
}

async function upgrade(idx) {
  const r = await window.vk.createSubscription(idx);
  if (r.ok && r.subscription) { toast('订阅成功！', 'success'); loadSub(); }
  else toast(r.error || '订阅失败', 'error');
}

// ── Settings ───────────────────────────────────────────────
let _autostartBound = false;

async function loadSettings() {
  const [autostartR, meR, usageR, hotkeysR] = await Promise.all([
    window.vk.getAutostart(),
    window.vk.getMe(),
    window.vk.getUsage(),
    window.vk.getHotkeys(),
  ]);
  if (hotkeysR) updateHotkeyDisplays(hotkeysR.pttKey, hotkeysR.editKey);
  if (autostartR.ok) $('#cfg-autostart').checked = !!autostartR.enabled;
  if (meR.ok && meR.user) {
    const u = meR.user;
    $('#settings-email').textContent = u.email || '-';
    const tier = (u.tier || u.subscription_tier || 'FREE').toUpperCase();
    const tb = $('#settings-tier');
    tb.textContent = tier;
    tb.className = 'tier-badge' + (tier==='PRO' ? ' pro' : tier==='UNLIMITED' ? ' unlimited' : '');
  }
  if (usageR.ok && usageR.data) {
    const d = usageR.data;
    $('#settings-stt-usage').textContent = `${d.stt_used??0} / ${d.stt_limit??'—'} min`;
    $('#settings-ai-usage').textContent  = `${d.ai_used??0} / ${d.ai_limit??'—'} 次`;
  }
  if (!_autostartBound) {
    _autostartBound = true;
    $('#cfg-autostart').addEventListener('change', async e => {
      await window.vk.setAutostart(e.target.checked);
      toast(e.target.checked ? '已设为开机自启' : '已取消开机自启', 'success');
    });
  }
}

// ── Hotkeys ────────────────────────────────────────────────
const KEY_LABELS = {
  alt_l:'左 Alt', alt_r:'右 Alt', alt:'Alt',
  ctrl_l:'左 Ctrl', ctrl_r:'右 Ctrl', ctrl:'Ctrl',
  shift_l:'左 Shift', shift_r:'右 Shift',
  caps_lock:'Caps Lock',
  f1:'F1',f2:'F2',f3:'F3',f4:'F4',f5:'F5',f6:'F6',
  f7:'F7',f8:'F8',f9:'F9',f10:'F10',f11:'F11',f12:'F12',
};


function keyEventToAgentKey(e) {
  const loc = e.location; // 1=left, 2=right
  switch(e.key) {
    case 'Alt':     return loc===2 ? 'alt_r'   : 'alt_l';
    case 'Control': return loc===2 ? 'ctrl_r'  : 'ctrl_l';
    case 'Shift':   return loc===2 ? 'shift_r' : 'shift_l';
    case 'CapsLock': return 'caps_lock';
    case 'F1': case 'F2': case 'F3': case 'F4':  case 'F5':  case 'F6':
    case 'F7': case 'F8': case 'F9': case 'F10': case 'F11': case 'F12':
      return e.key.toLowerCase();
    default: return null;
  }
}

let _pendingPtt = null, _pendingEdit = null, _capturingFor = null;
let _captureHandler = null;

function captureHotkey(which) {
  if (_captureHandler) {
    document.removeEventListener('keydown', _captureHandler, true);
    _captureHandler = null;
  }
  _capturingFor = which;
  const btn = $(`#${which}-key-btn`);
  const disp = $(`#${which}-key-display`);
  btn.classList.add('capturing');
  disp.textContent = '请按任意键...';

  _captureHandler = (e) => {
    e.preventDefault(); e.stopPropagation();
    const agentKey = keyEventToAgentKey(e);
    if (!agentKey) return;
    document.removeEventListener('keydown', _captureHandler, true);
    _captureHandler = null;
    btn.classList.remove('capturing');
    disp.textContent = KEY_LABELS[agentKey] || agentKey;
    if (which === 'ptt')  _pendingPtt  = agentKey;
    if (which === 'edit') _pendingEdit = agentKey;
    $('#hotkey-save-btn').disabled = false;
  };
  document.addEventListener('keydown', _captureHandler, true);
}

async function saveHotkeys() {
  const ptt  = _pendingPtt  || (await window.vk.getHotkeys()).pttKey;
  const edit = _pendingEdit || (await window.vk.getHotkeys()).editKey;
  const r = await window.vk.setHotkeys(ptt, edit);
  if (r.ok) {
    toast('热键已保存，引擎重启中...', 'success');
    updateHotkeyDisplays(ptt, edit);
    $('#hotkey-save-btn').disabled = true;
    _pendingPtt = null; _pendingEdit = null;
  } else {
    toast('保存失败', 'error');
  }
}

// ── Help ───────────────────────────────────────────────────
async function loadHelp() {
  const tp = $('#tutorial-panel');
  const r  = await window.vk.getTutorial();
  if (r.ok && r.tutorial) {
    const t = r.tutorial;
    tp.innerHTML = `<div class="card-title">${t.title || '使用指南'}</div>`;
    // 后端返回 sections[]（每节含 title + steps[]），前端逐节展示
    const sections = t.sections || (t.steps ? [{ title: '', steps: t.steps }] : []);
    sections.forEach((sec, si) => {
      if (sec.title) tp.innerHTML += `<div class="tuto-section-title">${sec.title}</div>`;
      if (sec.steps) tp.innerHTML += sec.steps.map((s, i) =>
        `<div class="tuto-step">
          <div class="num">STEP ${i+1}</div>
          <div class="desc">${typeof s === 'string' ? s : (s.description||s.content||s.title||'')}</div>
        </div>`
      ).join('');
      if (sec.note) tp.innerHTML += `<div class="tuto-note">${sec.note}</div>`;
      if (sec.content) tp.innerHTML += `<div class="tuto-step"><div class="desc">${sec.content}</div></div>`;
    });
    const fq = $('#faq-list');
    if (t.faq) fq.innerHTML = t.faq.map(q =>
      `<div class="faq-item">
        <button class="faq-q" onclick="toggleFaq(this)">
          <span>${q.question || q.q || ''}</span><span class="arrow">▾</span>
        </button>
        <div class="faq-a">${q.answer || q.a || ''}</div>
      </div>`
    ).join('');
  } else {
    tp.innerHTML = '<div class="loading-state">教程加载失败，请检查网络连接</div>';
  }
}

function toggleFaq(el) { el.parentElement.classList.toggle('open'); }

// ── Feedback ───────────────────────────────────────────────
async function submitFeedback() {
  const cat = $('#fb-category').value, ct = $('#fb-content').value;
  if (!ct.trim()) { toast('请输入反馈内容', 'error'); return; }
  const r = await window.vk.submitFeedback(cat, ct);
  if (r.ok) { toast('感谢反馈！', 'success'); $('#fb-content').value = ''; loadFeedback(); }
  else toast('提交失败', 'error');
}

async function loadFeedback() {
  const r  = await window.vk.getFeedbacks();
  const fl = $('#fb-list');
  if (r.ok && r.feedbacks && r.feedbacks.length) {
    fl.innerHTML = r.feedbacks.map(f =>
      `<div class="fb-item">
        <div class="cat">${f.category||'other'}</div>
        <div class="txt">${f.content||''}</div>
        <div class="meta">${f.created_at||''}</div>
      </div>`
    ).join('');
  } else {
    fl.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:8px 0">暂无反馈记录</div>';
  }
}

// ── Util ───────────────────────────────────────────────────
function fmtNum(n) {
  if (n >= 10000) return (n / 10000).toFixed(1) + 'w';
  if (n >= 1000)  return (n / 1000).toFixed(1)  + 'k';
  return String(n);
}

// ── Voice State ────────────────────────────────────────────
const STATE_MAP = {
  idle:       { text:'待机中',   sub:'按住 Alt 开始录音',  iconCls:'',          ring:'' },
  recording:  { text:'录音中',   sub:'松手以提交识别',      iconCls:'recording', ring:'pulse' },
  listening:  { text:'AI 编辑',  sub:'说出编辑指令',        iconCls:'listening', ring:'ai-pulse' },
  processing: { text:'处理中…',  sub:'正在识别处理',        iconCls:'processing',ring:'warn-pulse' },
  done:       { text:'完成',     sub:'文字已输入',           iconCls:'done',      ring:'' },
};

function updateHotkeyDisplays(pttKey, editKey) {
  const pttLabel  = KEY_LABELS[pttKey]  || pttKey;
  const editLabel = KEY_LABELS[editKey] || editKey;
  const pd = $('#ptt-key-display');  if (pd)  pd.textContent  = pttLabel;
  const ed = $('#edit-key-display'); if (ed)  ed.textContent  = editLabel;
  const pk = $('#ptt-key-kbd');      if (pk)  pk.textContent  = pttLabel;
  const ek = $('#edit-key-kbd');     if (ek)  ek.textContent  = editLabel;
  STATE_MAP.idle.sub = `按住 ${pttLabel} 开始录音`;
  const sub = $('#state-sub');
  if (sub && sub.textContent.startsWith('按住')) sub.textContent = STATE_MAP.idle.sub;
}

function setCatState(s) {
  const cfg = STATE_MAP[s] || STATE_MAP.idle;
  const lbl  = $('#state-label');  if (lbl)  lbl.textContent = cfg.text;
  const sub  = $('#state-sub');    if (sub)  sub.textContent = cfg.sub;
  const icon = $('#voice-icon');   if (icon) icon.className  = 'voice-icon' + (cfg.iconCls ? ' ' + cfg.iconCls : '');
  const ring = $('#voice-ring');   if (ring) ring.className  = 'voice-ring' + (cfg.ring ? ' ' + cfg.ring : '');
  // Cat mascot state
  const cat = document.querySelector('.cat-mascot');
  if (cat) {
    cat.className = 'cat-mascot' + (s !== 'idle' ? ' ' + s : '');
    // Toggle SVG g visibility
    cat.querySelectorAll('[class^="cat-state-"]').forEach(g => g.style.display = 'none');
    const active = cat.querySelector('.cat-state-' + s);
    if (active) active.style.display = '';
  }
  if (s === 'done') setTimeout(() => setCatState('idle'), 2500);
}

// ── 历史记录 ───────────────────────────────────────────────────
const MODE_LABELS = { dictate: '听写', edit: '编辑', ai: 'AI', polish: '润色' };
const STATUS_ICONS = { ok: '✓', empty: '─', error: '✗' };

async function loadHistory() {
  const res = await window.vk.getHistory(200);
  const list = $('#history-list');
  const empty = $('#history-empty');
  if (!res.ok || !res.data.length) {
    list.innerHTML = '';
    empty.style.display = '';
    return;
  }
  empty.style.display = 'none';
  list.innerHTML = res.data.map(entry => {
    const d = new Date(entry.ts * 1000);
    const time = d.toLocaleString('zh-CN', { month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' });
    const icon = STATUS_ICONS[entry.status] || '?';
    const mode = MODE_LABELS[entry.mode] || entry.mode;
    const statusClass = entry.status === 'ok' ? 'status-ok' : entry.status === 'error' ? 'status-err' : 'status-empty';
    return `<div class="history-item">
      <span class="history-status ${statusClass}">${icon}</span>
      <span class="history-mode">${mode}</span>
      <span class="history-text">${entry.text || (entry.detail || '(空)')}</span>
      <span class="history-time">${time}</span>
    </div>`;
  }).join('');
}

// ── 备忘录 ─────────────────────────────────────────────────────
async function loadMemos() {
  const res = await window.vk.getMemos();
  const list = $('#memos-list');
  const empty = $('#memos-empty');
  if (!res.ok || !Object.keys(res.data).length) {
    list.innerHTML = '';
    empty.style.display = '';
    return;
  }
  empty.style.display = 'none';
  list.innerHTML = Object.entries(res.data).map(([key, val]) =>
    `<div class="memo-item">
      <div class="memo-key">${key}</div>
      <div class="memo-val">${val}</div>
      <button class="btn-ghost memo-del" data-key="${key}">删除</button>
    </div>`
  ).join('');
  list.querySelectorAll('.memo-del').forEach(btn => {
    btn.addEventListener('click', async () => {
      await window.vk.deleteMemo(btn.dataset.key);
      loadMemos();
    });
  });
}

window.vk.onCatState(s => setCatState(s));

window.vk.onAgentStatus(s => {
  const running = s === 'running';
  setConn(running);
  setEngineStatus(running);
});

window.vk.onLog(m => console.log('[agent]', m));

// ── 权限提示 ────────────────────────────────────────────────
window.vk.onNeedElevation(() => {
  const overlay = $('#elevation-overlay');
  overlay.style.display = 'flex';
  $('#elevation-grant-btn').addEventListener('click', () => {
    $('#elevation-grant-btn').textContent = '正在请求权限…';
    $('#elevation-grant-btn').disabled = true;
    window.vk.relaunchAsAdmin();
  });
  window.vk.onElevationFailed(() => {
    $('#elevation-grant-btn').textContent = '授予管理员权限并重启';
    $('#elevation-grant-btn').disabled = false;
  });
  $('#elevation-skip-btn').addEventListener('click', () => {
    overlay.style.display = 'none';
  });
});

// ── Init ───────────────────────────────────────────────────
$('#remember-me').addEventListener('change', async e => {
  await window.vk.setRemember(e.target.checked);
});

async function init() {
  const s = await window.vk.getState();
  if (s.loggedIn) {
    enterMain(s.email);
  } else {
    $('#login-screen').style.display = 'flex';
    if (s.remember && s.email) {
      $('#login-email').value      = s.email;
      $('#remember-me').checked    = true;
    }
  }
}
init();
