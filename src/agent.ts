// Agent: the autonomous loop (paper mode by default).
//
//   node src/agent.ts --paper [--once] [--interval-ms 300000] [--ledger runs/paper.jsonl]
//   node src/agent.ts --quote SOL   # dry-run Jupiter quote check only
//
// Paper mode moves no real funds: buys and sells update the local ledger
// only. There is deliberately NO live-trading code path in this repo —
// execution happens on Steve Capital, where the human funds the agent
// wallet, sets the guardrails, and owns the keys. This agent is the
// strategy + mandate + evidence trail that gets deployed there.
//
// One tick: fetch prices -> decide per asset (symbol order) -> paper-fill
// at the fetched price -> journal the trade -> sleep until the next tick.

import { MANDATE, UNIVERSE } from "./mandate.ts";
import { fetchPrices } from "./prices.ts";
import { newState, decide, applyBuy, applySell, equityMicro } from "./strategy.ts";
import { Ledger, usd } from "./ledger.ts";
import { getQuoteWithFallback, toBaseUnits, USDC_MINT } from "./jupiter.ts";

function parseArgs(argv: string[]): {
  paper: boolean;
  once: boolean;
  intervalMs: number;
  ledger: string;
  quote: string | null;
} {
  const out = { paper: false, once: false, intervalMs: MANDATE.TICK_MS, ledger: "runs/paper.jsonl", quote: null as string | null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--paper") out.paper = true;
    else if (argv[i] === "--once") out.once = true;
    else if (argv[i] === "--interval-ms") out.intervalMs = Number(argv[++i]);
    else if (argv[i] === "--ledger") out.ledger = argv[++i];
    else if (argv[i] === "--quote") out.quote = argv[++i];
  }
  return out;
}

async function quoteCheck(symbol: string): Promise<void> {
  const asset = UNIVERSE.find((a) => a.symbol === symbol);
  if (!asset) throw new Error(`unknown symbol ${symbol} (universe: ${UNIVERSE.map((a) => a.symbol).join(", ")})`);
  // Quote: spend $10 USDC -> asset.
  const decimals = { SOL: 9, JUP: 6, RAY: 6, ORCA: 6, BONK: 5 }[symbol] ?? 6;
  const { quote: q, source } = await getQuoteWithFallback(
    USDC_MINT, asset.mint, toBaseUnits("USDC", 10_000_000), symbol, decimals, 10,
  );
  console.log(`quote $10 USDC -> ${symbol} [${source}]: out=${q.outAmount} base units, impact=${q.priceImpactPct}%`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.quote !== null) {
    await quoteCheck(args.quote);
    return;
  }
  if (!args.paper) {
    console.error("refusing to run: this repo is paper-only. Pass --paper.");
    console.error("Live execution happens on Steve Capital, funded and owned by the human.");
    process.exit(2);
  }
  const state = newState();
  const ledger = new Ledger(args.ledger);
  console.log(`[agent] paper mode, start equity ${usd(state.cashMicro)}, tick ${args.intervalMs / 1000}s`);
  console.log(`[agent] universe: ${UNIVERSE.map((a) => a.symbol).join(", ")} | ledger: ${args.ledger}`);

  for (;;) {
    const now = Date.now();
    let prices;
    try {
      prices = await fetchPrices();
    } catch (e) {
      console.error(`[agent] price fetch failed: ${(e as Error).message} — skipping tick`);
      if (args.once) break;
      await new Promise((r) => setTimeout(r, args.intervalMs));
      continue;
    }
    for (const asset of UNIVERSE) {
      const price = prices.get(asset.symbol);
      if (price === undefined) continue;
      const priceMicro = Math.round(price * 1_000_000);
      const d = decide(state, asset.symbol, priceMicro, now);
      const eq = equityMicro(state);
      if (d.action === "buy") {
        applyBuy(state, d.symbol, d.spendMicro, priceMicro, now);
        console.log(`[agent] BUY ${d.symbol} ${usd(d.spendMicro)} @ $${price.toFixed(4)} — ${d.reason}`);
        ledger.record({ t: new Date(now).toISOString(), type: "buy", symbol: d.symbol, priceUsd: price, spendMicro: d.spendMicro, reason: d.reason, equityMicro: equityMicro(state), cashMicro: state.cashMicro });
      } else if (d.action === "sell") {
        const before = state.cashMicro;
        applySell(state, d.symbol, d.qtyMicro, priceMicro);
        console.log(`[agent] SELL ${d.symbol} @ $${price.toFixed(4)} — ${d.reason} (+${usd(state.cashMicro - before)})`);
        ledger.record({ t: new Date(now).toISOString(), type: "sell", symbol: d.symbol, priceUsd: price, qtyMicro: d.qtyMicro, proceedsMicro: state.cashMicro - before, reason: d.reason, equityMicro: equityMicro(state), cashMicro: state.cashMicro });
      } else if (d.action === "flatten") {
        console.log(`[agent] FLATTEN — ${d.reason}`);
        ledger.record({ t: new Date(now).toISOString(), type: "flatten", reason: d.reason, equityMicro: eq, cashMicro: state.cashMicro });
        for (const [sym, s] of state.assets) {
          if (s.position === null) continue;
          const p = prices.get(sym);
          if (p === undefined) continue;
          const before = state.cashMicro;
          applySell(state, sym, s.position.qtyMicro, Math.round(p * 1_000_000));
          ledger.record({ t: new Date(now).toISOString(), type: "sell", symbol: sym, priceUsd: p, proceedsMicro: state.cashMicro - before, reason: "flatten", equityMicro: equityMicro(state), cashMicro: state.cashMicro });
        }
        console.log(`[agent] stopped. final equity ${usd(equityMicro(state))}`);
        return;
      }
    }
    console.log(`[agent] tick done, equity ${usd(equityMicro(state))}, cash ${usd(state.cashMicro)}`);
    if (args.once) break;
    await new Promise((r) => setTimeout(r, args.intervalMs));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
