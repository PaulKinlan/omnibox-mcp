/**
 * Sandbox Controller
 * Handles rendering content in a sandboxed iframe with permissive CSP
 * Skybridge scripts are pre-loaded in sandbox.html
 */

// Listen for messages from parent (playground.js)
window.addEventListener("message", async (event) => {
  // Verify message is from our extension
  if (!event.data || !event.data.type) {
    return;
  }

  const { type, content, contentType, skybridgeData } = event.data;

  if (type === "render") {
    try {
      await renderContent(content, contentType, skybridgeData);

      // Send success response
      window.parent.postMessage(
        {
          type: "sandbox_ready",
          success: true,
        },
        "*"
      );
    } catch (error) {
      console.error("Error rendering content:", error);

      // Send error response
      window.parent.postMessage(
        {
          type: "sandbox_error",
          error: error.message,
        },
        "*"
      );
    }
  }
});

/**
 * Execute scripts by reparenting them
 * innerHTML doesn't execute <script> tags, so we need to create new ones
 */
function executeScripts(container) {
  const scripts = container.querySelectorAll("script");

  scripts.forEach((oldScript) => {
    const newScript = document.createElement("script");

    // Copy all attributes from the old script to the new one
    Array.from(oldScript.attributes).forEach((attr) => {
      newScript.setAttribute(attr.name, attr.value);
    });

    // Copy the script's content
    newScript.textContent = oldScript.textContent;

    // Replace the old, non-executable script tag with the new, executable one
    oldScript.parentNode.replaceChild(newScript, oldScript);
  });
}

/**
 * Render content based on type
 */
async function renderContent(content, contentType, skybridgeData) {
  const container = document.getElementById("content-container");

  // Inject the HTML content
  container.innerHTML = content;

  // Execute any scripts in the content
  executeScripts(container);

  // For Skybridge content, initialize the data
  if (
    contentType === "skybridge" &&
    window.initializeSkybridgeData &&
    skybridgeData
  ) {
    const { toolInput, toolOutput, toolResponseMetadata } = skybridgeData;
    window.initializeSkybridgeData(toolInput, toolOutput, toolResponseMetadata);
  }
}

// Notify parent that sandbox is ready to receive messages
window.parent.postMessage({ type: "sandbox_initialized" }, "*");

console.log("Sandbox initialized");
