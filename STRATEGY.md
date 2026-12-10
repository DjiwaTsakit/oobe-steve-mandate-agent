# Strategy: slow trend rider

## Where the edge claim comes from

This agent is a direct descendant of our BTC Ledger bot (make.fun,
Dec 9, 2026), which ran the same rules on a real replay harness:

| Approach | Practice-window score |
|---|---|
| Momentum baseline (buy every up candle) | 0.621 BTC |
| Buy-and-hold the three alts | ~1.06 BTC |
| **Slow trend rider (this strategy)** | **1.059 BTC, final 1.086, DD 2.5%, 3 trades** |

The lesson: 15-minute candles are 0.3–0.5% noise per candle while the
trend over three days is 7–10%. Chasing candles buys tops and sells dips.
Riding the slow trend — enter above the 48-candle average, hold, exit only
on a hard stop — captures the trend and skips the noise.

## Rules

- **Tick:** 5 minutes. **MA:** 48 ticks (4 hours).
- **Entry:** close above the 48-tick MA, no open position in the asset,
  fewer than 3 open positions overall, at most 2 entries per asset per
  rolling week, 24h cooldown after an entry.
- **Size:** 33% of mark-to-market equity per asset. Three positions fit in
  99%. Minimum trade $5 so an entry is never dust.
- **Exits:** hard stop −3% from the fill, take-profit +12% from the fill,
  whole position, no partials, no re-entry on the same dip.
- **Kill switches:** equity −8% from peak halts new entries (exits still
  managed); −12% flattens everything and stops the agent.
- **Costs:** 0.3% all-in per trade, charged on every fill in paper mode too,
  so paper numbers are not flattered.

## What changed vs the BTC Ledger bot

- The BTC bot held to the end of a fixed window with one entry per asset
  ever; a live agent has no end date, so it gets a +12% take-profit and a
  2-entries-per-week budget with a 24h cooldown instead of a single entry.
- The BTC bot was quoted in BTC; this agent is quoted in USDC (the Steve
  funding currency) and sizes in percent of equity, so it works at any
  funding level above the $20 minimum.
- A drawdown kill switch is added: the BTC bot's window was short enough
  that a crash stop sufficed; a 30-day challenge needs a portfolio-level
  brake, not just a per-trade stop.

## What would falsify it

- If the 48-tick MA keeps the agent out of a strong trend for weeks while
  buy-and-hold runs away, the MA is too slow for this universe.
- If stops fire repeatedly in chop (three −3% exits in a week with no
  +12% win), the universe is ranging and the agent should sit in USDC.
- Both failure modes are visible in the paper ledger within days, before
  any funded sizing decision. That is the point of paper mode.

## Backtest data

`data/sample-closes.csv` is synthetic (seeded geometric random walk with a
trend regime, see `scripts/gen-sample.mjs`). It exercises the engine —
entries, stops, take-profits, cooldowns, kill switches — but it is not
evidence of an edge. The edge evidence is the BTC Ledger replay above.
