// Mandate: the hard rules the agent may never break.
//
// This is the same discipline that won the practice window in our BTC Ledger
// bot (slow trend rider, 1.059 BTC vs 0.621 momentum baseline): the tradable
// edge is the slow trend, not the 5-minute noise. The mandate is written to
// be pasted 1:1 into Steve Capital as spending limits / permissions / risk
// parameters, so what runs in paper mode is exactly what would run funded.
//
// Money is integer micro-USDC (1 USDC = 1_000_000 units). No float ever
// touches a price, a quantity, or a balance.

export interface AssetConfig {
  symbol: string;
  mint: string;
  coingeckoId: string;
  maxEntriesPerWeek: number;
}

export const UNIVERSE: AssetConfig[] = [
  { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", coingeckoId: "solana", maxEntriesPerWeek: 2 },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", coingeckoId: "jupiter", maxEntriesPerWeek: 2 },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6", coingeckoId: "raydium", maxEntriesPerWeek: 2 },
  { symbol: "ORCA", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", coingeckoId: "orca", maxEntriesPerWeek: 2 },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", coingeckoId: "bonk", maxEntriesPerWeek: 2 },
];

export const MANDATE = {
  // Paper starting equity. Deliberately $100: above Steve's 20 USDC minimum,
  // so the paper run mirrors the funded mandate 1:1.
  START_EQUITY_MICRO: 100_000_000,
  // Strategy: slow trend rider. One tick = 5 minutes.
  TICK_MS: 5 * 60_000,
  MA_TICKS: 48, // 4 hours of 5-minute closes
  BUY_PCT_OF_EQUITY: 33, // per asset; 3 positions fit in 99%
  MIN_TRADE_MICRO: 5_000_000, // $5: never burn an entry on dust
  STOP_BPS: 300, // hard stop: sell all if price falls 3% under the fill
  TAKE_PROFIT_BPS: 1200, // take profit: sell all at +12%
  FEE_BPS: 30, // 0.3% all-in per trade (Jupiter swap + slippage allowance)
  ENTRY_COOLDOWN_MS: 24 * 60 * 60_000, // 24h between entries in the same asset
  MAX_OPEN_POSITIONS: 3,
  // Kill switches, measured from the equity peak.
  HALT_NEW_ENTRIES_DD_BPS: 800, // -8%: no new entries, manage exits only
  FLATTEN_ALL_DD_BPS: 1200, // -12%: close everything, stop the agent
} as const;

export function validateMandate(): string[] {
  const problems: string[] = [];
  if (MANDATE.BUY_PCT_OF_EQUITY * MANDATE.MAX_OPEN_POSITIONS > 100) {
    problems.push("position sizing can exceed 100% of equity");
  }
  if (MANDATE.STOP_BPS >= MANDATE.TAKE_PROFIT_BPS) {
    problems.push("stop must be tighter than take-profit");
  }
  if (MANDATE.MIN_TRADE_MICRO * 2 > MANDATE.START_EQUITY_MICRO) {
    problems.push("minimum trade is too large for the starting equity");
  }
  return problems;
}
