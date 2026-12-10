// Generate the sample closes CSV used by the backtest and the demo.
//
// SYNTHETIC data, labelled as such: a seeded geometric random walk per
// asset with a slow trend regime in the middle, so the trend rider has
// something real to ride and something real to sit out. 10 days of 5-minute
// ticks = 2,880 ticks per asset. Deterministic: same seed, same file.
//
//   node scripts/gen-sample.mjs [out.csv]
//
// Columns: t,symbol,closeUsd

import { writeFileSync } from "node:fs";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ASSETS = [
  { symbol: "SOL", start: 62.0, drift: 0.00012, vol: 0.004 },
  { symbol: "JUP", start: 0.42, drift: 0.00008, vol: 0.006 },
  { symbol: "RAY", start: 1.85, drift: -0.00005, vol: 0.007 },
  { symbol: "ORCA", start: 1.12, drift: 0.00015, vol: 0.008 },
  { symbol: "BONK", start: 0.000012, drift: 0.0002, vol: 0.012 },
];

const TICKS = 2880; // 10 days x 288 ticks/day
const TICK_MS = 5 * 60_000;
const START_MS = Date.parse("2026-11-30T00:00:00Z");

const out = process.argv[2] ?? "data/sample-closes.csv";
const lines = ["t,symbol,closeUsd"];
for (const asset of ASSETS) {
  const rand = mulberry32(1337 + asset.symbol.length * 97 + asset.start * 1000);
  let price = asset.start;
  for (let i = 0; i < TICKS; i++) {
    // Slow regime drift: uptrend days 2-5, chop days 6-8, dip day 9.
    let regime = 0;
    if (i >= 576 && i < 1440) regime = 1;
    else if (i >= 2304) regime = -1;
    const drift = asset.drift + regime * 0.0009;
    const shock = (rand() + rand() + rand() - 1.5) * asset.vol;
    price = price * Math.exp(drift + shock);
    const t = new Date(START_MS + i * TICK_MS).toISOString();
    lines.push(`${t},${asset.symbol},${price.toFixed(8)}`);
  }
}
writeFileSync(out, lines.join("\n") + "\n");
console.log(`wrote ${out}: ${lines.length - 1} rows, ${ASSETS.length} assets, ${TICKS} ticks each`);
