Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define APPNAME "Taltho"
!ifndef VERSION
  !define VERSION "0.10.3"
!endif

Name "Taltho"
OutFile "TalthoSetup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Taltho"
InstallDirRegKey HKCU "Software\Taltho" "InstallDir"
BrandingText "Taltho"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

LoadLanguageFile "${NSISDIR}\Contrib\Language files\English.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\Dutch.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\German.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\French.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\Spanish.nlf"
LangString CloseFirst ${LANG_ENGLISH} "Close Taltho and try again."
LangString CloseFirst ${LANG_DUTCH} "Sluit Taltho en probeer opnieuw."
LangString CloseFirst ${LANG_GERMAN} "Schließe Taltho und versuche es erneut."
LangString CloseFirst ${LANG_FRENCH} "Fermez Taltho et réessayez."
LangString CloseFirst ${LANG_SPANISH} "Cierra Taltho y vuelve a intentarlo."
LangString OldName ${LANG_ENGLISH} "The previous app is now Taltho."
LangString OldName ${LANG_DUTCH} "De vorige app heet nu Taltho."
LangString OldName ${LANG_GERMAN} "Die bisherige App heißt jetzt Taltho."
LangString OldName ${LANG_FRENCH} "L’ancienne application s’appelle désormais Taltho."
LangString OldName ${LANG_SPANISH} "La aplicación anterior ahora se llama Taltho."
LangString CloseOld ${LANG_ENGLISH} "Close the previous app and try again."
LangString CloseOld ${LANG_DUTCH} "Sluit de vorige app en probeer opnieuw."
LangString CloseOld ${LANG_GERMAN} "Schließe die bisherige App und versuche es erneut."
LangString CloseOld ${LANG_FRENCH} "Fermez l’ancienne application et réessayez."
LangString CloseOld ${LANG_SPANISH} "Cierra la aplicación anterior y vuelve a intentarlo."
LangString WebDownload ${LANG_ENGLISH} "Downloading Microsoft WebView2..."
LangString WebDownload ${LANG_DUTCH} "Microsoft WebView2 wordt opgehaald..."
LangString WebDownload ${LANG_GERMAN} "Microsoft WebView2 wird heruntergeladen..."
LangString WebDownload ${LANG_FRENCH} "Téléchargement de Microsoft WebView2..."
LangString WebDownload ${LANG_SPANISH} "Descargando Microsoft WebView2..."
LangString WebFinish ${LANG_ENGLISH} "WebView2 setup finished ($3)."
LangString WebFinish ${LANG_DUTCH} "WebView2-installatie afgerond ($3)."
LangString WebFinish ${LANG_GERMAN} "WebView2-Installation beendet ($3)."
LangString WebFinish ${LANG_FRENCH} "Installation de WebView2 terminée ($3)."
LangString WebFinish ${LANG_SPANISH} "Instalación de WebView2 finalizada ($3)."
LangString un.Erase ${LANG_ENGLISH} "Also remove Taltho data (chats, settings and local server)? Choose No to keep it."
LangString un.Erase ${LANG_DUTCH} "Verwijder ook de Taltho-gegevens (gesprekken, instellingen en lokale server)? Kies Nee om ze te bewaren."
LangString un.Erase ${LANG_GERMAN} "Auch Taltho-Daten löschen (Chats, Einstellungen und lokaler Server)? Wähle Nein, um sie zu behalten."
LangString un.Erase ${LANG_FRENCH} "Supprimer aussi les données de Taltho (conversations, paramètres et serveur local) ? Choisissez Non pour les conserver."
LangString un.Erase ${LANG_SPANISH} "¿Eliminar también los datos de Taltho (chats, ajustes y servidor local)? Elige No para conservarlos."

LangString un.CloseFirst ${LANG_ENGLISH} "Close Taltho and try again."
LangString un.CloseFirst ${LANG_DUTCH} "Sluit Taltho en probeer opnieuw."
LangString un.CloseFirst ${LANG_GERMAN} "Schließe Taltho und versuche es erneut."
LangString un.CloseFirst ${LANG_FRENCH} "Fermez Taltho et réessayez."
LangString un.CloseFirst ${LANG_SPANISH} "Cierra Taltho y vuelve a intentarlo."
!macro StopInstalledTaltho PREFIX
  InitPluginsDir
  File /oname=$PLUGINSDIR\stop-taltho.ps1 "stop-taltho.ps1"
  nsExec::ExecToLog '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$PLUGINSDIR\stop-taltho.ps1" "$INSTDIR"'
  Pop $0
  StrCmp $0 "0" +2
  Abort "$(${PREFIX}CloseFirst)"
!macroend

; Until version 0.3.1 this program was called Kobot. Its own uninstaller removes the old
; program and, because it runs silently, keeps the data. Taltho takes that over at its first start.
!macro RemoveOldName NAME
  ReadRegStr $4 HKCU "Software\${NAME}" "InstallDir"
  StrCmp $4 "" old_name_done_${NAME}
  IfFileExists "$4\uninstall.exe" 0 old_name_done_${NAME}
  ReadRegStr $5 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  DetailPrint "$(OldName)"
  ; "_?=" makes it wait until the old program is really gone; it cannot remove itself then.
  ExecWait '"$4\uninstall.exe" /S _?=$4' $3
  StrCmp $3 "0" +2
  Abort "$(CloseOld)"
  Delete "$4\uninstall.exe"
  RMDir "$4"
  ; Leaves the wish to start with Windows for Taltho, which replaces this entry.
  StrCmp $5 "" old_name_done_${NAME}
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}" $5
old_name_done_${NAME}:
!macroend

Section "Taltho" SecMain
  SetShellVarContext current
  !insertmacro StopInstalledTaltho ""
  !insertmacro RemoveOldName "Kobot"
  RMDir /r "$INSTDIR\web"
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
  DetailPrint "$(WebDownload)"
  ExecWait '"$INSTDIR\MicrosoftEdgeWebView2Setup.exe" /silent /install' $3
  DetailPrint "$(WebFinish)"
webview_ok:
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  !insertmacro StopInstalledTaltho "un."
  Delete "$SMPROGRAMS\Taltho\Taltho.lnk"
  Delete "$SMPROGRAMS\Taltho\Uninstall Taltho.lnk"
  RMDir "$SMPROGRAMS\Taltho"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taltho"
  DeleteRegKey HKCU "Software\Taltho"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Taltho"
  IfSilent keep_data
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(un.Erase)" IDNO keep_data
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
