import test from "node:test";
import assert from "node:assert/strict";
import { MCPRegistry } from "../src/mcp-registry.js";
import {
  buildSystemPrompt,
  parseCommand,
  parseLLMResponse,
  reset,
  setMCPRegistry,
} from "../src/prompt-handler.js";

test("parseLLMResponse parses raw and fenced JSON commands and defaults params", () => {
  const toolCmd = parseLLMResponse(
    '```json\n{"type":"tool","name":"get_weather","params":{"city":"London"}}\n```'
  );
  assert.deepEqual(toolCmd, {
    type: "tool",
    name: "get_weather",
    params: { city: "London" },
  });

  const toolWithoutParams = parseLLMResponse('{"type":"tool","name":"ping"}');
  assert.deepEqual(toolWithoutParams, {
    type: "tool",
    name: "ping",
    params: {},
  });

  const resourceCmd = parseLLMResponse(
    '```\n{"type":"resource","uri":"dashboard://main"}\n```'
  );
  assert.deepEqual(resourceCmd, {
    type: "resource",
    uri: "dashboard://main",
  });

  const manageCmd = parseLLMResponse('{"type":"manage","action":"list"}');
  assert.deepEqual(manageCmd, {
    type: "manage",
    action: "list",
    params: {},
  });
});

test("parseLLMResponse rejects malformed, non-object, and incomplete commands", () => {
  assert.match(parseLLMResponse("not json").error, /Failed to parse command/);
  assert.match(parseLLMResponse("null").error, /Expected a JSON object/);
  assert.match(parseLLMResponse("[]").error, /Expected a JSON object/);
  assert.match(
    parseLLMResponse('{"type":"tool"}').error,
    /Tool command missing 'name'/
  );
  assert.match(
    parseLLMResponse('{"type":"resource"}').error,
    /Resource command missing 'uri'/
  );
  assert.match(
    parseLLMResponse('{"type":"prompt"}').error,
    /Prompt command missing 'name'/
  );
  assert.match(
    parseLLMResponse('{"type":"manage"}').error,
    /Manage command missing 'action'/
  );
  assert.deepEqual(parseLLMResponse('{"error":"Unknown request"}'), {
    error: "Unknown request",
  });
});

test("buildSystemPrompt includes registered MCP capabilities", () => {
  const registry = new MCPRegistry();
  registry.registerTools("weather-srv", [
    { name: "forecast", description: "Get weather forecast", inputSchema: {} },
  ]);
  setMCPRegistry(registry);

  const prompt = buildSystemPrompt();
  assert.match(prompt, /Available MCP Tools/);
  assert.match(prompt, /forecast \(from weather-srv\)/);
  assert.match(prompt, /Return ONLY valid JSON/);

  setMCPRegistry(null);
});

test("parseCommand initializes LanguageModel session and parses response", async () => {
  let destroyed = false;
  let capturedPrompt = null;
  const originalLM = globalThis.LanguageModel;

  globalThis.LanguageModel = {
    async availability() {
      return "available";
    },
    async create({ initialPrompts }) {
      assert.equal(initialPrompts[0].role, "system");
      return {
        async prompt(input) {
          capturedPrompt = input;
          return '{"type":"prompt","name":"greeting","params":{"name":"Ada"}}';
        },
        destroy() {
          destroyed = true;
        },
      };
    },
  };

  try {
    reset();
    const result = await parseCommand("greet Ada");
    assert.equal(capturedPrompt, "greet Ada");
    assert.deepEqual(result, {
      type: "prompt",
      name: "greeting",
      params: { name: "Ada" },
    });
    reset();
    assert.equal(destroyed, true);
  } finally {
    reset();
    if (originalLM === undefined) {
      delete globalThis.LanguageModel;
    } else {
      globalThis.LanguageModel = originalLM;
    }
  }
});
