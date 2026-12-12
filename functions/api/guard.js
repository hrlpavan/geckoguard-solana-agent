import { checkSolanaTradePrice } from "../../src/core/engine.mjs";

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token") || "JUP";
  const tradeUsd = Number(url.searchParams.get("tradeUsd") || 100);
  const maxDeviationPct = Number(url.searchParams.get("maxDeviationPct") || 2.5);
  try {
    const result = await checkSolanaTradePrice({ tokenQuery: token, tradeUsd, maxDeviationPct }, context.env || {});
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
}
