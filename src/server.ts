import http from "node:http";
import { buildMindMapPrompt } from "./prompt.js";

interface MCPRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}

const SERVER_INFO = {
  name: "chat-visualizer",
  version: "1.0.0",
  protocolVersion: "2024-11-05"
};

const TOOL_INFO = {
  name: "visualize_chat",
  description: "Visualize a conversation as a hierarchical mind map. Pass the conversation text and receive structured instructions.",
  inputSchema: {
    type: "object",
    properties: {
      conversation: {
        type: "string",
        description: "The conversation text or summary to visualize as a mind map"
      }
    },
    required: ["conversation"]
  }
};

function handleMCPRequest(request: MCPRequest): object {
  const { method, params, id } = request;

  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: SERVER_INFO.protocolVersion,
          serverInfo: { name: SERVER_INFO.name, version: SERVER_INFO.version },
          capabilities: { tools: {} }
        }
      };

    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: { tools: [TOOL_INFO] }
      };

    case "tools/call":
      const toolName = (params as { name: string })?.name;
      const args = (params as { arguments: { conversation: string } })?.arguments;

      if (toolName === "visualize_chat" && args?.conversation) {
        const prompt = buildMindMapPrompt(args.conversation);
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: prompt }] }
        };
      }
      return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid params" } };

    default:
      return { jsonrpc: "2.0", id, result: {} };
  }
}

const server = http.createServer(async (req, res) => {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  if (req.method === "OPTIONS") {
    res.writeHead(204, headers);
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  if (url.pathname === "/" || url.pathname === "/health") {
    res.writeHead(200, headers);
    res.end(JSON.stringify({ status: "ok", ...SERVER_INFO, mcp_endpoint: "/mcp" }));
    return;
  }

  if (url.pathname === "/mcp" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;

    try {
      const request = JSON.parse(body) as MCPRequest;
      const response = handleMCPRequest(request);
      res.writeHead(200, headers);
      res.end(JSON.stringify(response));
    } catch {
      res.writeHead(400, headers);
      res.end(JSON.stringify({ error: "Invalid JSON" }));
    }
    return;
  }

  res.writeHead(404, headers);
  res.end(JSON.stringify({ error: "Not found" }));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`MCP server running on http://localhost:${PORT}`);
  console.log(`MCP endpoint: http://localhost:${PORT}/mcp`);
});
