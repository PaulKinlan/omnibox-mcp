/**
 * Options Page for MCP Server Management
 */

import {
  loadServers,
  saveServer,
  deleteServer,
  generateServerId,
  isDuplicate,
} from "../mcp-storage.js";

// Initialize page
document.addEventListener("DOMContentLoaded", async () => {
  console.log("Options page loaded");

  // Load and display servers
  await loadServerList();

  // Setup form submission
  const form = document.getElementById("add-server-form");
  form.addEventListener("submit", handleServerFormSubmit);

  // Listen for storage changes (from other tabs/background)
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "sync" && changes.mcpServers) {
      console.log("Servers updated, reloading list...");
      loadServerList();
    }
  });
});

/**
 * Load and display all servers
 */
async function loadServerList() {
  try {
    const servers = await loadServers();
    const serverList = Object.values(servers);
    const container = document.getElementById("servers-container");

    if (serverList.length === 0) {
      container.innerHTML =
        '<p class="empty-state">No servers configured yet. Add one above to get started.</p>';
      return;
    }

    // Clear container
    container.innerHTML = "";

    // Create card for each server
    serverList.forEach((server) => {
      const card = createServerCard(server);
      container.appendChild(card);
    });
  } catch (error) {
    console.error("Error loading servers:", error);
    const container = document.getElementById("servers-container");
    container.innerHTML = `<p class="error">Error loading servers: ${error.message}</p>`;
  }
}

/**
 * Create a server card element
 */
function createServerCard(server) {
  const card = document.createElement("div");
  card.className = "server-card";
  card.dataset.serverId = server.id;

  // Determine status
  const statusClass = server.connected
    ? "status-connected"
    : "status-disconnected";
  const statusText = server.connected ? "Connected" : "Disconnected";

  // Format last connected time
  let lastConnectedText = "";
  if (server.lastConnected) {
    const date = new Date(server.lastConnected);
    lastConnectedText = `Last connected: ${date.toLocaleString()}`;
  }

  card.innerHTML = `
    <div class="server-header">
      <div class="server-info">
        <h3>${escapeHtml(server.name)}</h3>
        <p class="server-url">${escapeHtml(server.url)}</p>
        ${server.description ? `<p>${escapeHtml(server.description)}</p>` : ""}
        ${
          lastConnectedText
            ? `<p style="font-size: 12px; color: #999;">${lastConnectedText}</p>`
            : ""
        }
      </div>
      <div>
        <span class="status-indicator ${statusClass}">${statusText}</span>
      </div>
    </div>
    <div class="server-actions">
      <button class="btn btn-secondary btn-test" data-server-id="${server.id}">
        Test Connection
      </button>
      <button class="btn btn-danger btn-delete" data-server-id="${server.id}">
        Delete
      </button>
    </div>
  `;

  // Add event listeners
  const testBtn = card.querySelector(".btn-test");
  testBtn.addEventListener("click", () => testConnection(server.id));

  const deleteBtn = card.querySelector(".btn-delete");
  deleteBtn.addEventListener("click", () =>
    removeServer(server.id, server.name)
  );

  return card;
}

/**
 * Handle form submission to add a new server
 */
async function handleServerFormSubmit(event) {
  event.preventDefault();

  const form = event.target;
  const name = form.elements["name"].value.trim();
  const url = form.elements["url"].value.trim();
  const description = form.elements["description"].value.trim();

  // Validate inputs
  if (!name || !url) {
    showError("Server name and URL are required");
    return;
  }

  // Validate URL format
  try {
    new URL(url);
  } catch (error) {
    showError("Invalid URL format");
    return;
  }

  try {
    // Check for duplicates
    if (await isDuplicate(name, url)) {
      showError(`Server with name "${name}" or URL "${url}" already exists`);
      return;
    }

    // Generate server ID
    const serverId = generateServerId();

    // Create server config
    const config = {
      id: serverId,
      name,
      url,
      description,
      connected: false,
      lastConnected: null,
      autoReconnect: true,
      retryCount: 0,
      maxRetries: 3,
    };

    // Save to storage
    await saveServer(config);

    // Show success message
    showSuccess(`Server "${name}" added successfully!`);

    // Reset form
    form.reset();

    // Reload server list
    await loadServerList();

    // Notify background script to connect
    chrome.runtime.sendMessage({
      type: "connectServer",
      serverId,
    });
  } catch (error) {
    console.error("Error adding server:", error);
    showError(`Failed to add server: ${error.message}`);
  }
}

/**
 * Test connection to a server
 */
async function testConnection(serverId) {
  try {
    const btn = document.querySelector(
      `.btn-test[data-server-id="${serverId}"]`
    );
    btn.disabled = true;
    btn.textContent = "Testing...";

    // Send message to background to test connection
    const response = await chrome.runtime.sendMessage({
      type: "testConnection",
      serverId,
    });

    if (response && response.success) {
      showSuccess("Connection successful!");
      await loadServerList(); // Reload to show updated status
    } else {
      showError(response?.error || "Connection failed");
    }
  } catch (error) {
    console.error("Error testing connection:", error);
    showError(`Connection test failed: ${error.message}`);
  } finally {
    const btn = document.querySelector(
      `.btn-test[data-server-id="${serverId}"]`
    );
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Test Connection";
    }
  }
}

/**
 * Remove a server
 */
async function removeServer(serverId, serverName) {
  if (!confirm(`Are you sure you want to remove server "${serverName}"?`)) {
    return;
  }

  try {
    // Notify background to disconnect
    chrome.runtime.sendMessage({
      type: "disconnectServer",
      serverId,
    });

    // Delete from storage
    await deleteServer(serverId);

    // Show success message
    showSuccess(`Server "${serverName}" removed successfully`);

    // Reload server list
    await loadServerList();
  } catch (error) {
    console.error("Error removing server:", error);
    showError(`Failed to remove server: ${error.message}`);
  }
}

/**
 * Show error message
 */
function showError(message) {
  // Create a temporary notification
  const notification = document.createElement("div");
  notification.className = "error";
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 15px 20px;
    background: #ffebee;
    color: #c62828;
    border-radius: 4px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    z-index: 1000;
    max-width: 400px;
  `;
  notification.textContent = message;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.remove();
  }, 5000);
}

/**
 * Show success message
 */
function showSuccess(message) {
  // Create a temporary notification
  const notification = document.createElement("div");
  notification.className = "success";
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 15px 20px;
    background: #e8f5e9;
    color: #2e7d32;
    border-radius: 4px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    z-index: 1000;
    max-width: 400px;
  `;
  notification.textContent = message;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.remove();
  }, 3000);
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
