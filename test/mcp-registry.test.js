import test from "node:test";
import assert from "node:assert/strict";
import { MCPRegistry } from "../src/mcp-registry.js";

test("MCPRegistry registers and resolves tools with and without serverHint", () => {
  const registry = new MCPRegistry();
  registry.registerTools("server-a", [
    {
      name: "search",
      description: "Search docs",
      inputSchema: { type: "object", properties: { q: { type: "string" } } },
    },
  ]);
  registry.registerTools("server-b", [
    {
      name: "search",
      description: "Search code",
      inputSchema: { type: "object", properties: { query: { type: "string" } } },
    },
  ]);

  assert.equal(registry.getStats().tools, 2);

  const exact = registry.findTool("search", "server-b");
  assert.equal(exact?.serverId, "server-b");
  assert.equal(exact?.tool.description, "Search code");

  const first = registry.findTool("search");
  assert.equal(first?.serverId, "server-a");

  assert.equal(registry.findTool("search", "missing"), null);
  // Ensure serverHint does not match across the colon into the tool name
  assert.equal(registry.findTool("search", "server-a:search"), null);
});

test("MCPRegistry matches resource templates with escaped literal regex characters", () => {
  const registry = new MCPRegistry();
  registry.registerResourceTemplates("docs", [
    {
      uriTemplate: "https://api.example.com/v1.0/docs/{id}?format=json",
      name: "Doc JSON",
      mimeType: "application/json",
    },
  ]);

  const matched = registry.matchResourceTemplate(
    "https://api.example.com/v1.0/docs/guide-42?format=json"
  );
  assert.equal(matched?.serverId, "docs");
  assert.equal(matched?.template.name, "Doc JSON");

  // Literal '.' and '?' must not act as regex wildcards/quantifiers
  assert.equal(
    registry.matchResourceTemplate(
      "https://apiXexampleXcom/v1X0/docs/guide-42?format=json"
    ),
    null
  );
  assert.equal(
    registry.matchResourceTemplate(
      "https://api.example.com/v1.0/docs/nested/path?format=json"
    ),
    null
  );
});

test("MCPRegistry formats capabilities for prompts and clears per server", () => {
  const registry = new MCPRegistry();
  registry.registerTools("s1", [
    { name: "get_weather", description: "Weather lookup", inputSchema: {} },
  ]);
  registry.registerResources("s1", [
    { uri: "doc://readme", name: "README", mimeType: "text/markdown" },
  ]);
  registry.registerPrompts("s2", [
    {
      name: "summarize",
      description: "Summarize text",
      arguments: [{ name: "text", required: true, description: "Input text" }],
    },
  ]);

  const promptText = registry.getAllForPrompt();
  assert.match(promptText, /## Available MCP Tools/);
  assert.match(promptText, /get_weather \(from s1\)/);
  assert.match(promptText, /## Available MCP Prompts/);
  assert.match(promptText, /summarize \(from s2\)/);
  assert.match(promptText, /`text` \(required\): Input text/);

  assert.equal(registry.findResource("doc://readme")?.serverId, "s1");
  assert.equal(registry.findPrompt("summarize", "s2")?.serverId, "s2");

  registry.clear("s1");
  assert.deepEqual(registry.getStats(), {
    tools: 0,
    resources: 0,
    templates: 0,
    prompts: 1,
  });

  registry.clearAll();
  assert.deepEqual(registry.getStats(), {
    tools: 0,
    resources: 0,
    templates: 0,
    prompts: 0,
  });
});
