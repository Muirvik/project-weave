Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define APPNAME "Taltho"
!define VERSION "0.3.0"

Name "Taltho"
OutFile "TalthoSetup-0.3.0.exe"
InstallDir "$LOCALAPPDATA\Programs\Taltho"
InstallDirRegKey HKCU "Software\Taltho" "InstallDir"
BrandingText "Taltho"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

!macro StopInstalledTaltho
  InitPluginsDir
  File /oname=$PLUGINSDIR\stop-taltho.ps1 "stop-taltho.ps1"
  nsExec::ExecToLog '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$PLUGINSDIR\stop-taltho.ps1" "$INSTDIR"'
  Pop $0
  StrCmp $0 "0" +2
  Abort "Sluit Taltho en probeer opnieuw. Close Taltho and try again."
!macroend

; Until version 0.3.0 this program had other names. Its own uninstaller removes the old
; program and, because it runs silently, keeps the data. Taltho takes that over at its first start.
!macro RemoveOldName NAME
  ReadRegStr $4 HKCU "Software\${NAME}" "InstallDir"
  StrCmp $4 "" old_name_done_${NAME}
  IfFileExists "$4\uninstall.exe" 0 old_name_done_${NAME}
  ReadRegStr $5 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  DetailPrint "${NAME} heet nu Taltho. ${NAME} is now called Taltho."
  ; "_?=" makes it wait until the old program is really gone; it cannot remove itself then.
  ExecWait '"$4\uninstall.exe" /S _?=$4' $3
  StrCmp $3 "0" +2
  Abort "Sluit ${NAME} en probeer opnieuw. Close ${NAME} and try again."
  Delete "$4\uninstall.exe"
  RMDir "$4"
  ; Leaves the wish to start with Windows for Taltho, which replaces this entry.
  StrCmp $5 "" old_name_done_${NAME}
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}" $5
old_name_done_${NAME}:
!macroend

Section "Taltho" SecMain
  SetShellVarContext current
  !insertmacro StopInstalledTaltho
  !insertmacro RemoveOldName "Weave"
  !insertmacro RemoveOldName "Kobot"
  SetOutPath "$INSTDIR"
  File /r "payload\*.*"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Taltho"
  CreateShortcut "$SMPROGRAMS\Taltho\Taltho.lnk" "$INSTDIR\taltho-desktop.exe" "" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\Taltho\Uninstall Taltho.lnk" "$INSTDIR\uninstall.exe"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\set_aumid.ps1" -ShortcutPath "$SMPROGRAMS\Taltho\Taltho.lnk" -AppId "io.taltho.desktop"'

  WriteRegStr HKCU "Software\Taltho" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Taltho" "Version" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "DisplayName" "Taltho"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "Publisher" "Taltho"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho" "NoRepair" 1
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
  !insertmacro StopInstalledTaltho
  Delete "$SMPROGRAMS\Taltho\Taltho.lnk"
  Delete "$SMPROGRAMS\Taltho\Uninstall Taltho.lnk"
  RMDir "$SMPROGRAMS\Taltho"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho"
  DeleteRegKey HKCU "Software\Taltho"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Taltho"
  IfSilent keep_data
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Verwijder ook de Taltho-gegevens (gesprekken, instellingen en lokale server)? Kies Nee om ze te bewaren.$\r$\n$\r$\nAlso remove Taltho data (chats, settings and local server)? Choose No to keep it." IDNO keep_data
  RMDir /r "$LOCALAPPDATA\Taltho"
  RMDir /r "$APPDATA\taltho-desktop"
  ; Browser data of the app window, including the login cookie.
  RMDir /r "$LOCALAPPDATA\io.taltho.desktop"
keep_data:
  Delete "$INSTDIR\taltho-desktop.exe"
  Delete "$INSTDIR\taltho.exe"
  Delete "$INSTDIR\MicrosoftEdgeWebView2Setup.exe"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\set_aumid.ps1"
  Delete "$INSTDIR\build.txt"
  Delete "$INSTDIR\uninstall.exe"
  RMDir /r "$INSTDIR\web"
  RMDir "$INSTDIR"
SectionEnd
