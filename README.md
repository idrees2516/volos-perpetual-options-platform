# VolOS — Perpetual Options Strategy Terminal & Trading Platform

A complete, production-style **perpetual options trading platform**: a Rust
matching/trading engine with a Next.js terminal frontend. Strategy analytics,
a full CLOB, strategy-level RFQ across a dealer network, multi-venue smart
order routing (Derive / Paradex / Paradigm), portfolio risk — a catalog of
**131 pre-built strategies supporting up to 25 legs** — a **deeply
integrated agentic AI research desk** built on the **Vercel AI SDK**.

> Research prototype. Simulated market data and liquidity (with live venue
> anchoring when exchange APIs are reachable). Not investment advice.

---

## ⚡ v2.0 — Main tabs · fused 131 catalog · persistent selection · Binance/Hyperliquid/Lighter · REAL live prices

**Navigation restructure** — the top bar now carries the four MAIN tabs
(**Strategies · Gamma & Flow · Option Chain · Paper Desk**, plus a compact
Trading desk tab), and the tab bar itself **collapses to an icon strip**.
The left side-nav groups the same four under MAIN + Trading under DESKS and
still collapses to icons; the active view persists across reloads.

**One fused strategy catalog** — the legacy 26-template picker and the
131-strategy catalog are now ONE: strategy creation (the builder's
**Strategy Catalog** picker) shows **only the full 131**, searchable,
grouped by category with collapsible sections and expand/collapse-all. The
catalog rail's 131-strategy list is additionally **collapsible upward**
(filters stay, the list tucks away).

**Persistent strategy selection** — pick a strategy anywhere (catalog card,
dense table, picker, intent compiler) and it *stays* picked: in the payoff,
in the strategies workspace, in the custom-strategy builder — across view
switches **and full page reloads** (zustand persist → localStorage:
catalog id, custom strategy legs, name, size, underlying, workspace mode).

**New platforms: Binance · Hyperliquid · Lighter** — the venue registry
grows to 16 platforms. Lighter joins the modern era with **native
perpetual options** (funding-paid premium, no expiry — the everlasting
twin), dated legs map to perpetual twins. All three are also LIVE
connected venues: the Trading & Paper desks' Connected Exchanges panel now
shows **9 venues with real health** (Deribit · Bybit · OKX · Aevo ·
Paradex · Derive · Binance · Hyperliquid · Lighter) — mark price, funding
APR, OI, latency and status straight from each venue's public API.

**Real live BTC/ETH/SOL prices everywhere** — `src/lib/live-prices.ts`
polls public exchange APIs every 5s with automatic fallback
(**Binance → Bybit → OKX → Deribit index**) and overlays the real spot,
24h change and volume on every market frame: top ticker (with LIVE badge),
payoff strikes, option chains, gamma lab (call/put walls resolve around
the real price), trading, paper desk. Fallback chain means the ticker
keeps ticking even when a venue is geo-blocked.

Also fixed: the `Each child in a list should have a unique "key" prop`
console warning in the legs panel (verified — the walkthrough now runs
with **zero console warnings/errors**).

Verified end-to-end with a browser walkthrough (20 still frames in
[`docs/assets/ui-v2-captures/`](docs/assets/ui-v2-captures/)): tab
collapsing, catalog search → select → customize → fused picker → ZEBRA
loaded, persistence across tab switches and full reloads, gamma lab on
real BTC spot, 9-venue connectivity, 16-platform routing matrix, and the
three collapse states (list upward / tab bar / side-nav).

---

![VolOS walkthrough — every module + the agentic AI research desk](docs/assets/volos-agentic-ai-demo.gif)

## 🎬 UI demo video — the terminal running live (`run-local.sh --full`)

**[`docs/assets/volos-ui-demo.mp4`](docs/assets/volos-ui-demo.mp4)** — a 2½-minute
screen recording of the real terminal, engine-backed (`--full`), captured end-to-end
in the browser:

| Time | Scene |
|------|-------|
| 0:00 | **Strategies workspace** — the one unified catalog (131 strategies), live BTC ticker, `RUST ENGINE · LIVE` badge |
| 0:06 | **0DTE filter** → the 7-strategy 0DTE family with engine-priced credits/debits |
| 0:12 | **0DTE Iron Condor · Intelligence** — what it is, when it's used, full mechanics, advantages & disadvantages |
| 0:35 | **Live Data** — streaming spot, ATM IV, funding, OI, volume, expected move, IV term structure |
| 0:50 | **Metrics** — volatility surface, 25Δ risk-reversal, butterfly, first- & second-order greeks |
| 1:05 | **Platforms** — smart order routing: best route **CBOE (SPX · VIX · 0DTE)**, composite score, cheapest/fastest/most-passive/safest, ranked 13-venue routing matrix, recommended order-creation recipe (pre-trade → ticket → pricing → execution → post-trade) |
| 1:30 | **Backtest** — run on real exchange history (Bybit klines + Deribit IV): +$94,251 over 364 cycles, 78.3% win rate, Sharpe 6.45, equity curve, recent cycles |
| 1:55 | **Structure** — the 4 resolved legs on live spot |
| 2:00 | **Dense table** — all 131 strategies in one glance |
| 2:08 | **Option Chain** — live Deribit expiries with 0DTE badge, IV/bid/ask/delta/OI, BUY/SELL per strike |
| 2:15 | **Trading** — engine CLOB, $1M demo equity, greeks panel |
| 2:23 | **Paper Desk** — $100k paper account, order ticket, fills at real venue BBO |

Still frames of every view are in [`docs/assets/ui-captures/`](docs/assets/ui-captures/).
Reproduce it yourself: `bash run-local.sh --full` → http://localhost:3000.

## 🎬 Gamma & Flow Lab demo (v1.9)

**[`docs/assets/volos-gamma-flow-demo.mp4`](docs/assets/volos-gamma-flow-demo.mp4)** — a 3-minute
walkthrough of the market-internals layer: payoff-upfront strategies, the collapsible
catalog, left side-nav, then the full Gamma & Flow Lab across SPY / SPX / NVDA / BTC.

## The Gamma & Flow Lab — market internals, natively

OpenMarket-style **gamma exposure, dealer positioning and options flow — implemented
natively in the terminal** (no external service): every chart, level and print is
computed by the app's own Black-Scholes/vega engine over a deterministic OI surface.

**Symbols**: SPX · SPY · QQQ · NVDA · TSLA · AAPL (US index / ETFs / stocks, ×100
multiplier) + BTC · ETH · SOL on the live market feed.

| Tab | What you get |
|-----|--------------|
| **Overview · GEX & Dealers** | Gamma exposure by strike (dealer-signed, $/1%), **call wall / put wall**, **gamma flip**, **max pain**, regime banner (long-γ pin & suppress vs short-γ trends amplify), estimated **dealer positioning** across a ±2% spot scan, hover readouts per strike |
| **Heatmaps · Strike × Expiry** | Strike × expiry intensity grids for **GEX, VEX (vanna), IV, OI, volume** — net / call / put split, ATM marker, walls highlighted, per-row totals, top-strikes table |
| **Options Flow · Live Tape** | Every print: time, option, Δ, expiry (0DTE badged), side @ ask/bid/mid, qty, price, premium, IV, exchange — **sweep** ⚡ and **block** ▦ flags; summary cards (total premium, call/put ratio, buy/sell pressure, sweeps, blocks, 0DTE share), **largest prints**, premium-flow buckets (calls bought/sold, puts bought/sold), live 0DTE activity monitor |
| **Contracts · Skew & IV** | Per-contract price chart with IV and delta overlays (any strike / call / put / tenor), **volatility skew by delta** across 0DTE→90d, ATM **IV term structure** |

### Terminal layout (v1.9)

- **Left side-nav rail** with every major functionality — Strategies · Gamma & Flow ·
  Option Chain · Trading · Paper Desk — collapsible to icon-only mode
- **Strategies catalog is collapsible** — one click tucks the 131-strategy rail away
  for a full-width strategy workspace
- **Payoff chart up front** — the interactive payoff & risk profile is the FIRST thing
  you see on any strategy (credit/debit + POP in the header), before the prose tabs
  (Intelligence · Live Data · Metrics · Platforms · Backtest · Structure)

## The Agentic Research Desk (AI Copilot)

An embedded **multi-agent options research team** running on the
[Vercel AI SDK](https://sdk.vercel.ai) (`streamText` / `generateText`,
multi-step tool-calling loops, `useChat` streaming), wired directly into the
terminal's own analytics core — and grounded in **REAL live exchange data**
(Deribit · Bybit · OKX · Aevo · Paradex/tradeparadigm · Derive v3):

| Agent | Specialty | Toolset |
|---|---|---|
| 📈 **Trend Scout** — Technical Analyst | Trend structure, momentum, volume | market state · price history · indicator suite (EMA/RSI/MACD/Stoch/ADX/OBV/VWAP/ATR/Bollinger) — on real Bybit klines |
| 🕯️ **Pattern Hawk** — Chart Analyst | Price action & chart patterns | candlestick patterns (12) · S/R levels · trendlines · double top/bottom · H&S · triangles · channels · flags · Fibonacci |
| 🦉 **Macro Owl** — Fundamental & Macro | Regimes, positioning, scenarios | market environment · real funding/OI/flow · cross-asset correlations · probability-weighted scenario map |
| 🌊 **Vol Oracle** — Volatility Analyst | IV regime & relative value | IV term structure (7/30/90d) · 25Δ skew · HV vs real Deribit IV · IV percentile & regime |
| 🎯 **Risk Quant** — Profitability & Likelihood | Probability & expected value | Monte Carlo (up to 20k fat-tail paths) · POP/EV/breakevens · scenario stress · strategy comparison |
| 📜 **Ledger Hound** — Backtest Analyst | Validating ideas on real history | strategy backtests on Bybit spot klines with Deribit IV calibration: win rate, profit factor, expectancy, Sharpe, max drawdown, equity curve |
| ⚡ **Gamma Ray** — 0DTE Specialist | Same-day expiry plays | 0DTE scanner across all venues: expected move from the live straddle, gamma/OI pin map, ranked structures with real quotes/POP/EV |
| 🧩 **Legs Weaver** — Multileg & Multihop Strategist | Complex structures & roll chains | multileg constructor · multihop roll-chain planner (per-hop greeks/carry/triggers) · cross-venue best-execution routing |
| ⚒️ **Strategy Smith** — Strategy Architect | Trade design | 131-strategy catalog search (incl. 0DTE + roll-ladders) · live-spot leg resolution · full strategy analytics · final ranking |

A **Research Director** orchestrator (chat) understands intent, dispatches
the right specialists, reconciles their findings, verifies economics and
offers **one-click "Load into Strategy Builder"** for any recommendation.

**Deep Research pipeline** — run the entire desk over an asset: the four
research agents investigate sequentially, Risk Quant stress-tests likelihood,
Ledger Hound backtests on real exchange history, Gamma Ray scans the 0DTE
expiry, Legs Weaver designs multihop/multileg structures with cross-venue
routing, Strategy Smith designs the trade, and the Director streams a full
**research dossier** (executive summary → technical/chart → macro/vol →
likelihood → backtest evidence → 0DTE & structure desk → recommendation →
risk notes) with loadable strategy cards. The pipeline is resilient by
construction: heartbeats every 4s, per-stage wall-clock budgets, retries and
stage-skip-on-failure — it never hangs.

Two endpoints power it:

- `POST /api/ai/copilot` — interactive Research Director chat
  (`streamText` + 21 tools + 9-agent dispatch incl. paper-trading, AI SDK data stream → `useChat`)
- `POST /api/ai/research` — the deep-research pipeline (NDJSON event stream:
  heartbeats, stage progress, agent reports, strategy payloads, streaming dossier)

**Live exchange connectivity** (`src/lib/ai/exchange-feeds.ts`). Every venue
with public options market data is connected and normalized into one chain
shape (real strikes, IVs, greeks, OI, bid/asks):

| Venue | Data | Notes |
|---|---|---|
| **Deribit** | full chains, mark IVs, OI, volume, bid/ask, index spot, historical vol | the reference crypto options venue |
| **Bybit** | USDT option tickers with IV + greeks, perp funding/OI, spot klines (15m–1d) | klines power the backtest engine |
| **OKX** | both option families (USD_UM linear + inverse), IV implied from quoted mids | 1400+ BTC instruments |
| **Aevo** | USDC options incl. same-day 0DTE expiries with greeks | |
| **Paradex (tradeparadigm)** | **REAL quotes** — bid/ask, mark IV, bid/ask IV, full greeks, OI, index, 24h volume, 1 frame/sec per market | served through a local SBE bridge (`mini-services/paradex-sbe-bridge.mjs`) that decodes Paradex's public binary WebSocket feed (schema 1:2); falls back to the IV-surface model if the bridge is down |
| **Derive v3 (ex-Lyra)** | **REAL quotes** — full `api.derive.xyz/v3` JSON-RPC tickers: best bid/ask (price+size), IV, greeks, OI, volume, mark & index per expiry | 600+ live BTC instruments incl. same-day 0DTE; BTC/ETH/SOL |

Also exposed as HTTP APIs: `GET /api/chain?asset=BTC&venue=deribit` (live
chain + expiry calendar + automatic venue fallback) and `GET /api/venues`
(health, latency, instruments, spot, ATM IV per venue).

## The Paper Trading Desk (real prices, virtual money)

A virtual **$100,000 USDC account** that executes against the **real
best-bid/offer of all six connected exchanges** — every fill is a live venue
price, not a simulation:

### The Decision Hub — the whole product in one stance (NEW)

`GET /api/decision` + the Paper Desk's first panel (dockable/pinnable like
everything else): EVERY data family in the terminal fused into one answer —
**stance −100..+100** (RISK-ON … RISK-OFF) with **confidence** and **pillar
agreement**, five weighted pillars (Kalman trend · the model room's P(up)
panel · order flow & tape · dealer gamma & structure · paper-book alignment),
the **vol edge** (IV(30d) vs the GARCH forecast → RICH/CHEAP/FAIR premium),
every statistical model's live verdict, the **top strategy fits** from the
131-strategy catalog scored against the current context, the risk block
(half-Kelly, CVaR95, drawdown), the forecast cross-check (climatology vs ML
vs Monte-Carlo P(up)), whole-market breadth, the levels that matter — and
the **action battery**: what to actually do right now, with rationale and
sizing numbers. The copilot gets it all via the `decision_hub` and
`model_suite` tools; the autopilot can gate its aggressive actions on the
hub's confidence (`stanceGate`) and size scale-ins with its **half-Kelly**
fraction (`kellySizing`); the morning brief carries the stance digest.

- **Smart routing** — `venue=auto` buys at the lowest live ask and sells at
  the highest live bid across Deribit · Bybit · OKX · Aevo · Paradex · Derive
- **Realistic frictions** — per-venue taker fees (2–3 bps of notional),
  short-option margin (15% of strike notional), buying-power checks
- **Market + limit orders** — market orders fill instantly at the venue BBO;
  limit orders rest and re-check against live quotes on every refresh
- **Live marks & P&L** — positions re-mark to venue mid prices, unrealized /
  realized P&L, win rate, fees, equity curve
- **Expiry settlement** — expired positions settle at intrinsic vs spot
- **Strategy paper-testing** — deploy the whole builder strategy (or any
  multi-leg package) as one atomic trade: strikes snap to the nearest listed,
  margin is checked in aggregate, every leg auto-routes to its best venue,
  and the package is tagged for tracking
- **AI-executable** — the copilot ships `paper_account`, `paper_order`,
  `paper_close` and `paper_deploy_strategy` tools, so the Research Director
  can paper-trade its own recommendations on request ("paper-deploy an iron
  condor", "buy 0.1 BTC 84k call", "close my short put")

**Autopilot — the auto-rebalance loop** (`src/lib/positions/autopilot.ts`).
The decision engine above is wired into a server-side loop (single instance
started by `src/instrumentation.ts` at server boot): every cycle it evaluates
every open position against the whole live market stack and executes the
composite decisions — `TAKE_PROFIT` / `EXIT` (close), `ROLL` (close +
re-deploy one cycle further out at the same moneyness), `ADJUST` (partial
trim), `SCALE_IN` (add) — behind explicit guard rails:

- master switch (default **off**) + **dry-run mode** (default **on**: the
  journal previews every action without touching the account)
- confidence gate (default 70) · per-position cooldown (default 30 min) ·
  max actions per cycle (default 2) · per-action toggles (take-profit/exit on;
  roll/trim/scale-in opt-in)
- every evaluated action lands in a persistent audit journal
  (`data/autopilot-journal.json`) — executed vs planned, fill prices,
  realized P&L
- controllable from the Paper Desk panel, the API and the copilot
  (`autopilot_status` / `autopilot_control` tools — "turn on the autopilot",
  "what did it do overnight" are answered from the live state)

API: `GET|POST /api/positions/autopilot` (status · patch · `run_now` ·
`reset_journal` · `reset_settings`). Loop opt-out for hosting without side
effects: `VOLOS_AUTOPILOT=0`.

**Morning brief** (`src/lib/positions/morning-brief.ts`). Once a day
(default **08:00 Asia/Karachi** — configurable hour + timezone) the same
loop rolls the desk's daily brief: overnight tape recap per asset, portfolio
rollup (equity · net Greeks · ±1-ATR stress · margin), the per-position
decision digest from the fusion engine, the watchlist of positions sitting
near a management threshold, what the autopilot did since the previous brief,
and an AI narrative synthesized from those exact numbers. Stored for 30 days
(`data/morning-briefs.json`); rendered in the Paper Desk panel and readable
by the copilot (`morning_brief` tool). API: `GET|POST
/api/positions/morning-brief`.

**Dockable panels — drag, adjust, expand, collapse — EVERYWHERE.** Every
part inside every workspace is adjustable, expandable and collapsible:
`<Dock>`/`<DockPanel>` (`src/components/terminal/dock/`) turns each panel
into a card with
- **drag-reorder** — header grip, drop on another panel; layout persists
  per view in localStorage
- **adjust height** — drag the panel's bottom edge to ANY pixel height
  (persisted), or cycle 220px → 460px → auto presets; double-click the
  handle to reset
- **expand** — one click to a fullscreen focus overlay (Esc or backdrop
  restores; content stays mounted so live charts keep streaming)
- **collapse** — smooth animated collapse whose children STAY MOUNTED —
  live panels keep their SSE/polling subscriptions through the round trip
- **Open in Builder** pin — the live section docks into the **Builder
  workspace** (`BuilderDock`) as LIVE cards (switcher strip, drag reorder,
  unpin) that keep rendering their real components

Wired today across ALL views: QuantLab (every tab), Order Flow (chart ·
projection · KPIs · CVD · liquidations · rail · whole market), Forecast,
Gamma & Flow, Option Chain, Trading, Strategies (payoff · structure ·
intelligence · metrics · routing · platforms · live-data · backtest),
BackQuant (all tab panels), Script Lab (windows keep their own drag/resize
plus collapse + fullscreen), and the Paper Desk column. Dense secondary
chip rows collapse behind shadcn `Collapsible` triggers (Order Flow
"layers"), and persisted UI state rides the shared `usePersistedState`
external-store hook.

UI: **Paper Desk** tab — account bar with equity curve, order ticket with a
live cross-venue quote preview, positions with live marks and one-click
close, resting orders, fill history and a "Paper-deploy <builder strategy>"
button. API: `GET /api/paper`, `POST /api/paper` (`order` · `close` ·
`cancel` · `strategy` · `preview` · `reset`). State persists to
`data/paper-account.json`.

**Paradex SBE bridge** (`mini-services/paradex-sbe-bridge.mjs`). Paradex's
public REST market data requires JWT auth and its public WebSocket requires
Simple Binary Encoding since 2026-09-21, so a tiny standalone Node service
maintains one SBE WebSocket (`wss://ws.api.prod.paradex.trade/v1`), decodes
the binary `MarketSummaryEvent` frames (real bid/ask, IVs, greeks, OI) and
serves lease-based per-market snapshots on `127.0.0.1:3100`. Start it next
to the frontend: `node mini-services/paradex-sbe-bridge.mjs` (needs the
`ws` package).

**Provider bridge.** The agents run on a custom `LanguageModelV1` provider
(`src/lib/ai/zai-provider.ts`) that adapts the z-ai-web-dev-sdk backend
(GLM, OpenAI-compatible tool calling + SSE streaming) to the Vercel AI SDK —
so the entire standard AI SDK toolkit works unchanged, with per-call
timeouts and capped 429-aware retry/backoff built in.

**Market intelligence engine** (`src/lib/ai/market-intel.ts`). Agents reason
over the same market the terminal renders: real Bybit kline history
(15m/1h/4h/1d OHLCV, cached) with a seeded regime-switching GBM fallback,
real Deribit index spot and ~30d ATM IV, real funding/OI/flow, the full
indicator suite, candlestick & chart pattern detection, volatility regime
analysis, cross-asset correlation, environment scenarios and Monte Carlo
simulation — all server-side, all consistent with the pricing core in
`src/lib/pricing.ts`.

## What's inside

| Layer | Tech | Highlights |
|---|---|---|
| **Matching engine** (`rust-backend/src/clob.rs`) | Rust, integer ticks/lots | Price-time priority, LIMIT / MARKET / POST-ONLY / IOC / FOK / STOP-MARKET / STOP-LIMIT, self-trade prevention (cancel-newest / cancel-oldest / decrement), price collars, L1/L2/L3 market data, amend (qty-down keeps priority) |
| **Trading engine** (`trading.rs`) | Tokio, 1 Hz loop | 3 market-maker desks with inventory-skewed quoting, flow bots, stop triggers, everlasting-option funding accrual, accounts + OMS |
| **Strategy RFQ** (`rfqs.rs`) | — | Firm package quotes for **entire strategies (up to 25 legs)** from 6 dealers; latency, inventory skew, pull-and-requote on theo moves, atomic execution, dealer delta hedge via the router |
| **Venue router** (`venues.rs`, `livefeed.rs`) | reqwest + simulation | Composite book across Volos CLOB + Derive + Paradex + Paradigm; greedy fee-adjusted best execution with participation caps; live Derive/Paradex REST anchoring with graceful fallback |
| **Risk engine** (`risk.rs`) | — | SPAN-like portfolio stress margin (spot × vol grid repricing), Greeks aggregation per underlying, pre-trade checks, position/accounting limits |
| **Fees & equilibrium** (`fees.rs`) | — | Maker-taker schedule chosen so spread/2 − rebate ≥ adverse-selection + carry cost; inventory skew mean-reverts dealer inventory |
| **Pricing core** (`pricing.rs`, `surface.rs`, `norm.rs`) | — | Black-Scholes-76 + Greeks, implied vol solver, Paradigm-paper-exact **everlasting options** (2⁻ⁿ weighted equivalent portfolio), SVI vol surface with term structure per asset (BTC/ETH/SOL) |
| **Strategy catalog** (`strategies.rs` + shared `strategies.json`) | — | **131 strategies, 1–25 legs**, parametric strikes (multipliers of live spot), 8 families: direction / income / volatility / protection / spreads / perpetual-native / multi-leg monsters / **0DTE same-day** + multihop roll-ladders |
| **Terminal** (`src/`) | Next.js 16, React 19, Tailwind, zustand, **Vercel AI SDK** | Strategy builder with interactive payoff canvas, intent wizard, **live option chain** (real venue quotes, separated BUY/SELL × CALLS/PUTS, real expiry calendar), **strategy library**, **trading view** (ticket + L2 book + tape + orders + positions + risk + connected-exchanges panel), RFQ desk, venue router panel — and the **Agentic Research Desk**: 9 AI agents (technical · chart · macro · vol · profitability · backtest · 0DTE · multileg/multihop · strategy) with live-exchange data, deep-research pipeline and one-click strategy loading |

## Quickstart

### 0. Always-on local preview (recommended)

One script installs what's missing and **supervises**
http://localhost:3000 — adopts the port when a server is already serving
(the sandbox preview process, a `next dev` you started yourself) and
otherwise starts the dev server itself with a 5-second health-check loop:
if whatever serves the port ever dies or hangs, the script takes it over
and keeps the terminal up — on localhost AND the preview URL:

```bash
bash run-local.sh            # UI on :3000, auto-restart loop  (or: bun run local)
bash run-local.sh --full     # + Rust engine (prebuilt binary if present, else cargo)
bash run-local.sh --stop     # stop everything the script started
```

Logs land in `.local-logs/`; pick another port with `--port 3001`. With `--full`
the engine starts from the prebuilt binary at
`rust-backend/target/release/volos-backend` when it exists (no Rust toolchain
needed); otherwise it builds with cargo in the background while the UI is
already up.

### 1. Rust engine (port 3031)

```bash
cd rust-backend
cargo test                 # 27 unit tests: catalog, matching, RFQ, risk, pricing
cargo run --release        # starts analytics + trading engine on :3031
```

### 2. Frontend (port 3000)

```bash
bun install                # or npm install
bun run dev                # or npm run dev
```

Open http://localhost:3000. The terminal auto-connects to the Rust engine
(SSE); if the engine is down it falls back to a client-side market
simulation so the UI stays usable.

### 3. Optional: build the release binary

```bash
cd rust-backend && cargo build --release
./target/release/volos-backend            # VOLOS_PORT=3031 by default
```

### 4. Deploy on InstaBox (cloud computer, public HTTPS URL)

The terminal can be deployed to an [InstaBox](https://instabox.sh) cloud
machine — a full Linux VM (4 vCPU / 8 GiB) — with one command, and exposed
on a public `https://<port>-<machine>.instabox.tech` URL:

```bash
bun run deploy:instabox            # create machine → push tracked files →
                                   # bun install + prisma + next build →
                                   # start standalone server → publish :3000
bun run deploy:instabox:wake       # wake a paused machine + health check
bash scripts/deploy-instabox.sh --update   # re-push code, rebuild, restart
bash scripts/deploy-instabox.sh --stop     # stop (disk + URL stay)
```

Auth: `INSTABOX_API_KEY` (an `ibk_…` key from instabox.sh) in the
environment or `.env.local` (git-ignored — note that sandbox environment
resets wipe `.env.local`, so re-add the key before redeploying).
The deploy uses the production standalone build (`bun run build` →
`node .next/standalone/server.js`) and its own SQLite at
`/data/volos/db/custom.db` — the sandbox/dev database is never shipped.
On the free plan the machine auto-pauses after 30 idle minutes (URL and
disk persist; `deploy:instabox:wake` restores it, with the server process
still in memory). AI-provider keys (`OMNIROUTE_API_KEY`, …) are optional —
add them to `/data/volos/.env.local` on the machine to activate the
copilot's gateway tiers.

---

## The strategy catalog — 131 strategies in ONE workspace

Defined once in [`rust-backend/strategies.json`](rust-backend/strategies.json)
(single source of truth, generated by `scripts/gen_strategies.py`), embedded
into the Rust binary via `include_str!` and imported directly by the
TypeScript frontend — the two can never drift.

- **Direction (31)** — long call/put, spreads, ZEBRA, PMCC, seagulls, risk reversals, synthetics, calendars, diagonals, ratios, strap/strip
- **Income (27)** — straddles/strangles (short), iron condors/butterflies, condors, BWBs, jade lizards, double calendars/diagonals, Christmas trees, covered structures, put ladders
- **Volatility (15)** — straddles/strangles/guts (long), reverse iron condor/fly, reverse butterflies, Sydney, term stacks
- **Protection (10)** — collars, fences, convex tail hedges, crash ladders, everlasting hedges, delta-hedged calls
- **Spreads (8)** — boxes, conversions, reversals, time butterflies, albatross, unbalanced structures
- **Perpetual-native (15)** — everlasting versions of the above + funding-term-structure trades
- **Multi-leg monsters (18)** — 8 to **exactly 25 legs**: Ladder Condor 10, Grand Christmas Tree 12, Spectrum Condor 16, Butterfly Mesh 18, Perpetual Income Grid 20, Convexity Cascade 21, Vol Surface Portfolio 25, Full Spectrum 25
- **0DTE (7)** — same-day expiry gamma plays (the CBOE SPX playbook, crypto-native)

Every strategy resolves parametrically against live spot (strikes are
multipliers snapped to the asset's grid), so any strategy is instantly
loadable on BTC, ETH or SOL — into the **builder**, the **RFQ desk**, or the
**CLOB** (each resolved leg registers as a tradable instrument).

### The unified Strategies workspace — one UI, not scattered parts

Everything strategy-related lives in **one terminal view** (Strategies in the
nav), organized as a catalog rail + a seven-tab workspace:

- **Catalog rail** — all **131 strategies in one place** as cards *or* a dense
  table (name · view · legs · credit/debit · live premium · venue count ·
  complexity), with search, category/view/leg-count filters **and venue-era
  filters** (All / Modern / Legacy / TradFi, or any specific platform).
- **Intelligence** — what each strategy IS, when it's used, advantages,
  disadvantages and the detailed mechanics of the strategy itself.
- **Live Data** — market snapshot (spot · 24h · IV 30d · funding APR · OI ·
  volume · expected move · IV 7d/90d · 25Δ risk reversal · IV premium ·
  turnover), strategy analytics (max P/L · POP · EV · R/R · breakevens ·
  margin), net Greeks, carry budget, per-leg quotes + on-demand Rust engine
  verification.
- **Metrics** — the deep layer: ATM IV term structure, 25Δ skew / risk
  reversal / butterfly, expected-move bands, **second-order Greeks** (vanna ·
  charm · vomma · speed) per leg and net, **VaR 95/99 · CVaR ·
  probability-of-touching**, the spot×IV stress grid, and execution economics
  (capital · ROC · theta yield · slippage · funding drag).
- **Platforms** — **smart order routing & creation** first: every venue the
  strategy can run on is scored on four dimensions — **efficiency** (all-in
  cost: taker/maker fees, per-contract, settlement, multi-ticket overhead,
  modeled slippage as % of premium), **performance** (order-ack latency, fill
  probability for this exact ticket, expected time-to-fill), **price & profit
  optimization** (maker-capture plan, fee savings vs crossing, price
  improvement, % of theoretical edge retained) and **safety & security**
  (custody tier, central clearing / insurance fund, pre-trade risk checks,
  kill-switch, failover) — weighted into a composite that ranks the venues and
  names the best route, and every venue expands into its **order-creation
  recipe** (pre-trade risk budget → ticket structure → limit pricing vs theo →
  execution model & TIF → post-trade guards). Below it, the full venue map:
  every **modern** venue (Derive · Paradex · Aevo · Hyperliquid · Panoptic)
  and every **legacy** venue (Deribit · OKX · Bybit · Binance · CME crypto ·
  CBOE SPX/0DTE · CME equity · Nasdaq/PHLX · MIAX · IBKR) with a per-strategy
  verdict — native / synthetic / partial / not listed — the adaptation recipe
  (roll ladders, split tickets, futures hedges), fee estimates on the live
  premium, margin model and ticket-width limits. TradFi venues map the
  *archetype* onto their own underlyings, so the 0DTE book maps to CBOE SPX
  and the calendars to CME ES.
- **Backtest** — how the strategy has **actually performed in the past** on
  real exchange history: Bybit spot klines + live Deribit IV calibration,
  legs re-struck at every cycle's entry spot, Black-Scholes daily
  mark-to-market, settlement at intrinsic, fees + slippage per leg. Returns
  the equity curve, 90–730-day windows, win rate, profit factor, expectancy,
  Sharpe/Sortino, max drawdown, R-multiples and the last cycles one by one
  (everlasting legs are modeled as dated options rolled every funding period).
  Exposed as `POST /api/strategies/backtest`.
- **Structure** — legs resolved on live spot with moneyness and tenor.
- **Payoff** — interactive payoff & risk chart (expiry/now/decay cones).
- **Customize** — the full builder (legs editor, greeks, scenarios) embedded
  behind a one-click *Customize in Builder*.

### 25-leg creation everywhere

Legs creation is a first-class capability across the whole terminal:

- **Strategy Builder** — add/remove/duplicate legs with a live `n/25` counter
- **Strategy Library** — every catalog entry loads with all its legs resolved
- **Option Chain** — add calls/puts at any strike (capped at 25 with a warning)
- **Intent Wizard** — compiled candidates open fully-populated in the builder
- **Analytics** — RFQ tab shows the package leg count
- **Trading view** — the RFQ desk quotes the whole 25-leg package atomically

## The Chart Desk — TradingView-style price charts (OpenAlgo Charts, NEW)

The terminal now has a real **price-chart surface** (rail: `Chart Desk`), built on the
open-source **OpenAlgo Charts** engine (npm `openalgo-charts`, Apache-2.0, zero
dependencies — candles, 112 built-in indicators, 90 drawing tools, 13 chart types,
bar replay, alerts, objects/data panels, touch layout):

- **Candles like TradingView**: top bar with symbol search (24 USDT-perps), interval
  pills (5m→1d), chart-type selector, drawing rail, status line with live OHLCV,
  per-bar countdown, crosshair + legends.
- **Bars ride our own data plane** — `GET /api/chartdesk/bars` (windowed SQLite
  kline mirror → live Binance → **OKX USDT-perp fallback** when Binance geo-blocks
  the host; endTime-paged history up to 5000 bars back, taker-buy volume carried for
  the orderflow natives).
- **112 built-in indicators** with settings dialogs, searchable picker.
- **ANY VolScript/Pine script runs as a chart study** — the whole Script Lab
  (24 builtin scripts + every saved user script + the current editor draft)
  registers as studies in the SAME picker: `plot()/plotshape()/plotcandle()/
  plotbar()/plotchar()/plotarrow()/fill()/bgcolor()/barcolor()/hline()` all
  render (bands, per-bar shading, recolored candles, signal markers), and
  `strategy()` scripts paint their backtest entries/exits on the chart.
- **The deep loop**: a study's legend **SOURCE** button opens its code in the
  Script Lab editor; the editor's **"on price chart"** button pushes the running
  script onto this chart (works even when the desk is closed — queued and added
  on boot). Saved layouts restore studies across reloads.

## Pine Script v6 — the engine, the 97-script catalog, and the import pipeline

Everything pine runs on the **PineWASM engine** (rust → wasm, in-browser/offline).
The catalog (`Library → pine v6`) is **97 scripts**:

- **47 TradeIQ ports** (8 categories, every entry carrying the YouTube video it
  came from) + 2 core references,
- **48 verified web ports** — harvested from public MIT/MPL-2.0 GitHub strategy
  collections (Alorse, Quant-Edge, WavesUnchained, TradingSignalBot), each one
  pulled through the import pipeline and **verified on real venue bars**
  (BTC 1h/15m/4h + ETH 1h, 1000 bars each) before shipping: strategies only
  made the cut when they compiled, traded and closed positions honestly —
  no same-bar round trips, no positions held to the last bar. Provenance
  (repo URL, author, license, original pine version) travels with every entry.

**The import pipeline** (`src/lib/pinewasm/migrate.ts`) makes ANY pine script
runnable — pasted, uploaded, or fetched from a URL:

- **v4/v5 → v6 auto-migration** — typed `input.int/float/string/source`
  rewrites (the engine only accepts *typed* inputs in `ta.*` calls),
  `ta.*`/`math.*`/`str.*`/`request.security` renames, `study()→indicator()`,
  `iff()→ternary`, boolean direction args → `strategy.long/short`,
  `transp=` folding into `color.new()`, bare v4 color names.
- **exit-persistence repair** — `strategy.exit` declared once inside the entry
  `if` does not persist on this engine (TradingView keeps such orders alive):
  stop/limit levels are captured into `var float`s at entry and the exit is
  re-declared every bar while in position, gated to the bar AFTER entry (the
  engine fills same-bar; TradingView fills at next bar open).
- **engine normalization** — `initial_capital=` dropped from strategy headers
  (small capital + fraction-of-equity sizing rounds order qty to 0 → zero
  fills).

Import UI: the editor's **import** button opens a dialog with two modes —
**paste/file** (any v3-v6 source, live migration badges + change log) and
**from URL** (any page URL — the server fetches it via
[Firecrawl](https://firecrawl.dev) when `FIRECRAWL_API_KEY` is set, plain
fetch otherwise, extracts every pine code block and lists them for one-click
import). `POST /api/scriptlab/import-url`.

Captures: `docs/assets/chartdesk-captures/`.

## Next.js API (port 3000)

```
POST /api/strategies/backtest    strategy backtest on real exchange history
                                 (Bybit klines + Deribit IV calibration):
                                 body { asset, strategyName, windowDays, legs[] }
                                 → stats + equity curve + sample cycles
GET  /api/venues                 live health of every connected options exchange
GET  /api/chain                  normalized live chains across venues
GET  /api/chartdesk/bars         deep paged OHLCV for the Chart Desk widget
                                 (SQLite mirror → Binance → OKX fallback;
                                 from/to/countBack, up to 5000 bars back)
POST /api/scriptlab/import-url   fetch a web page (Firecrawl when configured)
                                 and return every pine code block found for
                                 one-click import into the editor
```

## HTTP API (port 3031, all camelCase JSON)

```
GET  /health                                   engine health + catalog size
GET  /api/v1/market/snapshot                   spot/IV/funding for BTC/ETH/SOL
GET  /api/v1/market/stream                     SSE — market ticks (1 Hz)
GET  /api/v1/options/chain?underlying&expiry   full chain with IVs + Greeks
GET  /api/v1/vol/surface                       SVI surface + term structure

POST /api/v1/strategy/analyze                  full analytics: curves, Greeks,
                                               breakevens, POP, EV, margin, carry
POST /api/v1/strategy/quote                    5-maker package quote (sim)
POST /api/v1/intent/compile                    intent → candidate strategies

GET  /api/v1/strategies                        131-strategy catalog + metadata
GET  /api/v1/strategies/{id}/resolve           legs resolved on live spot
                                               (+ instruments registered on the CLOB)

GET  /api/v1/trading/state                     L1s, account, positions, Greeks, venues
GET  /api/v1/trading/instruments               every instrument's top of book
GET  /api/v1/trading/book?instrument&depth     L2 + L3 depth
POST /api/v1/trading/order                     place (all kinds, STP, triggers)
POST /api/v1/trading/order/amend               amend price/qty (priority rules)
POST /api/v1/trading/order/cancel              cancel one
POST /api/v1/trading/order/cancel-all          sweep (optionally per instrument)
GET  /api/v1/trading/orders                    OMS history for the demo account
GET  /api/v1/trading/tape                      public trades
GET  /api/v1/trading/stream                    SSE — l1_all / trades / orders / account / rfq

POST /api/v1/rfq                               create strategy RFQ (≤25 legs)
GET  /api/v1/rfq/{id}                          session + live firm quotes
POST /api/v1/rfq/{id}/execute                  take a dealer's quote (atomic;
                                               dealer hedges via the router)
POST /api/v1/rfq/{id}/cancel                   cancel session

GET  /api/v1/venues                            venue connectivity + latency
GET  /api/v1/venues/quotes?instrument          composite external book
POST /api/v1/venues/route                      best-execution route plan

GET  /api/v1/risk                              margin, Greeks, limits, health
GET  /api/v1/fees                              fee schedule + equilibrium notes
```

### Agentic AI endpoints (Next.js, port 3000)

```
POST /api/ai/copilot                           Research Director chat — multi-step
                                               agentic loop, agent dispatch, strategy
                                               loading, paper trading; AI SDK data stream.
                                               MEMORY-GROUNDED: persists every turn
                                               (RAG) and auto-recalls past exchanges;
                                               restores the thread after reloads
POST /api/ai/research                          Deep Research pipeline — NDJSON events:
                                               stages, agent reports, strategy
                                               payloads, streaming dossier (dossiers
                                               are persisted into memory too)
GET  /api/ai/providers                         Which AI backend answers (omniroute /
                                               glm), failover + circuit state,
                                               gateway reachability, memory size
GET  /api/paper                                Paper account: equity, positions with
                                               live marks, P&L, resting orders, fills
POST /api/paper                                Paper actions: order | close | cancel |
                                               strategy | preview | reset
GET  /api/chain?asset=BTC&venue=paradex        Live options chain per venue (auto
                                               fallback) + expiry calendar
GET  /api/venues?asset=BTC                     Venue health, latency, instruments,
                                               spot, ATM IV
```

### AI providers — OmniRoute / Respan gateways + GLM fallback

The desk answers through a **model router** (`src/lib/ai/model-router.ts`):
any OpenAI-compatible gateway with automatic failover to the built-in GLM
backend — the copilot never goes dark because of a dead key, an exhausted
quota, or a downed gateway. Selection order: OmniRoute → Respan → generic
OpenAI-compatible → GLM (or force one with `AI_PROVIDER`).

[OmniRoute](https://github.com/cheaper-inference/OmniRoute) is a free AI
gateway aggregating 375+ providers (150+ with free tiers) behind one
OpenAI-compatible `/v1` endpoint with quota-aware auto-fallback.
[Respan](https://github.com/respanai/respan-gateway) is an open-source Rust
AI gateway — one endpoint, client keys, routing/failover, `/ui/` dashboard.
Configure either by dropping keys into `.env.local` (git-ignored):

```
OMNIROUTE_API_KEY=your-omniroute-key
OMNIROUTE_BASE_URL=https://omniroute.online/v1   # or self-host: http://localhost:20128/v1
OMNIROUTE_MODEL=auto                              # 'auto', 'auto/cheap', 'openai/gpt-…', 'glm/glm-…'
RESPAN_API_KEY=your-respan-client-key
RESPAN_BASE_URL=http://localhost:8080/v1           # self-hosted Respan
RESPAN_MODEL=glm-4-plus
AI_PROVIDER=auto                                   # auto | omniroute | respan | zai (force GLM)
```

**Local gateway stack** — `bash run-local.sh --gateways` starts the whole AI
gateway layer in the background alongside the UI (each piece is skipped
with a warning if its binary/config is missing; GLM failover keeps the
copilot alive regardless):

- `mini-services/zai-shim.mjs` (:20130) — a tiny OpenAI-compatible front for
  the in-sandbox GLM endpoint. It re-reads `/etc/.z-ai-config` on every
  request, so the live session headers (`X-Chat-Id` / `X-User-Id` /
  `X-Token`) are always fresh. OmniRoute and Respan use it as their GLM
  upstream (`glm-*` models).
- **OmniRoute self-host** (:20128 — dashboard + `/v1`) — the published
  `omniroute` npm package, serving from `external/omniroute-data` (its env
  file with `JWT_SECRET` / `API_KEY_SECRET` / `INITIAL_PASSWORD` lives there,
  git-ignored). Providers are added from the dashboard or the CLI
  (`omniroute providers add …`); desk keys are minted via `omniroute
  api-keys post-api-keys` and land in `.env.local`.
- **Respan** (:8080 — `/v1` + `/ui/`) — `external/respan/gateway.toml`
  routes `glm-*` to the shim behind a desk client key (`RESPAN_API_KEY`).

Any other OpenAI-compatible gateway (OpenRouter, LiteLLM, vLLM, Ollama) via
the generic escape hatch: `OPENAI_COMPAT_BASE_URL` + `OPENAI_COMPAT_API_KEY`
+ `OPENAI_COMPAT_MODEL`.

**Z.ai direct configuration** — the built-in GLM backend itself is
configurable (this is what a deployment outside this sandbox needs):
the `z-ai-web-dev-sdk` resolves credentials from `./.z-ai-config` (searched
before `~/.z-ai-config` and `/etc/.z-ai-config`), and `AI_PROVIDER=zai`
pins the desk to it. Set `ZAI_API_KEY` (+ optional `ZAI_BASE_URL` with the
`/v1` prefix, `ZAI_CHAT_ID`, `ZAI_USER_ID`) in the environment and the app
**materializes `./.z-ai-config` itself** at boot, before the first AI call
(`src/lib/ai/zai-config.ts` — env wins over any existing file, written
atomically with mode 600, git-ignored, key never logged). `ZAI_MODEL`
picks the model (default `glm-4-plus`) for every AI pipeline that does not
pin one explicitly. `/api/ai/providers` now reports the active Z.ai config
source (`env` / `project` / `home` / `system` / `none`) next to the model.

```
AI_PROVIDER=zai          # force the Z.ai GLM backend (no gateway probing)
ZAI_MODEL=glm-4-plus     # model for generate/stream pipelines
ZAI_API_KEY=…            # deployment credentials → ./.z-ai-config generated
ZAI_BASE_URL=https://…/v1
```

Resilience: the gateway call happens **before** any token is streamed, so on
failure the request transparently reruns on GLM; a circuit breaker (3
consecutive failures → 5-minute cooldown) stops paying the timeout on every
request while a gateway is down. `/api/ai/providers` and the copilot header
badge expose the active backend and gateway health.

> **Hosting note:** VolOS runs on `localhost:3000` and the sandbox preview
> URL by default. It can ALSO be deployed to a public HTTPS URL on an
> InstaBox cloud machine with one command — see
> **Deploy on InstaBox** below. (An earlier deployment was retired and
> fully deleted; redeploying is a fresh, one-command flow.)

### Conversation memory (RAG) — the copilot remembers

Every copilot turn and every deep-research dossier is persisted to SQLite
(`ConversationSession` / `ConversationMessage`) with a deterministic local
embedding (hashing vectorizer, 384-dim, `src/lib/ai/memory/`). On each request
the latest question is embedded and the **hybrid retriever** (55% embedding
cosine + 45% BM25 + recency tiebreak) pulls the most relevant past exchanges
across ALL sessions into the system prompt as `## Conversation memory`. The
current thread also survives reloads (restored from its persisted tail), and
the model can dig deeper on demand through the `memory_search` tool (plus
`memory_stats`). The chat bar shows the active backend and how many messages
the desk remembers; **New chat** starts a fresh thread — past conversations
stay retrievable. Recall window: 180 days; retention: 2 years.

## Project structure

```
├── rust-backend/
│   ├── strategies.json        # shared catalog (single source of truth)
│   └── src/
│       ├── main.rs            # wiring: engine loop, live feed, SSE, limits
│       ├── api.rs             # all HTTP routes + DTOs
│       ├── clob.rs            # matching engine (L2/L3, all order kinds)
│       ├── trading.rs         # composite engine: OMS, MM desks, flow, stops
│       ├── rfqs.rs            # strategy-level RFQ dealer network
│       ├── venues.rs          # multi-venue liquidity + smart order router
│       ├── livefeed.rs        # Derive/Paradex REST anchoring
│       ├── risk.rs            # portfolio stress margin + Greeks agg
│       ├── fees.rs            # fee schedule + equilibrium parameters
│       ├── strategies.rs      # catalog loader/resolver + tests
│       ├── pricing.rs         # BS-76, Greeks, everlasting baskets
│       ├── surface.rs         # SVI surface per asset
│       ├── payoff.rs          # strategy analytics engine
│       ├── compiler.rs        # intent → strategy compiler
│       ├── quotes.rs          # analytic package quotes
│       ├── market.rs          # GBM/OU market simulator
│       ├── models.rs          # validated request/response models (≤25 legs)
│       └── security.rs        # rate limiting + security headers
├── scripts/
│   └── gen_strategies.py      # catalog generator + validator (≥100, ≤25 legs)
├── src/                       # Next.js terminal (see src/components/terminal/)
│   ├── app/api/ai/            # agentic endpoints: /copilot (chat) · /research (pipeline)
│   ├── components/terminal/paper-view.tsx  # Paper Trading Desk UI
│   ├── components/terminal/copilot/  # Agentic Research Desk UI
│   ├── lib/ai/                # zai-provider · market-intel · agent-tools · agents
│   ├── stores/copilot-store.ts        # copilot panel + deep-research state
│   └── lib/strategies.json    # catalog mirror for the frontend
└── tests/                     # runtime scripts
```

## Design notes

**Economic equilibrium.** Taker fees (3 bps) cover expected adverse
selection + inventory carry per fill; makers earn a 1.5 bps rebate so that
quoting at a 2×6 bps spread stays profitable; dealer and MM quotes skew
linearly against inventory (κ) so flow mean-reverts positions instead of
trending them. Margin is charged on portfolio stress loss (not per-leg
sums), so hedged structures net naturally.

**Determinism & safety.** Prices are integer ticks and quantities integer
lots — no float drift in matching. Zero `unsafe`. Every request is validated
(finiteness, bounds, whitelists, 25-leg cap, 512 KiB body limit) before it
reaches the math; per-IP token-bucket rate limiting and security headers on
every response.

**Everlasting options** are priced with the exact equivalent-portfolio
construction from the Paradigm paper (White & Bankman-Fried 2021): weights
2⁻ⁿ over n·τ expiries, converged over 48 terms, with funding = mark − payoff
per period.

## Regenerating the catalog

```bash
python3 scripts/gen_strategies.py
```

Validates (≥100 strategies, unique ids, 1–25 legs per strategy, sane
categories/views/complexity, strike multipliers within tradable range) and
writes both `rust-backend/strategies.json` and `src/lib/strategies.json`.
Rust tests re-assert the same invariants at build time.

## License

MIT.
