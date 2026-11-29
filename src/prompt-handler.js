let session = null;
let mcpRegistry = null;

/**
 * Set the MCP registry reference for capability access
 * @param {Object} registry - MCPRegistry instance
 */
export function setMCPRegistry(registry) {
  mcpRegistry = registry;
  console.log("MCP Registry set in prompt handler");
}

// Initialize the Chrome Prompt API session
export async function initializeSession() {
  try {
    // Check if the API is available
    if (typeof LanguageModel === "undefined") {
      throw new Error("Chrome Prompt API not available");
    }

    const availability = await LanguageModel.availability();

    if (availability === "no") {
      throw new Error("Chrome Prompt API is not available on this device");
    }

    if (availability === "after-download") {
      console.log("Model needs to be downloaded first");
    }

    // Create a new session using the correct API
    session = await LanguageModel.create({
      initialPrompts: [
        {
          role: "system",
          content: buildSystemPrompt(),
        },
      ],
    });

    console.log("Prompt API session initialized");
    return session;
  } catch (error) {
    console.error("Failed to initialize Prompt API session:", error);
    reset();
    throw error;
  }
}

// Build the system prompt with available commands
export function buildSystemPrompt() {
  // Save for later: 2. **MCP Resource Access** - Access resources from MCP servers

  let prompt = `You are a command parser for a Chrome extension with MCP (Model Context Protocol) support. Your job is to parse natural language commands and return structured JSON.

## Command Types

You can handle several types of commands:

1. **MCP Tool Execution** - Call tools from connected MCP servers
2. **MCP Prompt Invocation** - Use prompts from MCP servers
3. **Server Management** - Register, list, or remove MCP servers
`;

  // Add MCP capabilities if registry is available
  if (mcpRegistry) {
    const mcpCapabilities = mcpRegistry.getAllForPrompt();
    if (mcpCapabilities) {
      prompt += mcpCapabilities + "\n\n";
    }

    console.log(mcpCapabilities);
  }

  /*
    Save for later: 
### For MCP Resource:
{
  "type": "resource",
  "uri": "resource://path/to/resource"
}
  */

  prompt += `## Output Format

Return ONLY valid JSON with NO markdown formatting or extra text.

### For MCP Tool:
{
  "type": "tool",
  "name": "tool_name",
  "serverHint": "server_id_or_name (optional)",
  "params": {...}
}

### For MCP Prompt:
{
  "type": "prompt",
  "name": "prompt_name",
  "serverHint": "server_id_or_name (optional)",
  "params": {...}
}

### For Server Management:
{
  "type": "manage",
  "action": "register|list|remove",
  "params": {
    "url": "https://...",
    "name": "server-name",
    "description": "optional description"
  }
}

### For Errors:
{
  "error": "description of the issue"
}

## Examples

Input: "call weather tool for San Francisco"
Output: {"type": "tool", "name": "get_weather", "params": {"city": "San Francisco"}}

Input: "show resource dashboard://main"
Output: {"type": "resource", "uri": "dashboard://main"}

Input: "use greeting prompt with name John"
Output: {"type": "prompt", "name": "greeting", "params": {"name": "John"}}

Input: "register server https://api.example.com/mcp as my-server"
Output: {"type": "manage", "action": "register", "params": {"url": "https://api.example.com/mcp", "name": "my-server"}}

Input: "list servers"
Output: {"type": "manage", "action": "list", "params": {}}

Input: "remove server my-server"
Output: {"type": "manage", "action": "remove", "params": {"name": "my-server"}}
`;

  return prompt;
}

/**
 * Parse and validate an LLM response string into a structured command object
 * @param {string} response - Raw response text from the LLM
 * @returns {Object} Parsed command or error object
 */
export function parseLLMResponse(response) {
  let parsed;
  try {
    // Remove potential markdown code blocks if present
    const cleaned = String(response)
      .trim()
      .replace(/^```(?:json)?\s*\n?/i, "")
      .replace(/\n?```\s*$/i, "");
    parsed = JSON.parse(cleaned);
  } catch (parseError) {
    console.error("Failed to parse LLM response as JSON:", parseError);
    return {
      error: "Failed to parse command. Please try rephrasing.",
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      error: "Failed to parse command. Expected a JSON object.",
    };
  }

  // Check if the LLM returned an error
  if (parsed.error) {
    return parsed;
  }

  // Validate based on command type
  if (parsed.type === "tool") {
    if (!parsed.name) {
      return { error: "Tool command missing 'name' field" };
    }
    parsed.params = parsed.params || {};
  } else if (parsed.type === "resource") {
    if (!parsed.uri) {
      return { error: "Resource command missing 'uri' field" };
    }
  } else if (parsed.type === "prompt") {
    if (!parsed.name) {
      return { error: "Prompt command missing 'name' field" };
    }
    parsed.params = parsed.params || {};
  } else if (parsed.type === "manage") {
    if (!parsed.action) {
      return { error: "Manage command missing 'action' field" };
    }
    parsed.params = parsed.params || {};
  } else {
    // Assume legacy command
    if (!parsed.provider || !parsed.command) {
      return {
        error: "Legacy command missing 'provider' or 'command' field",
      };
    }
  }

  return parsed;
}

// Parse user input with the LLM
export async function parseCommand(userInput) {
  try {
    // Initialize session if not already done
    if (!session) {
      await initializeSession();
    }

    // Send the user input to the LLM
    const response = await session.prompt(userInput);

    console.log("LLM Response:", response);

    return parseLLMResponse(response);
  } catch (error) {
    console.error("Error parsing command:", error);
    return {
      error: `Failed to process command: ${error.message}`,
    };
  }
}

// Reset/cleanup function
export function reset() {
  if (session) {
    session.destroy();
    session = null;
  }
}

// Cleanup function (alias for reset)
export function destroySession() {
  reset();
}
