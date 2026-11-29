/**
 * HTTP header parsing and display helpers
 */

/**
 * Parse a pasted header string into a key/value pair.
 * Supports `"key": "value"`, `'key': 'value'`, and `key: value`.
 * @param {string} pastedText - Raw text pasted by the user
 * @returns {{key: string, value: string}|null} Parsed header or null if unrecognized
 */
export function parseHeaderLine(pastedText) {
  if (typeof pastedText !== "string") {
    return null;
  }

  const patterns = [
    /"([^"]+)"\s*:\s*"([^"]*)"/, // "key": "value"
    /'([^']+)'\s*:\s*'([^']*)'/, // 'key': 'value'
    /([^:]+):\s*(.+)/, // key: value
  ];

  for (const pattern of patterns) {
    const match = pastedText.match(pattern);
    if (match) {
      const key = match[1].trim();
      const value = match[2].trim();
      if (key) {
        return { key, value };
      }
    }
  }

  return null;
}

/**
 * Format header count display text
 * @param {Object|null|undefined} headers - Map of header names to values
 * @returns {string} Human-readable summary or empty string
 */
export function getHeaderCountText(headers) {
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) {
    return "";
  }

  const count = Object.keys(headers).length;
  if (count === 0) {
    return "";
  }

  return `${count} custom header${count === 1 ? "" : "s"} configured`;
}
