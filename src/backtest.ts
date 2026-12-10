// Backtest: run the exact strategy over a CSV of closes.
//
// CSV format (header required): t,symbol,closeUsd
//   t: ISO timestamp or ms epoch. One row per symbol per tick.
//   Ticks are replayed in time order; every symbol at a timestamp is
//   decided before the next timestamp, exactly like the live loop.
//
// Deterministic: same file in, same report out. No network, no clock.

import { readFileSync } from "node:fs";
import { MANDATE } from "./mandate.ts";
import { newState, decide, applyBuy, applySell, equityMicro } from "./strategy.ts";
import { Ledger, usd } from "./ledger.ts";

export interface BacktestReport {
  ticks: number;
  trades: number;
  buys: number;
  sells: number;
  startEquityMicro: number;
  endEquityMicro: number;
  returnBps: number;
  worstDrawdownBps: number;
  openPositions: string[];
}

export function runBacktest(csvPath: string, ledgerPath?: string): BacktestReport {
  const raw = readFileSync(csvPath, "utf8").trim().split("\n");
  const rows: { t: number; symbol: string; closeMicro: number }[] = [];
  for (let i = 1; i < raw.length; i++) {
    const line = raw[i].trim();
    if (!line) continue;
    const [t, symbol, close] = line.split(",");
    const ms = Number.isNaN(Number(t)) ? Date.parse(t) : Number(t);
    const price = Math.round(Number(close) * 1_000_000);
    if (!Number.isFinite(ms) || !symbol || !(price > 0)) continue;
    rows.push({ t: ms, symbol: symbol.trim(), closeMicro: price });
  }
  rows.sort((a, b) => a.t - b.t || a.symbol.localeCompare(b.symbol));

  const state = newState();
  const ledger = ledgerPath ? new Ledger(ledgerPath) : null;
  let trades = 0;
  let buys = 0;
  let sells = 0;
  const tickTimes = new Set<number>();

  for (const row of rows) {
    tickTimes.add(row.t);
    const d = decide(state, row.symbol, row.closeMicro, row.t);
    const eq = equityMicro(state);
    if (d.action === "buy") {
      applyBuy(state, d.symbol, d.spendMicro, row.closeMicro, row.t);
      trades++;
      buys++;
      ledger?.record({
        t: new Date(row.t).toISOString(), type: "buy", symbol: d.symbol,
        priceUsd: row.closeMicro / 1e6, spendMicro: d.spendMicro,
        reason: d.reason, equityMicro: equityMicro(state), cashMicro: state.cashMicro,
      });
    } else if (d.action === "sell") {
      const before = state.cashMicro;
      applySell(state, d.symbol, d.qtyMicro, row.closeMicro);
      trades++;
      sells++;
      ledger?.record({
        t: new Date(row.t).toISOString(), type: "sell", symbol: d.symbol,
        priceUsd: row.closeMicro / 1e6, qtyMicro: d.qtyMicro,
        proceedsMicro: state.cashMicro - before,
        reason: d.reason, equityMicro: equityMicro(state), cashMicro: state.cashMicro,
      });
    } else if (d.action === "flatten") {
      for (const [sym, s] of state.assets) {
        if (s.position !== null) {
          const before = state.cashMicro;
          applySell(state, sym, s.position.qtyMicro, row.closeMicro);
          trades++;
          sells++;
          ledger?.record({
            t: new Date(row.t).toISOString(), type: "flatten", symbol: sym,
            priceUsd: row.closeMicro / 1e6, proceedsMicro: state.cashMicro - before,
            reason: d.reason, equityMicro: equityMicro(state), cashMicro: state.cashMicro,
          });
        }
      }
      break;
    } else if (ledger && tickTimes.size % 12 === 0) {
      // sparse equity curve: one point per hour of ticks
      ledger.record({ t: new Date(row.t).toISOString(), type: "tick", equityMicro: eq });
    }
  }

  const end = equityMicro(state);
  const start = MANDATE.START_EQUITY_MICRO;
  const open: string[] = [];
  for (const [sym, s] of state.assets) if (s.position !== null) open.push(sym);
  return {
    ticks: tickTimes.size,
    trades,
    buys,
    sells,
    startEquityMicro: start,
    endEquityMicro: end,
    returnBps: Math.floor(((end - start) * 10_000) / start),
    worstDrawdownBps: ledger?.worstDrawdownBps() ?? 0,
    openPositions: open,
  };
}

export function printReport(r: BacktestReport): void {
  console.log("backtest");
  console.log(`  ticks:            ${r.ticks}`);
  console.log(`  trades:           ${r.trades} (${r.buys} buys, ${r.sells} sells)`);
  console.log(`  start equity:     ${usd(r.startEquityMicro)}`);
  console.log(`  end equity:       ${usd(r.endEquityMicro)}`);
  console.log(`  return:           ${(r.returnBps / 100).toFixed(2)}%`);
  console.log(`  worst drawdown:   ${(r.worstDrawdownBps / 100).toFixed(2)}%`);
  console.log(`  open positions:   ${r.openPositions.join(", ") || "none"}`);
}

// CLI: node src/backtest.ts data/sample-closes.csv [ledger.jsonl]
const file = process.argv[2];
if (file !== undefined) {
  const report = runBacktest(file, process.argv[3]);
  printReport(report);
}
