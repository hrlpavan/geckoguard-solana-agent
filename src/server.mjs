import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditSolanaToken, checkSolanaTradePrice } from "./core/engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");
const PORT = Number(process.env.PORT || 4173);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/audit" && req.method === "GET") {
    try {
      const token = url.searchParams.get("token") || "JUP";
      const result = await auditSolanaToken(token, process.env);
      return json(res, 200, result);
    } catch (err) {
      return json(res, 400, { error: err.message });
    }
  }

  if (url.pathname === "/api/guard" && req.method === "GET") {
    try {
      const token = url.searchParams.get("token") || "JUP";
      const tradeUsd = Number(url.searchParams.get("tradeUsd") || 100);
      const maxDeviationPct = Number(url.searchParams.get("maxDeviationPct") || 2.5);
      const result = await checkSolanaTradePrice({ tokenQuery: token, tradeUsd, maxDeviationPct }, process.env);
      return json(res, 200, result);
    } catch (err) {
      return json(res, 400, { error: err.message });
    }
  }

  const filePath = url.pathname === "/" ? path.join(PUBLIC_DIR, "index.html") : path.join(PUBLIC_DIR, url.pathname);
  if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    const mime = ext === ".html" ? "text/html; charset=utf-8" : ext === ".js" ? "application/javascript" : "text/plain";
    res.writeHead(200, { "Content-Type": mime });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

server.listen(PORT, "127.0.0.1", () => {
  console.log(`GeckoGuard running at http://127.0.0.1:${PORT}`);
});
