/**
 * Playground Storage Module
 * Handles persistence of playground results using chrome.storage.sync
 */

const STORAGE_KEY = "playground_results";
const MAX_RESULTS = 50; // Limit to avoid quota issues
const SYNC_QUOTA = 102400; // 100KB chrome.storage.sync quota

/**
 * Generate a unique ID for a result
 */
export function generateResultId() {
  return `result_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Load all results from storage
 * @returns {Promise<Array>} Array of result objects
 */
export async function loadResults() {
  try {
    const data = await chrome.storage.sync.get([STORAGE_KEY]);
    return data[STORAGE_KEY] || [];
  } catch (error) {
    console.error("Error loading results from storage:", error);
    return [];
  }
}

/**
 * Save results to storage
 * @param {Array} results - Array of result objects
 * @returns {Promise<void>}
 */
export async function saveResults(results) {
  try {
    // Limit to MAX_RESULTS
    const trimmedResults = results.slice(0, MAX_RESULTS);

    // Check size and compress if needed
    const dataToSave = { [STORAGE_KEY]: trimmedResults };
    const estimatedSize = estimateSize(dataToSave);

    let savedResults = trimmedResults;
    if (estimatedSize > SYNC_QUOTA * 0.9) {
      // Approaching quota, remove oldest results
      console.warn("Approaching storage quota, trimming results");
      savedResults = trimmedResults.slice(
        0,
        Math.floor(MAX_RESULTS / 2)
      );
      await chrome.storage.sync.set({ [STORAGE_KEY]: savedResults });
    } else {
      await chrome.storage.sync.set(dataToSave);
    }

    console.log(`Saved ${savedResults.length} results to storage`);
  } catch (error) {
    console.error("Error saving results to storage:", error);

    // If quota exceeded, try to save fewer results
    if (error.message && error.message.includes("QUOTA")) {
      console.warn("Quota exceeded, reducing result count");
      const reducedResults = results.slice(0, Math.floor(MAX_RESULTS / 2));
      try {
        await chrome.storage.sync.set({ [STORAGE_KEY]: reducedResults });
      } catch (retryError) {
        console.error(
          "Failed to save even after reducing results:",
          retryError
        );
      }
    }
  }
}

/**
 * Add a new result
 * @param {Object} result - Result object
 * @returns {Promise<void>}
 */
export async function addResult(result) {
  // Ensure result has an ID
  if (!result.id) {
    result.id = generateResultId();
  }

  // Ensure result has a timestamp
  if (!result.timestamp) {
    result.timestamp = Date.now();
  }

  // Load existing results
  const results = await loadResults();

  // Add new result at the beginning (newest first)
  results.unshift(result);

  // Save back to storage
  await saveResults(results);
}

/**
 * Update an existing result
 * @param {string} resultId - ID of result to update
 * @param {Object} updates - Properties to update
 * @returns {Promise<void>}
 */
export async function updateResult(resultId, updates) {
  const results = await loadResults();
  const resultIndex = results.findIndex((r) => r.id === resultId);

  if (resultIndex !== -1) {
    // Update the result
    results[resultIndex] = {
      ...results[resultIndex],
      ...updates,
      id: resultId, // Ensure ID doesn't change
    };

    await saveResults(results);
    console.log(`Updated result ${resultId}`);
  } else {
    console.warn(`Result ${resultId} not found for update`);
  }
}

/**
 * Delete a result by ID
 * @param {string} resultId - ID of result to delete
 * @returns {Promise<void>}
 */
export async function deleteResult(resultId) {
  const results = await loadResults();
  const filteredResults = results.filter((r) => r.id !== resultId);
  await saveResults(filteredResults);
}

/**
 * Clear all results
 * @returns {Promise<void>}
 */
export async function clearAllResults() {
  try {
    await chrome.storage.sync.remove([STORAGE_KEY]);
    console.log("Cleared all results from storage");
  } catch (error) {
    console.error("Error clearing results:", error);
  }
}

/**
 * Get a single result by ID
 * @param {string} resultId - ID of result to retrieve
 * @returns {Promise<Object|null>} Result object or null if not found
 */
export async function getResult(resultId) {
  const results = await loadResults();
  return results.find((r) => r.id === resultId) || null;
}

/**
 * Estimate size of data in bytes (rough estimate)
 * @param {Object} data - Data to estimate
 * @returns {number} Estimated size in bytes
 */
function estimateSize(data) {
  const jsonString = JSON.stringify(data);
  return new Blob([jsonString]).size;
}

/**
 * Get storage statistics
 * @returns {Promise<Object>} Storage statistics
 */
export async function getStorageStats() {
  try {
    const results = await loadResults();
    const data = { [STORAGE_KEY]: results };
    const estimatedSize = estimateSize(data);

    return {
      resultCount: results.length,
      estimatedSize: estimatedSize,
      quota: SYNC_QUOTA,
      percentUsed: (estimatedSize / SYNC_QUOTA) * 100,
      maxResults: MAX_RESULTS,
    };
  } catch (error) {
    console.error("Error getting storage stats:", error);
    return {
      resultCount: 0,
      estimatedSize: 0,
      quota: SYNC_QUOTA,
      percentUsed: 0,
      maxResults: MAX_RESULTS,
    };
  }
}
