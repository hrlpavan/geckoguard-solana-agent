import assert from "node:assert/strict";
import { resolveSolanaToken, auditSolanaToken, checkSolanaTradePrice } from "../src/core/engine.mjs";

async function runTests() {
  // 1. Known ticker resolution
  const jupMint = await resolveSolanaToken("JUP");
  assert.equal(jupMint, "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN");

  // 2. Live due-diligence audit on JUP
  const audit = await auditSolanaToken("JUP");
  assert.equal(audit.mint, jupMint);
  assert.ok(typeof audit.score === "number" && audit.score >= 0 && audit.score <= 100);
  assert.ok(audit.market.priceUsd > 0, "Expected live CoinGecko priceUsd > 0");
  assert.ok(audit.market.pools.length > 0, "Expected at least 1 Solana DEX pool");
  assert.equal(audit.onchain.mintAuthorityEnabled, false, "JUP mint authority should be disabled");
  assert.ok(audit.memoMarkdown.includes("GeckoGuard Due-Diligence Memo"));

  // 3. Pre-trade price-protection guard on JUP
  const guard = await checkSolanaTradePrice({ tokenQuery: "JUP", tradeUsd: 100, maxDeviationPct: 5 });
  assert.ok(["ALLOW", "WARN", "BLOCK"].includes(guard.verdict));
  assert.ok(guard.reasons.length > 0);

  console.log("ALL TESTS PASSED:", {
    mint: audit.mint,
    score: audit.score,
    priceUsd: audit.market.priceUsd,
    pools: audit.market.pools.length,
    verdict: guard.verdict,
    deviationPct: guard.quote?.deviationPct ?? null,
  });
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
