/**
 * JSON UI Generator
 * Schema-based UI generator for JSON data
 */

export class JSONUIGenerator {
  /**
   * Generate UI from JSON data
   * @param {*} jsonData - JSON data to generate UI for
   * @returns {string} HTML string
   */
  generate(jsonData) {
    const schema = this.detectSchema(jsonData);
    return this.renderFromSchema(schema, jsonData);
  }

  /**
   * Detect schema of JSON data
   * @param {*} data - Data to analyze
   * @returns {Object} Schema object
   */
  detectSchema(data) {
    if (data === null) {
      return { type: "null" };
    }

    if (Array.isArray(data)) {
      if (data.length === 0) {
        return { type: "array", items: { type: "unknown" } };
      }

      // Detect array item schema from first item
      const itemSchema = this.detectSchema(data[0]);

      // Check if all items have the same structure (for table rendering)
      const isHomogeneous = this.isArrayHomogeneous(data);

      return {
        type: "array",
        items: itemSchema,
        isHomogeneous: isHomogeneous,
        length: data.length,
      };
    }

    if (typeof data === "object") {
      const properties = {};
      const keys = Object.keys(data);
      for (const key of keys) {
        properties[key] = this.detectSchema(data[key]);
      }

      return {
        type: "object",
        properties: properties,
        keys: keys,
      };
    }

    return { type: typeof data };
  }

  /**
   * Check if array items are homogeneous (same structure)
   * @param {Array} arr - Array to check
   * @returns {boolean}
   */
  isArrayHomogeneous(arr) {
    if (arr.length === 0) return true;

    // Check if all items are objects with same keys
    const firstItem = arr[0];
    if (typeof firstItem !== "object" || firstItem === null) {
      // For primitive arrays, just check if all are same type
      const firstType = typeof firstItem;
      return arr.every((item) => typeof item === firstType);
    }

    const firstKeys = Object.keys(firstItem).sort();
    return arr.every((item) => {
      if (typeof item !== "object" || item === null) return false;
      const itemKeys = Object.keys(item).sort();
      return JSON.stringify(firstKeys) === JSON.stringify(itemKeys);
    });
  }

  /**
   * Render UI from schema
   * @param {Object} schema - Schema object
   * @param {*} data - Actual data
   * @returns {string} HTML string
   */
  renderFromSchema(schema, data) {
    switch (schema.type) {
      case "array":
        return this.renderArray(data, schema);
      case "object":
        return this.renderObject(data, schema);
      case "null":
        return this.renderPrimitive(null);
      default:
        return this.renderPrimitive(data);
    }
  }

  /**
   * Render array
   * @param {Array} arr - Array data
   * @param {Object} schema - Array schema
   * @returns {string} HTML string
   */
  renderArray(arr, schema) {
    if (arr.length === 0) {
      return '<div class="empty-array">Empty array</div>';
    }

    // If homogeneous array of objects, render as table
    if (schema.isHomogeneous && schema.items.type === "object") {
      return this.renderTable(arr, schema.items);
    }

    // If array of primitives, render as list
    if (schema.items.type !== "object" && schema.items.type !== "array") {
      return this.renderList(arr);
    }

    // For mixed or nested arrays, render as tree
    return this.renderArrayTree(arr);
  }

  /**
   * Render array as table
   * @param {Array} arr - Array of objects
   * @param {Object} itemSchema - Schema of array items
   * @returns {string} HTML string
   */
  renderTable(arr, itemSchema) {
    if (arr.length === 0) return "";

    const keys = itemSchema.keys || Object.keys(arr[0]);

    let html = '<table class="json-table">';

    // Header
    html += "<thead><tr>";
    keys.forEach((key) => {
      html += `<th>${this.escapeHtml(key)}</th>`;
    });
    html += "</tr></thead>";

    // Body
    html += "<tbody>";
    arr.forEach((item) => {
      html += "<tr>";
      keys.forEach((key) => {
        const value = item[key];
        html += `<td>${this.formatValue(value)}</td>`;
      });
      html += "</tr>";
    });
    html += "</tbody>";

    html += "</table>";
    return html;
  }

  /**
   * Render array as simple list
   * @param {Array} arr - Array of primitives
   * @returns {string} HTML string
   */
  renderList(arr) {
    let html = '<ul class="json-list">';
    arr.forEach((item) => {
      html += `<li>${this.formatValue(item)}</li>`;
    });
    html += "</ul>";
    return html;
  }

  /**
   * Render array as tree view
   * @param {Array} arr - Array data
   * @returns {string} HTML string
   */
  renderArrayTree(arr) {
    let html = '<div class="tree-view">';
    arr.forEach((item, index) => {
      html += `<div class="tree-node">`;
      html += `<div class="tree-node-header"><strong>[${index}]</strong></div>`;
      html += `<div class="tree-node-content">`;

      if (typeof item === "object" && item !== null) {
        const schema = this.detectSchema(item);
        html += this.renderFromSchema(schema, item);
      } else {
        html += this.formatValue(item);
      }

      html += "</div>";
      html += "</div>";
    });
    html += "</div>";
    return html;
  }

  /**
   * Render object as property list
   * @param {Object} obj - Object data
   * @param {Object} schema - Object schema
   * @returns {string} HTML string
   */
  renderObject(obj, schema) {
    let html = '<div class="property-list">';

    schema.keys.forEach((key) => {
      const value = obj[key];
      const valueSchema = schema.properties[key];

      html += '<div class="property-item">';
      html += `<div class="property-label">${this.escapeHtml(key)}</div>`;
      html += '<div class="property-value">';

      // Render value based on its type
      if (valueSchema.type === "object" || valueSchema.type === "array") {
        // Nested structure - render recursively
        html += this.renderFromSchema(valueSchema, value);
      } else {
        html += this.formatValue(value);
      }

      html += "</div>";
      html += "</div>";
    });

    html += "</div>";
    return html;
  }

  /**
   * Render primitive value
   * @param {*} value - Primitive value
   * @returns {string} HTML string
   */
  renderPrimitive(value) {
    return `<div class="primitive-value">${this.formatValue(value)}</div>`;
  }

  /**
   * Format a value for display
   * @param {*} value - Value to format
   * @returns {string} Formatted value
   */
  formatValue(value) {
    if (value === null) {
      return '<span class="null-value">null</span>';
    }

    if (value === undefined) {
      return '<span class="undefined-value">undefined</span>';
    }

    if (typeof value === "boolean") {
      return `<span class="boolean-value">${value}</span>`;
    }

    if (typeof value === "number") {
      return `<span class="number-value">${value}</span>`;
    }

    if (typeof value === "string") {
      // Check if it's a URL
      if (this.isUrl(value)) {
        return `<a href="${this.escapeHtml(
          value
        )}" target="_blank" class="url-value">${this.escapeHtml(value)}</a>`;
      }

      // Check if it's a date string
      if (this.isDateString(value)) {
        return `<span class="date-value">${this.escapeHtml(value)}</span>`;
      }

      return `<span class="string-value">${this.escapeHtml(value)}</span>`;
    }

    if (typeof value === "object") {
      // Nested object/array - show preview
      return `<span class="nested-value">${this.escapeHtml(
        JSON.stringify(value)
      )}</span>`;
    }

    return this.escapeHtml(String(value));
  }

  /**
   * Check if string is an HTTP(S) URL
   * @param {string} str - String to check
   * @returns {boolean}
   */
  isUrl(str) {
    try {
      const parsed = new URL(str);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  /**
   * Check if string is a date string
   * @param {string} str - String to check
   * @returns {boolean}
   */
  isDateString(str) {
    // Simple check for ISO date format
    const isoDateRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
    return isoDateRegex.test(str);
  }

  /**
   * Escape HTML special characters for safe interpolation in text and attributes
   * @param {string} text - Text to escape
   * @returns {string} Escaped HTML
   */
  escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
}
