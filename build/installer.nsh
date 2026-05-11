; VoxType 自定义 NSIS 安装脚本
; 安装时创建计划任务，使每次启动自动提权，无 UAC 弹窗

!macro customInstall
  ; 创建开始菜单目录
  CreateDirectory "$SMPROGRAMS\VoxType"

  ; 写入静默启动器 VBScript（通过计划任务启动，跳过 UAC）
  FileOpen $0 "$INSTDIR\launcher.vbs" w
  FileWrite $0 "CreateObject($\"WScript.Shell$\").Run $\"schtasks /run /tn $\"$\"VoxType$\"$\"$\", 0$\r$\n"
  FileClose $0

  ; 写入 PowerShell 脚本，注册计划任务（AtLogOn + 最高权限）
  FileOpen $0 "$INSTDIR\_task_setup.ps1" w
  FileWrite $0 "$$a = New-ScheduledTaskAction -Execute $\"$INSTDIR\VoxType.exe$\"$\r$\n"
  FileWrite $0 "$$t = New-ScheduledTaskTrigger -AtLogOn$\r$\n"
  FileWrite $0 "$$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit 0$\r$\n"
  FileWrite $0 "Register-ScheduledTask -TaskName $\"VoxType$\" -Action $$a -Trigger $$t -RunLevel Highest -Settings $$s -Force | Out-Null$\r$\n"
  FileClose $0
  nsExec::ExecToLog "powershell -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File $\"$INSTDIR\_task_setup.ps1$\""
  Delete "$INSTDIR\_task_setup.ps1"

  ; 桌面快捷方式 → 静默启动器（无 UAC）
  CreateShortCut "$DESKTOP\VoxType.lnk" "wscript.exe" "$\"$INSTDIR\launcher.vbs$\"" "$INSTDIR\VoxType.exe" 0

  ; 开始菜单快捷方式
  CreateShortCut "$SMPROGRAMS\VoxType\VoxType.lnk" "wscript.exe" "$\"$INSTDIR\launcher.vbs$\"" "$INSTDIR\VoxType.exe" 0
  CreateShortCut "$SMPROGRAMS\VoxType\Uninstall VoxType.lnk" "$INSTDIR\Uninstall VoxType.exe" "" "$INSTDIR\Uninstall VoxType.exe" 0
!macroend

!macro customUninstall
  ; 停止正在运行的应用
  nsExec::ExecToLog 'taskkill /F /IM VoxType.exe'
  ; 删除计划任务
  nsExec::ExecToLog 'schtasks /delete /tn "VoxType" /f'
  ; 删除快捷方式
  Delete "$DESKTOP\VoxType.lnk"
  Delete "$SMPROGRAMS\VoxType\VoxType.lnk"
  Delete "$SMPROGRAMS\VoxType\Uninstall VoxType.lnk"
  RMDir "$SMPROGRAMS\VoxType"
  ; 删除启动器
  Delete "$INSTDIR\launcher.vbs"
!macroend
