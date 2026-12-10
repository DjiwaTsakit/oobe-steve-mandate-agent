// Price feed: free public endpoints, no API keys.
//
// Primary: CoinGecko simple price (free tier, no key).
//   GET https://api.coingecko.com/api/v3/simple/price?ids=solana,jupiter,...&vs_currencies=usd
// Fallback: DexScreener token endpoint (free, no key).
//   GET https://api.dexscreener.com/latest/dex/tokens/<mint>
//
// Jupiter's price API v2 returned 404 from this VM on 2026-12-10, so it is
// NOT a dependency. If it comes back it can be added as a third source; the
// agent only needs one honest USD price per symbol per tick.

import { UNIVERSE } from "./mandate.ts";

export type PriceMap = Map<string, number>; // symbol -> USD price

async function fetchJson(url: string, timeoutMs = 10_000): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function fromCoingecko(): Promise<PriceMap> {
  const ids = UNIVERSE.map((a) => a.coingeckoId).join(",");
  const data = (await fetchJson(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`,
  )) as Record<string, { usd?: number }>;
  const out: PriceMap = new Map();
  for (const a of UNIVERSE) {
    const p = data[a.coingeckoId]?.usd;
    if (typeof p === "number" && p > 0) out.set(a.symbol, p);
  }
  if (out.size === 0) throw new Error("coingecko returned no prices");
  return out;
}

async function fromDexscreener(missing: string[]): Promise<PriceMap> {
  const out: PriceMap = new Map();
  for (const symbol of missing) {
    const asset = UNIVERSE.find((a) => a.symbol === symbol);
    if (!asset) continue;
    const data = (await fetchJson(
      `https://api.dexscreener.com/latest/dex/tokens/${asset.mint}`,
    )) as { pairs?: { priceUsd?: string; liquidity?: { usd?: number } }[] };
    const pairs = (data.pairs ?? [])
      .filter((p) => p.priceUsd && (p.liquidity?.usd ?? 0) > 1000)
      .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
    const best = pairs[0];
    if (best?.priceUsd) {
      const p = Number(best.priceUsd);
      if (p > 0) out.set(symbol, p);
    }
  }
  return out;
}

/** Fetch one USD price per universe symbol. Throws only if no source works. */
export async function fetchPrices(): Promise<PriceMap> {
  let prices: PriceMap = new Map();
  try {
    prices = await fromCoingecko();
  } catch (e) {
    console.error(`[prices] coingecko failed: ${(e as Error).message}, trying dexscreener`);
  }
  const missing = UNIVERSE.map((a) => a.symbol).filter((s) => !prices.has(s));
  if (missing.length > 0) {
    try {
      const fallback = await fromDexscreener(missing);
      for (const [k, v] of fallback) prices.set(k, v);
    } catch (e) {
      console.error(`[prices] dexscreener failed: ${(e as Error).message}`);
    }
  }
  if (prices.size === 0) throw new Error("no price source returned any price");
  return prices;
}
