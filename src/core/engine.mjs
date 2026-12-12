/**
 * GeckoGuard Core Engine
 * Autonomous Solana Long-Tail Token Due-Diligence & Pre-Trade Price-Protection Agent.
 * Zero-dependency ESM module compatible with Node.js 20+ and Cloudflare Workers.
 */

export const KNOWN_SOLANA_TOKENS = {
  SOL: "So11111111111111111111111111111111111111112",
  WSOL: "So11111111111111111111111111111111111111112",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  PYTH: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
  RAY: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
  ORCA: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE",
  POPCAT: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  PENGU: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
  TRUMP: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN",
  FARTCOIN: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump",
  RENDER: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof",
};

const SOLANA_RPC_FALLBACKS = [
  "https://solana-rpc.publicnode.com",
  "https://api.mainnet-beta.solana.com",
];
const GECKOTERMINAL_BASE = "https://api.geckoterminal.com/api/v2";
const COINGECKO_BASE = "https://api.coingecko.com/api/v3";
const COINGECKO_PRO_BASE = "https://pro-api.coingecko.com/api/v3";

/**
 * Resolve a ticker symbol or Solana SPL mint address to a canonical mint address.
 */
export async function resolveSolanaToken(query, env = {}) {
  const trimmed = String(query || "").trim();
  if (!trimmed) {
    throw new Error("Token ticker or Solana mint address is required.");
  }

  const upper = trimmed.toUpperCase();
  if (KNOWN_SOLANA_TOKENS[upper]) {
    return KNOWN_SOLANA_TOKENS[upper];
  }

  // Base58 Solana address heuristic (32-44 chars, no 0/O/I/l)
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
    return trimmed;
  }

  // Fallback: search GeckoTerminal Solana pools for the ticker/name
  const url = `${GECKOTERMINAL_BASE}/search/pools?query=${encodeURIComponent(trimmed)}&network=solana`;
  const data = await fetchJson(url, buildCgHeaders(env));
  const firstPool = data?.data?.[0];
  const baseTokenId = firstPool?.relationships?.base_token?.data?.id || "";
  const mint = baseTokenId.replace(/^solana_/, "");
  if (!mint) {
    throw new Error(`Could not resolve "${trimmed}" to a Solana token mint.`);
  }
  return mint;
}

function buildCgHeaders(env = {}) {
  const headers = {
    Accept: "application/json",
    "User-Agent": "GeckoGuard-Solana-Agent/1.0 (+https://geckoguard-solana-agent.pages.dev)",
  };
  if (env.COINGECKO_PRO_API_KEY) {
    headers["x-cg-pro-api-key"] = env.COINGECKO_PRO_API_KEY;
  } else if (env.COINGECKO_API_KEY) {
    headers["x-cg-demo-api-key"] = env.COINGECKO_API_KEY;
  }
  return headers;
}

async function fetchJson(url, headers = { Accept: "application/json" }, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} from ${url}: ${errText.slice(0, 180)}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function solanaRpc(method, params, env = {}) {
  const urls = env.SOLANA_RPC_URL ? [env.SOLANA_RPC_URL] : SOLANA_RPC_FALLBACKS;
  let lastErr = null;
  for (const rpcUrl of urls) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "GeckoGuard-Solana-Agent/1.0",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        lastErr = new Error(`Solana RPC HTTP ${res.status} (${rpcUrl})`);
        continue;
      }
      const json = await res.json();
      if (json.error) {
        lastErr = new Error(`Solana RPC error: ${json.error.message || JSON.stringify(json.error)}`);
        continue;
      }
      return json.result;
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error("Solana RPC failed");
}

/**
 * Fetch live CoinGecko onchain token + pools + optional CoinGecko coin metadata.
 */
export async function fetchCoinGeckoSolanaData(mint, env = {}) {
  const headers = buildCgHeaders(env);
  const tokenUrl = `${GECKOTERMINAL_BASE}/networks/solana/tokens/${mint}?include=top_pools`;
  const poolsUrl = `${GECKOTERMINAL_BASE}/networks/solana/tokens/${mint}/pools?page=1`;

  const [tokenRes, poolsRes] = await Promise.allSettled([
    fetchJson(tokenUrl, headers),
    fetchJson(poolsUrl, headers),
  ]);

  const tokenData = tokenRes.status === "fulfilled" ? tokenRes.value?.data?.attributes || null : null;
  const includedPools = tokenRes.status === "fulfilled" ? tokenRes.value?.included || [] : [];
  const poolsList =
    poolsRes.status === "fulfilled" && Array.isArray(poolsRes.value?.data)
      ? poolsRes.value.data
      : includedPools;

  const pools = poolsList.slice(0, 5).map((p) => {
    const a = p.attributes || {};
    const dex = p.relationships?.dex?.data?.id || "unknown";
    return {
      address: a.address || p.id?.replace(/^solana_/, ""),
      name: a.name || "Pool",
      dex,
      liquidityUsd: num(a.reserve_in_usd),
      volume24hUsd: num(a.volume_usd?.h24),
      priceChange24hPct: num(a.price_change_percentage?.h24),
      txns24h: (a.transactions?.h24?.buys || 0) + (a.transactions?.h24?.sells || 0),
      createdAt: a.pool_created_at || null,
      url: `https://www.geckoterminal.com/solana/pools/${a.address || p.id?.replace(/^solana_/, "")}`,
    };
  });

  let coinDetails = null;
  const coingeckoId = tokenData?.coingecko_coin_id;
  if (coingeckoId) {
    const base = env.COINGECKO_PRO_API_KEY ? COINGECKO_PRO_BASE : COINGECKO_BASE;
    const coinUrl = `${base}/coins/${encodeURIComponent(coingeckoId)}?localization=false&tickers=false&community_data=false&developer_data=false`;
    try {
      const c = await fetchJson(coinUrl, headers);
      coinDetails = {
        id: c.id,
        rank: c.market_cap_rank || null,
        categories: Array.isArray(c.categories) ? c.categories.filter(Boolean).slice(0, 6) : [],
        priceChange24hPct: num(c.market_data?.price_change_percentage_24h),
        priceChange7dPct: num(c.market_data?.price_change_percentage_7d),
        priceChange30dPct: num(c.market_data?.price_change_percentage_30d),
        athUsd: num(c.market_data?.ath?.usd),
        athChangePct: num(c.market_data?.ath_change_percentage?.usd),
        homepage: c.links?.homepage?.[0] || null,
        coingeckoUrl: `https://www.coingecko.com/en/coins/${c.id}`,
      };
    } catch {
      // Non-fatal: onchain GeckoTerminal data is still complete
    }
  }

  const firstPoolAttr = poolsList[0]?.attributes || {};
  const fallbackPrice = num(firstPoolAttr.base_token_price_usd);
  const fallbackFdv = num(firstPoolAttr.fdv_usd);
  const fallbackVol = pools.reduce((s, p) => s + (p.volume24hUsd || 0), 0);

  return {
    sourceUrl: `https://www.geckoterminal.com/solana/tokens/${mint}`,
    coingeckoId: coingeckoId || null,
    name: tokenData?.name || (firstPoolAttr.name ? firstPoolAttr.name.split("/")[0].trim() : null),
    symbol: tokenData?.symbol || (firstPoolAttr.name ? firstPoolAttr.name.split("/")[0].trim() : null),
    imageUrl: tokenData?.image_url || null,
    priceUsd: num(tokenData?.price_usd) ?? fallbackPrice,
    fdvUsd: num(tokenData?.fdv_usd) ?? fallbackFdv,
    marketCapUsd: num(tokenData?.market_cap_usd),
    volume24hUsd: num(tokenData?.volume_usd?.h24) ?? (fallbackVol > 0 ? fallbackVol : null),
    totalReserveUsd: num(tokenData?.total_reserve_in_usd),
    pools,
    coinDetails,
  };
}

/**
 * Fetch live Solana Mainnet onchain mint authorities & top holder concentration.
 */
export async function fetchSolanaOnchainSecurity(mint, env = {}) {
  const [acctRes, largestRes] = await Promise.allSettled([
    solanaRpc("getAccountInfo", [mint, { encoding: "jsonParsed" }], env),
    solanaRpc("getTokenLargestAccounts", [mint], env),
  ]);

  let mintAuthority = null;
  let freezeAuthority = null;
  let decimals = null;
  let totalSupplyUi = null;
  let tokenProgram = null;
  let rpcError = null;

  if (acctRes.status === "fulfilled" && acctRes.value?.value) {
    const val = acctRes.value.value;
    tokenProgram = val.owner === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" ? "Token-2022" : "SPL Token";
    const info = val.data?.parsed?.info;
    if (info) {
      mintAuthority = info.mintAuthority || null;
      freezeAuthority = info.freezeAuthority || null;
      decimals = typeof info.decimals === "number" ? info.decimals : null;
      if (info.supply && decimals !== null) {
        totalSupplyUi = Number(info.supply) / 10 ** decimals;
      }
    }
  } else if (acctRes.status === "rejected") {
    rpcError = acctRes.reason?.message || "Solana RPC getAccountInfo failed";
  }

  let top1Pct = null;
  let top5Pct = null;
  let top10Pct = null;
  let topHolders = [];

  if (largestRes.status === "fulfilled" && Array.isArray(largestRes.value?.value)) {
    const accounts = largestRes.value.value;
    const supply = totalSupplyUi || accounts.reduce((acc, x) => acc + (Number(x.uiAmount) || 0), 0);
    topHolders = accounts.slice(0, 10).map((a) => {
      const uiAmount = Number(a.uiAmount) || 0;
      const pct = supply > 0 ? (uiAmount / supply) * 100 : 0;
      return {
        address: a.address,
        uiAmount,
        pct: round2(pct),
      };
    });
    if (supply > 0 && topHolders.length > 0) {
      top1Pct = round2(topHolders[0].pct);
      top5Pct = round2(topHolders.slice(0, 5).reduce((s, h) => s + h.pct, 0));
      top10Pct = round2(topHolders.slice(0, 10).reduce((s, h) => s + h.pct, 0));
    }
  }

  return {
    rpcUrl: env.SOLANA_RPC_URL || SOLANA_RPC_FALLBACKS[0],
    solscanUrl: `https://solscan.io/token/${mint}`,
    tokenProgram,
    decimals,
    totalSupplyUi,
    mintAuthorityEnabled: Boolean(mintAuthority),
    mintAuthority,
    freezeAuthorityEnabled: Boolean(freezeAuthority),
    freezeAuthority,
    top1Pct,
    top5Pct,
    top10Pct,
    topHolders,
    rpcError,
  };
}

/**
 * Run full grounded due diligence on any Solana token (symbol or mint).
 */
export async function auditSolanaToken(query, env = {}) {
  const mint = await resolveSolanaToken(query, env);
  const [market, onchain] = await Promise.all([
    fetchCoinGeckoSolanaData(mint, env),
    fetchSolanaOnchainSecurity(mint, env),
  ]);

  const findings = [];
  let score = 0;

  // 1. Mint authority check (25 pts)
  if (!onchain.rpcError) {
    if (!onchain.mintAuthorityEnabled) {
      score += 25;
      findings.push({ severity: "PASS", check: "Mint Authority", detail: "Disabled (fixed supply; creator cannot mint new tokens)." });
    } else {
      findings.push({ severity: "HIGH", check: "Mint Authority", detail: `Active (${onchain.mintAuthority}) — supply can be inflated at any time.` });
    }

    // 2. Freeze authority check (20 pts)
    if (!onchain.freezeAuthorityEnabled) {
      score += 20;
      findings.push({ severity: "PASS", check: "Freeze Authority", detail: "Disabled (holders cannot have token accounts frozen)." });
    } else {
      findings.push({ severity: "HIGH", check: "Freeze Authority", detail: `Active (${onchain.freezeAuthority}) — wallets can be frozen by authority.` });
    }

    // 3. Holder concentration check (15 pts)
    if (onchain.top5Pct !== null) {
      if (onchain.top5Pct < 30) {
        score += 15;
        findings.push({ severity: "PASS", check: "Holder Concentration", detail: `Top 5 accounts hold ${onchain.top5Pct}% (healthy distribution).` });
      } else if (onchain.top5Pct < 60) {
        score += 8;
        findings.push({ severity: "WARN", check: "Holder Concentration", detail: `Top 5 accounts hold ${onchain.top5Pct}% (moderate concentration; includes DEX pools).` });
      } else {
        findings.push({ severity: "HIGH", check: "Holder Concentration", detail: `Top 5 accounts hold ${onchain.top5Pct}% (high concentration risk).` });
      }
    }
  } else {
    findings.push({ severity: "WARN", check: "Solana RPC", detail: `RPC check unavailable (${onchain.rpcError}).` });
  }

  // 4. Liquidity depth check (20 pts)
  const topPoolLiq = market.pools?.[0]?.liquidityUsd || market.totalReserveUsd || 0;
  if (topPoolLiq >= 1_000_000) {
    score += 20;
    findings.push({ severity: "PASS", check: "DEX Liquidity", detail: `Deep top-pool liquidity ($${fmtUsd(topPoolLiq)}).` });
  } else if (topPoolLiq >= 100_000) {
    score += 12;
    findings.push({ severity: "PASS", check: "DEX Liquidity", detail: `Moderate top-pool liquidity ($${fmtUsd(topPoolLiq)}).` });
  } else if (topPoolLiq >= 10_000) {
    score += 5;
    findings.push({ severity: "WARN", check: "DEX Liquidity", detail: `Thin liquidity ($${fmtUsd(topPoolLiq)}) — watch slippage on trades.` });
  } else {
    findings.push({ severity: "HIGH", check: "DEX Liquidity", detail: `Critically low liquidity ($${fmtUsd(topPoolLiq)}) — high rug/slippage risk.` });
  }

  // 5. Market activity & CoinGecko listing (20 pts)
  const vol = market.volume24hUsd || 0;
  if (vol >= 500_000) {
    score += 15;
  } else if (vol >= 50_000) {
    score += 10;
  } else if (vol >= 5_000) {
    score += 5;
  }
  if (market.coingeckoId) {
    score += 5;
    findings.push({ severity: "PASS", check: "CoinGecko Verification", detail: `Listed on CoinGecko (${market.coingeckoId}${market.coinDetails?.rank ? `, Rank #${market.coinDetails.rank}` : ""}).` });
  } else {
    findings.push({ severity: "WARN", check: "CoinGecko Verification", detail: "Onchain pool tracked via GeckoTerminal, not yet in main CoinGecko catalog." });
  }

  const riskTier = score >= 75 ? "LOW_RISK" : score >= 45 ? "MEDIUM_RISK" : "HIGH_RISK";

  const memoLines = [
    `# GeckoGuard Due-Diligence Memo: ${market.name || "Solana Token"} (${market.symbol || mint.slice(0, 6)})`,
    `- **Mint:** \`${mint}\``,
    `- **Risk Score:** **${score}/100 (${riskTier})**`,
    `- **Live Price:** ${market.priceUsd !== null ? `$${market.priceUsd}` : "N/A"} | **24h Volume:** $${fmtUsd(market.volume24hUsd)} | **FDV:** $${fmtUsd(market.fdvUsd)}`,
    `- **Onchain Security:** Mint Authority ${onchain.mintAuthorityEnabled ? "ACTIVE" : "Disabled"} | Freeze Authority ${onchain.freezeAuthorityEnabled ? "ACTIVE" : "Disabled"} | Top-5 Holders: ${onchain.top5Pct !== null ? `${onchain.top5Pct}%` : "N/A"}`,
    `- **Top Solana Pool:** ${market.pools?.[0] ? `${market.pools[0].name} (${market.pools[0].dex}) — $${fmtUsd(market.pools[0].liquidityUsd)} TVL` : "No active pool found"}`,
    `- **Sources:** [GeckoTerminal](${market.sourceUrl}) · [Solscan](${onchain.solscanUrl})${market.coinDetails?.coingeckoUrl ? ` · [CoinGecko](${market.coinDetails.coingeckoUrl})` : ""}`,
  ];

  return {
    timestamp: new Date().toISOString(),
    mint,
    score,
    riskTier,
    market,
    onchain,
    findings,
    memoMarkdown: memoLines.join("\n"),
  };
}

/**
 * Pre-Trade Price-Protection Check:
 * Compares live Jupiter swap quote against CoinGecko reference price + onchain token security.
 */
export async function checkSolanaTradePrice({ tokenQuery, tradeUsd = 100, maxDeviationPct = 2.5 }, env = {}) {
  const audit = await auditSolanaToken(tokenQuery, env);
  const mint = audit.mint;
  const usdcMint = KNOWN_SOLANA_TOKENS.USDC;

  if (mint === usdcMint) {
    return {
      verdict: "ALLOW",
      reason: "Target token is USDC (1:1 stablecoin).",
      audit,
      quote: null,
    };
  }

  const refPrice = audit.market.priceUsd;
  if (!refPrice || refPrice <= 0) {
    return {
      verdict: "BLOCK",
      reason: "No reliable CoinGecko reference price available for this token.",
      audit,
      quote: null,
    };
  }

  // Query Jupiter Lite Swap Quote API for exact USDC -> target mint output
  const amountInBaseUnits = Math.max(1, Math.round(Number(tradeUsd) * 1_000_000));
  const jupUrl = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${usdcMint}&outputMint=${mint}&amount=${amountInBaseUnits}&slippageBps=50`;

  let quote = null;
  let quoteError = null;
  try {
    const q = await fetchJson(jupUrl, { Accept: "application/json" }, 10000);
    const decimals = audit.onchain.decimals ?? 6;
    const outTokens = Number(q.outAmount) / 10 ** decimals;
    const effectivePriceUsd = outTokens > 0 ? Number(tradeUsd) / outTokens : null;
    const deviationPct = effectivePriceUsd ? ((effectivePriceUsd - refPrice) / refPrice) * 100 : null;
    quote = {
      inputUsd: Number(tradeUsd),
      outTokens: round4(outTokens),
      effectivePriceUsd,
      coingeckoRefPriceUsd: refPrice,
      deviationPct: deviationPct !== null ? round2(deviationPct) : null,
      priceImpactPct: q.priceImpactPct ? round2(Number(q.priceImpactPct) * 100) : null,
      routeSteps: Array.isArray(q.routePlan) ? q.routePlan.map((r) => r.swapInfo?.label).filter(Boolean) : [],
      sourceUrl: "https://lite-api.jup.ag/swap/v1/quote",
    };
  } catch (err) {
    quoteError = err.message;
  }

  const reasons = [];
  let verdict = "ALLOW";

  if (audit.onchain.mintAuthorityEnabled) {
    verdict = "BLOCK";
    reasons.push("Mint authority is still active (creator can inflate supply).");
  }
  if (audit.onchain.freezeAuthorityEnabled) {
    verdict = "BLOCK";
    reasons.push("Freeze authority is active (wallets can be frozen).");
  }
  if (quote && quote.deviationPct !== null && Math.abs(quote.deviationPct) > Number(maxDeviationPct)) {
    verdict = "BLOCK";
    reasons.push(`Swap execution price deviates ${quote.deviationPct}% from CoinGecko reference ($${refPrice}), exceeding ±${maxDeviationPct}% policy.`);
  }
  if (!quote && quoteError) {
    verdict = verdict === "BLOCK" ? "BLOCK" : "WARN";
    reasons.push(`Jupiter swap quote unavailable (${quoteError}); verify liquidity before trading.`);
  }
  if (verdict === "ALLOW" && audit.riskTier === "MEDIUM_RISK") {
    verdict = "WARN";
    reasons.push(`Token has MEDIUM_RISK score (${audit.score}/100); proceed with smaller position sizing.`);
  }
  if (reasons.length === 0) {
    reasons.push(`Price within ±${maxDeviationPct}% of CoinGecko reference and onchain authorities are disabled.`);
  }

  return {
    verdict,
    reasons,
    policy: { tradeUsd: Number(tradeUsd), maxDeviationPct: Number(maxDeviationPct) },
    quote,
    audit,
  };
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function fmtUsd(n) {
  if (n === null || n === undefined) return "N/A";
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
}
