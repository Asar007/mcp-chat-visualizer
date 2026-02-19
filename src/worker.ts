import { buildMindMapPrompt } from "./prompt.js";

interface MCPRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}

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

const SERVER_INFO = {
  name: "chat-visualizer",
  version: "1.0.0",
  protocolVersion: "2024-11-05"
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
          result: {
            content: [{ type: "text", text: prompt }]
          }
        };
      }
      return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid params" } };

    default:
      return { jsonrpc: "2.0", id, result: {} };
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const headers = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response(JSON.stringify({
        status: "ok",
        ...SERVER_INFO,
        mcp_endpoint: "/mcp"
      }), { headers });
    }

    if (url.pathname === "/mcp" && request.method === "POST") {
      const body = await request.json() as MCPRequest;
      const response = handleMCPRequest(body);
      return new Response(JSON.stringify(response), { headers });
    }

    return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers });
  }
};
