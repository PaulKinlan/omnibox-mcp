/**
 * MCP Storage Module
 * Manages server configurations in Chrome's synced storage
 */

const STORAGE_KEY = "mcpServers";

/**
 * Generate a unique server ID
 * @returns {string} UUID
 */
export function generateServerId() {
  // Use crypto.randomUUID() if available, otherwise fallback
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback UUID v4 generation
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Load all server configurations from storage
 * @returns {Promise<Object>} Map of serverId -> MCPServerConfig
 */
export async function loadServers() {
  try {
    const result = await chrome.storage.sync.get(STORAGE_KEY);
    return result[STORAGE_KEY] || {};
  } catch (error) {
    console.error("Error loading servers from storage:", error);
    return {};
  }
}

/**
 * Save a server configuration to storage
 * @param {Object} config - Server configuration object
 * @param {string} config.id - Unique server ID
 * @param {string} config.name - Display name
 * @param {string} config.url - HTTP endpoint URL
 * @param {string} [config.description] - Optional description
 * @param {Object} [config.headers] - Optional HTTP headers as key-value pairs
 * @param {boolean} [config.connected] - Connection status
 * @param {number} [config.lastConnected] - Last connection timestamp
 * @param {boolean} [config.autoReconnect] - Auto-reconnect flag
 * @param {number} [config.retryCount] - Current retry count
 * @param {number} [config.maxRetries] - Maximum retries
 * @returns {Promise<void>}
 */
export async function saveServer(config) {
  try {
    // Validate required fields
    if (!config.id || !config.name || !config.url) {
      throw new Error("Server config missing required fields: id, name, url");
    }

    // Validate headers if provided
    if (config.headers) {
      if (typeof config.headers !== "object" || Array.isArray(config.headers)) {
        throw new Error("Headers must be a plain object with key-value pairs");
      }
      // Basic validation: ensure all keys and values are strings
      for (const [key, value] of Object.entries(config.headers)) {
        if (!key || typeof key !== "string") {
          throw new Error("Header keys must be non-empty strings");
        }
        if (
          value !== null &&
          value !== undefined &&
          typeof value !== "string"
        ) {
          throw new Error("Header values must be strings");
        }
      }
    }

    // Set defaults
    const serverConfig = {
      id: config.id,
      name: config.name,
      url: config.url,
      description: config.description || "",
      headers: config.headers || {},
      connected: config.connected ?? false,
      lastConnected: config.lastConnected || null,
      autoReconnect: config.autoReconnect ?? true,
      retryCount: config.retryCount || 0,
      maxRetries: config.maxRetries || 3,
    };

    // Load existing servers
    const servers = await loadServers();

    // Add or update server
    servers[config.id] = serverConfig;

    // Save back to storage
    await chrome.storage.sync.set({ [STORAGE_KEY]: servers });

    console.log(`Server saved: ${config.name} (${config.id})`);
  } catch (error) {
    console.error("Error saving server to storage:", error);
    throw error;
  }
}

/**
 * Delete a server configuration from storage
 * @param {string} serverId - Server ID to delete
 * @returns {Promise<void>}
 */
export async function deleteServer(serverId) {
  try {
    const servers = await loadServers();

    if (!servers[serverId]) {
      console.warn(`Server ${serverId} not found in storage`);
      return;
    }

    // Remove server
    delete servers[serverId];

    // Save updated servers
    await chrome.storage.sync.set({ [STORAGE_KEY]: servers });

    console.log(`Server deleted: ${serverId}`);
  } catch (error) {
    console.error("Error deleting server from storage:", error);
    throw error;
  }
}

/**
 * Update a server's connection status
 * @param {string} serverId - Server ID
 * @param {boolean} connected - New connection status
 * @returns {Promise<void>}
 */
export async function updateServerStatus(serverId, connected) {
  try {
    const servers = await loadServers();

    if (!servers[serverId]) {
      console.warn(`Server ${serverId} not found in storage`);
      return;
    }

    // Update connection status
    servers[serverId].connected = connected;

    // Update lastConnected timestamp if connected
    if (connected) {
      servers[serverId].lastConnected = Date.now();
      servers[serverId].retryCount = 0; // Reset retry count on successful connection
    }

    // Save updated servers
    await chrome.storage.sync.set({ [STORAGE_KEY]: servers });

    console.log(
      `Server status updated: ${serverId} - ${
        connected ? "connected" : "disconnected"
      }`
    );
  } catch (error) {
    console.error("Error updating server status:", error);
    throw error;
  }
}

/**
 * Update a server's retry count
 * @param {string} serverId - Server ID
 * @param {number} retryCount - New retry count
 * @returns {Promise<void>}
 */
export async function updateRetryCount(serverId, retryCount) {
  try {
    const servers = await loadServers();

    if (!servers[serverId]) {
      console.warn(`Server ${serverId} not found in storage`);
      return;
    }

    servers[serverId].retryCount = retryCount;

    await chrome.storage.sync.set({ [STORAGE_KEY]: servers });
  } catch (error) {
    console.error("Error updating retry count:", error);
    throw error;
  }
}

/**
 * Get a single server configuration
 * @param {string} serverId - Server ID
 * @returns {Promise<Object|null>} Server config or null if not found
 */
export async function getServer(serverId) {
  try {
    const servers = await loadServers();
    return servers[serverId] || null;
  } catch (error) {
    console.error("Error getting server:", error);
    return null;
  }
}

/**
 * Check if a server with the given name or URL already exists
 * @param {string} name - Server name
 * @param {string} url - Server URL
 * @param {string} [excludeId] - Server ID to exclude from check (for updates)
 * @returns {Promise<boolean>} True if duplicate exists
 */
export async function isDuplicate(name, url, excludeId = null) {
  try {
    const servers = await loadServers();

    for (const [id, server] of Object.entries(servers)) {
      // Skip the server being updated
      if (excludeId && id === excludeId) {
        continue;
      }

      // Check for duplicate name or URL
      if (server.name === name || server.url === url) {
        return true;
      }
    }

    return false;
  } catch (error) {
    console.error("Error checking for duplicates:", error);
    return false;
  }
}
