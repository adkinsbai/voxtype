; VoxType v0.1 — Inno Setup 安装脚本
; 编译: ISCC.exe "VoxType-Setup.iss"

#define MyAppName "VoxType 语音键盘"
#define MyAppVersion "0.1.0"
#define MyAppPublisher "VoxType"
#define MyAppURL "http://150.158.146.192"
#define MyAppExeName "electron.exe"

[Setup]
AppId={{B8F4A3D1-2C5E-4A7B-9F6D-1E3C5A7B9D0F}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
DefaultDirName={autopf}\VoxType
DefaultGroupName=VoxType
DisableProgramGroupPage=yes
OutputDir=.\dist
OutputBaseFilename=VoxType-Setup-0.1.0
Compression=lzma2/ultra
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\assets\icon.ico
PrivilegesRequired=admin
CloseApplications=yes
LicenseFile=assets\license.txt
SetupIconFile=assets\icon.ico
WizardImageFile=assets\wizard.bmp

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式"; GroupDescription: "快捷方式:"
Name: "startupicon"; Description: "添加开始菜单程序组"; GroupDescription: "快捷方式:"
Name: "autostart"; Description: "登录后自动启动"; GroupDescription: "启动选项:"

[Files]
; 应用核心文件
Source: "main.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "preload.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "renderer\*"; DestDir: "{app}\renderer"; Flags: ignoreversion recursesubdirs
Source: "assets\*"; DestDir: "{app}\assets"; Flags: ignoreversion recursesubdirs
; Agent
Source: "agent\voice-keyboard-agent.exe"; DestDir: "{app}\agent"; Flags: ignoreversion
; Electron 运行时 — 只保留必需文件
Source: "node_modules\electron\dist\electron.exe"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\*.pak"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\*.dll"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\*.bin"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\*.json"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\LICENSE"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\LICENSES.chromium.html"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\version"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\resources.pak"; DestDir: "{app}\node_modules\electron\dist"; Flags: ignoreversion
Source: "node_modules\electron\dist\locales\en-US.pak"; DestDir: "{app}\node_modules\electron\dist\locales"; Flags: ignoreversion
Source: "node_modules\electron\dist\locales\zh-CN.pak"; DestDir: "{app}\node_modules\electron\dist\locales"; Flags: ignoreversion
; electron 包元文件
Source: "node_modules\electron\path.txt"; DestDir: "{app}\node_modules\electron"; Flags: ignoreversion
Source: "node_modules\electron\index.js"; DestDir: "{app}\node_modules\electron"; Flags: ignoreversion
Source: "node_modules\electron\package.json"; DestDir: "{app}\node_modules\electron"; Flags: ignoreversion
; uiohook-napi (键盘钩子)
Source: "node_modules\uiohook-napi\dist\*"; DestDir: "{app}\node_modules\uiohook-napi\dist"; Flags: ignoreversion recursesubdirs
Source: "node_modules\uiohook-napi\prebuilds\win32-x64\*"; DestDir: "{app}\node_modules\uiohook-napi\prebuilds\win32-x64"; Flags: ignoreversion
Source: "node_modules\uiohook-napi\package.json"; DestDir: "{app}\node_modules\uiohook-napi"; Flags: ignoreversion
; node-gyp-build (用于加载预编译二进制)
Source: "node_modules\node-gyp-build\*"; DestDir: "{app}\node_modules\node-gyp-build"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{autoprograms}\VoxType"; Filename: "{app}\node_modules\electron\dist\{#MyAppExeName}"; Parameters: """{app}"""; WorkingDir: "{app}"; Tasks: startupicon
Name: "{autodesktop}\VoxType"; Filename: "{app}\node_modules\electron\dist\{#MyAppExeName}"; Parameters: """{app}"""; WorkingDir: "{app}"; Tasks: desktopicon
Name: "{userstartup}\VoxType"; Filename: "{app}\node_modules\electron\dist\{#MyAppExeName}"; Parameters: """{app}"""; WorkingDir: "{app}"; Tasks: autostart

[Run]
Filename: "{app}\node_modules\electron\dist\{#MyAppExeName}"; Parameters: """{app}"""; WorkingDir: "{app}"; Description: "立即启动 VoxType"; Flags: nowait postinstall skipifsilent unchecked shellexec
