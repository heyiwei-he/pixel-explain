#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成可直接分发的发行压缩包：release/pixel-explain-v<version>.zip
仅使用 Python 标准库；运行：python scripts/pack-release.py（或 npm run pack:release）

打包内容：源码、配置、素材、字体与 OFL 许可、示例、文档、截图、成片（out/*.mp4、out/themes/showcase-*.mp4 与 out/portrait/showcase-*.mp4）、脚本、网页工作台 web/。
排除内容：node_modules/、build/、release/、.git/、public/generated/、public/assets/（均可再生），以及网页工作台本地冒烟导出 out/web-* 与 out/*--*.mp4（含 9:16 的 out/*--*--9x16.mp4）。
"""
import json
import os
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
VERSION = pkg["version"]
OUT_DIR = ROOT / "release"
OUT = OUT_DIR / f"pixel-explain-v{VERSION}.zip"

EXCLUDE_DIRS = {"node_modules", "build", "release", ".git", "__pycache__", ".idea", ".vscode"}
EXCLUDE_PREFIXES = {("public", "generated"), ("public", "assets")}
EXCLUDE_NAMES = {".DS_Store", "Thumbs.db"}
EXCLUDE_SUFFIXES = (".log", ".pyc", ".tmp")

REQUIRED = [
    "README.md",
    "使用指南.md",
    "CHANGELOG.md",
    "THIRD_PARTY_NOTICES.md",
    "LICENSE",
    "package.json",
    "package-lock.json",
    "scripts/script-cli.mjs",
    "scripts/render.mjs",
    "scripts/theme-check.mjs",
    "scripts/web.mjs",
    "scripts/lib/preview-core.mjs",
    "scripts/lib/scene-registry.mjs",
    "scripts/test-cli.mjs",
    "scripts/test-scene-nav.mjs",
    "scripts/test-voice-preview.mjs",
    "scripts/test-export-cancel.mjs",
    "scripts/test-fixtures/cancel-render-fixture.mjs",
    "scripts/release-check.mjs",
    "scripts/pack-release.py",
    "web/index.html",
    "web/styles.css",
    "web/app.js",
    "public/voice-previews/zh-CN-YunxiNeural.mp3",
    "public/voice-previews/zh-CN-XiaoxiaoNeural.mp3",
    "public/voice-previews/zh-CN-YunjianNeural.mp3",
    "public/voice-previews/zh-CN-XiaoyiNeural.mp3",
    "public/voice-previews/zh-CN-YunyangNeural.mp3",
    "config/themes.json",
    "config/theme-packs.json",
    "config/aspects.json",
    "config/limits.json",
    "config/scene-types.json",
    "examples/example.json",
    "examples/minimal.json",
    "examples/quickstart.json",
    "examples/portrait.json",
    "examples/showcase.json",
    "examples/theme-stress.json",
    "examples/schema.json",
    "assets/manifest.json",
    "public/fonts/PressStart2P-Regular.ttf",
    "public/fonts/FusionPixel-12px-Proportional-zh_hans.ttf",
    "public/fonts/Inter-Variable.ttf",
    "public/fonts/InterTight-Variable.ttf",
    "public/fonts/JetBrainsMono-Variable.ttf",
    "public/fonts/VT323-Regular.ttf",
    "public/fonts/ArchitectsDaughter-Regular.ttf",
    "docs/screenshots/01_section_title.png",
    "docs/screenshots/05_theme_dark_keynote.png",
    "docs/screenshots/06_theme_whiteboard.png",
    "docs/screenshots/07_theme_ascii_crt.png",
    "docs/screenshots/08_summary_pixel.png",
    "docs/screenshots/web-studio-pixel.png",
    "docs/screenshots/web-studio-dark-keynote.png",
    "docs/screenshots/web-studio-whiteboard.png",
    "docs/screenshots/web-studio-ascii-crt.png",
    "docs/screenshots/web-studio-portrait-pixel.png",
    "docs/screenshots/web-studio-portrait-dark-keynote.png",
    "docs/screenshots/web-studio-voice-preview-pixel.png",
    "docs/screenshots/web-studio-voice-preview-dark-keynote.png",
    "docs/screenshots/09_portrait_pixel_grid_orange.png",
    "docs/screenshots/10_portrait_dark_keynote.png",
    "docs/screenshots/11_portrait_whiteboard.png",
    "docs/screenshots/12_portrait_ascii_crt.png",
    "docs/style-tests/REPORT.md",
    "docs/style-tests/ffprobe.txt",
    "docs/style-tests/PORTRAIT-REPORT.md",
    "docs/style-tests/ffprobe-portrait.txt",
    "out/example.mp4",
    "out/minimal.mp4",
    "out/minimal-mint.mp4",
    "out/themes/showcase-pixel_grid_orange.mp4",
    "out/themes/showcase-dark_keynote.mp4",
    "out/themes/showcase-whiteboard.mp4",
    "out/themes/showcase-ascii_crt.mp4",
    "out/portrait/showcase-pixel_grid_orange.mp4",
    "out/portrait/showcase-dark_keynote.mp4",
    "out/portrait/showcase-whiteboard.mp4",
    "out/portrait/showcase-ascii_crt.mp4",
]


def is_local_export(rel: Path) -> bool:
    """网页工作台本地冒烟导出（out/web-*、out/<名称>--<主题>*.mp4）不进发行包。"""
    if len(rel.parts) != 2 or rel.parts[0] != "out":
        return False
    name = rel.parts[1]
    return name.startswith("web-") or "--" in name


def main() -> int:
    missing = [r for r in REQUIRED if not (ROOT / r).is_file()]
    if missing:
        print(f"✗ 缺少必需文件，无法打包：{', '.join(missing)}")
        return 1

    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        rel_dir = Path(dirpath).relative_to(ROOT)
        kept_dirs = []
        for d in sorted(dirnames):
            parts = rel_dir.parts + (d,)
            if d in EXCLUDE_DIRS:
                continue
            if len(parts) >= 2 and (parts[0], parts[1]) in EXCLUDE_PREFIXES:
                continue
            kept_dirs.append(d)
        dirnames[:] = kept_dirs
        for fn in sorted(filenames):
            if fn in EXCLUDE_NAMES or fn.endswith(EXCLUDE_SUFFIXES):
                continue
            p = Path(dirpath) / fn
            if p.is_symlink() or not p.is_file():
                continue
            rel = p.relative_to(ROOT)
            if is_local_export(rel):
                continue
            files.append(rel)
    files.sort(key=lambda p: p.as_posix())

    OUT_DIR.mkdir(exist_ok=True)
    tmp = OUT.with_suffix(".zip.tmp")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in files:
            arcname = (Path("pixel-explain") / rel).as_posix()
            z.write(ROOT / rel, arcname)
    os.replace(tmp, OUT)

    size_mb = OUT.stat().st_size / 1024 / 1024
    print(f"✓ 已生成发行包  {OUT.relative_to(ROOT).as_posix()}")
    print(f"  {len(files)} 个文件 · {size_mb:.2f} MB · 版本 v{VERSION}")
    print("  已排除：node_modules/、build/、release/、public/generated/、public/assets/（均可再生）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
