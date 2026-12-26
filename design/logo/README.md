# Project Weave logo

The mark is the weave: two interlaced threads crossing over each other, with a dot at the crossing, as in [`weave-mark.svg`](weave-mark.svg) and [`knot.svg`](knot.svg). The dark tile is `#171419`, the amber thread is `#D9944A`, the light thread is `#EEE6DB`, and the ink mark is `#1D1815`.

These files aren't under the repository's MIT license. They're Muirvik's, all rights reserved ([LICENSE.md](LICENSE.md)), and [TRADEMARKS.md](../../TRADEMARKS.md) says how the upstream loom name and logo can be used. Project Weave uses its own name and logo and is not affiliated with or endorsed by Aaen Studios.

| File | What it is |
|---|---|
| [`weave-mark.svg`](weave-mark.svg) | The mark with its dark tile, on a 64 x 64 grid. The source for every PNG below. |
| [`knot.svg`](knot.svg) | The mark as two strokes on a 32 x 32 grid, in `currentColor`: gap stroke, under-stroke, over-stroke. Used by the desktop app and the setup drawing. |
| `png/light-<size>.png` | The mark in ink (`#1D1815`) on transparent, for light backgrounds. 16 to 1024 px. |
| `png/dark-<size>.png` | The mark in `#EEE6DB` on transparent, for dark backgrounds. 16 to 1024 px. |
| `png/app-<size>.png` | The dark app icon: the two threads on a dark rounded square. 16 to 1024 px. |
| `png/app-light-<size>.png` | The light app icon: the mark in ink on a white rounded square with a hairline edge. 16 to 1024 px. |
| `png/app-auto-<size>.png` | The App icon setting's Automatic: the light app icon above the diagonal and the dark one below it. 64, 128 and 256 px. |
| [`app.ico`](app.ico) | The Windows icon: the dark app icon at 16, 24, 32, 48, 64, 128 and 256 px. |
| [`app-light.ico`](app-light.ico) | The Windows icon: the light app icon at the same sizes. |
| [`wordmark.svg`](wordmark.svg) | The wordmark, "weave" in geometric block letterforms in `currentColor`, in the same 2122 x 722 box as upstream so `desktop/setup/src/draw.rs` aligns it with the knot. `scripts/wordmark.calx` still makes the upstream "loom" wordmark and is not used for this file. |
| [`banner-light.svg`](banner-light.svg), [`banner-dark.svg`](banner-dark.svg) | The mark and the words "Project Weave" side by side, in ink for light backgrounds and in `#EEE6DB` for dark ones. The README's top. |
| [`loom.icon`](loom.icon) | The Mac icon for macOS 26 and later, as Icon Composer keeps it: white with the mark in ink, and in dark mode near black with the mark in light. `scripts/mac.calx` compiles it with actool into the app's `Assets.car`. The folder keeps the upstream name because `scripts/mac.calx` points at it. |
| [`app-light.icns`](app-light.icns) | The light Mac icon: the light app icon inset on Apple's grid (824 of 1024 px), 16 to 1024 px. Older macOS shows it. |
| [`app.icns`](app.icns) | The dark Mac icon, the same way. |
| [`ios/AppIcon.appiconset`](ios/AppIcon.appiconset) | The iPhone icon at 1024 px, for Xcode: the light app icon as an opaque square, the mark alone in light for dark mode, and in gray for tinted. |
| [`ios/AppIcon-Light.appiconset`](ios/AppIcon-Light.appiconset), [`ios/AppIcon-Dark.appiconset`](ios/AppIcon-Dark.appiconset) | The iPhone's alternate icons: the light and the dark app icon as opaque squares. |

**Which icon shows.** The light one, unless the theme is dark. The desktop app's Settings, Appearance, App icon is Automatic, Light or Dark. Automatic follows the theme, which follows the system's unless it's changed in Settings.

The PNGs were generated from `weave-mark.svg` with a pure-Python rasterizer (no external converter was available on the build host). `calx scripts/icons.calx` can regenerate the app icons, `.ico` files, `.icns` files and the iPhone sets from `png/app-1024.png`, `png/light-1024.png` and `png/dark-1024.png`, so those three are the source of truth for the icon sets.

## Drawing it

- **One stroke weight**: 5.5 on the 64 grid, round caps, two cubic threads crossing at the centre dot.
- **The crossing:** the amber thread passes over the light thread. In `knot.svg` the gap stroke cuts the under-stroke so the over-stroke reads on any background.
- **Beside the wordmark** the mark is drawn at 1/1.2 the size it would have alone, so its top sits on the word's top and its line on the baseline, as `desktop/setup/src/draw.rs` does.
