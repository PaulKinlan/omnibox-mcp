/**
 * Playground Manager Module
 * Manages the playground tab and routes results to it
 */

import { generateResultId } from "./playground-storage.js";

/**
 * PlaygroundManager class
 * Handles opening, focusing, and communicating with the playground tab
 */
export class PlaygroundManager {
  constructor() {
    this.playgroundTabId = null;

    // Listen for tab closure to clean up state
    chrome.tabs.onRemoved.addListener((tabId) => {
      if (tabId === this.playgroundTabId) {
        console.log("Playground tab closed");
        this.playgroundTabId = null;
      }
    });
  }

  /**
   * Open or focus the playground tab
   * @returns {Promise<number>} Tab ID
   */
  async openOrFocusPlayground() {
    // Check if tab exists and is valid
    if (this.playgroundTabId) {
      try {
        const tab = await chrome.tabs.get(this.playgroundTabId);

        // Verify it's still the playground tab
        const playgroundUrl = chrome.runtime.getURL(
          "playground/playground.html"
        );
        if (tab.url === playgroundUrl) {
          // Focus the existing tab
          await chrome.tabs.update(this.playgroundTabId, { active: true });
          await chrome.windows.update(tab.windowId, { focused: true });
          console.log("Focused existing playground tab");
          return this.playgroundTabId;
        } else {
          // Tab exists but URL changed, clear the reference
          this.playgroundTabId = null;
        }
      } catch (error) {
        // Tab was closed or doesn't exist
        console.log("Playground tab no longer exists");
        this.playgroundTabId = null;
      }
    }

    // Create new playground tab
    const tab = await chrome.tabs.create({
      url: chrome.runtime.getURL("playground/playground.html"),
    });

    this.playgroundTabId = tab.id;
    console.log("Created new playground tab:", tab.id);

    return tab.id;
  }

  /**
   * Add a pending result to the playground (for immediate feedback)
   * @param {Object} pendingResult - Pending result object with command info
   * @returns {Promise<string>} Result ID
   */
  async addPendingResult(pendingResult) {
    try {
      // Ensure result has required fields
      if (!pendingResult.id) {
        pendingResult.id = generateResultId();
      }
      if (!pendingResult.timestamp) {
        pendingResult.timestamp = Date.now();
      }

      // Mark as pending
      pendingResult.status = "pending";

      // Save to storage first (so it's available when tab loads)
      const { addResult: saveResult } = await import("./playground-storage.js");
      await saveResult(pendingResult);

      // TODO FIXME - tmp workaround to prevent navigation with omnibox

      // // Open or focus playground
      // const tabId = await this.openOrFocusPlayground();

      // // Wait for tab to be ready
      // await this.waitForTabReady(tabId);

      // // Send result to playground to update live UI
      // // If this fails, it's fine - the tab will load results from storage
      // try {
      //   await chrome.tabs.sendMessage(tabId, {
      //     type: "addResult",
      //     result: pendingResult,
      //   });
      //   console.log(
      //     "Pending result sent to playground:",
      //     pendingResult.command
      //   );
      // } catch (messageError) {
      //   // Silent - this is expected if tab isn't ready yet
      //   // Results are already saved to storage and will load when tab is ready
      // }

      return pendingResult.id;
    } catch (error) {
      console.error("Error adding pending result to playground:", error);
      throw error;
    }
  }

  /**
   * Update an existing result in the playground
   * @param {string} resultId - ID of result to update
   * @param {Object} updates - Properties to update
   * @returns {Promise<void>}
   */
  async updateResult(resultId, updates) {
    try {
      // Update in storage
      const { updateResult: updateStoredResult } = await import(
        "./playground-storage.js"
      );
      await updateStoredResult(resultId, updates);

      // Send update to playground if it's open
      if (this.playgroundTabId) {
        try {
          await chrome.tabs.sendMessage(this.playgroundTabId, {
            type: "updateResult",
            resultId: resultId,
            updates: updates,
          });
          console.log("Result update sent to playground:", resultId);
        } catch (messageError) {
          // Silent - tab might not be ready or might have been closed
        }
      }
    } catch (error) {
      console.error("Error updating result in playground:", error);
      throw error;
    }
  }

  /**
   * Add a result to the playground
   * @param {Object} result - Result object
   * @returns {Promise<void>}
   */
  async addResult(result) {
    try {
      // Ensure result has required fields
      if (!result.id) {
        result.id = generateResultId();
      }
      if (!result.timestamp) {
        result.timestamp = Date.now();
      }

      // Save to storage first (so it's available when tab loads)
      const { addResult: saveResult } = await import("./playground-storage.js");
      await saveResult(result);

      // TODO FIXME - tmp workaround to prevent navigation with omnibox
      
      // // Open or focus playground
      // const tabId = await this.openOrFocusPlayground();

      // // Wait for tab to be ready
      // await this.waitForTabReady(tabId);

      // // Send result to playground to update live UI
      // // If this fails, it's fine - the tab will load results from storage
      // try {
      //   await chrome.tabs.sendMessage(tabId, {
      //     type: "addResult",
      //     result: result,
      //   });
      //   console.log("Result sent to playground:", result.command);
      // } catch (messageError) {
      //   // Silent - this is expected if tab isn't ready yet
      //   // Results are already saved to storage and will load when tab is ready
      // }
    } catch (error) {
      console.error("Error adding result to playground:", error);
      throw error;
    }
  }

  /**
   * Wait for tab to be ready to receive messages
   * @param {number} tabId - Tab ID
   * @param {number} maxAttempts - Maximum number of attempts
   * @returns {Promise<void>}
   */
  async waitForTabReady(tabId, maxAttempts = 20) {
    // First, wait for the tab to finish loading
    const tab = await chrome.tabs.get(tabId);
    if (tab.status !== "complete") {
      await new Promise((resolve) => {
        const listener = (updatedTabId, changeInfo) => {
          if (updatedTabId === tabId && changeInfo.status === "complete") {
            chrome.tabs.onUpdated.removeListener(listener);
            resolve();
          }
        };
        chrome.tabs.onUpdated.addListener(listener);

        // Timeout after 10 seconds
        setTimeout(() => {
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        }, 10000);
      });
    }

    // Then wait for content script to be ready
    for (let i = 0; i < maxAttempts; i++) {
      try {
        // Try to send a ping message
        await chrome.tabs.sendMessage(tabId, { type: "ping" });
        return; // Success
      } catch (error) {
        // Tab not ready yet, wait and retry
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }

    // If we get here, tab didn't become ready
    console.warn(
      "Tab did not become ready in time, but results are saved to storage"
    );
  }

  /**
   * Check if playground tab is open
   * @returns {boolean}
   */
  isPlaygroundOpen() {
    return this.playgroundTabId !== null;
  }

  /**
   * Get playground tab ID
   * @returns {number|null}
   */
  getPlaygroundTabId() {
    return this.playgroundTabId;
  }

  /**
   * Close the playground tab
   * @returns {Promise<void>}
   */
  async closePlayground() {
    if (this.playgroundTabId) {
      try {
        await chrome.tabs.remove(this.playgroundTabId);
        this.playgroundTabId = null;
        console.log("Playground tab closed");
      } catch (error) {
        console.error("Error closing playground tab:", error);
      }
    }
  }
}
