// One-command demo: backtest on the sample data + one live paper tick.
//
//   node scripts/demo.mjs
//
// Prints the backtest report, then runs a single live paper tick against
// real prices (CoinGecko, free) so a viewer can see the agent decide on
// the actual market. No keys, no funds, nothing to install.

import { spawnSync } from "node:child_process";

function run(args) {
  const r = spawnSync("node", args, { stdio: "inherit", cwd: new URL("..", import.meta.url).pathname });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

console.log("=== OOBE Steve Mandate Agent — demo ===");
console.log("1) backtest on 10 days of sample closes (synthetic, seeded)");
run(["src/backtest.ts", "data/sample-closes.csv", "runs/demo-backtest.jsonl"]);
console.log("");
console.log("2) one live paper tick on real prices (CoinGecko free feed)");
run(["src/agent.ts", "--paper", "--once", "--ledger", "runs/demo-paper.jsonl"]);
console.log("");
console.log("done. ledgers in runs/. paper mode only — no funds moved.");
