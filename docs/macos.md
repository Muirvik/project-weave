# Taltho on macOS

Taltho runs on Apple Silicon Macs (macOS 13 and newer) as a native desktop app (`Taltho.app`) distributed in a disk image (`Taltho-<version>-arm64.dmg`).

## Installing

1. Open `Taltho-<version>-arm64.dmg` and drag **Taltho** into **Applications**.
2. Because this build is not notarized with an Apple Developer certificate yet, macOS Gatekeeper can warn on first launch. Right-click `Taltho.app` and choose **Open**, or allow it under *System Settings > Privacy & Security*.
3. Choose whether to connect to an existing Taltho server or run Taltho locally on this Mac with full rights.

## Data and settings

- Desktop settings: `~/Library/Application Support/taltho-desktop/config.json`
- Local server data: `~/Library/Application Support/Taltho/`
- Start at login (optional): `~/Library/LaunchAgents/io.taltho.desktop.plist`
- Shielded mode with Docker Desktop is not tested on macOS yet and is disabled in the wizard.

## Building from source

From a macOS machine with Xcode Command Line Tools and Rust (`rustup`) installed (and `web/dist` already built):

```sh
bash packaging/macos/build.sh
```

The script checks the web bundle for stale sources, verifies the app signature and runs `hdiutil verify` on the disk image. Use a new `TALTHO_MAC_OUT` directory to keep earlier builds intact.

The app bundle (`Taltho.app`) and disk image (`Taltho-<version>-arm64.dmg`) are written to `.test/macos-build/` (or `TALTHO_MAC_OUT`).
