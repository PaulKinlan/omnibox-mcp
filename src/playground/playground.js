/**
 * MCP Command Playground
 * Client-side logic for displaying and managing command results
 */

import {
  loadResults,
  saveResults,
  clearAllResults,
} from "../playground-storage.js";
import { JSONUIGenerator } from "../json-ui-generator.js";

// State
let allResults = [];
let filteredResults = [];
let currentFilter = "all";
let currentSearch = "";

// Initialize
document.addEventListener("DOMContentLoaded", async () => {
  console.log("Playground initialized");

  // Load results from storage
  await loadStoredResults();

  // Set up event listeners
  setupEventListeners();

  // Render initial view
  renderResults();
});

/**
 * Load results from chrome.storage.sync
 */
async function loadStoredResults() {
  try {
    allResults = await loadResults();
    console.log(`Loaded ${allResults.length} results from storage`);
    applyFilters();
  } catch (error) {
    console.error("Error loading results:", error);
  }
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  // Clear all button
  document
    .getElementById("clear-all-btn")
    .addEventListener("click", handleClearAll);

  // Filter dropdown
  document.getElementById("filter-type").addEventListener("change", (e) => {
    currentFilter = e.target.value;
    applyFilters();
    renderResults();
  });

  // Search input
  const searchInput = document.getElementById("search-input");
  searchInput.addEventListener("input", (e) => {
    currentSearch = e.target.value.toLowerCase();
    applyFilters();
    renderResults();
  });

  // Listen for new results from background script
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "addResult") {
      handleNewResult(message.result);
      sendResponse({ success: true });
    }
    return true;
  });
}

/**
 * Handle new result from background script
 */
async function handleNewResult(result) {
  console.log("New result received:", result);

  // Add to results array (prepend to show newest first)
  allResults.unshift(result);

  // Save to storage
  await saveResults(allResults);

  // Apply filters and render
  applyFilters();
  renderResults();

  // Auto-expand the new result
  setTimeout(() => {
    const firstCard = document.querySelector(".result-card");
    if (firstCard) {
      firstCard.classList.add("expanded");
    }
  }, 100);
}

/**
 * Apply current filters to results
 */
function applyFilters() {
  filteredResults = allResults.filter((result) => {
    // Apply type filter
    if (currentFilter !== "all" && result.type !== currentFilter) {
      return false;
    }

    // Apply search filter
    if (currentSearch) {
      const searchable = `${result.command} ${result.type}`.toLowerCase();
      if (!searchable.includes(currentSearch)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Render all results
 */
function renderResults() {
  const container = document.getElementById("results-container");
  const emptyState = document.getElementById("empty-state");

  // Update stats
  updateStats();

  // Show empty state if no results
  if (filteredResults.length === 0) {
    if (allResults.length === 0) {
      emptyState.style.display = "block";
    } else {
      // Has results but filtered out
      emptyState.style.display = "block";
      emptyState.querySelector("h2").textContent = "No Matching Results";
      emptyState.querySelector("p").textContent =
        "Try adjusting your filters or search terms.";
    }

    // Clear result cards
    const cards = container.querySelectorAll(".result-card");
    cards.forEach((card) => card.remove());
    return;
  }

  emptyState.style.display = "none";

  // Clear existing cards (we'll rebuild them)
  const existingCards = container.querySelectorAll(".result-card");
  existingCards.forEach((card) => card.remove());

  // Render each result
  filteredResults.forEach((result) => {
    const card = createResultCard(result);
    container.appendChild(card);
  });
}

/**
 * Create a result card element
 */
function createResultCard(result) {
  const card = document.createElement("div");
  card.className = "result-card";
  card.dataset.resultId = result.id;

  // Create header
  const header = document.createElement("div");
  header.className = "result-header";

  const info = document.createElement("div");
  info.className = "result-info";

  const typeSpan = document.createElement("span");
  typeSpan.className = `result-type ${result.type}`;
  typeSpan.textContent = result.type;

  const commandDiv = document.createElement("div");
  commandDiv.className = "result-command";
  commandDiv.textContent = result.command || "Unknown Command";

  const metaDiv = document.createElement("div");
  metaDiv.className = "result-meta";

  const timeSpan = document.createElement("span");
  timeSpan.textContent = `⏰ ${formatTimestamp(result.timestamp)}`;

  const mimeSpan = document.createElement("span");
  mimeSpan.textContent = `📄 ${result.mimeType || "unknown"}`;

  metaDiv.appendChild(timeSpan);
  metaDiv.appendChild(mimeSpan);

  info.appendChild(typeSpan);
  info.appendChild(commandDiv);
  info.appendChild(metaDiv);

  const actions = document.createElement("div");
  actions.className = "result-actions";

  const deleteBtn = document.createElement("button");
  deleteBtn.className = "result-action-btn";
  deleteBtn.innerHTML = "🗑️";
  deleteBtn.title = "Delete result";
  deleteBtn.onclick = (e) => {
    e.stopPropagation();
    handleDeleteResult(result.id);
  };

  const expandBtn = document.createElement("button");
  expandBtn.className = "result-action-btn expand-icon";
  expandBtn.innerHTML = "▼";
  expandBtn.title = "Expand/Collapse";

  actions.appendChild(deleteBtn);
  actions.appendChild(expandBtn);

  header.appendChild(info);
  header.appendChild(actions);

  // Toggle expand on header click
  header.onclick = () => {
    card.classList.toggle("expanded");
  };

  // Create content
  const content = document.createElement("div");
  content.className = "result-content";

  // Render content based on MIME type
  const contentDisplay = renderResultContent(result);
  content.appendChild(contentDisplay);

  card.appendChild(header);
  card.appendChild(content);

  return card;
}

/**
 * Render result content based on MIME type
 */
function renderResultContent(result) {
  const container = document.createElement("div");
  container.className = "content-display";

  const mimeType = result.mimeType || "text/plain";

  if (mimeType.includes("json")) {
    // JSON content - show toggle between raw and UI
    container.appendChild(createJSONViewer(result.content));
  } else if (mimeType === "text/html+skybridge") {
    // Skybridge content
    container.appendChild(
      createSkybridgeViewer(result.content, result.toolInput)
    );
  } else if (mimeType.includes("html")) {
    // Regular HTML content
    container.appendChild(createHTMLViewer(result.content));
  } else {
    // Plain text or other
    container.appendChild(createTextViewer(result.content, mimeType));
  }

  return container;
}

/**
 * Create JSON viewer with toggle
 */
function createJSONViewer(content) {
  const container = document.createElement("div");

  // Create toggle buttons
  const toggle = document.createElement("div");
  toggle.className = "viewer-toggle";

  const rawBtn = document.createElement("button");
  rawBtn.className = "toggle-btn active";
  rawBtn.textContent = "Raw JSON";

  const uiBtn = document.createElement("button");
  uiBtn.className = "toggle-btn";
  uiBtn.textContent = "Generated UI";

  toggle.appendChild(rawBtn);
  toggle.appendChild(uiBtn);

  // Create content containers
  const rawContainer = document.createElement("div");
  rawContainer.className = "json-raw";

  const pre = document.createElement("pre");
  const code = document.createElement("code");

  let jsonString;
  try {
    jsonString =
      typeof content === "string" ? content : JSON.stringify(content, null, 2);
  } catch (error) {
    jsonString = String(content);
  }

  code.textContent = jsonString;
  pre.appendChild(code);
  rawContainer.appendChild(pre);

  const uiContainer = document.createElement("div");
  uiContainer.className = "json-ui";
  uiContainer.style.display = "none";

  // Generate UI
  const generator = new JSONUIGenerator();
  let jsonData;
  try {
    jsonData = typeof content === "string" ? JSON.parse(content) : content;
    uiContainer.innerHTML = generator.generate(jsonData);
  } catch (error) {
    uiContainer.innerHTML = `<div class="error-display">
      <h3>Error generating UI</h3>
      <p>${escapeHtml(error.message)}</p>
    </div>`;
  }

  // Toggle functionality
  rawBtn.onclick = () => {
    rawBtn.classList.add("active");
    uiBtn.classList.remove("active");
    rawContainer.style.display = "block";
    uiContainer.style.display = "none";
  };

  uiBtn.onclick = () => {
    uiBtn.classList.add("active");
    rawBtn.classList.remove("active");
    rawContainer.style.display = "none";
    uiContainer.style.display = "block";
  };

  container.appendChild(toggle);
  container.appendChild(rawContainer);
  container.appendChild(uiContainer);

  return container;
}

/**
 * Create Skybridge viewer
 */
function createSkybridgeViewer(content, toolInput = {}) {
  const iframe = document.createElement("iframe");
  iframe.className = "content-iframe";
  iframe.sandbox = "allow-same-origin allow-scripts allow-forms";

  // Build HTML with skybridge API
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <script src="${chrome.runtime.getURL(
        "skybridge/skybridge-api.js"
      )}"></script>
      <style>
        body {
          margin: 0;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
      </style>
    </head>
    <body>
      ${content}
      
      <script>
        // Inject toolInput if available
        if (window.openai && ${JSON.stringify(toolInput)}) {
          window.openai.toolInput = ${JSON.stringify(toolInput)};
        }
        
        // Listen for globals changes
        window.addEventListener('openai:set_globals', (event) => {
          console.log('Globals changed:', event.detail.globals);
        });
      </script>
    </body>
    </html>
  `;

  iframe.srcdoc = html;
  return iframe;
}

/**
 * Create HTML viewer
 */
function createHTMLViewer(content) {
  const iframe = document.createElement("iframe");
  iframe.className = "content-iframe";
  iframe.sandbox = "allow-same-origin allow-scripts";

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        body {
          margin: 0;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
      </style>
    </head>
    <body>
      ${content}
    </body>
    </html>
  `;

  iframe.srcdoc = html;
  return iframe;
}

/**
 * Create text viewer
 */
function createTextViewer(content, mimeType) {
  const container = document.createElement("div");
  container.className = "json-raw";

  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.textContent = String(content);
  pre.appendChild(code);
  container.appendChild(pre);

  return container;
}

/**
 * Handle delete result
 */
async function handleDeleteResult(resultId) {
  if (!confirm("Delete this result?")) {
    return;
  }

  // Remove from array
  allResults = allResults.filter((r) => r.id !== resultId);

  // Save to storage
  await saveResults(allResults);

  // Re-apply filters and render
  applyFilters();
  renderResults();
}

/**
 * Handle clear all
 */
async function handleClearAll() {
  if (!confirm("Clear all results? This cannot be undone.")) {
    return;
  }

  // Clear storage
  await clearAllResults();

  // Clear local state
  allResults = [];
  filteredResults = [];

  // Render empty state
  renderResults();
}

/**
 * Update statistics
 */
function updateStats() {
  const stats = document.getElementById("stats");
  const badge = stats.querySelector(".stat-badge");

  if (filteredResults.length === allResults.length) {
    badge.textContent = `${allResults.length} result${
      allResults.length !== 1 ? "s" : ""
    }`;
  } else {
    badge.textContent = `${filteredResults.length} of ${allResults.length} results`;
  }
}

/**
 * Format timestamp
 */
function formatTimestamp(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } else {
    return date.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
}

/**
 * Escape HTML
 */
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
