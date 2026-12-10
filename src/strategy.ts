// Strategy: slow trend rider, pure and deterministic.
//
// Every function here is a pure function of (state, price, time) — no clock,
// no network, no randomness — so the backtest, the paper agent and the Steve
// Capital mandate all run the exact same rules.
//
// Rules (proven on the BTC Ledger practice window: 1.059 vs 0.621 baseline):
//   - 5-minute ticks are noise (0.3-0.5% per tick); the trend is the signal.
//   - Enter only when the close sits above its 48-tick (4h) moving average.
//   - One position per asset, 33% of equity, max 3 open at once.
//   - At most 2 entries per asset per week, 24h cooldown between entries.
//   - Exit on a hard -3% stop from the fill, or a +12% take-profit.
//   - Kill switches on equity drawdown from the peak: -8% halts new entries,
//     -12% flattens everything and stops the agent.
//
// Prices are integer micro-USD (1 USD = 1_000_000). Quantities are integer
// micro-units of the asset (6 decimals, like most Solana SPL tokens).

import { MANDATE } from "./mandate.ts";

export interface Position {
  symbol: string;
  qtyMicro: number; // micro-units held
  entryMicroUsd: number; // fill price, micro-USD per whole unit
  openedAt: number; // ms epoch
}

export interface AssetState {
  closes: number[]; // micro-USD closes, oldest first
  position: Position | null;
  entriesThisWeek: number[]; // ms timestamps of entries (rolling 7d)
  lastEntryAt: number | null;
}

export type Decision =
  | { action: "hold"; reason: string }
  | { action: "buy"; symbol: string; spendMicro: number; reason: string }
  | { action: "sell"; symbol: string; qtyMicro: number; reason: string }
  | { action: "flatten"; reason: string };

export interface AgentState {
  cashMicro: number;
  assets: Map<string, AssetState>;
  equityPeakMicro: number;
  halted: boolean;
  flattened: boolean;
}

export function newState(): AgentState {
  return {
    cashMicro: MANDATE.START_EQUITY_MICRO,
    assets: new Map(),
    equityPeakMicro: MANDATE.START_EQUITY_MICRO,
    halted: false,
    flattened: false,
  };
}

export function assetStateOf(state: AgentState, symbol: string): AssetState {
  let s = state.assets.get(symbol);
  if (s === undefined) {
    s = { closes: [], position: null, entriesThisWeek: [], lastEntryAt: null };
    state.assets.set(symbol, s);
  }
  return s;
}

/** Mark-to-market equity: cash + every position at its latest close. */
export function equityMicro(state: AgentState): number {
  let e = state.cashMicro;
  for (const s of state.assets.values()) {
    if (s.position !== null && s.closes.length > 0) {
      const last = s.closes[s.closes.length - 1];
      e += Math.floor((s.position.qtyMicro * last) / 1_000_000);
    }
  }
  return e;
}

function openPositions(state: AgentState): number {
  let n = 0;
  for (const s of state.assets.values()) if (s.position !== null) n++;
  return n;
}

/**
 * One tick for one asset. Records the close, updates the equity peak and
 * kill switches, then returns the single decision for this asset.
 * Call once per asset per tick, in symbol order.
 */
export function decide(
  state: AgentState,
  symbol: string,
  priceMicroUsd: number,
  nowMs: number,
): Decision {
  const s = assetStateOf(state, symbol);
  s.closes.push(priceMicroUsd);

  // Kill switches are evaluated on equity, but only once per tick per asset
  // is fine: the first asset evaluated in a tick sees the fresh peak.
  const eq = equityMicro(state);
  if (eq > state.equityPeakMicro) state.equityPeakMicro = eq;
  const ddBps = Math.floor(
    ((state.equityPeakMicro - eq) * 10_000) / state.equityPeakMicro,
  );
  if (ddBps >= MANDATE.FLATTEN_ALL_DD_BPS && !state.flattened) {
    state.flattened = true;
    return { action: "flatten", reason: `equity -${(ddBps / 100).toFixed(2)}% from peak, flattening all` };
  }
  if (ddBps >= MANDATE.HALT_NEW_ENTRIES_DD_BPS) state.halted = true;
  if (ddBps < MANDATE.HALT_NEW_ENTRIES_DD_BPS) state.halted = false;
  if (state.flattened) return { action: "hold", reason: "agent flattened, stopped" };

  // Exit first: a position is managed, never averaged down.
  if (s.position !== null) {
    const p = s.position;
    if (priceMicroUsd * 10_000 <= p.entryMicroUsd * (10_000 - MANDATE.STOP_BPS)) {
      return { action: "sell", symbol, qtyMicro: p.qtyMicro, reason: `stop -3% from fill $${(p.entryMicroUsd / 1e6).toFixed(4)}` };
    }
    if (priceMicroUsd * 10_000 >= p.entryMicroUsd * (10_000 + MANDATE.TAKE_PROFIT_BPS)) {
      return { action: "sell", symbol, qtyMicro: p.qtyMicro, reason: `take-profit +12% from fill $${(p.entryMicroUsd / 1e6).toFixed(4)}` };
    }
    return { action: "hold", reason: "position open, no exit trigger" };
  }

  // Entry: above the 48-tick average, with all the guardrails.
  if (state.halted) return { action: "hold", reason: "halted: drawdown kill switch" };
  if (openPositions(state) >= MANDATE.MAX_OPEN_POSITIONS) {
    return { action: "hold", reason: "3 positions already open" };
  }
  if (s.closes.length < MANDATE.MA_TICKS) {
    return { action: "hold", reason: `warming up MA (${s.closes.length}/${MANDATE.MA_TICKS} ticks)` };
  }
  const window = s.closes.slice(-MANDATE.MA_TICKS);
  let sum = 0;
  for (const v of window) sum += v;
  const ma = sum / MANDATE.MA_TICKS;
  if (priceMicroUsd <= ma) {
    return { action: "hold", reason: `below 48-tick MA $${(ma / 1e6).toFixed(4)}` };
  }
  const weekAgo = nowMs - 7 * 24 * 60 * 60_000;
  s.entriesThisWeek = s.entriesThisWeek.filter((t) => t > weekAgo);
  if (s.entriesThisWeek.length >= 2) {
    return { action: "hold", reason: "weekly entry budget used (2/2)" };
  }
  if (s.lastEntryAt !== null && nowMs - s.lastEntryAt < MANDATE.ENTRY_COOLDOWN_MS) {
    return { action: "hold", reason: "24h entry cooldown" };
  }
  const spend = Math.floor((equityMicro(state) * MANDATE.BUY_PCT_OF_EQUITY) / 100);
  if (spend < MANDATE.MIN_TRADE_MICRO) {
    return { action: "hold", reason: "33% of equity below $5 minimum trade" };
  }
  if (spend > state.cashMicro) {
    return { action: "hold", reason: "insufficient free cash for 33% entry" };
  }
  return { action: "buy", symbol, spendMicro: spend, reason: `above 48-tick MA $${(ma / 1e6).toFixed(4)}` };
}

/** Apply a filled buy to the state. Fee is taken from the spend. */
export function applyBuy(
  state: AgentState,
  symbol: string,
  spendMicro: number,
  fillMicroUsd: number,
  nowMs: number,
): void {
  const s = assetStateOf(state, symbol);
  const netSpend = Math.floor((spendMicro * (10_000 - MANDATE.FEE_BPS)) / 10_000);
  const qtyMicro = Math.floor((netSpend * 1_000_000) / fillMicroUsd);
  if (qtyMicro <= 0 || state.cashMicro < spendMicro) return;
  state.cashMicro -= spendMicro;
  s.position = { symbol, qtyMicro, entryMicroUsd: fillMicroUsd, openedAt: nowMs };
  s.entriesThisWeek.push(nowMs);
  s.lastEntryAt = nowMs;
}

/** Apply a filled sell to the state. Fee is taken from the proceeds. */
export function applySell(
  state: AgentState,
  symbol: string,
  qtyMicro: number,
  fillMicroUsd: number,
): void {
  const s = assetStateOf(state, symbol);
  const p = s.position;
  if (p === null) return;
  const sellQty = Math.min(qtyMicro, p.qtyMicro);
  const gross = Math.floor((sellQty * fillMicroUsd) / 1_000_000);
  const net = Math.floor((gross * (10_000 - MANDATE.FEE_BPS)) / 10_000);
  state.cashMicro += net;
  s.position = null;
}
