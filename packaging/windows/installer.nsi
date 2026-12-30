Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define APPNAME "Kobot"
!define VERSION "0.2.0"

Name "Kobot"
OutFile "KobotSetup-0.2.0.exe"
InstallDir "$LOCALAPPDATA\Programs\Kobot"
InstallDirRegKey HKCU "Software\Kobot" "InstallDir"
BrandingText "Kobot"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

!macro StopInstalledKobot
  InitPluginsDir
  File /oname=$PLUGINSDIR\stop-kobot.ps1 "stop-kobot.ps1"
  nsExec::ExecToLog '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$PLUGINSDIR\stop-kobot.ps1" "$INSTDIR"'
  Pop $0
  StrCmp $0 "0" +2
  Abort "Sluit Kobot en probeer opnieuw. Close Kobot and try again."
!macroend

; Until version 0.2.0 this program was called Weave. Its own uninstaller removes the old
; program and, because it runs silently, keeps the data. Kobot takes that over at its first start.
!macro RemoveOldName
  ReadRegStr $4 HKCU "Software\Weave" "InstallDir"
  StrCmp $4 "" old_name_done
  IfFileExists "$4\uninstall.exe" 0 old_name_done
  ReadRegStr $5 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Weave"
  DetailPrint "Weave heet nu Kobot. Weave is now called Kobot."
  ; "_?=" makes it wait until the old program is really gone; it cannot remove itself then.
  ExecWait '"$4\uninstall.exe" /S _?=$4' $3
  StrCmp $3 "0" +2
  Abort "Sluit Weave en probeer opnieuw. Close Weave and try again."
  Delete "$4\uninstall.exe"
  RMDir "$4"
  ; Leaves the wish to start with Windows for Kobot, which replaces this entry.
  StrCmp $5 "" old_name_done
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Weave" $5
old_name_done:
!macroend

Section "Kobot" SecMain
  SetShellVarContext current
  !insertmacro StopInstalledKobot
  !insertmacro RemoveOldName
  SetOutPath "$INSTDIR"
  File /r "payload\*.*"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Kobot"
  CreateShortcut "$SMPROGRAMS\Kobot\Kobot.lnk" "$INSTDIR\kobot-desktop.exe" "" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\Kobot\Uninstall Kobot.lnk" "$INSTDIR\uninstall.exe"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\set_aumid.ps1" -ShortcutPath "$SMPROGRAMS\Kobot\Kobot.lnk" -AppId "io.kobot.desktop"'

  WriteRegStr HKCU "Software\Kobot" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Kobot" "Version" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "DisplayName" "Kobot"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "Publisher" "Kobot"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot" "NoRepair" 1
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ReadRegStr $1 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ReadRegStr $2 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  StrCmp $0 "" 0 webview_ok
  StrCmp $1 "" 0 webview_ok
  StrCmp $2 "" 0 webview_ok
  DetailPrint "WebView2 ontbreekt. Microsoft WebView2 wordt opgehaald..."
  ExecWait '"$INSTDIR\MicrosoftEdgeWebView2Setup.exe" /silent /install' $3
  DetailPrint "WebView2 installatie klaar ($3)."
webview_ok:
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  !insertmacro StopInstalledKobot
  Delete "$SMPROGRAMS\Kobot\Kobot.lnk"
  Delete "$SMPROGRAMS\Kobot\Uninstall Kobot.lnk"
  RMDir "$SMPROGRAMS\Kobot"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Kobot"
  DeleteRegKey HKCU "Software\Kobot"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Kobot"
  IfSilent keep_data
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Verwijder ook de Kobot-gegevens (gesprekken, instellingen en lokale server)? Kies Nee om ze te bewaren.$\r$\n$\r$\nAlso remove Kobot data (chats, settings and local server)? Choose No to keep it." IDNO keep_data
  RMDir /r "$LOCALAPPDATA\Kobot"
  RMDir /r "$APPDATA\kobot-desktop"
  ; Browser data of the app window, including the login cookie.
  RMDir /r "$LOCALAPPDATA\io.kobot.desktop"
keep_data:
  Delete "$INSTDIR\kobot-desktop.exe"
  Delete "$INSTDIR\kobot.exe"
  Delete "$INSTDIR\MicrosoftEdgeWebView2Setup.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\set_aumid.ps1"
  Delete "$INSTDIR\build.txt"
  Delete "$INSTDIR\uninstall.exe"
  RMDir /r "$INSTDIR\web"
  RMDir "$INSTDIR"
SectionEnd
