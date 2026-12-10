#!/usr/bin/env node
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { openStore, dataDirectory, browserToken, publishContext } from "./store.js";
import { startMcp } from "./mcp.js";

const [command, ...args] = process.argv.slice(2);

function json(status: number, body: unknown, res: import("node:http").ServerResponse): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "GET, POST, OPTIONS" });
  res.end(JSON.stringify(body));
}

async function readBody(req: import("node:http").IncomingMessage): Promise<Record<string, unknown>> {
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > 140_000) throw new Error("Request is too large."); }
  const parsed: unknown = JSON.parse(raw || "{}");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected a JSON object.");
  return parsed as Record<string, unknown>;
}

async function serve(): Promise<void> {
  const portArg = args[0] ? Number(args[0]) : 43191;
  if (!Number.isInteger(portArg) || portArg < 1024 || portArg > 65535) throw new Error("Port must be an integer from 1024 to 65535.");
  const token = browserToken();
  const server = createServer(async (req, res) => {
    if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "GET, POST, OPTIONS" }); return res.end(); }
    if (req.url === "/health" && req.method === "GET") return json(200, { ok: true, host: "127.0.0.1" }, res);
    const header = req.headers.authorization ?? "";
    const candidate = header.startsWith("Bearer ") ? Buffer.from(header.slice(7)) : Buffer.alloc(0);
    const expected = Buffer.from(token);
    if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) return json(401, { error: "Unauthorized" }, res);
    try {
      if (req.url === "/api/context" && req.method === "POST") {
        const input = await readBody(req);
        const source = typeof input.source === "string" ? input.source : "browser";
        const title = typeof input.title === "string" ? input.title : "Captured browser conversation";
        const content = typeof input.content === "string" ? input.content : "";
        const url = typeof input.url === "string" ? input.url : undefined;
        const db = openStore(); try { return json(201, publishContext(db, source, title, content, url), res); } finally { db.close(); }
      }
      if (req.url === "/api/context/latest" && req.method === "GET") {
        const db = openStore(); try { const item = db.prepare("SELECT id, source, title, content, url, tags, created_at FROM contexts ORDER BY created_at DESC LIMIT 1").get() ?? null; return json(200, item, res); } finally { db.close(); }
      }
      return json(404, { error: "Not found" }, res);
    } catch (error) { return json(400, { error: error instanceof Error ? error.message : "Invalid request" }, res); }
  });
  server.listen(portArg, "127.0.0.1", () => {
    console.error(`Agent Bridge browser connector listening on http://127.0.0.1:${portArg}`);
    console.error(`Browser token: ${token}`);
    console.error(`Local data: ${dataDirectory()}`);
    console.error("Press Ctrl+C to stop. This service is bound to loopback only.");
  });
  const stop = () => server.close(() => process.exit(0));
  process.once("SIGINT", stop); process.once("SIGTERM", stop);
}

async function main(): Promise<void> {
  if (command === "mcp") return startMcp();
  if (command === "serve") return serve();
  if (command === "token") { console.log(browserToken()); return; }
  if (command === "status") { console.log(JSON.stringify({ dataDirectory: dataDirectory(), browserConnector: "run agent-bridge serve" })); return; }
  console.log(`Agent Bridge 0.1.0 — local-first agent messaging and shared context

Usage:
  agent-bridge mcp              Start the MCP stdio server (for agent CLIs)
  agent-bridge serve [port]     Start the loopback browser capture service
  agent-bridge token            Show the browser connector token
  agent-bridge status           Show the local data directory
`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
