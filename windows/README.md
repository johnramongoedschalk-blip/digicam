# Windows Section

This folder is set aside for the Windows build, installer/portable `.exe` packaging scripts, icons (`.ico`), and Windows-specific release notes.

## Shared App Source

The shared Electron app lives in [`../app/`](../app/):
- `app/main.js` — Electron main process (Windows + macOS)
- `app/preload.js` — IPC bridge (`osHost` + `dcHost`)
- `app/standalone.js` / `app/standalone.css` / `app/index.html` — frameless transparent camera shell
- `app/apps/photobooth.js` / `app/apps/photobooth.css` / `app/apps/animal-friends.js` — camera UI, shaders, effects, Animal Friends, video recording

## For Simon (`simon-bit23`)

Drop your Windows packaging scripts, `icon.ico`, NSIS/portable config, or Windows build artifacts / workflow here, and update the Windows download link in `docs/index.html` and the root `README.md` once a Windows release is published!
