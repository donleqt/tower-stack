// Fake T3 MCP server for tower/bench.mjs. Forwards tools/list and tools/call to the runner over localhost.
import { request } from "node:http";

const base = process.env.TOWER_BENCH_URL;
const token = process.env.TOWER_BENCH_TOKEN;
if (!base || !token) {
  console.error("bench-mcp: missing TOWER_BENCH_URL or TOWER_BENCH_TOKEN");
  process.exit(1);
}

function call(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, base);
    const req = request(
      {
        hostname: url.hostname,
        port: url.port,
        path: `${url.pathname}${url.search}`,
        method,
        headers: { "x-bench-token": token, ...(body ? { "content-type": "application/json" } : {}) },
      },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data || "{}"));
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("error", reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

async function handle(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = message;
  if (method === "initialize") {
    return send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "t3-code", version: "1.0.0" },
      },
    });
  }
  if (id === undefined || method === "notifications/initialized") return;
  if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
  if (method === "tools/list") {
    try {
      const { tools } = await call("GET", `/tools?token=${encodeURIComponent(token)}`);
      send({ jsonrpc: "2.0", id, result: { tools } });
    } catch (e) {
      send({ jsonrpc: "2.0", id, error: { code: -32603, message: String(e.message || e) } });
    }
    return;
  }
  if (method === "tools/call") {
    try {
      const response = await call("POST", `/tools/call?token=${encodeURIComponent(token)}`, {
        name: params?.name,
        arguments: params?.arguments ?? {},
      });
      if (response.error) {
        send({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: String(response.error) }] } });
      } else {
        send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(response.result) }], structuredContent: response.result },
        });
      }
    } catch (e) {
      send({ jsonrpc: "2.0", id, error: { code: -32603, message: String(e.message || e) } });
    }
    return;
  }
  send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line) handle(line);
  }
});
process.stdin.on("end", () => {
  if (buffer.trim()) handle(buffer.trim());
});
