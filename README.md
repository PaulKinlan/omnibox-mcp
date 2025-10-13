# Omnibox MCP Extension

A Chrome extension that acts as a comprehensive Model Context Protocol (MCP) client, allowing you to connect to multiple MCP servers and execute tools, access resources, and use prompts via natural language commands in the omnibox.

## Features

- **Full MCP Client**: Connect to multiple MCP servers via HTTP (SSE transport)
- **Natural Language Interface**: Use Chrome's Prompt API to parse commands in plain English
- **Dynamic Capability Discovery**: Automatically discovers tools, resources, and prompts from connected servers
- **Multi-Server Support**: Manage and connect to multiple MCP servers simultaneously
- **Resource Rendering**: Display MCP resources (HTML, JSON, text, markdown) with proper sandboxing
- **Auto-Reconnection**: Automatic reconnection with exponential backoff for reliability
- **Options Page**: User-friendly interface for managing MCP server connections
- **Synced Storage**: Server configurations sync across devices via Chrome storage

## Prerequisites

- Chrome 129 or later
- Chrome Prompt API enabled (experimental feature)
- One or more MCP servers running with HTTP transport

## Installation

1. Clone or download this repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build the extension:
   ```bash
   npm run build
   ```
4. Load the extension in Chrome:
   - Navigate to `chrome://extensions/`
   - Enable "Developer mode" in the top right
   - Click "Load unpacked" and select the `dist` directory

## Usage

### Managing MCP Servers

#### Via Options Page

1. Click the extension icon and select "Options" (or right-click > Options)
2. Use the form to add a new server:
   - Enter a **Name** (e.g., "weather-server")
   - Enter the **URL** (e.g., "https://api.example.com/mcp")
   - Optionally add a **Description**
3. Click "Add Server" to save and auto-connect
4. Use the "Test Connection" button to verify connectivity
5. Use "Delete" to remove servers

#### Via Omnibox Commands

You can also manage servers directly from the omnibox:

- `mcp register server https://api.example.com/mcp as weather-server` - Register a new server
- `mcp list servers` - List all configured servers
- `mcp remove server weather-server` - Remove a server

### Using MCP Capabilities

Once servers are connected, you can use their capabilities via natural language:

#### Calling Tools

```
mcp call weather tool for San Francisco
mcp use get_forecast tool with city London
mcp execute search_github for "MCP examples"
```

#### Accessing Resources

```
mcp show resource dashboard://main
mcp open weather://SF/current
mcp display resource config://app
```

#### Invoking Prompts

```
mcp use greeting prompt with name John
mcp invoke analysis prompt for "sales data"
```

## Architecture

### File Structure

```
omnibox-mcp/
├── src/
│   ├── background.js           # Service worker and command routing
│   ├── mcp-client.js          # MCP client manager (connections, discovery)
│   ├── mcp-registry.js        # Capability registry (tools/resources/prompts)
│   ├── mcp-storage.js         # Server configuration persistence
│   ├── prompt-handler.js      # Chrome Prompt API integration
│   ├── resource-renderer.js   # Resource rendering with sandboxing
│   ├── options/
│   │   ├── options.html       # Options page UI
│   │   ├── options.css        # Options page styling
│   │   └── options.js         # Options page logic
│   └── renderer/
│       ├── resource-viewer.html  # Resource viewer template
│       └── resource-viewer.js    # Resource viewer logic
├── dist/                      # Built extension
├── manifest.json              # Extension configuration
├── build.js                   # esbuild configuration
└── package.json              # Dependencies
```

### Core Components

#### MCPClientManager (`mcp-client.js`)

Manages connections to multiple MCP servers:

- Creates and maintains HTTP connections via SSE transport
- Handles auto-reconnection with exponential backoff
- Executes tools, reads resources, and invokes prompts
- Discovers capabilities from each connected server

#### MCPRegistry (`mcp-registry.js`)

Central registry for all discovered capabilities:

- Stores tools, resources, resource templates, and prompts
- Provides search and lookup functionality
- Formats capabilities for LLM system prompt
- Supports server hints for routing

#### Storage Layer (`mcp-storage.js`)

Manages server configurations:

- Persists to Chrome sync storage
- Generates unique server IDs
- Tracks connection status and retry counts
- Validates configurations

#### Resource Renderer (`resource-renderer.js`)

Handles resource display:

- Creates sandboxed tabs for resources
- Supports HTML, JSON, text, and markdown
- Enforces CSP policies from resource metadata
- Pretty-prints JSON with syntax highlighting

## MCP Protocol Support

This extension implements the Model Context Protocol specification:

- **Transport**: HTTP with SSE (Server-Sent Events)
- **Tools**: `listTools()`, `callTool()`
- **Resources**: `listResources()`, `listResourceTemplates()`, `readResource()`
- **Prompts**: `listPrompts()`, `getPrompt()`

## Configuration

### Server Configuration Format

```json
{
  "id": "uuid-v4",
  "name": "server-name",
  "url": "https://api.example.com/mcp",
  "description": "Optional description",
  "connected": false,
  "lastConnected": 1234567890,
  "autoReconnect": true,
  "retryCount": 0,
  "maxRetries": 3
}
```

### Storage

Server configurations are stored in Chrome's sync storage under the key `mcpServers` and automatically sync across devices.

## Development

### Building

```bash
npm run build        # Production build
npm run watch        # Watch mode for development
npm run clean        # Clean dist directory
```

### Testing

1. Build and load the extension
2. Open the service worker console (chrome://extensions/ > Details > Service worker)
3. Register a test MCP server
4. Try commands in the omnibox
5. Check the console for logs

### Creating a Test MCP Server

See `implementation_plan.md` for details on creating a simple test MCP server using the SDK.

## Troubleshooting

### Chrome Prompt API Not Available

- Ensure you're using Chrome 129 or later
- The Prompt API may require flags or origin trial tokens
- Check the service worker console for initialization errors

### Server Connection Fails

- Verify the server URL is correct and accessible
- Check that the server implements MCP over HTTP with SSE
- Look for CORS issues in the network tab
- Review the service worker console for error details

### Commands Not Working

- Ensure at least one server is connected
- Check that the server provides the tool/resource/prompt you're trying to use
- View discovered capabilities with `mcp list servers`
- Check the console logs for parsing errors

## Security

- Resources are rendered in sandboxed iframes
- CSP policies are enforced based on resource metadata
- All server URLs are validated before connection
- User confirmation required for server registration

## Future Enhancements

- WebSocket transport support
- Sampling support for LLM interactions
- Resource subscriptions for real-time updates
- Batch operations for multiple tools/resources
- Command history and favorites
- Server groups and profiles

## Contributing

Contributions are welcome! Please ensure:

- Code follows the existing style
- New features are documented
- Build succeeds without errors
- Changes are tested with actual MCP servers

## License

MIT

## Resources

- [Model Context Protocol Specification](https://spec.modelcontextprotocol.io/)
- [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [Chrome Extensions Documentation](https://developer.chrome.com/docs/extensions/)
- [Chrome Prompt API](https://developer.chrome.com/docs/ai/built-in)
