// Jupiter quotes: the execution check, dry-run only.
//
// Before the agent would ever swap on Steve Capital it asks Jupiter for a
// real quote: input mint, output mint, amount, slippage. This module ONLY
// reads quotes — it never signs, never sends a transaction, and never holds
// a keypair. Live execution is Steve Capital's job: the agent's mandate is
// deployed there, Steve holds the guardrails, and the wallet is funded and
// owned by the human.
//
// Quote endpoint: GET https://quote-api.jup.ag/v6/quote
//   ?inputMint=<mint>&outputMint=<mint>&amount=<base units>&slippageBps=30
// Amounts are in base units (USDC: 6 decimals, SOL: 9 decimals).

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export interface Quote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
}

const DECIMALS: Record<string, number> = {
  SOL: 9,
  JUP: 6,
  RAY: 6,
  ORCA: 6,
  BONK: 5,
  USDC: 6,
};

export function toBaseUnits(symbol: string, microAmount: number): string {
  // microAmount is in micro-units (6 decimals). Convert to the token's own
  // base units: e.g. SOL has 9 decimals, so 1 SOL = 1_000_000 micro = 1e9 lamports.
  const decimals = DECIMALS[symbol] ?? 6;
  const scale = 10 ** (decimals - 6);
  return String(Math.floor(microAmount * scale));
}

export async function getQuote(
  inputMint: string,
  outputMint: string,
  amountBaseUnits: string,
  slippageBps = 30,
): Promise<Quote> {
  const url =
    `https://quote-api.jup.ag/v6/quote?inputMint=${inputMint}` +
    `&outputMint=${outputMint}&amount=${amountBaseUnits}&slippageBps=${slippageBps}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`jupiter quote HTTP ${res.status}`);
    const data = (await res.json()) as {
      inputMint: string;
      outputMint: string;
      inAmount: string;
      outAmount: string;
      priceImpactPct: string;
    };
    return {
      inputMint: data.inputMint,
      outputMint: data.outputMint,
      inAmount: data.inAmount,
      outAmount: data.outAmount,
      priceImpactPct: data.priceImpactPct,
    };
  } finally {
    clearTimeout(t);
  }
}

export interface QuoteResult {
  quote: Quote;
  source: "jupiter-v6" | "dexscreener-estimate";
}

/**
 * Execution check with a fallback. Jupiter's quote API is unreachable from
 * some networks (this VM included, Dec 10 2026: connection closed before
 * any HTTP status). When it fails, fall back to a DexScreener spot-price
 * estimate so the check still demonstrates the swap math — clearly labelled
 * as an estimate, never presented as a Jupiter quote. On the user's machine
 * or on Steve Capital the real Jupiter quote is the source.
 */
export async function getQuoteWithFallback(
  inputMint: string,
  outputMint: string,
  amountBaseUnits: string,
  outputSymbol: string,
  outputDecimals: number,
  usdIn: number,
): Promise<QuoteResult> {
  try {
    const q = await getQuote(inputMint, outputMint, amountBaseUnits);
    return { quote: q, source: "jupiter-v6" };
  } catch (e) {
    console.error(`[quote] jupiter v6 unreachable (${(e as Error).message}), using dexscreener estimate`);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 10_000);
    try {
      const res = await fetch(
        `https://api.dexscreener.com/latest/dex/tokens/${outputMint}`,
        { signal: ctrl.signal, headers: { accept: "application/json" } },
      );
      if (!res.ok) throw new Error(`dexscreener HTTP ${res.status}`);
      const data = (await res.json()) as { pairs?: { priceUsd?: string; liquidity?: { usd?: number } }[] };
      const pairs = (data.pairs ?? [])
        .filter((p) => p.priceUsd && (p.liquidity?.usd ?? 0) > 1000)
        .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
      const price = Number(pairs[0]?.priceUsd);
      if (!(price > 0)) throw new Error("dexscreener returned no price");
      const outUnits = Math.floor((usdIn / price) * 10 ** outputDecimals);
      return {
        quote: {
          inputMint,
          outputMint,
          inAmount: amountBaseUnits,
          outAmount: String(outUnits),
          priceImpactPct: "n/a (estimate)",
        },
        source: "dexscreener-estimate",
      };
    } finally {
      clearTimeout(t);
    }
  }
}
