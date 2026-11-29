#!/usr/bin/env python3
"""Inventory all harvested pine files: title, version, kind, size, provenance.

Outputs tool-results/web-pine-inventory.json
"""
import json
import os
import re
import subprocess

ROOT = "/tmp/pinemin"

REPOS = {
    "CT-Pine-Scripts": {"url": "https://github.com/chris-c-thomas/CT-Pine-Scripts", "author": "Chris Thomas", "license": "MIT"},
    "pine-scripts": {"url": "https://github.com/casoon/pine-scripts", "author": "WavesUnchained / casoon", "license": "MIT"},
    "Quant-Edge-Indicators": {"url": "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators", "author": "Ahmed (Quant-Edge)", "license": "MPL-2.0"},
    "tradingview-strategies": {"url": "https://github.com/TradingSignalBot/tradingview-strategies", "author": "TradingSignalBot", "license": "MIT"},
    "tradingview-pine-scripts": {"url": "https://github.com/piecioshka/tradingview-pine-scripts", "author": "Piotr Kowalski", "license": "MIT"},
    "pinescript-contra-pivot-supertrend-fade-strategy": {"url": "https://github.com/jayadevrana/pinescript-contra-pivot-supertrend-fade-strategy", "author": "Jayadev Rana", "license": "MIT"},
    "thestrat-suite": {"url": "https://github.com/345-strategies/thestrat-suite", "author": "345 Strategies", "license": "MPL-2.0"},
    "Alorse/pinescript-strategies": {"url": "https://github.com/Alorse/pinescript-strategies", "author": "Alorse", "license": "none (concept-only)"},
    "s4mn0v/pinescript": {"url": "https://github.com/s4mn0v/pinescript", "author": "s4mn0v", "license": "none (concept-only)"},
    "quant-pine": {"url": "https://github.com/LouisLetcher/quant-pine", "author": "Louis Letcher", "license": "none (concept-only)"},
    "hiPirate/TradingView": {"url": "https://github.com/hiPirate/TradingView", "author": "hiPirate", "license": "none (concept-only)"},
    "Salikha003/PineScripts": {"url": "https://github.com/Salikha003/PineScripts", "author": "Salikha003", "license": "none (concept-only)"},
    "AGuyNamedDJ/TradingView-Scripts-1": {"url": "https://github.com/AGuyNamedDJ/TradingView-Scripts-1", "author": "AGuyNamedDJ", "license": "none (concept-only)"},
}

TITLE_RE = re.compile(r'(?:indicator|strategy|library)\s*\(\s*"([^"]+)"')
VER_RE = re.compile(r"//\s*@version\s*=\s*(\d)")

items = []
for repo_dir, meta in REPOS.items():
    base = os.path.join(ROOT, repo_dir.split("/")[-1])
    if not os.path.isdir(base):
        continue
    for dirpath, _dirnames, filenames in os.walk(base):
        if ".git" in dirpath:
            continue
        for fn in filenames:
            if not (fn.endswith(".pine") or fn.endswith(".pinescript") or fn.endswith(".ps")):
                continue
            full = os.path.join(dirpath, fn)
            try:
                code = open(full, encoding="utf-8", errors="replace").read()
            except OSError:
                continue
            rel = os.path.relpath(full, base)
            ver_m = VER_RE.search(code)
            title_m = TITLE_RE.search(code)
            kind = "library" if re.search(r"^\s*library\s*\(", code, re.M) else ("strategy" if re.search(r"^\s*strategy\s*\(", code, re.M) else ("indicator" if re.search(r"^\s*indicator\s*\(", code, re.M) else "unknown"))
            has_custom_import = bool(re.search(r"^\s*import\s+\w+/", code, re.M))
            items.append({
                "repo": repo_dir,
                "repoUrl": meta["url"],
                "author": meta["author"],
                "license": meta["license"],
                "path": rel,
                "file": os.path.join(repo_dir.split("/")[-1], rel),
                "title": title_m.group(1) if title_m else fn.rsplit(".", 1)[0],
                "version": ver_m.group(1) if ver_m else None,
                "kind": kind,
                "bytes": len(code),
                "lines": code.count("\n") + 1,
                "customImport": has_custom_import,
            })

with open("tool-results/web-pine-inventory.json", "w") as f:
    json.dump(items, f, indent=2)

print(f"total files: {len(items)}")
from collections import Counter
print("by kind:", dict(Counter(i["kind"] for i in items)))
print("by version:", dict(Counter(i["version"] for i in items)))
ok = [i for i in items if i["kind"] in ("strategy", "indicator") and not i["customImport"] and i["bytes"] < 48000]
print(f"\ntestable (strat+ind, no custom imports, <48KB): {len(ok)}")
print("  strategies:", sum(1 for i in ok if i["kind"] == "strategy"))
print("  indicators:", sum(1 for i in ok if i["kind"] == "indicator"))
