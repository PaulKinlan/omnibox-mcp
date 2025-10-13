/**
 * Skybridge Initialization Script
 * This script is injected into Skybridge iframes to set initial data
 */

// Function will be called by parent with data
window.initializeSkybridgeData = function (
  toolInput,
  toolOutput,
  toolResponseMetadata
) {
  if (window.openai) {
    const changedGlobals = {};

    // Tool input parameters
    if (toolInput) {
      window.openai.toolInput = toolInput;
      changedGlobals.toolInput = window.openai.toolInput;
    }

    // Tool output (the result data)
    if (toolOutput) {
      window.openai.toolOutput = toolOutput;
      changedGlobals.toolOutput = window.openai.toolOutput;
    }

    // Tool response metadata
    if (toolResponseMetadata) {
      window.openai.toolResponseMetadata = toolResponseMetadata;
      changedGlobals.toolResponseMetadata = window.openai.toolResponseMetadata;
    }

    // Dispatch set_globals event to notify the template
    if (Object.keys(changedGlobals).length > 0) {
      window.dispatchEvent(
        new CustomEvent("openai:set_globals", {
          detail: { globals: changedGlobals },
        })
      );
      console.log("Dispatched openai:set_globals event with:", changedGlobals);
    }
  }
};

// Listen for globals changes
window.addEventListener("openai:set_globals", (event) => {
  console.log("Globals changed:", event.detail.globals);
});

// Notify parent that we're ready
window.parent.postMessage({ type: "skybridge_iframe_ready" }, "*");
