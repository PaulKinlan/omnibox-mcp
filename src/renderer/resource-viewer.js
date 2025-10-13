/**
 * Resource Viewer
 * Client-side script for displaying MCP resources
 */

console.log("Resource viewer loaded");

// Listen for messages from the background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "renderResource") {
    renderResource(message.uri, message.mimeType, message.html);
    sendResponse({ success: true });
  } else if (message.type === "renderError") {
    showError(message.error);
    sendResponse({ success: true });
  }
  return true;
});

/**
 * Render the resource content
 */
function renderResource(uri, mimeType, html) {
  // Update URI display
  const uriElement = document.getElementById("resource-uri");
  if (uriElement) {
    uriElement.textContent = uri;
  }

  // Update page title
  document.title = `Resource: ${uri}`;

  // Get container
  const container = document.getElementById("resource-container");

  // Clear loading message
  container.innerHTML = "";

  // Insert the rendered HTML
  container.innerHTML = html;

  console.log("Resource rendered successfully");
}

/**
 * Show error message
 */
function showError(errorMessage) {
  const container = document.getElementById("resource-container");
  container.innerHTML = `
    <div class="error">
      <h2>Error Loading Resource</h2>
      <p>${escapeHtml(errorMessage)}</p>
    </div>
  `;
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
