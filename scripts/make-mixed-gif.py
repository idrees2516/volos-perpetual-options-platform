#!/usr/bin/env python3
"""
Build the 'Advanced Mixed strategies — how they work' GIF from mixed-gif-data.json.

Per strategy (5s @ 6fps = 30 frames):
  title card (families mixed) → candles reveal left-to-right → trades pop in
  sequentially (green ▲ entry, red ▼ exit, connecting line colored by PnL)
  → equity curve + stats strip reveal → hold.
Plus an intro card (2s) and an outro ranking card (2s).
Dark VolOS-terminal theme, English labels, ffmpeg two-pass palette GIF.
Deterministic input: the frozen bar snapshot of the mixed-fulltest round.
"""
import json, os, subprocess, shutil

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
import numpy as np

# ---- theme ----
BG = "#05070a"
PANEL = "#0b0f14"
GRID = "#1c2430"
UP = "#26c281"
DOWN = "#ef5350"
ACC = "#4dd0e1"
TXT = "#c9d1d9"
DIM = "#6e7681"
GOLD = "#ffd54f"
VIOLET = "#b18cff"

plt.rcParams.update({
    "figure.facecolor": BG, "axes.facecolor": PANEL,
    "text.color": TXT, "axes.edgecolor": GRID,
    "xtick.color": DIM, "ytick.color": DIM,
    "font.size": 10, "font.family": "DejaVu Sans",
})

D = json.load(open("/home/z/my-project/scripts/mixed-gif-data.json"))
FRAMES = "/tmp/mixed-gif-frames"
if os.path.exists(FRAMES):
    shutil.rmtree(FRAMES)
os.makedirs(FRAMES)

W, H = 9.6, 5.4
FPS = 6
frame_idx = 0

def save(fig):
    global frame_idx
    frame_idx += 1
    fig.savefig(f"{FRAMES}/f{frame_idx:05d}.png", dpi=100, facecolor=BG)
    plt.close(fig)

def fmt_date(ts):
    import datetime
    return datetime.datetime.fromtimestamp(ts / 1000, datetime.timezone.utc).strftime("%Y-%m-%d")

def families(desc):
    """extract the 'Mixes: a + b + c' tail of a script description"""
    if "Mixes:" in desc:
        raw = desc.split("Mixes:")[-1].strip().rstrip(".")
        parts = [p.strip() for p in raw.split("+")]
        return parts
    return []

def concept(desc):
    return desc.split("—")[0].split("Mixes:")[0].strip().rstrip(".")

# ---------- intro card ----------
def intro():
    lines = [
        "engine: @aiedge/pinewasm — Pine v6 compiled to WASM, broker emulation",
        "data: frozen real-venue snapshot · 1,000 bars per dataset (Binance fapi ladder)",
        "each segment: candles → entries ▲ / exits ▼ → equity curve → backtest stats",
        "every strategy shown on the dataset where it traded the most",
    ]
    for _ in range(12):
        fig = plt.figure(figsize=(W, H), facecolor=BG)
        fig.text(0.5, 0.80, "VolOS · Advanced Mixed · Hybrid Systems", ha="center",
                 fontsize=21, fontweight="bold", color=TXT)
        fig.text(0.5, 0.70, "How 11 hybrid strategies work — each mixing 2-4 families", ha="center",
                 fontsize=14, color=ACC)
        for i, ln in enumerate(lines):
            fig.text(0.5, 0.55 - i * 0.065, ln, ha="center", fontsize=10.5, color=DIM)
        fig.text(0.5, 0.06, "companion to volos-mixed-strategy-test-results.xlsx · not uploaded to the repo",
                 ha="center", fontsize=8.5, color="#494f58")
        save(fig)

# ---------- title card ----------
def title_card(p, idx, total):
    fig = plt.figure(figsize=(W, H), facecolor=BG)
    fig.text(0.08, 0.88, f"{idx:02d} / {total:02d}", fontsize=13, color=GOLD, fontweight="bold")
    fig.text(0.08, 0.76, p["name"], fontsize=22, fontweight="bold", color=TXT)
    fig.text(0.08, 0.67, "ADVANCED MIXED · HYBRID SYSTEM", fontsize=11, color=ACC)
    fams = families(p.get("description", ""))
    if fams:
        fig.text(0.08, 0.575, "mixes:", fontsize=12, color=GOLD, fontweight="bold")
        for i, f in enumerate(fams):
            fig.text(0.08, 0.515 - i * 0.062, f"×  {f}", fontsize=12.5, color=VIOLET)
    ds = p["dataset"]
    n = len(p["bars"])
    rng = f"{fmt_date(p['bars'][0]['ts'])} → {fmt_date(p['bars'][-1]['ts'])}"
    fig.text(0.08, 0.26, f"dataset: {ds} · {n} real bars (frozen snapshot) · {rng}", fontsize=10.5, color=TXT)
    fig.text(0.08, 0.20, f"{len(p['trades'])} closed trades · 10% equity sizing · 0.05% commission", fontsize=10.5, color=TXT)
    save(fig)

# ---------- strategy frames ----------
def strategy_frames(p):
    bars = p["bars"]
    trades = p["trades"]
    eq = p["equity"]
    n = len(bars)

    VIS = min(n, 380)
    off = n - VIS
    o = np.array([b["o"] for b in bars])
    h = np.array([b["h"] for b in bars])
    l = np.array([b["l"] for b in bars])
    c = np.array([b["c"] for b in bars])
    ts = [b["ts"] for b in bars]

    ov, hv, lv, cv = o[off:], h[off:], l[off:], c[off:]
    ymin, ymax = lv.min(), hv.max()
    pad = (ymax - ymin) * 0.06
    ymin -= pad; ymax += pad
    eqv = np.array(eq[off:])
    eq_pct = eqv / eq[0] * 100.0 if eq[0] else eqv

    REVEAL = 14
    TRADES = 8
    FINAL = 8

    def base_fig(show_eq=False):
        fig = plt.figure(figsize=(W, H), facecolor=BG, constrained_layout=False)
        gs = fig.add_gridspec(2, 1, height_ratios=[3.1, 1.0] if show_eq else [4.1, 0.0001],
                              left=0.055, right=0.985, top=0.855, bottom=0.075, hspace=0.16)
        ax = fig.add_subplot(gs[0])
        axp = fig.add_subplot(gs[1]) if show_eq else None
        for a in ([ax, axp] if show_eq else [ax]):
            a.set_facecolor(PANEL)
            for s in a.spines.values():
                s.set_color(GRID)
        return fig, ax, axp

    def decorate(ax, show_stats):
        ax.set_xlim(-2, VIS + 1)
        ax.set_ylim(ymin, ymax)
        ax.grid(axis="y", color=GRID, lw=0.4, alpha=0.6)
        ax.tick_params(labelsize=8)
        tick_pos = list(range(0, VIS, VIS // 5))
        ax.set_xticks(tick_pos)
        ax.set_xticklabels([fmt_date(ts[off + t]) for t in tick_pos], fontsize=8)
        ax.set_title(f"{p['name']}  ·  {p['dataset']}  ·  last {VIS} bars shown of {len(bars)}",
                     fontsize=11, color=TXT, loc="left", pad=6)
        if show_stats:
            s = p["stats"]
            net = s["netProfitPct"]
            if abs(net) < 0.005:
                net = 0.0
            ncol = UP if net > 0 else (DOWN if net < 0 else DIM)
            fig = ax.figure
            fig.text(0.055, 0.973, f"net {net:+.2f}%", fontsize=13, fontweight="bold", color=ncol)
            labels = [
                ("trades", f"{s['trades']}"),
                ("win rate", f"{s['winRate']:.0f}%"),
                ("profit factor", f"{s['profitFactor']:.2f}"),
                ("max dd", f"{s['maxDrawdownPct']:.2f}%"),
                ("sharpe", f"{s['sharpe']:.2f}"),
                ("avg hold", f"{s['avgHoldBars']:.0f} bars"),
            ]
            x0 = 0.22
            for lab, val in labels:
                fig.text(x0, 0.980, lab, fontsize=7.5, color=DIM, ha="left")
                fig.text(x0, 0.948, val, fontsize=9.5, color=TXT, ha="left", fontweight="bold")
                x0 += 0.13

    def draw_candles(ax, upto):
        if upto <= 0:
            return
        uu = min(upto, VIS)
        for i in range(uu):
            col = UP if cv[i] >= ov[i] else DOWN
            ax.plot([i, i], [lv[i], hv[i]], color=col, lw=0.7, solid_capstyle="butt")
            body_lo, body_hi = min(ov[i], cv[i]), max(ov[i], cv[i])
            if body_hi - body_lo < (ymax - ymin) * 0.0008:
                body_hi = body_lo + (ymax - ymin) * 0.0008
            ax.add_patch(Rectangle((i - 0.38, body_lo), 0.76, body_hi - body_lo,
                                   facecolor=col, edgecolor=col, lw=0.4))

    def draw_trades(ax, upto):
        shown = 0
        for t in trades:
            ei, xi = t["entryIdx"] - off, t["exitIdx"] - off
            if ei < 0 or xi < 0:
                continue
            if shown >= upto:
                break
            win = t["pnl"] > 0
            lcol = UP if win else DOWN
            ax.plot([ei, xi], [t["entryPrice"], t["exitPrice"]], color=lcol,
                    lw=1.0, alpha=0.75, zorder=3)
            ax.scatter([ei], [t["entryPrice"]], marker="^", s=42, color=UP,
                       edgecolors="#ffffff", linewidths=0.35, zorder=4)
            ax.scatter([xi], [t["exitPrice"]], marker="v", s=42, color=DOWN,
                       edgecolors="#ffffff", linewidths=0.35, zorder=4)
            shown += 1

    vis_trades = [t for t in trades if t["entryIdx"] >= off and t["exitIdx"] >= off]

    for f in range(REVEAL):
        upto = int(VIS * (f + 1) / REVEAL)
        fig, ax, _ = base_fig(show_eq=False)
        draw_candles(ax, upto)
        decorate(ax, False)
        save(fig)

    for f in range(TRADES):
        k = int(len(vis_trades) * (f + 1) / TRADES) if vis_trades else 0
        fig, ax, _ = base_fig(show_eq=False)
        draw_candles(ax, VIS)
        draw_trades(ax, k)
        decorate(ax, False)
        if vis_trades:
            fig.text(0.055, 0.035, f"trades {min(k, len(vis_trades))}/{len(vis_trades)}  ·  ▲ entry   ▼ exit   line = win/loss",
                     fontsize=8.5, color=DIM)
        save(fig)

    for f in range(FINAL):
        show_eq = f >= 2
        eqp = 1.0 if f >= 4 else (f - 1) / 3 if f >= 2 else 0.0
        fig, ax, axp = base_fig(show_eq=show_eq)
        draw_candles(ax, VIS)
        draw_trades(ax, len(vis_trades))
        decorate(ax, show_stats=show_eq)
        if show_eq and axp is not None:
            m = max(2, int(len(eq_pct) * eqp))
            axp.plot(range(m), eq_pct[:m], color=ACC, lw=1.2)
            axp.set_xlim(0, len(eq_pct))
            eqmin, eqmax = eq_pct.min(), eq_pct.max()
            if eqmax - eqmin < 1e-9:
                eqmax = eqmin + 1
            axp.set_ylim(eqmin - (eqmax - eqmin) * 0.12, eqmax + (eqmax - eqmin) * 0.12)
            axp.axhline(100, color=DIM, lw=0.6, ls="--")
            axp.grid(axis="y", color=GRID, lw=0.4, alpha=0.6)
            axp.tick_params(labelsize=8)
            tp = list(range(0, len(eq_pct), len(eq_pct) // 4))
            axp.set_xticks(tp)
            axp.set_xticklabels([fmt_date(ts[off + t]) for t in tp], fontsize=7.5)
            fin = eq_pct[-1]
            axp.set_title(f"equity (start = 100) → {fin:.2f}", fontsize=9, color=TXT, loc="left", pad=3)
            if f >= 4:
                axp.scatter([len(eq_pct) - 1], [fin], s=18, color=ACC, zorder=5)
        save(fig)

# ---------- outro ranking card ----------
def outro():
    picks = D["picks"]
    names = [p["name"] for p in picks]
    nets = [p["stats"]["netProfitPct"] for p in picks]
    nets = [0.0 if abs(v) < 0.005 else v for v in nets]
    order = np.argsort(nets)[::1]
    names = [names[i] for i in order]
    nets = [nets[i] for i in order]
    trades = {p["name"]: p["stats"]["trades"] for p in picks}
    for _ in range(12):
        fig = plt.figure(figsize=(W, H), facecolor=BG)
        fig.text(0.5, 0.94, "Advanced Mixed — net % on each hybrid's most-traded dataset", ha="center",
                 fontsize=13.5, color=TXT, fontweight="bold")
        ax = fig.add_axes([0.42, 0.09, 0.53, 0.80])
        ax.set_facecolor(PANEL)
        for s in ax.spines.values():
            s.set_color(GRID)
        cols = [UP if v > 0 else (DOWN if v < 0 else DIM) for v in nets]
        ax.barh(range(len(names)), nets, color=cols, height=0.62)
        ax.set_yticks(range(len(names)))
        ax.set_yticklabels(names, fontsize=9, color=TXT)
        ax.tick_params(axis="x", labelsize=8)
        ax.grid(axis="x", color=GRID, lw=0.4, alpha=0.6)
        ax.axvline(0, color=DIM, lw=0.8)
        for i, v in enumerate(nets):
            ax.text(v + (0.03 if v >= 0 else -0.03), i, f"{v:+.2f}%  ({trades[names[i]]}t)",
                    va="center", ha="left" if v >= 0 else "right", fontsize=8, color=TXT)
        xmin, xmax = min(nets), max(nets)
        span = max(xmax - xmin, 0.5)
        ax.set_xlim(xmin - span * 0.22, xmax + span * 0.28)
        fig.text(0.055, 0.035, "honest chop-down window · 1,000 real bars per dataset · full tables in volos-mixed-strategy-test-results.xlsx",
                 fontsize=8.5, color=DIM)
        save(fig)

# ---------- render ----------
intro()
total = len(D["picks"])
for i, p in enumerate(D["picks"], 1):
    print(f"strategy {i}/{total}: {p['name']} ({p['dataset']})")
    title_card(p, i, total)
    strategy_frames(p)
outro()
print("total frames:", frame_idx)

# ---------- encode: two-pass palette GIF ----------
outgif = "/home/z/my-project/download/advanced-mixed-strategies-workings.gif"
palette = "/tmp/mixed-gif-palette.png"
subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", f"{FRAMES}/f%05d.png",
                "-vf", "palettegen=stats_mode=diff", palette], check=True,
               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", f"{FRAMES}/f%05d.png",
                "-i", palette, "-lavfi", "paletteuse=dither=bayer:bayer_scale=5",
                outgif], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
size = os.path.getsize(outgif) / 1e6
print(f"saved {outgif} ({size:.1f} MB)")
