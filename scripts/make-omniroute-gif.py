#!/usr/bin/env python3
"""
OmniRoute free-AI integration demo GIF — how VolOS keeps every copilot on
FREE AI: one-command gateway setup, the keyless provider pool, the tool-call
bridge that makes content-only free routes drive real tools, and the live
end-to-end proof (quant copilot executing tools, zero leaks).
Renders 9 dark-theme frames (960x540) → download/omniroute-free-ai-demo.gif
"""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from PIL import Image

ROOT = Path('/home/z/my-project')
OUT = ROOT / 'download/omniroute-free-ai-demo.gif'
TMP = Path('/tmp/omniroute-frames')
TMP.mkdir(parents=True, exist_ok=True)

BG = '#04060a'
PANEL = '#0d1117'
PANEL2 = '#111a2b'
FG = '#e4e4e7'
MUT = '#71717a'
TEAL = '#2dd4bf'
EMERALD = '#34d399'
AMBER = '#fbbf24'
ROSE = '#fb7185'
ZINC = '#a1a1aa'
GRIDC = '#1f2937'

plt.rcParams.update({
    'figure.figsize': (9.6, 5.4), 'figure.dpi': 100,
    'axes.facecolor': PANEL, 'figure.facecolor': BG,
    'text.color': FG, 'axes.edgecolor': GRIDC, 'axes.labelcolor': FG,
    'xtick.color': MUT, 'ytick.color': MUT, 'font.size': 9,
    'font.family': 'DejaVu Sans',
})

frames = []

def snap(fig, name):
    p = TMP / name
    fig.savefig(p, facecolor=BG)
    plt.close(fig)
    frames.append(Image.open(p).convert('P', palette=Image.ADAPTIVE))

def header(fig, title, sub):
    fig.text(0.035, 0.955, title, fontsize=15, fontweight='bold', color=FG, va='top')
    fig.text(0.035, 0.895, sub, fontsize=9, color=MUT, va='top')

def box(fig, x, y, w, h, fc=PANEL, ec=GRIDC):
    r = fig.add_axes([x, y, w, h]); r.set_xticks([]); r.set_yticks([])
    for s in r.spines.values(): s.set_color(ec)
    r.set_facecolor(fc)
    return r

def pill(fig, x, y, text, color, w=0.24, h=0.052):
    r = box(fig, x, y, w, h, fc=PANEL2, ec=color)
    fig.text(x + w / 2, y + h / 2, text, fontsize=9, fontweight='bold', color=color, ha='center', va='center')

# ── frame 1: title ───────────────────────────────────────────────────────────
fig = plt.figure()
fig.text(0.5, 0.70, 'VolOS  ×  OmniRoute', fontsize=40, fontweight='bold', color=TEAL, ha='center')
fig.text(0.5, 0.56, 'every copilot on FREE AI', fontsize=20, fontweight='bold', color=FG, ha='center')
fig.text(0.5, 0.46,
         'one local gateway  ·  400+ models  ·  keyless free pool  ·  $0 per token\n'
         'the Quant desk, the research copilot, agents — all unchanged, all free',
         fontsize=11, color=MUT, ha='center', linespacing=1.8)
fig.text(0.5, 0.13, 'github.com/cheaper-inference/OmniRoute · wired by scripts/omniroute-free-setup.sh',
         fontsize=8.5, color=MUT, ha='center')
snap(fig, 'f01.png')

# ── frame 2: one command ─────────────────────────────────────────────────────
fig = plt.figure()
header(fig, 'One command, free AI', 'bash scripts/omniroute-free-setup.sh — idempotent, everything persists in <repo>/omniroute-home')
r = box(fig, 0.05, 0.14, 0.90, 0.66, fc='#0a0d14', ec=TEAL)
lines = [
    ('$', TEAL), ('bash scripts/omniroute-free-setup.sh', FG),
    ('[omniroute] installing gateway (first run, few minutes)...', MUT),
    ('[omniroute] installing headless chromium (first run)...', MUT),
    ('[omniroute] starting daemon on :20128...', MUT),
    ('[omniroute] connecting cloudflare-playground (free, no key)...', MUT),
    ('[omniroute] creating API key volos-app...', MUT),
    ('[omniroute] READY — free AI at http://localhost:20128/v1', EMERALD),
    ('                       (model auto, cfp-free, $0), .env wired', EMERALD),
    ('', FG),
    ('# .env (git-ignored) is wired for you:', MUT),
    ('OMNIROUTE_BASE_URL=http://localhost:20128/v1', FG),
    ('OMNIROUTE_MODEL=cfp/moonshotai/kimi-k2.7-code', FG),
    ('OMNIROUTE_API_KEY=sk-•••••••••••••••••', FG),
]
for i, (txt, c) in enumerate(lines):
    fig.text(0.075, 0.76 - i * 0.042, txt, fontsize=10 if i < 2 else 9.5, color=c, family='DejaVu Sans Mono' if i != 1 else 'DejaVu Sans')
snap(fig, 'f02.png')

# ── frame 3: the gateway + the keyless pool ─────────────────────────────────
fig = plt.figure()
header(fig, 'The gateway, running locally', 'OmniRoute v3.8.54 · dashboard :20128 · OpenAI-compatible /v1 · 426 models cataloged')
pill(fig, 0.05, 0.78, 'cloudflare-playground  ·  cfp-free  ·  ACTIVE', EMERALD, w=0.42)
fig.text(0.05, 0.70, 'the keyless free pool ($0, no upstream keys):', fontsize=10, color=FG, va='top')
pool = [
    ('GLM-5.2', 'zai-org', TEAL), ('Kimi K2.7-code', 'moonshotai', AMBER),
    ('GPT-OSS-120B', 'openai', EMERALD), ('DeepSeek V4', 'deepseek-ai', ROSE),
    ('Qwen3-30B', 'qwen', ZINC), ('Llama-4-Scout', 'meta', TEAL),
]
for i, (name, org, c) in enumerate(pool):
    col = i % 3
    row = i // 3
    x = 0.05 + col * 0.31
    y = 0.56 - row * 0.115
    box(fig, x, y, 0.28, 0.09, fc=PANEL2, ec=c)
    fig.text(x + 0.14, y + 0.058, name, fontsize=10.5, fontweight='bold', color=c, ha='center')
    fig.text(x + 0.14, y + 0.022, org, fontsize=8.5, color=MUT, ha='center')
fig.text(0.05, 0.24, 'browser-backed routes: the setup script installs Playwright Chromium 151 for them automatically',
         fontsize=9, color=MUT)
fig.text(0.05, 0.17, 'desk keys are minted with token compression OFF — compression garbles tool-call JSON',
         fontsize=9, color=AMBER)
snap(fig, 'f03.png')

# ── frame 4: architecture / failover chain ──────────────────────────────────
fig = plt.figure()
header(fig, 'The model router — free first, never dark', 'src/lib/ai/model-router.ts · selection order and the failover chain')
stages = [
    (0.05, 'VolOS copilots', 'Quant desk · research · agents', TEAL),
    (0.29, 'openai-compat', '+ the tool-call bridge', AMBER),
    (0.53, 'OmniRoute :20128', 'free pool · auto-fallback', EMERALD),
    (0.77, 'GLM backend', 'in-sandbox failover', ZINC),
]
for x, name, sub, c in stages:
    box(fig, x, 0.60, 0.18, 0.16, fc=PANEL2, ec=c)
    fig.text(x + 0.09, 0.685, name, fontsize=10, fontweight='bold', color=c, ha='center')
    fig.text(x + 0.09, 0.635, sub, fontsize=8, color=MUT, ha='center')
for x in (0.23, 0.47, 0.71):
    fig.text(x + 0.015, 0.68, '→', fontsize=18, color=MUT, ha='center')
rules = [
    ('OMNIROUTE_API_KEY set', '→ OmniRoute is the primary (free routes first)', EMERALD),
    ('route 502 / dead / empty 200', '→ treated as hard failure', AMBER),
    ('3 consecutive failures', '→ circuit breaker opens 5 min', ROSE),
    ('any hard failure', '→ transparent rerun on the GLM backend — the user just sees the answer', ZINC),
]
for i, (a, b, c) in enumerate(rules):
    y = 0.50 - i * 0.085
    fig.text(0.05, y, a, fontsize=10, color=c, fontweight='bold')
    fig.text(0.05, y - 0.038, b, fontsize=9.5, color=FG)
snap(fig, 'f04.png')

# ── frame 5: the tool-call bridge ───────────────────────────────────────────
fig = plt.figure()
header(fig, 'The tool-call bridge', 'free routes role-play tool calls as text — the bridge makes them REAL')
box(fig, 0.05, 0.62, 0.42, 0.20, fc='#0a0d14', ec=ROSE)
fig.text(0.065, 0.775, 'what the free model emits', fontsize=9, color=ROSE, fontweight='bold', va='top')
fig.text(0.065, 0.70, '<<TOOL_CALL>>{"tool": "quant_plan",\n  "arguments": {"brief": "..."}}\n<</TOOL_CALL>>',
         fontsize=8.5, color=FG, family='DejaVu Sans Mono', va='top')
fig.text(0.485, 0.70, '→', fontsize=24, color=TEAL, ha='center')
box(fig, 0.53, 0.62, 0.42, 0.20, fc='#0a0d14', ec=EMERALD)
fig.text(0.545, 0.775, 'what the AI SDK receives', fontsize=9, color=EMERALD, fontweight='bold', va='top')
fig.text(0.545, 0.70, 'tool-call: quant_plan\nargs: {"brief":"..."}\n→ executes → streams the result',
         fontsize=8.5, color=FG, family='DejaVu Sans Mono', va='top')
feats = [
    'strict tagged-JSON protocol injected with a worked example + a nudge on the last user message',
    'streaming hold-back: the tag text NEVER leaks to the browser',
    'lenient extractor: {"name":…} · toolname{json} · "name"/{json} · single quotes · markdown fences',
    'invented tool names (mcp_backtest_load_strategy) resolve to the closest real tool',
    'degraded routes (empty 200s) → hard failure → GLM failover',
]
for i, t in enumerate(feats):
    fig.text(0.05, 0.52 - i * 0.062, '•  ' + t, fontsize=9.5, color=FG)
snap(fig, 'f05.png')

# ── frame 6: live proof — the desk status ───────────────────────────────────
fig = plt.figure()
header(fig, 'Live proof — the desk is on OmniRoute', 'GET /api/ai/providers while the copilot runs')
r = box(fig, 0.05, 0.30, 0.90, 0.52, fc='#0a0d14', ec=TEAL)
resp = [
    ('{', MUT),
    ('  "active": "omniroute",', EMERALD),
    ('  "model": "cfp/moonshotai/kimi-k2.7-code",', FG),
    ('  "fallback": { "provider": "zai", "model": "glm-4-plus" },', FG),
    ('  "gateway": { "id": "omniroute", "baseUrl": "http://localhost:20128/v1" },', FG),
    ('  "gatewayReachable": true,', EMERALD),
    ('  "gatewayModels": 426,', FG),
    ('  "breaker": {}', FG),
    ('}', MUT),
]
for i, (txt, c) in enumerate(resp):
    fig.text(0.075, 0.76 - i * 0.048, txt, fontsize=10, color=c, family='DejaVu Sans Mono')
fig.text(0.05, 0.20, 'a plain chat through the free pool (the exact call the desk makes):', fontsize=9.5, color=MUT)
fig.text(0.05, 0.135, 'POST /v1/chat/completions  {"model":"auto", ...}  →  "FREE-OK"   [zai-org/glm-5.2 · 9s · $0]',
         fontsize=10, color=EMERALD, family='DejaVu Sans Mono')
snap(fig, 'f06.png')

# ── frame 7: live proof — the copilot executing tools ───────────────────────
fig = plt.figure()
header(fig, 'Live proof — the Quant copilot, on free AI', 'POST /api/ai/quant with the video-style brief · streamed end-to-end')
fig.text(0.05, 0.80, '"Backtest opening range breakout on bitcoin 15m, profit factor at least 1.2, win rate at least 40%,\n$25,000 capital, risk 100% of equity. Build the plan, then load the strategy."',
         fontsize=9.5, color=TEAL, va='top', family='DejaVu Sans Mono')
rows = [
    ('quant_plan', 'executed → plan card: BTC 15m · 600 bars · ORB · $25,000 · PF≥1.2 · WR≥40%', EMERALD),
    ('quant_load', 'executed → Opening Range Breakout loaded on the chart (clientAction)', EMERALD),
    ('tag leaks', '0 — the bridge converted every call, the user never saw protocol text', EMERALD),
    ('cost', '$0.00 — Kimi K2.7-code through the keyless OmniRoute pool', AMBER),
]
for i, (k, v, c) in enumerate(rows):
    y = 0.62 - i * 0.10
    pill(fig, 0.05, y, k, c, w=0.17, h=0.05)
    fig.text(0.24, y + 0.025, v, fontsize=9.5, color=FG, va='center')
fig.text(0.05, 0.17, 'final narration streamed back:  "I will build the plan for your opening range breakout strategy on Bitcoin 15m, then load the appropriate strategy…"',
         fontsize=9, color=MUT, wrap=True)
snap(fig, 'f07.png')

# ── frame 8: outro ───────────────────────────────────────────────────────────
fig = plt.figure()
fig.text(0.5, 0.66, '$0 / token', fontsize=46, fontweight='bold', color=EMERALD, ha='center')
fig.text(0.5, 0.53, 'free AI, deeply integrated — not a demo mode', fontsize=15, color=FG, ha='center')
fig.text(0.5, 0.42,
         'OmniRoute gateway + tool-call bridge + GLM failover, all in the repo\n'
         'scripts/omniroute-free-setup.sh  ·  src/lib/ai/openai-compat.ts  ·  model-router.ts',
         fontsize=10, color=MUT, ha='center', linespacing=1.8)
snap(fig, 'f08.png')

# ── encode ───────────────────────────────────────────────────────────────────
OUT.parent.mkdir(parents=True, exist_ok=True)
frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=2600, loop=0, optimize=True)
print('wrote', OUT, len(frames), 'frames')
