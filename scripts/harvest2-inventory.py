#!/usr/bin/env python3
"""Harvest 2.0 — inventory all pine files from the NEW licensed public sources.

Differs from harvest-inventory.py (round 1): new repo set (casoon v6 refresh,
JoelPasapera v6, mitchell-917 lab, xtr, tsb refresh…), excludes GPL / CC-NC /
unlicensed repos, and EXCLUDES titles already shipped in the round-1 catalog
(web.ts) so every inventory candidate is genuinely new.

Outputs tool-results/harvest2-inventory.json
"""
import json
import os
import re

ROOT = "/tmp/pinemin2"

REPOS = {
    "casoon-pine-scripts": {"url": "https://github.com/casoon/pine-scripts", "author": "WavesUnchained / casoon", "license": "MIT"},
    "pinescript-strategies": {"url": "https://github.com/Alorse/pinescript-strategies", "author": "Alorse", "license": "MPL-2.0 (file headers)"},
    "thestrat-suite": {"url": "https://github.com/345-strategies/thestrat-suite", "author": "345 Strategies", "license": "MPL-2.0"},
    "tradingview-pinescript-lab": {"url": "https://github.com/mitchell-917/tradingview-pinescript-lab", "author": "mitchell-917", "license": "MIT"},
    "tradingview-pine-scripts": {"url": "https://github.com/piecioshka/tradingview-pine-scripts", "author": "Piotr Kowalski", "license": "MIT"},
    "Quant-Edge-Indicators": {"url": "https://github.com/Ahmed-GoCode/Quant-Edge-Indicators", "author": "Ahmed (Quant-Edge)", "license": "MPL-2.0"},
    "CT-Pine-Scripts": {"url": "https://github.com/chris-c-thomas/CT-Pine-Scripts", "author": "Chris Thomas", "license": "MIT"},
    "tsb-strategies": {"url": "https://github.com/TradingSignalBot/tradingview-strategies", "author": "TradingSignalBot", "license": "MIT"},
    "Strategies-in-Pine-Script-v6": {"url": "https://github.com/JoelPasapera/Strategies-in-Pine-Script-v6", "author": "Joel Pasapera", "license": "Apache-2.0"},
    "quant-pine": {"url": "https://github.com/LouisLetcher/quant-pine", "author": "Louis Letcher", "license": "MIT"},
    "pinescript-contra-pivot-supertrend-fade-strategy": {"url": "https://github.com/jayadevrana/pinescript-contra-pivot-supertrend-fade-strategy", "author": "Jayadev Rana", "license": "MIT"},
}

TITLE_RE = re.compile(r'(?:indicator|strategy|library)\s*\(\s*"([^"]+)"')
VER_RE = re.compile(r"//\s*@version\s*=\s*(\d)")

# titles already shipped in the round-1 web catalog — never re-ship
SHIPPED = set()
web_ts = "/home/z/my-project/src/lib/pinewasm/scripts/web.ts"
code = open(web_ts, encoding="utf-8").read()
for m in re.finditer(r'name:\s*"([^"]+)"', code):
    SHIPPED.add(m.group(1).strip().lower())

items = []
for repo_dir, meta in REPOS.items():
    base = os.path.join(ROOT, repo_dir)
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
                src = open(full, encoding="utf-8", errors="replace").read()
            except OSError:
                continue
            rel = os.path.relpath(full, base)
            ver_m = VER_RE.search(src)
            title_m = TITLE_RE.search(src)
            kind = "library" if re.search(r"^\s*library\s*\(", src, re.M) else ("strategy" if re.search(r"^\s*strategy\s*\(", src, re.M) else ("indicator" if re.search(r"^\s*indicator\s*\(", src, re.M) else "unknown"))
            has_custom_import = bool(re.search(r"^\s*import\s+\w+/", src, re.M))
            title = title_m.group(1) if title_m else fn.rsplit(".", 1)[0]
            items.append({
                "repo": repo_dir,
                "repoUrl": meta["url"],
                "author": meta["author"],
                "license": meta["license"],
                "path": rel,
                "file": os.path.join(repo_dir, rel),
                "title": title,
                "kind": kind,
                "version": int(ver_m.group(1)) if ver_m else None,
                "bytes": len(src.encode("utf-8")),
                "customImport": has_custom_import,
                "alreadyShipped": title.strip().lower() in SHIPPED,
            })

os.makedirs("tool-results", exist_ok=True)
with open("tool-results/harvest2-inventory.json", "w") as f:
    json.dump(items, f, indent=1)

by_repo = {}
for i in items:
    by_repo.setdefault(i["repo"], {"total": 0, "strategy": 0, "indicator": 0, "shipped": 0})["total"] += 1
    if i["kind"] == "strategy":
        by_repo[i["repo"]]["strategy"] += 1
    if i["kind"] == "indicator":
        by_repo[i["repo"]]["indicator"] += 1
    if i["alreadyShipped"]:
        by_repo[i["repo"]]["shipped"] += 1

print(f"{len(items)} pine files inventoried from {len(REPOS)} licensed repos")
for r, s in sorted(by_repo.items(), key=lambda kv: -kv[1]["total"]):
    print(f"  {s['total']:4d} total {s['strategy']:4d} strat {s['indicator']:4d} ind  (already-shipped {s['shipped']:3d})  {r}")
fresh = [i for i in items if i["kind"] in ("strategy", "indicator") and not i["customImport"] and not i["alreadyShipped"]]
print(f"\nfresh candidates (no custom import, not shipped): {len(fresh)} "
      f"(strategies {sum(1 for i in fresh if i['kind']=='strategy')}, indicators {sum(1 for i in fresh if i['kind']=='indicator')})")
