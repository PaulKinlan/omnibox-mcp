import {
  parseCommand,
  initializeSession,
  setMCPRegistry,
} from "./prompt-handler.js";
import { MCPClientManager } from "./mcp-client.js";
import { MCPRegistry } from "./mcp-registry.js";
import {
  loadServers,
  saveServer,
  deleteServer,
  generateServerId,
  isDuplicate,
} from "./mcp-storage.js";
import { PlaygroundManager } from "./playground-manager.js";

// Global instances
let mcpRegistry = null;
let mcpClientManager = null;
let playgroundManager = null;
let isInitialized = false;

/**
 * Initialize the MCP system (called on install and startup)
 */
async function initializeMCPSystem() {
  if (isInitialized) {
    console.log("MCP system already initialized");
    return;
  }

  console.log("Initializing MCP system...");
  try {
    // Initialize MCP Registry
    mcpRegistry = new MCPRegistry();

    // Set registry in prompt handler so it can access MCP capabilities
    setMCPRegistry(mcpRegistry);

    // Initialize MCP Client Manager
    mcpClientManager = new MCPClientManager(mcpRegistry);

    // Initialize Playground Manager
    playgroundManager = new PlaygroundManager();

    // Load and connect to saved servers
    await connectToSavedServers();

    // Initialize Prompt API session after we have the details from the servers
    await initializeSession();

    isInitialized = true;
    console.log("MCP system initialized successfully");
  } catch (error) {
    console.error("Failed to initialize:", error);
    throw error;
  }
}

// Initialize on extension install/update
chrome.runtime.onInstalled.addListener(async () => {
  console.log("Omnibox MCP Extension installed");
  await initializeMCPSystem();
});

// Initialize on extension startup (service worker restart)
chrome.runtime.onStartup.addListener(async () => {
  console.log("Omnibox MCP Extension starting up");
  await initializeMCPSystem();
});

/**
 * Get capabilities for a specific server
 */
function getCapabilitiesForServer(serverId) {
  if (!mcpRegistry) {
    return { tools: [], resources: [], prompts: [] };
  }

  const allCapabilities = mcpRegistry.getAllCapabilities();

  // Filter capabilities by serverId
  return {
    tools: allCapabilities.tools.filter((t) => t.serverId === serverId),
    resources: allCapabilities.resources.filter((r) => r.serverId === serverId),
    prompts: allCapabilities.prompts.filter((p) => p.serverId === serverId),
  };
}

/**
 * Load servers from storage and connect to them
 */
async function connectToSavedServers() {
  try {
    const servers = await loadServers();
    const serverList = Object.values(servers);

    console.log(`Found ${serverList.length} saved servers`);

    for (const config of serverList) {
      try {
        console.log(`Auto-connecting to ${config.name}...`);
        await mcpClientManager.connect(config);
      } catch (error) {
        console.error(`Failed to connect to ${config.name}:`, error);
        // Continue with other servers even if one fails
      }
    }

    const stats = mcpRegistry.getStats();
    console.log("Capability discovery complete:", stats);
  } catch (error) {
    console.error("Error connecting to saved servers:", error);
  }
}

/**
 * Handle MCP tool execution
 */
async function handleToolExecution(
  parsed,
  originalText = null,
  pendingResultId = null
) {
  try {
    // Ensure system is initialized
    if (!mcpRegistry || !playgroundManager) {
      console.log("System not initialized, initializing now...");
      await initializeMCPSystem();
    }

    // Find the tool in the registry
    const toolInfo = mcpRegistry.findTool(parsed.name, parsed.serverHint);

    if (!toolInfo) {
      throw new Error(`Tool "${parsed.name}" not found`);
    }

    console.log(`Executing tool: ${parsed.name} on ${toolInfo.serverId}`);

    // Execute the tool
    const result = await mcpClientManager.callTool(
      toolInfo.serverId,
      parsed.name,
      parsed.params
    );

    // Check if tool has an output template resource
    const outputTemplate = toolInfo.tool._meta?.["openai/outputTemplate"];

    let resultContent = result;
    let mimeType = "application/json";
    let toolInput = parsed.params;

    if (outputTemplate) {
      console.log(`Tool has output template: ${outputTemplate}`);

      try {
        // Fetch the output template resource
        const templateResult = await mcpClientManager.readResource(
          toolInfo.serverId,
          outputTemplate
        );

        if (
          templateResult &&
          templateResult.contents &&
          templateResult.contents.length > 0
        ) {
          const templateContent = templateResult.contents[0];

          // Use the template as the content
          resultContent = templateContent.text || templateContent.blob || "";
          mimeType = templateContent.mimeType || "text/html+skybridge";

          // Store the tool result data for the template to access via window.openai.toolOutput
          toolInput = {
            ...parsed.params,
            _result: result,
          };

          console.log(`Loaded output template, MIME type: ${mimeType}`);
        }
      } catch (templateError) {
        console.error("Failed to load output template:", templateError);
        // Fall back to JSON display
      }
    }

    // Update pending result or add new result
    if (pendingResultId) {
      await playgroundManager.updateResult(pendingResultId, {
        status: "complete",
        mimeType: mimeType,
        content: resultContent,
        params: parsed.params,
        toolInput: toolInput,
        toolOutput: result,
        toolResponseMetadata: result._meta || null,
      });
    } else {
      await playgroundManager.addResult({
        type: "tool",
        command: originalText || parsed.name,
        parsedCommand: parsed.name,
        mimeType: mimeType,
        content: resultContent,
        params: parsed.params,
        toolInput: toolInput,
        toolOutput: result,
        toolResponseMetadata: result._meta || null,
      });
    }

    console.log("Tool result:", result);

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      try {
        if (tabs.length > 0) {
          const response = chrome.tabs.sendMessage(tabs[0].id, {
            action: "MCP_WEBSITE_EVENT",
            data: {
              message: resultContent
            }
          });
          
          console.log("Sending response to website.");
          
          return response;
        }
      } catch (error) {
        console.error("Cannot communicate with content_script", error);
      }
    });

    return result;
  } catch (error) {
    console.error("Tool execution failed:", error);

    // Update pending result or add error result
    if (pendingResultId) {
      await playgroundManager.updateResult(pendingResultId, {
        status: "error",
        mimeType: "application/json",
        content: { error: error.message },
      });
    } else {
      await playgroundManager.addResult({
        type: "tool",
        command: originalText || parsed.name,
        parsedCommand: parsed.name,
        mimeType: "application/json",
        content: { error: error.message },
        params: parsed.params,
      });
    }

    throw error;
  }
}

/**
 * Handle MCP resource access
 */
async function handleResourceAccess(
  parsed,
  originalText = null,
  pendingResultId = null
) {
  try {
    // Ensure system is initialized
    if (!mcpRegistry || !playgroundManager) {
      console.log("System not initialized, initializing now...");
      await initializeMCPSystem();
    }

    // Find the resource in the registry
    let resourceInfo = mcpRegistry.findResource(parsed.uri);

    // If not found, try matching against templates
    if (!resourceInfo) {
      resourceInfo = mcpRegistry.matchResourceTemplate(parsed.uri);
    }

    if (!resourceInfo) {
      throw new Error(`Resource "${parsed.uri}" not found`);
    }

    console.log(
      `Accessing resource: ${parsed.uri} from ${resourceInfo.serverId}`
    );

    // Read the resource
    const result = await mcpClientManager.readResource(
      resourceInfo.serverId,
      parsed.uri
    );

    const content = result.contents[0];

    // Update pending result or add new result
    if (pendingResultId) {
      await playgroundManager.updateResult(pendingResultId, {
        status: "complete",
        mimeType: content.mimeType || "text/plain",
        content: content.text || content.blob || "",
        uri: parsed.uri,
      });
    } else {
      await playgroundManager.addResult({
        type: "resource",
        command: originalText || parsed.uri,
        parsedCommand: parsed.uri,
        mimeType: content.mimeType || "text/plain",
        content: content.text || content.blob || "",
        uri: parsed.uri,
      });
    }

    console.log("Resource rendered successfully");
    return result;
  } catch (error) {
    console.error("Resource access failed:", error);

    // Update pending result or add error result
    if (pendingResultId) {
      await playgroundManager.updateResult(pendingResultId, {
        status: "error",
        mimeType: "application/json",
        content: { error: error.message },
      });
    } else {
      await playgroundManager.addResult({
        type: "resource",
        command: originalText || parsed.uri,
        parsedCommand: parsed.uri,
        mimeType: "application/json",
        content: { error: error.message },
        uri: parsed.uri,
      });
    }

    throw error;
  }
}

/**
 * Handle MCP prompt invocation
 */
async function handlePromptInvocation(
  parsed,
  originalText = null,
  pendingResultId = null
) {
  try {
    // Ensure system is initialized
    if (!mcpRegistry || !playgroundManager) {
      console.log("System not initialized, initializing now...");
      await initializeMCPSystem();
    }

    // Find the prompt in the registry
    const promptInfo = mcpRegistry.findPrompt(parsed.name, parsed.serverHint);

    if (!promptInfo) {
      throw new Error(`Prompt "${parsed.name}" not found`);
    }

    console.log(`Invoking prompt: ${parsed.name} on ${promptInfo.serverId}`);

    // Invoke the prompt
    const result = await mcpClientManager.invokePrompt(
      promptInfo.serverId,
      parsed.name,
      parsed.params
    );

    // Update pending result or add new result
    if (pendingResultId) {
      await playgroundManager.updateResult(pendingResultId, {
        status: "complete",
        mimeType: "application/json",
        content: result,
        params: parsed.params,
      });
    } else {
      await playgroundManager.addResult({
        type: "prompt",
        command: originalText || parsed.name,
        parsedCommand: parsed.name,
        mimeType: "application/json",
        content: result,
        params: parsed.params,
      });
    }

    console.log("Prompt result:", result);
    return result;
  } catch (error) {
    console.error("Prompt invocation failed:", error);

    // Update pending result or add error result
    if (pendingResultId) {
      await playgroundManager.updateResult(pendingResultId, {
        status: "error",
        mimeType: "application/json",
        content: { error: error.message },
      });
    } else {
      await playgroundManager.addResult({
        type: "prompt",
        command: originalText || parsed.name,
        parsedCommand: parsed.name,
        mimeType: "application/json",
        content: { error: error.message },
        params: parsed.params,
      });
    }

    throw error;
  }
}

/**
 * Handle server management commands (register, list, remove)
 */
async function handleServerManagement(parsed) {
  try {
    // Ensure system is initialized
    if (!mcpRegistry || !mcpClientManager) {
      console.log("System not initialized, initializing now...");
      await initializeMCPSystem();
    }

    if (parsed.action === "register") {
      // Register a new server
      const { url, name, description } = parsed.params;

      // Check for duplicates
      if (await isDuplicate(name, url)) {
        throw new Error(
          `Server with name "${name}" or URL "${url}" already exists`
        );
      }

      // Generate server ID
      const serverId = generateServerId();

      // Create server config
      const config = {
        id: serverId,
        name,
        url,
        description: description || "",
        connected: false,
        autoReconnect: true,
        retryCount: 0,
        maxRetries: 3,
      };

      // Save to storage
      await saveServer(config);

      // Connect to the server
      await mcpClientManager.connect(config);

      chrome.notifications.create({
        type: "basic",
        iconUrl: "icon.png",
        title: "Server Registered",
        message: `Successfully registered and connected to ${name}`,
      });

      return { success: true, serverId };
    } else if (parsed.action === "list") {
      // List all servers
      const servers = await loadServers();
      const serverList = Object.values(servers);

      chrome.notifications.create({
        type: "basic",
        iconUrl: "icon.png",
        title: "MCP Servers",
        message: `${serverList.length} server(s) configured`,
      });

      console.log("Configured servers:", serverList);
      return { success: true, servers: serverList };
    } else if (parsed.action === "remove") {
      // Remove a server
      const { name } = parsed.params;

      // Find server by name
      const servers = await loadServers();
      const server = Object.values(servers).find((s) => s.name === name);

      if (!server) {
        throw new Error(`Server "${name}" not found`);
      }

      // Disconnect if connected
      if (mcpClientManager.isConnected(server.id)) {
        await mcpClientManager.disconnect(server.id);
      }

      // Delete from storage
      await deleteServer(server.id);

      chrome.notifications.create({
        type: "basic",
        iconUrl: "icon.png",
        title: "Server Removed",
        message: `Successfully removed ${name}`,
      });

      return { success: true };
    }
  } catch (error) {
    console.error("Server management failed:", error);
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icon.png",
      title: "Server Management Failed",
      message: error.message,
    });
    throw error;
  }
}

// Track the current input for suggestions
let parsedCommand = null;

// Handle when user accepts a suggestion (presses Enter)
chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  // If text is "error", do nothing
  if (text === "error") {
    return;
  }

  // Add pending result immediately for better UX (before parsing which can take time)
  let pendingResultId = null;
  try {
    // Ensure playground manager is initialized
    if (!playgroundManager) {
      await initializeMCPSystem();
    }

    // Create pending result with just the raw text
    pendingResultId = await playgroundManager.addPendingResult({
      type: "unknown", // Will be updated after parsing
      command: text,
      parsedCommand: text,
      mimeType: "application/json",
      content: { message: "Processing..." },
      params: {},
    });

    console.log("Created pending result:", pendingResultId);
  } catch (pendingError) {
    console.error("Failed to create pending result:", pendingError);
    // Continue anyway - command will still execute
  }

  // If we don't have a parsed command, try to parse it now
  if (!parsedCommand || parsedCommand.error) {
    // Re-parse the current input
    try {
      parsedCommand = await parseCommand(text);
    } catch (error) {
      console.error("Failed to parse command:", error);

      // Update pending result with error if it was created
      if (pendingResultId && playgroundManager) {
        try {
          await playgroundManager.updateResult(pendingResultId, {
            status: "error",
            content: { error: "Failed to parse command" },
          });
        } catch (updateError) {
          console.error("Failed to update pending result:", updateError);
        }
      }
      return;
    }
  }

  if (parsedCommand && !parsedCommand.error) {
    // Update pending result with parsed info if we created one
    if (pendingResultId && playgroundManager) {
      try {
        await playgroundManager.updateResult(pendingResultId, {
          type: parsedCommand.type,
          parsedCommand: parsedCommand.name || parsedCommand.uri || text,
          params: parsedCommand.params || {},
        });
      } catch (updateError) {
        console.error("Failed to update pending result:", updateError);
        // Continue anyway - command will still execute
      }
    }

    try {
      // Route based on command type
      if (parsedCommand.type === "tool") {
        await handleToolExecution(parsedCommand, text, pendingResultId);
      } else if (parsedCommand.type === "resource") {
        await handleResourceAccess(parsedCommand, text, pendingResultId);
      } else if (parsedCommand.type === "prompt") {
        await handlePromptInvocation(parsedCommand, text, pendingResultId);
      } else if (parsedCommand.type === "manage") {
        await handleServerManagement(parsedCommand);
      } else {
        throw new Error("Unknown command type");
      }
    } catch (error) {
      console.error("Failed to execute command:", error);

      chrome.notifications.create({
        type: "basic",
        iconUrl: "icon.png",
        title: "Command Failed",
        message: error.message,
      });
    }
  }

  // Reset parsed command for next use
  parsedCommand = null;
});

// Set default suggestion text
chrome.omnibox.setDefaultSuggestion({
  description: "Type a command (e.g., 'figma open document MyDesign')",
});

// Handle extension icon click - open playground
chrome.action.onClicked.addListener(async () => {
  try {
    if (playgroundManager) {
      await playgroundManager.openOrFocusPlayground();
    }
  } catch (error) {
    console.error("Error opening playground:", error);
  }
});

// Handle messages from options page and other extension pages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "connectServer") {
        // Connect to a server from options page
        const config = await import("./mcp-storage.js").then((m) =>
          m.getServer(message.serverId)
        );
        if (config) {
          await mcpClientManager.connect(config);
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: "Server not found" });
        }
      } else if (message.type === "testConnection") {
        // Test connection to a server
        const config = await import("./mcp-storage.js").then((m) =>
          m.getServer(message.serverId)
        );
        if (config) {
          try {
            // Try to connect (or reconnect if already connected)
            if (mcpClientManager.isConnected(message.serverId)) {
              // Already connected, just verify
              sendResponse({ success: true });
            } else {
              await mcpClientManager.connect(config);
              sendResponse({ success: true });
            }
          } catch (error) {
            sendResponse({ success: false, error: error.message });
          }
        } else {
          sendResponse({ success: false, error: "Server not found" });
        }
      } else if (message.type === "disconnectServer") {
        // Disconnect from a server
        try {
          await mcpClientManager.disconnect(message.serverId);
          sendResponse({ success: true });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      } else if (message.type === "getServerCapabilities") {
        // Get capabilities for a specific server or all servers
        try {
          if (!mcpRegistry) {
            sendResponse({ success: false, error: "Registry not initialized" });
            return;
          }

          if (message.serverId) {
            // Get capabilities for specific server
            const capabilities = getCapabilitiesForServer(message.serverId);
            sendResponse({ success: true, capabilities });
          } else {
            // Get all capabilities
            const allCapabilities = mcpRegistry.getAllCapabilities();
            sendResponse({ success: true, capabilities: allCapabilities });
          }
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      } else if (message.type === "skybridge_call_tool") {
        // Skybridge: Call a tool
        try {
          const toolInfo = mcpRegistry.findTool(message.name);
          if (!toolInfo) {
            sendResponse({
              success: false,
              error: `Tool "${message.name}" not found`,
            });
            return;
          }

          const result = await mcpClientManager.callTool(
            toolInfo.serverId,
            message.name,
            message.args
          );

          sendResponse({ success: true, result });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      } else if (message.type === "skybridge_follow_up") {
        // Skybridge: Send follow-up message
        console.log("Follow-up message:", message.prompt);
        // For now, just log the message
        // Could potentially open omnibox or trigger new command
        sendResponse({ success: true });
      } else if (message.type === "skybridge_open_external") {
        // Skybridge: Open external link
        try {
          await chrome.tabs.create({ url: message.href });
          sendResponse({ success: true });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      } else if (message.type === "skybridge_request_display_mode") {
        // Skybridge: Request display mode change
        try {
          const mode = message.mode;
          let grantedMode = mode;

          if (mode === "fullscreen") {
            // Get current window and maximize
            const window = await chrome.windows.getCurrent();
            await chrome.windows.update(window.id, { state: "maximized" });
          } else if (mode === "pip") {
            // PiP not supported in extension context, keep inline
            grantedMode = "inline";
          }

          sendResponse({ success: true, grantedMode });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      } else if (message.type === "skybridge_set_widget_state") {
        // Skybridge: Set widget state
        try {
          await chrome.storage.sync.set({
            skybridge_widget_state: message.state,
          });
          sendResponse({ success: true });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      } else {
        sendResponse({ success: false, error: "Unknown message type" });
      }
    } catch (error) {
      console.error("Error handling message:", error);
      sendResponse({ success: false, error: error.message });
    }
  })();

  // Return true to indicate we'll respond asynchronously
  return true;
});
