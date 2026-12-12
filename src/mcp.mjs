#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP Server for GeckoGuard.
 * Exposes `audit_solana_token` and `check_solana_trade_price` to AI agents.
 */
import readline from "node:readline";
import { auditSolanaToken, checkSolanaTradePrice } from "./core/engine.mjs";

const TOOLS = [
  {
    name: "audit_solana_token",
    description:
      "Run grounded due diligence on any Solana token (ticker or SPL mint) using live CoinGecko onchain/market data and Solana Mainnet RPC (mint/freeze authority, top holders, DEX liquidity).",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Solana token ticker (e.g. JUP, BONK) or SPL mint address" },
      },
      required: ["token"],
    },
  },
  {
    name: "check_solana_trade_price",
    description:
      "Pre-trade price-protection guard for autonomous Solana agents. Compares a live Jupiter swap quote against CoinGecko reference price and onchain authorities, returning ALLOW, WARN, or BLOCK.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Target Solana token ticker or SPL mint address" },
        tradeUsd: { type: "number", description: "Trade size in USDC (default 100)" },
        maxDeviationPct: { type: "number", description: "Max allowed deviation % vs CoinGecko reference (default 2.5)" },
      },
      required: ["token"],
    },
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }

  const { id, method, params } = req;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "geckoguard-solana-agent", version: "1.0.0" },
        },
      });
      return;
    }

    if (method === "notifications/initialized") return;

    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    }

    if (method === "tools/call") {
      const name = params?.name;
      const args = params?.arguments || {};
      if (name === "audit_solana_token") {
        const result = await auditSolanaToken(args.token, process.env);
        send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
        });
        return;
      }
      if (name === "check_solana_trade_price") {
        const result = await checkSolanaTradePrice(
          {
            tokenQuery: args.token,
            tradeUsd: args.tradeUsd ?? 100,
            maxDeviationPct: args.maxDeviationPct ?? 2.5,
          },
          process.env
        );
        send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
        });
        return;
      }
      throw new Error(`Unknown tool: ${name}`);
    }

    if (id !== undefined) {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({ jsonrpc: "2.0", id, error: { code: -32000, message: err.message } });
    }
  }
});
