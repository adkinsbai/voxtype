@echo off
chcp 65001 >nul
title VoxType v0.1 — 构建安装包

echo ============================================
echo   VoxType v0.1 — 安装包构建脚本
echo ============================================
echo.

cd /d "%~dp0"

:: Step 1: 语法检查
echo [1/4] 语法检查 JS 文件...
node -c "main.js" || ( echo ❌ main.js 语法错误 & pause & exit /b 1 )
node -c "preload.js" || ( echo ❌ preload.js 语法错误 & pause & exit /b 1 )
node -c "renderer\app.js" || ( echo ❌ renderer\app.js 语法错误 & pause & exit /b 1 )
echo ✅ JS 语法检查通过
echo.

:: Step 2: 检查必要文件
echo [2/4] 检查必要文件...
if not exist "assets\license.txt" ( echo ⚠️ 缺少 license.txt & pause & exit /b 1 )
if not exist "assets\icon.ico" ( echo ⚠️ 缺少 icon.ico & pause & exit /b 1 )
if not exist "assets\wizard.bmp" ( echo ⚠️ 缺少 wizard.bmp & pause & exit /b 1 )
if not exist "agent\voice-keyboard-agent.exe" ( echo ⚠️ 缺少 agent\voice-keyboard-agent.exe & pause & exit /b 1 )
echo ✅ 必要文件齐全
echo.

:: Step 3: 清理旧的输出
echo [3/4] 清理旧输出...
if exist "dist\VoxType-Setup-0.1.0.exe" del "dist\VoxType-Setup-0.1.0.exe"
echo ✅ 清理完成
echo.

:: Step 4: 编译安装包
echo [4/4] 编译安装包 (ISCC.exe)...
echo 请确保 Inno Setup 6 已安装在: C:\Program Files (x86)\Inno Setup 6\ISCC.exe
echo.

"C:\Program Files (x86)\Inno Setup 6\ISCC.exe" "VoxType-Setup.iss"
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ❌ 编译失败 (ISCC 返回: %ERRORLEVEL%)
    echo 可能原因:
    echo   - Inno Setup 6 未安装
    echo   - ISCC.exe 路径不对
    echo   - 请修改本脚本中的 ISCC 路径
    pause
    exit /b 1
)

echo.
echo ============================================
echo ✅ 构建完成！
echo    输出: dist\VoxType-Setup-0.1.0.exe
echo ============================================
pause
