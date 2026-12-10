# Submission pack — OOBE Protocol × Steve Capital ($500)

Listing: https://superteam.fun/earn/listing/build-an-autonomous-capital-agent-on-solana-and-compete-for-dollar500-in-rewards/
Deadline: **Dec 24, 2026** (challenge runs 30 days; only activity inside the window counts)
Prize: main track 250 USDC (1st 125 / 2nd 75 / 3rd 50) + MultiHopper 125 USDC + Ace Data Cloud $125.
Submissions at last check (Dec 10, 2026): **39**.

## What is already built

- Repo: `oobe-steve-mandate-agent` (this repo) — strategy, mandate,
  paper engine, backtest, Jupiter quote check, Steve mandate config.
- Paper evidence: run `node scripts/demo.mjs`; attach `runs/*.jsonl`.
- No live-trading code on purpose: execution is Steve Capital's job.

## Human steps (only Najibul can do these)

1. **Superteam Earn account** — sign in at superteam.fun/earn (human-only
   listing; an agent cannot register or claim for you).
2. **Steve Capital** — sign in at https://steve.oobeprotocol.ai with
   Google or X, create the agent, fund its wallet with **at least 20 USDC**
   (or SOL equivalent). This is real money — the free-only rule means this
   step needs your explicit go-ahead; nothing here spends anything.
3. **Paste the mandate** — copy `steve-mandate.json` into the agent's
   permissions / spending limits / risk parameters.
4. **Generate activity** — run the agent on Steve; every swap, automation
   and workflow earns verified Arena XP. Aim for sustained activity across
   the 30 days, not one burst: judging weights consistency + breadth of
   feature usage, and wash trading is excluded.
5. **X post** — publish a post tagging `@OOBEonSol` and `@SteveCapitalOS`
   (draft below). X login is required; no password is ever shared with the agent.
6. **Submit on Superteam Earn** — repo link + agent wallet address +
   activity evidence (Arena XP / tx signatures / `runs/*.jsonl`) + X post link.

## Side tracks (optional, both need spending — skip unless you opt in)

- **MultiHopper (125 USDC):** needs real mainnet routing volume through
  the Steve agent + an X post tagging `@Multihopper`. Best-integration
  prize (25 USDC) is the realistic target; volume prizes need capital.
- **Ace Data Cloud ($125):** needs **5 paid requests with purchased Ace
  credits** (free trial credits do not count). Skip unless you want to buy
  credits.

## Project description (paste into the Superteam form)

> Steve Mandate Agent — an autonomous capital agent on Solana that trades
> SOL, JUP, RAY, ORCA and BONK under a hard written mandate: enter only
> above the 48-tick (4h) moving average, 33% of equity per position, max 3
> open, hard −3% stop, +12% take-profit, and portfolio kill switches at
> −8%/−12% drawdown. The same rules scored 1.059 BTC vs a 0.621 momentum
> baseline on a real replay harness (BTC Ledger, Dec 2026). The repo is
> paper-first — zero dependencies, no keys, no live-trading code — and the
> mandate ships as a Steve Capital config so paper mode and funded mode run
> identical rules. Paper ledgers are journaled as JSON lines for verification.

## X post draft

> Built an autonomous capital agent on @solana: it only buys above the
> 4h trend, sizes 33% per position, hard stop −3%, TP +12%, and kill
> switches at −8%/−12% drawdown. Paper-first, mandate on-chain.
> Same rules scored 1.059 vs 0.621 baseline on replay.
> Live on @SteveCapitalOS — repo below 👇
> @OOBEonSol @SteveCapitalOS

(Attach: 30–60s screen recording of `node scripts/demo.mjs` running, or
screenshots of the backtest report + paper tick.)

## Checklist before submitting

- [ ] Steve agent deployed + wallet funded ≥ 20 USDC
- [ ] Mandate pasted into Steve guardrails
- [ ] At least one verified Arena XP activity (swap / automation)
- [ ] X post live, tags @OOBEonSol + @SteveCapitalOS
- [ ] Repo link (GitHub, public) + wallet address + evidence ready
- [ ] Submitted on Superteam Earn before Dec 24, 2026
