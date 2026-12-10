// Paper ledger: the trade journal and equity curve.
//
// Everything the agent does is written here, one JSON line per event, so a
// run can be replayed, audited, and attached to a Superteam submission as
// activity evidence. No real funds move in paper mode — that is the point:
// the strategy is proven here before a single USDC is funded on Steve.

import { writeFileSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface TradeEvent {
  t: string; // ISO timestamp
  type: "buy" | "sell" | "flatten" | "tick" | "halt" | "resume";
  symbol?: string;
  priceUsd?: number;
  qtyMicro?: number;
  spendMicro?: number;
  proceedsMicro?: number;
  reason?: string;
  equityMicro?: number;
  cashMicro?: number;
}

export class Ledger {
  private file: string;
  private equityCurve: { t: string; equityMicro: number }[] = [];

  constructor(file: string) {
    this.file = file;
    mkdirSync(dirname(file), { recursive: true });
    if (!existsSync(file)) {
      writeFileSync(
        file,
        JSON.stringify({ ledger: "oobe-steve-mandate-agent/paper", version: 1 }) + "\n",
      );
    }
  }

  record(e: TradeEvent): void {
    appendFileSync(this.file, JSON.stringify(e) + "\n");
    if (e.equityMicro !== undefined) {
      this.equityCurve.push({ t: e.t, equityMicro: e.equityMicro });
    }
  }

  /** Worst peak-to-trough drawdown over the recorded equity curve, in bps. */
  worstDrawdownBps(): number {
    let peak = 0;
    let worst = 0;
    for (const p of this.equityCurve) {
      if (p.equityMicro > peak) peak = p.equityMicro;
      if (peak > 0) {
        const dd = Math.floor(((peak - p.equityMicro) * 10_000) / peak);
        if (dd > worst) worst = dd;
      }
    }
    return worst;
  }

  path(): string {
    return this.file;
  }
}

export function usd(micro: number): string {
  return `$${(micro / 1_000_000).toFixed(2)}`;
}
