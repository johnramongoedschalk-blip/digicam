#!/usr/bin/env python3
import argparse
import hashlib
import json
import os
import plistlib
import shutil
import struct
import subprocess
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_SRC = os.path.join(ROOT, "app")
RUNTIME_APP = os.path.join(ROOT, "build", "mac-runtime", "Digi Cam.app")
ELECTRON_FALLBACK = os.path.join(ROOT, "node_modules", "electron", "dist", "Electron.app")
ENTITLEMENTS = os.path.join(ROOT, "build", "entitlements.mac.plist")
ICON_ICNS = os.path.join(ROOT, "build", "icon.icns")
DMG_ASSETS = os.path.join(ROOT, "build", "dmg-assets")
DIST_DIR = os.path.join(ROOT, "dist")
OUT_APP = os.path.join(DIST_DIR, "Digi Cam.app")
OUT_DMG = os.path.join(DIST_DIR, "Digi Cam.dmg")
ROOT_DMG = os.path.join(ROOT, "Digi Cam.dmg")


def pack_asar(src_dir: str, out_asar: str) -> str:
    """Pack src_dir into an ASAR archive and return SHA-256 hex digest of the header JSON."""
    file_blobs = []
    offset = 0

    def walk_dir(d: str) -> dict:
        nonlocal offset
        files = {}
        for name in sorted(os.listdir(d)):
            if name in (".DS_Store", "__MACOSX"):
                continue
            full = os.path.join(d, name)
            if os.path.isdir(full):
                files[name] = walk_dir(full)
            elif os.path.isfile(full):
                with open(full, "rb") as f:
                    data = f.read()
                size = len(data)
                files[name] = {"size": size, "offset": str(offset)}
                file_blobs.append(data)
                offset += size
        return {"files": files}

    header_obj = walk_dir(src_dir)
    header_json = json.dumps(header_obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    header_hash = hashlib.sha256(header_json).hexdigest()

    json_len = len(header_json)
    aligned_len = (json_len + 3) & ~3
    pad = b"\x00" * (aligned_len - json_len)
    pickle2_payload_size = 4 + aligned_len
    pickle1_size = 4 + pickle2_payload_size

    os.makedirs(os.path.dirname(out_asar), exist_ok=True)
    with open(out_asar, "wb") as out:
        out.write(struct.pack("<IIII", 4, pickle1_size, pickle2_payload_size, json_len))
        out.write(header_json)
        out.write(pad)
        for blob in file_blobs:
            out.write(blob)

    return header_hash


def run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=check, text=True)


def sign_bundle(app_path: str) -> None:
    frameworks = os.path.join(app_path, "Contents", "Frameworks")
    if os.path.isdir(frameworks):
        # Sign helpers and nested frameworks inside-out first
        for root_dir, dirs, files in os.walk(frameworks):
            for f in files:
                fp = os.path.join(root_dir, f)
                if f == "chrome_crashpad_handler" or fp.endswith(".dylib"):
                    run(["codesign", "--force", "--sign", "-", fp])
        for entry in sorted(os.listdir(frameworks)):
            ep = os.path.join(frameworks, entry)
            if entry.endswith(".framework"):
                run(["codesign", "--force", "--sign", "-", ep])
        for entry in sorted(os.listdir(frameworks)):
            ep = os.path.join(frameworks, entry)
            if entry.endswith(".app"):
                run(["codesign", "--force", "--sign", "-", "--entitlements", ENTITLEMENTS, ep])
    run(["codesign", "--force", "--sign", "-", "--entitlements", ENTITLEMENTS, app_path])
    run(["codesign", "--verify", "--deep", "--strict", app_path])


def build_app() -> str:
    os.makedirs(DIST_DIR, exist_ok=True)
    base = RUNTIME_APP if os.path.isdir(RUNTIME_APP) else ELECTRON_FALLBACK
    if not os.path.isdir(base):
        raise SystemExit(
            f"Missing macOS Electron runtime at {RUNTIME_APP} or {ELECTRON_FALLBACK}. Run 'npm install' first."
        )

    if os.path.exists(OUT_APP):
        shutil.rmtree(OUT_APP)
    shutil.copytree(base, OUT_APP, symlinks=True)

    # Ensure icon is in place
    res_dir = os.path.join(OUT_APP, "Contents", "Resources")
    if os.path.isfile(ICON_ICNS):
        shutil.copy2(ICON_ICNS, os.path.join(res_dir, "icon.icns"))

    # Remove default Electron app if fallback was used
    default_asar = os.path.join(res_dir, "default_app.asar")
    if os.path.exists(default_asar):
        os.remove(default_asar)

    asar_path = os.path.join(res_dir, "app.asar")
    header_hash = pack_asar(APP_SRC, asar_path)

    pkg_path = os.path.join(APP_SRC, "package.json")
    with open(pkg_path, "r", encoding="utf-8") as f:
        app_version = json.load(f).get("version", "1.0.0")

    plist_path = os.path.join(OUT_APP, "Contents", "Info.plist")
    with open(plist_path, "rb") as f:
        plist = plistlib.load(f)

    plist["CFBundleDisplayName"] = "Digi Cam"
    plist["CFBundleName"] = "Digi Cam"
    plist["CFBundleIdentifier"] = "com.bertstudio.digicam"
    plist["CFBundleShortVersionString"] = app_version
    plist["CFBundleVersion"] = app_version
    plist["CFBundleIconFile"] = "icon.icns"
    plist["NSCameraUsageDescription"] = "Digi Cam uses your camera to take photos."
    plist["NSMicrophoneUsageDescription"] = "Digi Cam uses your microphone when it films videos."
    plist["ElectronAsarIntegrity"] = {
        "Resources/app.asar": {
            "algorithm": "SHA256",
            "hash": header_hash,
        }
    }
    with open(plist_path, "wb") as f:
        plistlib.dump(plist, f)

    sign_bundle(OUT_APP)
    print(f"Built and signed: {OUT_APP} (asar sha256={header_hash})")
    return OUT_APP


def build_dmg(app_path: str) -> str:
    rw_dmg = os.path.join(DIST_DIR, "Digi Cam.rw.dmg")
    for p in (rw_dmg, OUT_DMG):
        if os.path.exists(p):
            os.remove(p)

    with tempfile.TemporaryDirectory(prefix="digicam-dmg-stage-") as stage:
        shutil.copytree(app_path, os.path.join(stage, "Digi Cam.app"), symlinks=True)
        os.symlink("/Applications", os.path.join(stage, "Applications"))
        readme = os.path.join(DMG_ASSETS, "If it won't open.txt")
        if os.path.isfile(readme):
            shutil.copy2(readme, os.path.join(stage, "If it won't open.txt"))
        for hidden in (".background.tiff", ".VolumeIcon.icns", ".DS_Store"):
            src = os.path.join(DMG_ASSETS, hidden)
            if os.path.isfile(src):
                shutil.copy2(src, os.path.join(stage, hidden))

        run([
            "hdiutil", "create",
            "-volname", "Digi Cam",
            "-srcfolder", stage,
            "-ov", "-format", "UDRW",
            "-fs", "HFS+",
            rw_dmg,
        ])

    # Set custom volume icon flag on RW image if possible
    mnt = tempfile.mkdtemp(prefix="digicam-dmg-mnt-")
    try:
        run(["hdiutil", "attach", rw_dmg, "-mountpoint", mnt, "-nobrowse"])
        vol_icon = os.path.join(mnt, ".VolumeIcon.icns")
        if os.path.isfile(vol_icon) and shutil.which("SetFile"):
            run(["SetFile", "-a", "C", mnt], check=False)
            run(["SetFile", "-a", "V", vol_icon], check=False)
        for hidden in (".background.tiff", ".DS_Store"):
            hp = os.path.join(mnt, hidden)
            if os.path.isfile(hp) and shutil.which("SetFile"):
                run(["SetFile", "-a", "V", hp], check=False)
        time.sleep(1)
    finally:
        for _ in range(5):
            res = subprocess.run(["hdiutil", "detach", mnt], text=True)
            if res.returncode == 0:
                break
            time.sleep(1)
        shutil.rmtree(mnt, ignore_errors=True)

    run([
        "hdiutil", "convert", rw_dmg,
        "-format", "UDZO",
        "-imagekey", "zlib-level=9",
        "-o", OUT_DMG,
    ])
    os.remove(rw_dmg)
    shutil.copy2(OUT_DMG, ROOT_DMG)
    print(f"Built DMG: {OUT_DMG} (and copied to {ROOT_DMG})")
    return OUT_DMG


def main() -> None:
    ap = argparse.ArgumentParser(description="Build Digi Cam macOS .app and optional .dmg")
    ap.add_argument("--dmg", action="store_true", help="Also build Digi Cam.dmg")
    args = ap.parse_args()
    app_path = build_app()
    if args.dmg:
        build_dmg(app_path)


if __name__ == "__main__":
    main()
