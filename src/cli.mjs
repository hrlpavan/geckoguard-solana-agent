#!/usr/bin/env node
import { auditSolanaToken, checkSolanaTradePrice } from "./core/engine.mjs";

const [, , cmd, target, amountArg] = process.argv;

async function main() {
  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(`GeckoGuard — Autonomous Solana Due-Diligence & Pre-Trade Guard
Usage:
  node src/cli.mjs audit <TICKER_OR_MINT>
  node src/cli.mjs guard <TICKER_OR_MINT> [TRADE_USD]
`);
    process.exit(0);
  }

  if (cmd === "audit") {
    if (!target) throw new Error("Provide a token ticker or Solana mint address.");
    const res = await auditSolanaToken(target, process.env);
    console.log(res.memoMarkdown);
    console.log("\nFindings:");
    for (const f of res.findings) {
      console.log(`- [${f.severity}] ${f.check}: ${f.detail}`);
    }
    return;
  }

  if (cmd === "guard") {
    if (!target) throw new Error("Provide a token ticker or Solana mint address.");
    const tradeUsd = Number(amountArg || 100);
    const res = await checkSolanaTradePrice({ tokenQuery: target, tradeUsd }, process.env);
    console.log(`Verdict: ${res.verdict}`);
    for (const r of res.reasons) console.log(`- ${r}`);
    if (res.quote) {
      console.log(
        `Quote: $${res.quote.inputUsd} USDC -> ${res.quote.outTokens} ${res.audit.market.symbol || "TOKEN"} ` +
          `(Effective: $${res.quote.effectivePriceUsd?.toFixed(6)}, CoinGecko Ref: $${res.quote.coingeckoRefPriceUsd}, ` +
          `Deviation: ${res.quote.deviationPct}%)`
      );
    }
    return;
  }

  throw new Error(`Unknown command: ${cmd}`);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
