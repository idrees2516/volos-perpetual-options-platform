#!/usr/bin/env python3
"""Firecrawl search — find popular Pine v6 strategy sources on the web.

Saves results (url/title/description) to tool-results/firecrawl-search.json.
Key comes from FIRECRAWL_KEY env — never hardcoded.
"""
import json
import os
import sys
import urllib.request

KEY = os.environ.get("FIRECRAWL_KEY")
if not KEY:
    sys.exit("FIRECRAWL_KEY not set")

QUERIES = [
    "best TradingView open source Pine Script v6 strategy backtested",
    "pine script v6 strategy site:tradingview.com open source",
    "profitable tradingview strategy pine script source code 2025",
    "pine script v6 strategy github backtest",
    "EMA ribbon squeeze strategy pine script v6 source",
]

def search(query: str, limit: int = 8):
    req = urllib.request.Request(
        "https://api.firecrawl.dev/v2/search",
        data=json.dumps({"query": query, "limit": limit}).encode(),
        headers={
            "Authorization": f"Bearer {KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read().decode())

all_hits = []
for q in QUERIES:
    try:
        res = search(q)
        hits = res.get("data", {}).get("web", [])
        print(f"[{len(hits)}] {q}")
        for h in hits:
            all_hits.append({"query": q, "url": h.get("url"), "title": h.get("title"), "description": (h.get("description") or "")[:300]})
    except Exception as e:  # noqa: BLE001
        print(f"FAIL {q}: {e}")

os.makedirs("tool-results", exist_ok=True)
with open("tool-results/firecrawl-search.json", "w") as f:
    json.dump(all_hits, f, indent=2)
print(f"\ntotal hits: {len(all_hits)}")
