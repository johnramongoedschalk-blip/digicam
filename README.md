# Digi Cam

A standalone retro digital camera app for macOS and Windows. The window is the camera itself — frameless, transparent around the body, with click-through margins, live WebGL filters, LUT film looks, digital/aero presets, face stickers, green-screen cutouts, 3D Animal Friends, 4-strip & 2x2 4-grid photobooth shots (with per-square filter combos), and video recording.

**Website:** https://johnramongoedschalk-blip.github.io/digicam/

## Downloads

- **macOS (Apple Silicon + Intel Universal):** Download `Digi-Cam-Mac.dmg` from [Releases](https://github.com/johnramongoedschalk-blip/digicam/releases/latest)
- **Windows:** Coming in [`windows/`](windows/) (maintained by `@simon-bit23`)

### macOS First Launch

1. Open `Digi-Cam-Mac.dmg` and drag **Digi Cam** into **Applications**.
2. Open **Digi Cam**. If macOS says it cannot verify the developer, go to **System Settings > Privacy & Security**, scroll down, and click **Open Anyway**.
3. If macOS says the app "is damaged and can't be opened", remove the download quarantine flag in Terminal:
   ```sh
   xattr -cr "/Applications/Digi Cam.app"
   ```
4. Allow **Camera** and **Microphone** access when prompted. Photos and videos save automatically to `~/Pictures/Digi Cam` (or any custom folder chosen in Settings `⚙`).

## Controls

| Button / Key | Action |
|---|---|
| Shutter / `Space` | Take photo, start/stop 4-strip or 4-grid, start/stop video |
| `✕` / Power (yellow) | Close Digi Cam |
| `⚙` | Open Settings (choose custom Save Folder, open folder, or toggle Max Fit size) |
| `⤢` | Toggle Max Fit (expand camera to fill screen while keeping its shape) |
| Mode dial | Switch between Single, 4-Strip, 4-Grid, and Video |
| `FUNC./SET` / `Enter` | Open 3x3 live effects grid (including `DIGICAM`, `AERO`, and `4-MIX` presets) |
| Wheel left/right / Arrow keys / Scroll | Cycle effects or navigate menus and playback |
| Wheel down | Cycle self-timer (Off, 3s, 5s, 10s) |
| `MENU` | Open menu (Mode, Self-timer, Effect, 4-Shot Mix, Save folder) |
| Play button | Playback gallery (drag any photo/video directly to Desktop) |
| Print/Share button | Show in folder or delete photo |
| `DISP.` | Toggle on-screen HUD |
| `Ctrl+Shift+P` / `Cmd+Shift+P` | Animal Friends Pose Mode |

## Repository Structure

```text
app/        Shared Electron source (main.js, preload.js, standalone.js, apps/, assets/, vendor/)
build/      macOS entitlements, app icon, and DMG background assets
scripts/    macOS build and DMG packaging scripts
windows/    Windows build configs and installers (for simon-bit23)
docs/       GitHub Pages site
```

## Building on macOS

```sh
npm install
npm run build:dmg
```

This packs `app/` into `app.asar`, updates `ElectronAsarIntegrity`, ad-hoc signs `dist/Digi Cam.app` with camera/microphone entitlements, and packages `dist/Digi Cam.dmg`.
