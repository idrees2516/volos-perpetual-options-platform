#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# omniroute-free-setup.sh — one-command free-AI gateway for VolOS.
#
# Installs and runs OmniRoute (https://github.com/cheaper-inference/OmniRoute)
# fully inside <repo>/omniroute-home (gitignored) so provider connections and
# API keys survive sandbox restarts, then wires the project .env to it.
#
# Free route used: cloudflare-playground (no upstream key, $0) which exposes
# GLM-5.2, Kimi K2.7, GPT-OSS-120B, DeepSeek V4 … behind model "auto".
#
# Idempotent: safe to re-run any time (after a restart just re-run it).
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OMNI_HOME="$ROOT/omniroute-home"
NPM_PREFIX="$OMNI_HOME/npm"
BROWSERS="$OMNI_HOME/pw-browsers"
PORT="${OMNIROUTE_PORT:-20128}"

export HOME="$OMNI_HOME"                    # gateway data -> omniroute-home/.omniroute
export PLAYWRIGHT_BROWSERS_PATH="$BROWSERS" # browsers survive restarts too
mkdir -p "$OMNI_HOME"

# 1 — install the gateway (first run only, ~3-4 min)
if [ ! -x "$NPM_PREFIX/bin/omniroute" ]; then
  echo "[omniroute] installing gateway (first run, few minutes)..."
  npm install -g omniroute --prefix "$NPM_PREFIX" --no-audit --no-fund \
    --allow-scripts=omniroute,keytar,onnxruntime-node,@parcel/watcher,@swc/core,protobufjs,esbuild
fi
OMNI="$NPM_PREFIX/bin/omniroute"

# 2 — chromium for the keyless browser-backed routes (first run only)
if ! ls -d "$BROWSERS"/chromium_headless_shell-* >/dev/null 2>&1; then
  echo "[omniroute] installing headless chromium (first run)..."
  PW_CLI="$NPM_PREFIX/lib/node_modules/omniroute/node_modules/playwright/cli.js"
  node "$PW_CLI" install chromium --no-shell >/dev/null 2>&1 || true
  node "$PW_CLI" install chromium-headless-shell >/dev/null 2>&1 || true
fi

# 3 — start the daemon if it is not up (first boot warms the model catalog,
#     which can take ~3 min — the readiness loop waits up to 5 min)
if ! curl -s -o /dev/null -m 3 "http://localhost:$PORT/"; then
  echo "[omniroute] starting daemon on :$PORT..."
  "$OMNI" serve --port "$PORT" --daemon --no-open >/dev/null 2>&1 || true
fi
for _ in $(seq 1 150); do
  curl -s -o /dev/null -m 2 "http://localhost:$PORT/" && break
  sleep 2
done
curl -s -o /dev/null -m 3 "http://localhost:$PORT/" || { echo "[omniroute] FATAL: daemon did not come up"; exit 1; }

# 4 — connect the keyless free provider (Cloudflare AI Playground, $0, no key)
if ! "$OMNI" providers list 2>/dev/null | grep -q cloudflare-playground; then
  echo "[omniroute] connecting cloudflare-playground (free, no key)..."
  timeout 150 "$OMNI" providers add cloudflare-playground --name cfp-free >/dev/null 2>&1 || true
fi
"$OMNI" providers list 2>/dev/null | grep -q cloudflare-playground \
  || echo "[omniroute] WARN: cloudflare-playground not connected yet (re-run me)"

# 5 — an OmniRoute API key for the desk. Keys are only printed IN FULL on
#     creation (get-api-keys masks them), so we reuse the key already stored
#     in the project .env when it still authenticates against the gateway;
#     otherwise we create a fresh one (volos-app) and capture the full value
#     from the creation output.
ENVF="$ROOT/.env"
touch "$ENVF"
REUSE="$(grep '^OMNIROUTE_API_KEY=' "$ENVF" 2>/dev/null | cut -d= -f2 || true)"
KEY=""
if [ -n "$REUSE" ] && curl -s -o /dev/null -m 30 -H "Authorization: Bearer $REUSE" \
     -H 'Content-Type: application/json' \
     -d '{"model":"auto","messages":[{"role":"user","content":"ping"}],"max_tokens":5}' \
     "http://localhost:$PORT/v1/chat/completions"; then
  KEY="$REUSE"
fi
if [ -z "$KEY" ]; then
  echo "[omniroute] creating API key volos-app..."
  KEY="$("$OMNI" api api-keys post-api-keys --body '{"name":"volos-app"}' 2>/dev/null \
        | grep -oE 'sk-[a-f0-9-]{20,}' | head -1 || true)"
fi
if [ -z "$KEY" ]; then echo "[omniroute] FATAL: no API key"; exit 1; fi

# 6 — point the project .env (gitignored) at the gateway
#     (an existing OMNIROUTE_MODEL pin survives re-runs; default is auto)
REUSE_MODEL="$(grep '^OMNIROUTE_MODEL=' "$ENVF" 2>/dev/null | cut -d= -f2 || true)"
for VAR in OMNIROUTE_BASE_URL OMNIROUTE_MODEL OMNIROUTE_API_KEY; do
  sed -i "/^${VAR}=/d" "$ENVF"
done
printf '\n# OmniRoute free-AI gateway (scripts/omniroute-free-setup.sh)\nOMNIROUTE_BASE_URL=http://localhost:%s/v1\nOMNIROUTE_MODEL=%s\nOMNIROUTE_API_KEY=%s\n' \
  "$PORT" "${OMNIROUTE_MODEL:-${REUSE_MODEL:-auto}}" "$KEY" >> "$ENVF"

echo "[omniroute] READY — free AI at http://localhost:$PORT/v1 (model auto, cfp-free, \$0), .env wired"
