/**
 * MCP Client Manager
 * Manages connections to multiple MCP servers via HTTP transport
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { updateServerStatus, updateRetryCount } from "./mcp-storage.js";

export class MCPClientManager {
  constructor(registry) {
    // Map of serverId -> Client instance
    this.clients = new Map();

    // Map of serverId -> server config
    this.configs = new Map();

    // Map of serverId -> reconnection timer
    this.reconnectTimers = new Map();

    // Reference to the MCP registry
    this.registry = registry;
  }

  /**
   * Connect to an MCP server
   * @param {Object} config - Server configuration
   * @returns {Promise<void>}
   */
  async connect(config) {
    try {
      console.log(`Connecting to MCP server: ${config.name} (${config.url})`);

      // Prepare transport options with headers if provided
      const transportOptions = {};
      if (config.headers && Object.keys(config.headers).length > 0) {
        transportOptions.requestInit = {
          headers: config.headers,
        };
        console.log(
          `Using custom headers for ${config.name}:`,
          Object.keys(config.headers)
        );
      }

      // Create SSE transport for HTTP connection
      const transport = new StreamableHTTPClientTransport(
        new URL(config.url),
        transportOptions
      );

      // Create MCP client
      const client = new Client(
        {
          name: "omnibox-mcp-extension",
          version: "1.0.0",
        },
        {
          capabilities: {},
        }
      );

      // Connect to the server
      await client.connect(transport);

      // Store client and config
      this.clients.set(config.id, client);
      this.configs.set(config.id, config);

      // Update storage to reflect connected status
      await updateServerStatus(config.id, true);

      console.log(`Successfully connected to ${config.name}`);

      // Setup reconnection handler
      this.setupReconnectionHandler(config.id);

      // Discover capabilities from this server
      await this.discoverAll(config.id);
    } catch (error) {
      console.error(`Failed to connect to ${config.name}:`, error);

      // Update storage to reflect disconnected status
      await updateServerStatus(config.id, false);

      // If auto-reconnect is enabled, schedule reconnection
      if (config.autoReconnect) {
        this.scheduleReconnect(config.id);
      }

      throw error;
    }
  }

  /**
   * Disconnect from an MCP server
   * @param {string} serverId - Server ID
   * @returns {Promise<void>}
   */
  async disconnect(serverId) {
    try {
      const client = this.clients.get(serverId);
      const config = this.configs.get(serverId);

      if (!client) {
        console.warn(`No active connection for server ${serverId}`);
        return;
      }

      console.log(`Disconnecting from ${config?.name || serverId}`);

      // Close the client connection
      await client.close();

      // Remove from maps
      this.clients.delete(serverId);
      this.configs.delete(serverId);

      // Clear reconnection timer if exists
      this.clearReconnectionTimer(serverId);

      // Update storage
      await updateServerStatus(serverId, false);

      // Clear capabilities from registry
      this.registry.clear(serverId);

      console.log(`Disconnected from ${config?.name || serverId}`);
    } catch (error) {
      console.error(`Error disconnecting from ${serverId}:`, error);
      throw error;
    }
  }

  /**
   * Get a connected client by server ID
   * @param {string} serverId - Server ID
   * @returns {Client|undefined}
   */
  getClient(serverId) {
    return this.clients.get(serverId);
  }

  /**
   * Check if a server is currently connected
   * @param {string} serverId - Server ID
   * @returns {boolean}
   */
  isConnected(serverId) {
    return this.clients.has(serverId);
  }

  /**
   * Discover all capabilities from a connected server
   * @param {string} serverId - Server ID
   * @returns {Promise<void>}
   */
  async discoverAll(serverId) {
    const client = this.clients.get(serverId);
    const config = this.configs.get(serverId);

    if (!client) {
      console.warn(`No active connection for server ${serverId}`);
      return;
    }

    try {
      console.log(`Discovering capabilities from ${config.name}...`);

      // Discover tools
      try {
        const toolsResponse = await client.listTools();
        if (toolsResponse.tools && toolsResponse.tools.length > 0) {
          this.registry.registerTools(serverId, toolsResponse.tools);
          console.log(`Discovered ${toolsResponse.tools.length} tools`);
        }
      } catch (error) {
        console.warn(`Error discovering tools from ${config.name}:`, error);
      }

      // Discover resources
      try {
        const resourcesResponse = await client.listResources();
        if (
          resourcesResponse.resources &&
          resourcesResponse.resources.length > 0
        ) {
          this.registry.registerResources(
            serverId,
            resourcesResponse.resources
          );
          console.log(
            `Discovered ${resourcesResponse.resources.length} resources`
          );
        }
      } catch (error) {
        console.warn(`Error discovering resources from ${config.name}:`, error);
      }

      // Discover resource templates
      try {
        const templatesResponse = await client.listResourceTemplates();
        if (
          templatesResponse.resourceTemplates &&
          templatesResponse.resourceTemplates.length > 0
        ) {
          this.registry.registerResourceTemplates(
            serverId,
            templatesResponse.resourceTemplates
          );
          console.log(
            `Discovered ${templatesResponse.resourceTemplates.length} resource templates`
          );
        }
      } catch (error) {
        console.warn(
          `Error discovering resource templates from ${config.name}:`,
          error
        );
      }

      // Discover prompts
      try {
        const promptsResponse = await client.listPrompts();
        if (promptsResponse.prompts && promptsResponse.prompts.length > 0) {
          this.registry.registerPrompts(serverId, promptsResponse.prompts);
          console.log(`Discovered ${promptsResponse.prompts.length} prompts`);
        }
      } catch (error) {
        console.warn(`Error discovering prompts from ${config.name}:`, error);
      }

      console.log(`Capability discovery complete for ${config.name}`);
    } catch (error) {
      console.error(
        `Error discovering capabilities from ${config.name}:`,
        error
      );
    }
  }

  /**
   * Call a tool on a specific server
   * @param {string} serverId - Server ID
   * @param {string} toolName - Tool name
   * @param {Object} params - Tool parameters
   * @returns {Promise<any>} Tool result
   */
  async callTool(serverId, toolName, params) {
    const client = this.clients.get(serverId);
    const config = this.configs.get(serverId);

    if (!client) {
      throw new Error(`Not connected to server ${serverId}`);
    }

    try {
      console.log(`Calling tool ${toolName} on ${config.name}`);

      const result = await client.callTool({
        name: toolName,
        arguments: params,
      });

      console.log(`Tool ${toolName} completed successfully`);
      return result;
    } catch (error) {
      console.error(`Error calling tool ${toolName}:`, error);
      throw error;
    }
  }

  /**
   * Read a resource from a specific server
   * @param {string} serverId - Server ID
   * @param {string} uri - Resource URI
   * @returns {Promise<Object>} Resource content
   */
  async readResource(serverId, uri) {
    const client = this.clients.get(serverId);
    const config = this.configs.get(serverId);

    if (!client) {
      throw new Error(`Not connected to server ${serverId}`);
    }

    try {
      console.log(`Reading resource ${uri} from ${config.name}`);

      const result = await client.readResource({ uri });

      console.log(`Resource ${uri} read successfully`);
      return result;
    } catch (error) {
      console.error(`Error reading resource ${uri}:`, error);
      throw error;
    }
  }

  /**
   * Invoke a prompt on a specific server
   * @param {string} serverId - Server ID
   * @param {string} promptName - Prompt name
   * @param {Object} args - Prompt arguments
   * @returns {Promise<any>} Prompt result
   */
  async invokePrompt(serverId, promptName, args = {}) {
    const client = this.clients.get(serverId);
    const config = this.configs.get(serverId);

    if (!client) {
      throw new Error(`Not connected to server ${serverId}`);
    }

    try {
      console.log(`Invoking prompt ${promptName} on ${config.name}`);

      const result = await client.getPrompt({
        name: promptName,
        arguments: args,
      });

      console.log(`Prompt ${promptName} invoked successfully`);
      return result;
    } catch (error) {
      console.error(`Error invoking prompt ${promptName}:`, error);
      throw error;
    }
  }

  /**
   * Setup reconnection handler for a server
   * @param {string} serverId - Server ID
   */
  setupReconnectionHandler(serverId) {
    const client = this.clients.get(serverId);

    if (!client) {
      return;
    }

    // Note: The MCP SDK doesn't expose disconnect events directly
    // We'll handle reconnection through error handling
    // Reconnection is triggered via scheduleReconnect when connection fails
  }

  /**
   * Reconnect to a server with exponential backoff
   * @param {string} serverId - Server ID
   * @returns {Promise<void>}
   */
  async reconnect(serverId) {
    const config =
      this.configs.get(serverId) || (await this.getStoredConfig(serverId));

    if (!config) {
      console.error(`No config found for server ${serverId}`);
      return;
    }

    // Check if max retries exceeded
    if (config.retryCount >= config.maxRetries) {
      console.error(
        `Max retries (${config.maxRetries}) exceeded for ${config.name}`
      );
      await updateServerStatus(serverId, false);
      return;
    }

    // Calculate backoff delay: exponential with max of 16 seconds
    // 1s, 2s, 4s, 8s, 16s, 16s, ...
    const delay = Math.min(1000 * Math.pow(2, config.retryCount), 16000);

    console.log(
      `Reconnecting to ${config.name} in ${delay}ms (attempt ${
        config.retryCount + 1
      }/${config.maxRetries})`
    );

    // Schedule reconnection attempt
    const timer = setTimeout(async () => {
      try {
        // Increment retry count
        config.retryCount++;
        await updateRetryCount(serverId, config.retryCount);

        // Attempt to connect
        await this.connect(config);

        // Success - reset retry count
        config.retryCount = 0;
        await updateRetryCount(serverId, 0);

        console.log(`Successfully reconnected to ${config.name}`);
      } catch (error) {
        console.error(`Reconnection attempt failed for ${config.name}:`, error);

        // Schedule another retry if under max retries
        if (config.retryCount < config.maxRetries) {
          this.reconnect(serverId);
        } else {
          console.error(`Giving up on reconnection to ${config.name}`);
          await updateServerStatus(serverId, false);
        }
      }
    }, delay);

    this.reconnectTimers.set(serverId, timer);
  }

  /**
   * Schedule a reconnection attempt
   * @param {string} serverId - Server ID
   */
  scheduleReconnect(serverId) {
    // Clear any existing timer
    this.clearReconnectionTimer(serverId);

    // Start reconnection with backoff
    this.reconnect(serverId);
  }

  /**
   * Get server config from storage (helper for reconnection)
   * @param {string} serverId - Server ID
   * @returns {Promise<Object|null>}
   */
  async getStoredConfig(serverId) {
    try {
      const { getServer } = await import("./mcp-storage.js");
      return await getServer(serverId);
    } catch (error) {
      console.error(`Error loading config for ${serverId}:`, error);
      return null;
    }
  }

  /**
   * Clear reconnection timer for a server
   * @param {string} serverId - Server ID
   */
  clearReconnectionTimer(serverId) {
    const timer = this.reconnectTimers.get(serverId);
    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(serverId);
    }
  }

  /**
   * Get all connected servers
   * @returns {Array<Object>} Array of server configs
   */
  getConnectedServers() {
    const connected = [];
    for (const [serverId, config] of this.configs.entries()) {
      if (this.isConnected(serverId)) {
        connected.push(config);
      }
    }
    return connected;
  }

  /**
   * Disconnect all servers
   * @returns {Promise<void>}
   */
  async disconnectAll() {
    const serverIds = Array.from(this.clients.keys());
    await Promise.all(serverIds.map((id) => this.disconnect(id)));
  }
}
