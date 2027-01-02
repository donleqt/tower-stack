// Fake T3 MCP stdio server; forwards tools/list and tools/call to the runner over localhost.
import { createInterface } from "node:readline";

const base = process.env.TOWER_BENCH_URL;
const token = process.env.TOWER_BENCH_TOKEN;
if (!base || !token) {
  console.error("bench-mcp: missing TOWER_BENCH_URL or TOWER_BENCH_TOKEN");
  process.exit(1);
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
  try {
    if (method === "tools/list") {
      const { tools } = await (await fetch(`${base}/tools?token=${encodeURIComponent(token)}`)).json();
      return send({ jsonrpc: "2.0", id, result: { tools } });
    }
    if (method === "tools/call") {
      const response = await (
        await fetch(`${base}/tools/call?token=${encodeURIComponent(token)}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: params?.name, arguments: params?.arguments ?? {} }),
        })
      ).json();
      const result = response.error
        ? { isError: true, content: [{ type: "text", text: String(response.error) }] }
        : {
            content: [{ type: "text", text: JSON.stringify(response.result) }],
            structuredContent: response.result,
          };
      return send({ jsonrpc: "2.0", id, result });
    }
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (error) {
    send({ jsonrpc: "2.0", id, error: { code: -32603, message: String(error.message || error) } });
  }
}

createInterface({ input: process.stdin }).on("line", (line) => {
  if (line.trim()) handle(line.trim());
});
