# GeckoGuard — Autonomous Solana Long-Tail Token Due-Diligence & Pre-Trade Guard

Built for the **Long Tail: AI Agents with CoinGecko Data** hackathon on Superteam Earn.

GeckoGuard combines **live CoinGecko Onchain & Market APIs**, **Solana Mainnet RPC**, and **Jupiter Swap Quotes** into a zero-dependency autonomous agent that:
1. **Audits any Solana token** (ticker or SPL mint) for mint/freeze authorities, top-holder concentration, DEX pool liquidity depth, and CoinGecko market metrics — outputting a grounded, source-linked Due-Diligence Memo and 0–100 Risk Score.
2. **Protects agent trades pre-execution** (`ALLOW` / `WARN` / `BLOCK`) by comparing Jupiter's live swap execution price against CoinGecko's reference market price and onchain security flags.
3. **Runs everywhere:** Web Dashboard + Cloudflare Pages Functions, CLI, and a stdio **MCP Server** (`geckoguard-mcp`) for AI agents.

## Quick Start

```bash
# Run live integration test (CoinGecko + Solana RPC + Jupiter)
npm test

# Start Web UI & API locally (http://127.0.0.1:4173)
npm start

# CLI Due-Diligence Audit
node src/cli.mjs audit JUP

# CLI Pre-Trade Price Guard ($250 USDC -> BONK)
node src/cli.mjs guard BONK 250
```

## MCP Server Configuration

Add GeckoGuard as a stdio MCP server for Claude Desktop, Cursor, or any MCP-compatible agent:

```json
{
  "mcpServers": {
    "geckoguard": {
      "command": "node",
      "args": ["/path/to/geckoguard-solana-agent/src/mcp.mjs"]
    }
  }
}
```

### Exposed MCP Tools
- `audit_solana_token(token)` — Grounded due-diligence report + risk score + source URLs.
- `check_solana_trade_price(token, tradeUsd, maxDeviationPct)` — Deterministic `ALLOW` / `WARN` / `BLOCK` verdict.

## Optional Environment Variables
- `COINGECKO_API_KEY` or `COINGECKO_PRO_API_KEY` — Optional CoinGecko Demo/Pro/Analyst key for higher rate limits.
- `SOLANA_RPC_URL` — Optional custom Solana Mainnet RPC (defaults to `https://api.mainnet-beta.solana.com`).

## Screenshots
![Token Audit](assets/01-token-audit.png)
![Pre-Trade Price Guard](assets/02-pretrade-guard.png)
![Top Pools & Agent Memo](assets/03-pools-and-memo.png)
