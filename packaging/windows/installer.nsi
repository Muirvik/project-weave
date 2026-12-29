Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define APPNAME "Weave"
!define VERSION "0.1.0"

Name "Weave"
OutFile "WeaveSetup-0.1.0.exe"
InstallDir "$LOCALAPPDATA\Programs\Weave"
InstallDirRegKey HKCU "Software\Weave" "InstallDir"
BrandingText "Weave"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Weave" SecMain
  SetShellVarContext current
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM weave-desktop.exe'
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM weave.exe'
  Sleep 1000
  SetOutPath "$INSTDIR"
  File /r "payload\*.*"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Weave"
  CreateShortcut "$SMPROGRAMS\Weave\Weave.lnk" "$INSTDIR\weave-desktop.exe" "" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\Weave\Uninstall Weave.lnk" "$INSTDIR\uninstall.exe"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\set_aumid.ps1" -ShortcutPath "$SMPROGRAMS\Weave\Weave.lnk" -AppId "io.weave.desktop"'

  WriteRegStr HKCU "Software\Weave" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Weave" "Version" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "DisplayName" "Weave"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "Publisher" "Weave"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave" "NoRepair" 1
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
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM weave-desktop.exe'
  nsExec::ExecToLog '"$SYSDIR\taskkill.exe" /F /IM weave.exe'
  Sleep 1000
  Delete "$SMPROGRAMS\Weave\Weave.lnk"
  Delete "$SMPROGRAMS\Weave\Uninstall Weave.lnk"
  RMDir "$SMPROGRAMS\Weave"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Weave"
  DeleteRegKey HKCU "Software\Weave"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Weave"
  IfSilent keep_data
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Verwijder ook de Weave-gegevens (gesprekken, instellingen en lokale server)? Kies Nee om ze te bewaren.$\r$\n$\r$\nAlso remove Weave data (chats, settings and local server)? Choose No to keep it." IDNO keep_data
  RMDir /r "$LOCALAPPDATA\Weave"
  RMDir /r "$APPDATA\weave-desktop"
  ; Browser data of the app window, including the login cookie.
  RMDir /r "$LOCALAPPDATA\io.weave.desktop"
keep_data:
  RMDir /r "$INSTDIR"
SectionEnd
