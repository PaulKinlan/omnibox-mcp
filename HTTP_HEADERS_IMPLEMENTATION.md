# HTTP Headers Implementation for MCP Servers

## Overview

This implementation adds support for custom HTTP headers when connecting to MCP servers. Headers can be configured through the options UI and are automatically passed to the MCP SDK's `StreamableHTTPClientTransport` when establishing connections.

## Changes Made

### 1. Storage Layer (src/mcp-storage.js)

- Added `headers` field to server configuration schema
- Added validation for header objects (must be key-value pairs with string keys and values)
- Headers are stored in Chrome sync storage along with other server configuration

### 2. Client Connection (src/mcp-client.js)

- Updated `connect()` method to extract headers from server config
- Headers are passed to `StreamableHTTPClientTransport` via the `requestInit` option
- Added logging to show which headers are being used (shows header keys only, not values)

### 3. Options UI - HTML (src/options/options.html)

- Added headers section to the "Add New Server" form
- Includes container for dynamic header rows
- "Add Header" button to create new header input pairs
- Help text explaining the paste feature

### 4. Options UI - JavaScript (src/options/options.js)

- `addHeaderRow()` - Creates a new header key-value input row with delete button
- `handleHeaderPaste()` - Smart paste detection for various header formats:
  - `"Authorization": "Bearer token"` (JSON style with double quotes)
  - `'Authorization': 'Bearer token'` (JSON style with single quotes)
  - `Authorization: Bearer token` (plain colon-separated style)
- `collectHeaders()` - Gathers all headers from the form into an object
- `populateHeaders()` - Populates header rows from a saved headers object
- `getHeaderCountText()` - Returns display text like "2 custom headers configured"
- Updated form submission to collect and save headers
- Updated server card display to show header count

### 5. Options UI - CSS (src/options/options.css)

- Styled `.headers-container` for header row layout
- Grid layout for header rows (key input, value input, delete button)
- Responsive design that stacks inputs on mobile
- Styled "Add Header" button and help text

## Features

### Smart Paste Detection

Users can paste header configurations in multiple formats:

- `"Authorization": "Bearer token123"` (JSON format)
- `Authorization: Bearer token123` (plain format)
- Both key and value are automatically extracted and populated

### Dynamic Header Management

- Add unlimited headers with the "Add Header" button
- Remove individual headers with the × button
- Empty header rows are ignored when saving

### Storage & Sync

- Headers are stored in Chrome sync storage
- Synced across devices automatically
- No special handling for sensitive values (stored as plain text as requested)

### Display

- Server cards show header count (e.g., "2 custom headers configured")
- Only the count is shown for security/brevity, not the actual values

## Usage Example

### Adding a Server with Headers

1. Navigate to the extension's options page
2. Fill in server name and URL
3. Click "Add Header" button
4. Enter header key (e.g., "Authorization")
5. Enter header value (e.g., "Bearer my-token-123")
6. Add more headers as needed
7. Click "Add Server"

### Using Smart Paste

1. Copy a header configuration like: `"X-API-Key": "abc123"`
2. Click in either the key or value input field
3. Paste (Cmd+V or Ctrl+V)
4. Both fields are automatically populated

## Technical Details

### Header Validation

- Keys must be non-empty strings
- Values must be strings (or null/undefined)
- Invalid headers throw an error during save

### Connection Flow

When connecting to a server with headers:

1. `MCPClientManager.connect()` reads the config
2. If headers exist, they're added to `requestInit.headers`
3. `StreamableHTTPClientTransport` receives the headers
4. All HTTP requests include the custom headers

### Code Example

```javascript
// Server config with headers
const config = {
  id: "server-123",
  name: "My API Server",
  url: "https://api.example.com/mcp",
  headers: {
    Authorization: "Bearer token123",
    "X-API-Key": "key456",
    "X-Custom-Header": "value",
  },
};

// Headers are automatically passed to transport
const transportOptions = {
  requestInit: {
    headers: config.headers,
  },
};
const transport = new StreamableHTTPClientTransport(
  new URL(config.url),
  transportOptions
);
```

## Testing Recommendations

1. **Basic Functionality**

   - Add a server with custom headers
   - Verify headers are saved in storage
   - Verify headers are passed when connecting

2. **Smart Paste**

   - Test pasting `"key": "value"` format
   - Test pasting `key: value` format
   - Test both single and double quotes

3. **UI Interaction**

   - Add multiple headers
   - Delete individual headers
   - Submit form with no headers (should work)
   - Submit form with empty header rows (should be ignored)

4. **Connection Testing**
   - Use MCP Inspector or browser DevTools to verify headers are sent
   - Test with a real MCP server requiring authentication

## Future Enhancements (Optional)

- Header value masking in UI (show ••••• for sensitive values)
- Header templates/presets for common auth patterns
- Import/export header configurations
- Separate storage for sensitive headers (local vs sync)
- Header validation against common HTTP header names

## Build Information

The implementation has been built successfully:

- All source files compiled to `dist/` directory
- No build errors or warnings
- Ready for loading as unpacked extension in Chrome
