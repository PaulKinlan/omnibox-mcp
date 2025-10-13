/**
 * Skybridge API
 * Clean room implementation of window.openai namespace
 * Based on OpenAI Apps SDK specification
 */

// Event type constant
const SET_GLOBALS_EVENT_TYPE = "openai:set_globals";

/**
 * Custom event class for globals changes
 */
class SetGlobalsEvent extends CustomEvent {
  constructor(globals) {
    super(SET_GLOBALS_EVENT_TYPE, {
      detail: { globals },
    });
  }

  get type() {
    return SET_GLOBALS_EVENT_TYPE;
  }
}

/**
 * Detect device type based on screen width
 */
function detectDeviceType() {
  const width = window.innerWidth;
  if (width < 768) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

/**
 * Initialize OpenAI globals with default values
 */
const openaiGlobals = {
  // Theme detection from system
  theme: window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light",

  // User agent detection
  userAgent: {
    device: {
      type: detectDeviceType(),
    },
    capabilities: {
      hover: window.matchMedia("(hover: hover)").matches,
      touch: "ontouchstart" in window,
    },
  },

  // Locale from browser
  locale: navigator.language || "en-US",

  // Layout defaults
  maxHeight: window.innerHeight,
  displayMode: "inline",
  safeArea: {
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  },

  // State (initially null/empty)
  toolInput: {},
  toolOutput: null,
  toolResponseMetadata: null,
  widgetState: null,
};

/**
 * Helper to dispatch globals change events
 */
function dispatchGlobalsChange(changedGlobals) {
  // Update internal globals
  Object.assign(openaiGlobals, changedGlobals);

  // Dispatch event
  const event = new SetGlobalsEvent(changedGlobals);
  window.dispatchEvent(event);
}

// Check if we're in an iframe
const isInIframe = window.self !== window.top;

/**
 * Helper to send message (handles iframe vs top-level context)
 */
async function sendMessageToBackground(message) {
  if (isInIframe) {
    // In iframe - post message to parent, which will relay to background
    return new Promise((resolve, reject) => {
      const messageId = Date.now() + Math.random();
      const handler = (event) => {
        if (
          event.data.type === "skybridge_response" &&
          event.data.messageId === messageId
        ) {
          window.removeEventListener("message", handler);
          if (event.data.success) {
            resolve(event.data);
          } else {
            reject(new Error(event.data.error || "Operation failed"));
          }
        }
      };
      window.addEventListener("message", handler);
      window.parent.postMessage(
        { ...message, messageId, source: "skybridge" },
        "*"
      );

      // Timeout after 10 seconds
      setTimeout(() => {
        window.removeEventListener("message", handler);
        reject(new Error("Message timeout"));
      }, 10000);
    });
  } else {
    // Top-level context - use chrome.runtime directly
    return await chrome.runtime.sendMessage(message);
  }
}

/**
 * OpenAI API implementation
 */
const openaiAPI = {
  /**
   * Call a tool on the MCP server
   */
  callTool: async (name, args) => {
    try {
      const response = await sendMessageToBackground({
        type: "skybridge_call_tool",
        name: name,
        args: args,
      });

      if (!response.success) {
        throw new Error(response.error || "Tool call failed");
      }

      return response.result;
    } catch (error) {
      console.error("Error calling tool:", error);
      throw error;
    }
  },

  /**
   * Send a follow-up message to trigger ChatGPT conversation
   */
  sendFollowUpMessage: async ({ prompt }) => {
    try {
      await sendMessageToBackground({
        type: "skybridge_follow_up",
        prompt: prompt,
      });
    } catch (error) {
      console.error("Error sending follow-up:", error);
      throw error;
    }
  },

  /**
   * Open an external link
   */
  openExternal: ({ href }) => {
    try {
      sendMessageToBackground({
        type: "skybridge_open_external",
        href: href,
      });
    } catch (error) {
      console.error("Error opening external link:", error);
    }
  },

  /**
   * Request a display mode change (inline, fullscreen, pip)
   */
  requestDisplayMode: async ({ mode }) => {
    try {
      const response = await sendMessageToBackground({
        type: "skybridge_request_display_mode",
        mode: mode,
      });

      return {
        mode: response.grantedMode || mode,
      };
    } catch (error) {
      console.error("Error requesting display mode:", error);
      // Return current mode on error
      return { mode: openaiGlobals.displayMode };
    }
  },

  /**
   * Set widget state (persisted across sessions)
   */
  setWidgetState: async (state) => {
    try {
      // Update local state
      openaiGlobals.widgetState = state;

      // Persist to storage
      await sendMessageToBackground({
        type: "skybridge_set_widget_state",
        state: state,
      });

      // Dispatch globals change event
      dispatchGlobalsChange({ widgetState: state });
    } catch (error) {
      console.error("Error setting widget state:", error);
      throw error;
    }
  },
};

// Create the full window.openai object
window.openai = {
  ...openaiAPI,
  ...openaiGlobals,
  SET_GLOBALS_EVENT_TYPE: SET_GLOBALS_EVENT_TYPE,
};

// Listen for theme changes
window
  .matchMedia("(prefers-color-scheme: dark)")
  .addEventListener("change", (e) => {
    dispatchGlobalsChange({
      theme: e.matches ? "dark" : "light",
    });
  });

// Listen for window resize
window.addEventListener("resize", () => {
  dispatchGlobalsChange({
    maxHeight: window.innerHeight,
    userAgent: {
      ...openaiGlobals.userAgent,
      device: { type: detectDeviceType() },
    },
  });
});

console.log("OpenAI Skybridge API initialized");
