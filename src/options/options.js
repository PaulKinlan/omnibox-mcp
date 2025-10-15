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

// Track current editing state
let currentEditingServerId = null;

// Initialize page
document.addEventListener("DOMContentLoaded", async () => {
  console.log("Options page loaded");

  // Load and display servers
  await loadServerList();

  // Setup form submission
  const form = document.getElementById("add-server-form");
  form.addEventListener("submit", handleServerFormSubmit);

  // Setup header management
  const addHeaderBtn = document.querySelector(".btn-add-header");
  addHeaderBtn.addEventListener("click", () => addHeaderRow());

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

  // Get header count text
  const headerCountText = getHeaderCountText(server.headers);

  card.innerHTML = `
    <div class="server-header">
      <div class="server-info">
        <h3>${escapeHtml(server.name)}</h3>
        <p class="server-url">${escapeHtml(server.url)}</p>
        ${server.description ? `<p>${escapeHtml(server.description)}</p>` : ""}
        ${
          headerCountText
            ? `<p style="font-size: 12px; color: #666;">${headerCountText}</p>`
            : ""
        }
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
    <div class="capabilities-section" data-server-id="${server.id}">
      <div class="capabilities-summary">
        <span class="loading-text">Loading capabilities...</span>
      </div>
    </div>
    <div class="server-actions">
      <button class="btn btn-secondary btn-edit" data-server-id="${server.id}">
        Edit
      </button>
      <button class="btn btn-secondary btn-test" data-server-id="${server.id}">
        Test Connection
      </button>
      <button class="btn btn-danger btn-delete" data-server-id="${server.id}">
        Delete
      </button>
    </div>
  `;

  // Add event listeners
  const editBtn = card.querySelector(".btn-edit");
  editBtn.addEventListener("click", () => editServer(server.id));

  const testBtn = card.querySelector(".btn-test");
  testBtn.addEventListener("click", () => testConnection(server.id));

  const deleteBtn = card.querySelector(".btn-delete");
  deleteBtn.addEventListener("click", () =>
    removeServer(server.id, server.name)
  );

  // Load capabilities if server is connected
  if (server.connected) {
    loadServerCapabilities(server.id);
  }

  return card;
}

/**
 * Edit an existing server
 */
async function editServer(serverId) {
  try {
    const servers = await loadServers();
    const server = servers[serverId];

    if (!server) {
      showError("Server not found");
      return;
    }

    // Store the editing server ID
    currentEditingServerId = serverId;

    // Populate form fields
    const form = document.getElementById("add-server-form");
    form.elements["name"].value = server.name;
    form.elements["url"].value = server.url;
    form.elements["description"].value = server.description || "";

    // Populate headers
    populateHeaders(server.headers || {});

    // Update form UI for editing mode
    const formTitle = document.querySelector(".add-server h2");
    formTitle.textContent = `Edit Server: ${server.name}`;

    const submitBtn = form.querySelector(".btn-primary");
    submitBtn.textContent = "Update Server";

    // Add cancel button if not already present
    let cancelBtn = form.querySelector(".btn-cancel");
    if (!cancelBtn) {
      cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-secondary btn-cancel";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", cancelEdit);
      submitBtn.parentNode.insertBefore(cancelBtn, submitBtn.nextSibling);
    }

    // Scroll to form
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    console.error("Error loading server for edit:", error);
    showError(`Failed to load server: ${error.message}`);
  }
}

/**
 * Cancel editing mode
 */
function cancelEdit() {
  currentEditingServerId = null;

  // Reset form
  const form = document.getElementById("add-server-form");
  form.reset();

  // Clear headers
  const headerContainer = document.getElementById("headers-container");
  headerContainer.innerHTML = "";

  // Reset form UI
  const formTitle = document.querySelector(".add-server h2");
  formTitle.textContent = "Add New Server";

  const submitBtn = form.querySelector(".btn-primary");
  submitBtn.textContent = "Add Server";

  // Remove cancel button
  const cancelBtn = form.querySelector(".btn-cancel");
  if (cancelBtn) {
    cancelBtn.remove();
  }
}

/**
 * Handle form submission to add or update a server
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
    const isEditing = currentEditingServerId !== null;
    let serverId;
    let wasConnected = false;

    if (isEditing) {
      // Update existing server
      serverId = currentEditingServerId;

      // Get existing server to preserve connection state
      const servers = await loadServers();
      const existingServer = servers[serverId];
      wasConnected = existingServer?.connected || false;

      // Check for duplicates (excluding current server)
      if (await isDuplicate(name, url, serverId)) {
        showError(`Server with name "${name}" or URL "${url}" already exists`);
        return;
      }
    } else {
      // Check for duplicates
      if (await isDuplicate(name, url)) {
        showError(`Server with name "${name}" or URL "${url}" already exists`);
        return;
      }

      // Generate new server ID
      serverId = generateServerId();
    }

    // Collect headers from the form
    const headers = collectHeaders();

    // Create server config
    const config = {
      id: serverId,
      name,
      url,
      description,
      headers,
      connected: false,
      lastConnected: null,
      autoReconnect: true,
      retryCount: 0,
      maxRetries: 3,
    };

    // Save to storage
    await saveServer(config);

    // Show success message
    if (isEditing) {
      showSuccess(`Server "${name}" updated successfully!`);

      // If server was connected, reconnect with new settings
      if (wasConnected) {
        chrome.runtime.sendMessage({
          type: "disconnectServer",
          serverId,
        });
        setTimeout(() => {
          chrome.runtime.sendMessage({
            type: "connectServer",
            serverId,
          });
        }, 500);
      }

      // Exit edit mode
      cancelEdit();
    } else {
      showSuccess(`Server "${name}" added successfully!`);

      // Notify background script to connect
      chrome.runtime.sendMessage({
        type: "connectServer",
        serverId,
      });
    }

    // Reset form
    form.reset();

    // Clear header rows
    const headerContainer = document.getElementById("headers-container");
    headerContainer.innerHTML = "";

    // Reload server list
    await loadServerList();
  } catch (error) {
    console.error("Error saving server:", error);
    showError(`Failed to save server: ${error.message}`);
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

/**
 * Add a new header input row
 */
function addHeaderRow(key = "", value = "") {
  const container = document.getElementById("headers-container");
  const row = document.createElement("div");
  row.className = "header-row";

  const keyInput = document.createElement("input");
  keyInput.type = "text";
  keyInput.className = "header-key";
  keyInput.placeholder = "Header name (e.g., Authorization)";
  keyInput.value = key;

  const valueInput = document.createElement("input");
  valueInput.type = "text";
  valueInput.className = "header-value";
  valueInput.placeholder = "Header value (e.g., Bearer token123)";
  valueInput.value = value;

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn btn-danger btn-small";
  deleteBtn.textContent = "×";
  deleteBtn.addEventListener("click", () => row.remove());

  // Add smart paste detection to both inputs
  keyInput.addEventListener("paste", (e) =>
    handleHeaderPaste(e, keyInput, valueInput)
  );
  valueInput.addEventListener("paste", (e) =>
    handleHeaderPaste(e, keyInput, valueInput)
  );

  row.appendChild(keyInput);
  row.appendChild(valueInput);
  row.appendChild(deleteBtn);
  container.appendChild(row);
}

/**
 * Handle paste events for smart header detection
 */
function handleHeaderPaste(event, keyInput, valueInput) {
  const pastedText = event.clipboardData.getData("text");

  // Try to match various header formats:
  // "Authorization": "Bearer token"
  // 'Authorization': 'Bearer token'
  // Authorization: Bearer token
  const patterns = [
    /"([^"]+)"\s*:\s*"([^"]*)"/, // "key": "value"
    /'([^']+)'\s*:\s*'([^']*)'/, // 'key': 'value'
    /([^:]+):\s*(.+)/, // key: value
  ];

  for (const pattern of patterns) {
    const match = pastedText.match(pattern);
    if (match) {
      event.preventDefault();
      keyInput.value = match[1].trim();
      valueInput.value = match[2].trim();
      return;
    }
  }
}

/**
 * Collect all headers from the form
 */
function collectHeaders() {
  const headers = {};
  const headerRows = document.querySelectorAll(".header-row");

  headerRows.forEach((row) => {
    const keyInput = row.querySelector(".header-key");
    const valueInput = row.querySelector(".header-value");
    const key = keyInput.value.trim();
    const value = valueInput.value.trim();

    if (key && value) {
      headers[key] = value;
    }
  });

  return headers;
}

/**
 * Populate header rows from a headers object
 */
function populateHeaders(headers) {
  // Clear existing headers
  const container = document.getElementById("headers-container");
  container.innerHTML = "";

  // Add rows for each header
  if (headers && typeof headers === "object") {
    Object.entries(headers).forEach(([key, value]) => {
      addHeaderRow(key, value);
    });
  }
}

/**
 * Get header count display text
 */
function getHeaderCountText(headers) {
  if (!headers || typeof headers !== "object") {
    return "";
  }

  const count = Object.keys(headers).length;
  if (count === 0) {
    return "";
  }

  return `${count} custom header${count === 1 ? "" : "s"} configured`;
}

/**
 * Load and display capabilities for a server
 */
async function loadServerCapabilities(serverId) {
  try {
    const response = await chrome.runtime.sendMessage({
      type: "getServerCapabilities",
      serverId,
    });

    if (response && response.success) {
      displayServerCapabilities(serverId, response.capabilities);
    } else {
      displayCapabilitiesError(
        serverId,
        response?.error || "Failed to load capabilities"
      );
    }
  } catch (error) {
    console.error("Error loading capabilities:", error);
    displayCapabilitiesError(serverId, error.message);
  }
}

/**
 * Display capabilities for a server
 */
function displayServerCapabilities(serverId, capabilities) {
  const section = document.querySelector(
    `.capabilities-section[data-server-id="${serverId}"]`
  );
  if (!section) return;

  const { tools = [], resources = [], prompts = [] } = capabilities;
  const totalCount = tools.length + resources.length + prompts.length;

  if (totalCount === 0) {
    section.innerHTML =
      '<div class="capabilities-summary"><span style="color: #999; font-size: 12px;">No capabilities discovered</span></div>';
    return;
  }

  // Build summary text
  const parts = [];
  if (tools.length > 0)
    parts.push(`${tools.length} tool${tools.length === 1 ? "" : "s"}`);
  if (resources.length > 0)
    parts.push(
      `${resources.length} resource${resources.length === 1 ? "" : "s"}`
    );
  if (prompts.length > 0)
    parts.push(`${prompts.length} prompt${prompts.length === 1 ? "" : "s"}`);
  const summaryText = parts.join(" | ");

  section.innerHTML = `
    <div class="capabilities-summary" data-expanded="false">
      <button class="btn-expand" aria-label="Expand capabilities">
        <span class="expand-icon">▶</span>
        <span class="capabilities-count">${summaryText}</span>
      </button>
    </div>
    <div class="capabilities-details" style="display: none;">
      ${tools.length > 0 ? renderTools(tools) : ""}
      ${resources.length > 0 ? renderResources(resources) : ""}
      ${prompts.length > 0 ? renderPrompts(prompts) : ""}
    </div>
  `;

  // Add toggle event listener
  const summaryBtn = section.querySelector(".btn-expand");
  const detailsDiv = section.querySelector(".capabilities-details");
  summaryBtn.addEventListener("click", () => {
    const isExpanded =
      section.querySelector(".capabilities-summary").dataset.expanded ===
      "true";
    section.querySelector(".capabilities-summary").dataset.expanded =
      (!isExpanded).toString();
    detailsDiv.style.display = isExpanded ? "none" : "block";
    section.querySelector(".expand-icon").textContent = isExpanded ? "▶" : "▼";
  });
}

/**
 * Display error loading capabilities
 */
function displayCapabilitiesError(serverId, errorMessage) {
  const section = document.querySelector(
    `.capabilities-section[data-server-id="${serverId}"]`
  );
  if (!section) return;

  section.innerHTML = `<div class="capabilities-summary"><span style="color: #999; font-size: 12px;">Error: ${escapeHtml(
    errorMessage
  )}</span></div>`;
}

/**
 * Render tools section
 */
function renderTools(tools) {
  let html = '<div class="capability-group"><h4>Tools</h4>';

  tools.forEach((tool) => {
    const schemaJson = JSON.stringify(tool.inputSchema, null, 2);
    html += `
      <div class="capability-item">
        <div class="capability-header">
          <strong>${escapeHtml(tool.name)}</strong>
        </div>
        ${
          tool.description
            ? `<p class="capability-description">${escapeHtml(
                tool.description
              )}</p>`
            : ""
        }
        <details class="capability-schema">
          <summary>Input Schema</summary>
          <pre>${escapeHtml(schemaJson)}</pre>
        </details>
      </div>
    `;
  });

  html += "</div>";
  return html;
}

/**
 * Render resources section
 */
function renderResources(resources) {
  let html = '<div class="capability-group"><h4>Resources</h4>';

  resources.forEach((resource) => {
    const isTemplate = resource.isTemplate;
    const identifier = isTemplate ? resource.uriTemplate : resource.uri;

    html += `
      <div class="capability-item">
        <div class="capability-header">
          <strong>${escapeHtml(resource.name || identifier)}</strong>
          ${isTemplate ? '<span class="badge">Template</span>' : ""}
        </div>
        <p class="capability-uri">${escapeHtml(identifier)}</p>
        ${
          resource.mimeType
            ? `<p class="capability-meta">Type: ${escapeHtml(
                resource.mimeType
              )}</p>`
            : ""
        }
        ${
          resource.description
            ? `<p class="capability-description">${escapeHtml(
                resource.description
              )}</p>`
            : ""
        }
      </div>
    `;
  });

  html += "</div>";
  return html;
}

/**
 * Render prompts section
 */
function renderPrompts(prompts) {
  let html = '<div class="capability-group"><h4>Prompts</h4>';

  prompts.forEach((prompt) => {
    html += `
      <div class="capability-item">
        <div class="capability-header">
          <strong>${escapeHtml(prompt.name)}</strong>
        </div>
        ${
          prompt.description
            ? `<p class="capability-description">${escapeHtml(
                prompt.description
              )}</p>`
            : ""
        }
        ${
          prompt.arguments && prompt.arguments.length > 0
            ? renderPromptArguments(prompt.arguments)
            : ""
        }
      </div>
    `;
  });

  html += "</div>";
  return html;
}

/**
 * Render prompt arguments
 */
function renderPromptArguments(args) {
  let html = '<div class="prompt-arguments"><strong>Arguments:</strong><ul>';

  args.forEach((arg) => {
    const required = arg.required
      ? ' <span class="required-badge">required</span>'
      : "";
    html += `<li><code>${escapeHtml(arg.name)}</code>${required}`;
    if (arg.description) {
      html += `: ${escapeHtml(arg.description)}`;
    }
    html += "</li>";
  });

  html += "</ul></div>";
  return html;
}
