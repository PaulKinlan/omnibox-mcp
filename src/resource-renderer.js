/**
 * Resource Renderer Module
 * Handles rendering of MCP resources with proper sandboxing and CSP enforcement
 */

/**
 * Create a new tab for displaying a resource
 * @param {string} uri - Resource URI
 * @returns {Promise<number>} Tab ID
 */
export async function createResourceTab(uri) {
  const tab = await chrome.tabs.create({
    url: chrome.runtime.getURL("renderer/resource-viewer.html"),
  });

  return tab.id;
}

/**
 * Render resource content into an HTML string based on its MIME type
 * @param {Object} content - Resource content from MCP server
 * @returns {string} Rendered HTML string
 */
export function renderResourceHtml(content) {
  const mimeType = content.mimeType || "text/plain";

  if (mimeType.includes("html")) {
    return handleHTMLResource(content);
  } else if (mimeType.includes("json")) {
    return handleJSONResource(content);
  } else if (mimeType.includes("markdown")) {
    return handleMarkdownResource(content.text || content.blob || "");
  } else {
    return handleTextResource(content.text || content.blob || "", mimeType);
  }
}

/**
 * Render a resource in a tab
 * @param {Object} content - Resource content from MCP server
 * @param {number} tabId - Tab ID to render in
 * @returns {Promise<void>}
 */
export async function renderResource(content, tabId) {
  try {
    // Determine MIME type
    const mimeType = content.mimeType || "text/plain";
    const renderedHtml = renderResourceHtml(content);

    // Send the rendered content to the tab
    await chrome.tabs.sendMessage(tabId, {
      type: "renderResource",
      uri: content.uri,
      mimeType,
      html: renderedHtml,
    });
  } catch (error) {
    console.error("Error rendering resource:", error);
    // Send error to tab
    await chrome.tabs.sendMessage(tabId, {
      type: "renderError",
      error: error.message,
    });
  }
}

/**
 * Handle HTML resources with sandboxing and CSP
 * @param {Object} content - Resource content
 * @returns {string} Sandboxed HTML
 */
function handleHTMLResource(content) {
  const htmlContent = content.text || content.blob || "";

  // Extract CSP from metadata if available
  const csp = content._meta?.["openai/widgetCSP"];

  // Create sandboxed iframe
  return createSandboxedHTML(htmlContent, csp);
}

/**
 * Handle JSON resources with pretty-printing
 * @param {Object} content - Resource content
 * @returns {string} Formatted JSON HTML
 */
function handleJSONResource(content) {
  let jsonData;

  // Parse JSON if it's a string
  if (typeof content.text === "string") {
    try {
      jsonData = JSON.parse(content.text);
    } catch (error) {
      jsonData = content.text;
    }
  } else {
    jsonData = content;
  }

  // Format with syntax highlighting
  const formatted = JSON.stringify(jsonData, null, 2);

  return `
    <div style="padding: 20px;">
      <pre style="background: #f5f5f5; padding: 15px; border-radius: 4px; overflow-x: auto; font-family: 'Courier New', monospace; font-size: 14px; line-height: 1.5;">
<code>${escapeHtml(formatted)}</code>
      </pre>
    </div>
  `;
}

/**
 * Handle plain text resources
 * @param {string} text - Text content
 * @param {string} mimeType - MIME type
 * @returns {string} Formatted text HTML
 */
function handleTextResource(text, mimeType) {
  return `
    <div style="padding: 20px;">
      <p style="color: #666; margin-bottom: 10px; font-size: 12px;">MIME Type: ${escapeHtml(
        mimeType
      )}</p>
      <pre style="background: #f5f5f5; padding: 15px; border-radius: 4px; overflow-x: auto; white-space: pre-wrap; word-wrap: break-word; font-family: 'Courier New', monospace; font-size: 14px; line-height: 1.5;">
${escapeHtml(text)}
      </pre>
    </div>
  `;
}

/**
 * Handle markdown resources (basic conversion)
 * @param {string} markdown - Markdown content
 * @returns {string} HTML
 */
function handleMarkdownResource(markdown) {
  // Basic markdown to HTML conversion
  let html = escapeHtml(markdown);

  // Headers
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");

  // Bold and italic
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");

  // Links (only allow http/https URLs to prevent javascript: XSS)
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );

  // Code blocks
  html = html.replace(
    /```([^`]+)```/g,
    '<pre style="background: #f5f5f5; padding: 10px; border-radius: 4px; overflow-x: auto;"><code>$1</code></pre>'
  );

  // Inline code
  html = html.replace(
    /`([^`]+)`/g,
    '<code style="background: #f5f5f5; padding: 2px 6px; border-radius: 3px; font-family: monospace;">$1</code>'
  );

  // Line breaks
  html = html.replace(/\n/g, "<br>");

  return `
    <div style="padding: 20px; max-width: 800px; margin: 0 auto; line-height: 1.6;">
      ${html}
    </div>
  `;
}

/**
 * Create sandboxed HTML with CSP enforcement
 * @param {string} html - HTML content
 * @param {Object} csp - CSP configuration
 * @returns {string} Sandboxed HTML
 */
function createSandboxedHTML(html, csp) {
  // Generate CSP meta tag if CSP config is provided
  let cspMeta = "";
  if (csp) {
    const connectSrc = csp.connect_domains?.join(" ") || "'self'";
    const imgSrc = csp.resource_domains?.join(" ") || "'self'";

    cspMeta = `
      <meta http-equiv="Content-Security-Policy" content="
        default-src 'self';
        connect-src ${connectSrc};
        img-src ${imgSrc} data:;
        style-src 'self' 'unsafe-inline';
        script-src 'self' 'unsafe-inline';
      ">
    `;
  }

  // Wrap in iframe with sandbox attributes
  const sandboxedHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      ${cspMeta}
      <style>
        body {
          margin: 0;
          padding: 20px;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
        }
      </style>
    </head>
    <body>
      ${html}
    </body>
    </html>
  `;

  return `
    <iframe
      srcdoc="${escapeHtml(sandboxedHtml)}"
      sandbox="allow-same-origin allow-scripts"
      style="width: 100%; min-height: 600px; border: none;"
    ></iframe>
  `;
}

/**
 * Apply CSP policy to HTML
 * @param {string} html - HTML content
 * @param {Object} csp - CSP configuration
 * @returns {string} HTML with CSP meta tag
 */
export function applyCSPPolicy(html, csp) {
  if (!csp) return html;

  const connectSrc = csp.connect_domains?.join(" ") || "'self'";
  const imgSrc = csp.resource_domains?.join(" ") || "'self'";

  const cspMeta = `
    <meta http-equiv="Content-Security-Policy" content="
      default-src 'self';
      connect-src ${connectSrc};
      img-src ${imgSrc} data:;
      style-src 'self' 'unsafe-inline';
      script-src 'self' 'unsafe-inline';
    ">
  `;

  // Insert CSP meta tag after <head>
  return html.replace(/<head>/i, `<head>${cspMeta}`);
}

/**
 * Escape HTML special characters to prevent XSS and broken attribute quoting
 * Works in both DOM and Service Worker environments
 * @param {string} text - Text to escape
 * @returns {string} Escaped HTML
 */
export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
