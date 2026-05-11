# VoxType — Voice Keyboard Project

## 项目概况
语音转文字桌面工具，按住右Alt说话 → 云端 STT → 直接打字到任何输入框。
两个热键：PTT（按住右Alt录音） + AI（Ctrl+Shift 编辑/润色/写作）

## 技术栈
- Desktop: Electron 30 + Node.js (main process) + Vanilla JS (renderer)
- Backend: FastAPI + SQLite + Nginx (deployed at http://150.158.146.192)
- STT: 讯飞 (app_id: baf02ba0)
- LLM: DeepSeek V4 Flash (configurable in Settings page)
- Payment: Lemon Squeezy (dev mode)
- Keyboard hook: uiohook-napi (prebuilt binary, no MSVC needed)
- Installer: InnoSetup 6 (ISCC.exe)

## 目录结构（`voxtype-v0.1/`）

```
voxtype-v0.1/
├── main.js                 # Electron 主进程（窗口、IPC、热键、Agent管理）
├── preload.js              # IPC 桥接（contextBridge）
├── package.json            # npm 配置
├── renderer/
│   ├── index.html          # 全部页面（登录 + 6页仪表盘）
│   ├── style.css           # 全息主题样式
│   └── app.js              # 前端逻辑（路由、Chart.js、API调用）
├── assets/
│   ├── icon.ico            # 安装程序图标
│   ├── icon.png            # 托盘图标
│   ├── wizard.bmp          # 安装向导背景图
│   ├── header.bmp          # 安装向导头部
│   └── license.txt         # 许可协议
├── agent/
│   └── voice-keyboard-agent.exe   # PyInstaller打包的Python Agent
├── node_modules/           # npm依赖
├── sketches/               # UI设计方案HTML预览
├── dist/                   # 编译后的安装包输出目录
└── VoxType-Setup.iss       # InnoSetup安装脚本
```

## 构建流程

### 编译安装包
```batch
"C:\Users\10990\AppData\Local\ISCC\ISCC.exe" "VoxType-Setup.iss"
```
输出：`dist\VoxType-Setup-0.1.0.exe`

### 开发模式（直接启动Electron）
```bash
cd voxtype-v0.1
npx electron .
```

## 关键API端点（后端）
所有API走HTTP，域名: `http://150.158.146.192:80`

| 功能 | 方法 | 路径 |
|------|------|------|
| 登录 | POST | `/api/v1/auth/login` |
| 注册 | POST | `/api/v1/auth/register` |
| 用户信息 | POST | `/api/v1/auth/me` |
| 配置 | POST | `/api/v1/auth/config` |
| 用量汇总 | GET | `/api/v1/usage/summary` |
| 趋势 | GET | `/api/v1/usage/trends` |
| 分布 | GET | `/api/v1/usage/distribution` |
| 订阅套餐 | GET | `/api/v1/subscription/plans` |
| 订阅状态 | POST | `/api/v1/subscription/status` |
| 创建订阅 | POST | `/api/v1/subscription/create` |
| 教程 | GET | `/api/v1/tutorial/content?lang=zh-CN` |
| 提交反馈 | POST | `/api/v1/feedback/submit` |
| 反馈列表 | POST | `/api/v1/feedback/list` |

## IPC通道（main.js ↔ renderer）
preload.js 把所有IPC暴露为 `window.vk.*`：

| 通道 | 参数 | 说明 |
|------|------|------|
| login | email, password | 登录 |
| register | email, password | 注册 |
| logout | - | 退出 |
| getState | - | 获取登录状态 |
| getMe | - | 获取用户信息 |
| getUsage | - | 用量汇总 |
| getTrends | - | 14天趋势 |
| getDistribution | - | 功能分布 |
| getConfig / saveConfig | cfg | API配置 |
| getPlans | - | 订阅套餐 |
| getSubscriptionStatus | - | 当前订阅 |
| createSubscription | planId | 升级 |
| getTutorial | - | 教程+FAQ |
| submitFeedback | cat, content | 反馈 |
| getFeedbacks | - | 历史反馈 |
| setRemember | bool | 记住密码 |
| setAutostart / getAutostart | bool | 开机自启 |
| toggleAgent | - | 启停引擎 |
| minimize / close | - | 窗口控制 |

## 当前状态

### 已完成
- 全息Holographic UI主题（暗色+渐变+粒子+旋转球体）
- 侧边栏6页面：Home/统计/订阅/设置/帮助/反馈
- 按住右Alt PTT（uIOhook keydown/keyup）
- Ctrl+Shift AI编辑（globalShortcut）
- 用户注册/登录/记住密码/开机自启
- 云端API全部集成
- Chart.js趋势图+饼图
- InnoSetup安装包（82MB）
- uiohook预编译二进制（无需MSVC编译）

### 待完成（按优先级）
1. `agent/main.py` 集成 `cloud_client.py`（桌面端→云端STT/LLM）
2. 注册公司/个体户，配真实支付
3. SSL证书 + 域名 + HTTPS
4. 更多STT/LLM Provider支持

## Demo账号
- Email: `user@voicekeyboard.com`
- Password: `vk123456`
- 管理员后台: `http://150.158.146.192/admin`

## 设计规范

### 全息Holographic主题
- 背景色: `#08080e`
- 表面色: `#0c0c18`
- 主色: `#14b8a6` (青绿)
- 辅色1: `#818cf8` (紫)
- 辅色2: `#ec4899` (粉)
- 文字: `#d0d0e8`
- 边框: `rgba(20,184,166,0.06)`
- 粒子背景: CSS radial-gradient dots
- 字体: Inter + JetBrains Mono (科技感)

### 热键
- PTT: 按住右Alt → 松手停止（uIOhook检测 keycode 0x12）
- AI: Ctrl+Shift（globalShortcut）

## 验证流程（每次修改后必须执行）
加载 `systematic-verification` 技能，检查7个模块：
1. .iss — 安装脚本（无checkedonce锁）
2. main.js — 语法+IPC+热键+错误处理
3. preload.js — IPC完整性
4. index.html — 元素ID匹配
5. style.css — 全息样式覆盖（holo-sphere/waves/状态动画）
6. app.js — 语法+onCatState+API调用
7. 编译 — ISCC 0 error

## 注意事项
- ISCC.exe 位置: `C:\Users\10990\AppData\Local\ISCC\ISCC.exe`
- 安装包输出: `voxtype-v0.1\dist\VoxType-Setup-0.1.0.exe`
- 桌面上有个旧安装包，更新后要同时替换 `C:\Users\10990\Desktop\VoxType-Setup-0.1.0.exe`
- 调试时删 `C:\Users\<用户名>\.voxtype\state.json` 可重置登录状态
- uIOhook 用预编译二进制（prebuilds/win32-x64），不需要 C++ 编译工具
