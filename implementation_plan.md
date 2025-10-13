# Implementation Plan: MCP Client Chrome Extension

## Overview

Transform the current Chrome extension from a hardcoded command registry into a full MCP (Model Context Protocol) client that can dynamically connect to multiple MCP servers via HTTP transport.

The extension will discover and execute tools, access resources, and utilize prompts from connected MCP servers through natural language commands in the omnibox. Users can register servers via omnibox commands (e.g., "mcp register https://example.com/mcp as example-server") or through a dedicated options page, with all server configurations persisted in Chrome's synced storage. The extension will maintain connections to multiple MCP servers simultaneously, automatically discover their capabilities (tools, resources, prompts), and route user commands to the appropriate server based on natural language parsing. Resources will be rendered in new tabs with proper sandboxing and CSP enforcement, supporting various MIME types including HTML, JSON, text, and markdown. The system will include automatic reconnection with exponential backoff for reliability, and comprehensive error handling throughout.

## Types

Add new TypeScript-style type definitions for MCP integration.

**MCP Server Configuration Types:**

```typescript
interface MCPServerConfig {
  id: string; // Unique identifier (auto-generated UUID)
  name: string; // Display name for the server
  url: string; // HTTP endpoint URL
  description?: string; // Optional server description
  connected: boolean; // Current connection status
  lastConnected?: number; // Timestamp of last successful connection
  autoReconnect: boolean; // Whether to attempt reconnection on failure
  retryCount: number; // Number of reconnection attempts
  maxRetries: number; // Maximum reconnection attempts (default: 3)
}

interface StoredServers {
  [serverId: string]: MCPServerConfig;
}
```

**MCP Protocol Types:**

```typescript
interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
}

interface MCPResource {
  uri: string;
  name: string;
  mimeType?: string;
  description?: string;
}

interface MCPResourceTemplate {
  uriTemplate: string;
  name: string;
  mimeType?: string;
  description?: string;
}

interface MCPPrompt {
  name: string;
  description?: string;
  arguments?: Array<{
    name: string;
    description?: string;
    required?: boolean;
  }>;
}

interface MCPResourceContent {
  uri: string;
  mimeType?: string;
  text?: string;
  blob?: string;
  _meta?: {
    "openai/widgetDescription"?: string;
    "openai/widgetPrefersBorder"?: boolean;
    "openai/widgetCSP"?: {
      connect_domains: string[];
      resource_domains: string[];
    };
    "openai/widgetDomain"?: string;
  };
}
```

**Command Parsing Types:**

```typescript
interface ParsedCommand {
  type: "tool" | "resource" | "prompt" | "register" | "manage";
  serverId?: string; // Optional specific server to use
  serverName?: string; // Server name for routing
  name: string; // Tool/resource/prompt name
  params: Record<string, any>; // Parameters extracted from natural language
  error?: string;
}
```

## Files

Comprehensive breakdown of file modifications and additions.

**New Files to Create:**

1. **src/mcp-client.js** - Core MCP client management and connection handling

   - Initialize MCP Client from SDK
   - Connect to servers via StreamableHTTPClientTransport
   - Maintain connection pool with Map<serverId, Client>
   - Handle reconnection logic with exponential backoff
   - Discover tools/resources/prompts from servers using list\* methods
   - Execute tool calls, resource reads, and prompt invocations

2. **src/mcp-storage.js** - Manage server configurations in Chrome storage

   - Save/load/delete server configs using chrome.storage.sync
   - Sync across devices automatically
   - Validate configurations before saving
   - Generate unique server IDs (UUIDs)
   - Update connection status timestamps

3. **src/mcp-registry.js** - Registry for all discovered MCP capabilities

   - Store tools/resources/prompts from all servers in Maps
   - Provide search/lookup methods with server hints
   - Track which server provides which capability
   - Format capabilities for system prompt inclusion
   - Clear capabilities when servers disconnect

4. **src/resource-renderer.js** - Handle rendering of MCP resources in new tabs

   - Create sandboxed tabs for resources
   - Handle different MIME types (HTML, JSON, text, markdown)
   - Implement CSP policies from resource metadata
   - Manage iframe sandboxing for HTML resources
   - Pretty-print JSON with syntax highlighting
   - Convert markdown to HTML

5. **src/options/options.html** - Options page UI for managing MCP servers

   - Server list display with cards/table
   - Add server form (name, URL, description)
   - Edit/delete buttons for each server
   - Connection status indicators (connected/disconnected/error)
   - Test connection button
   - Refresh button to reload server list

6. **src/options/options.js** - Options page logic and event handlers

   - CRUD operations for servers (Create, Read, Update, Delete)
   - UI updates based on storage changes
   - Connection testing functionality
   - Form validation
   - Real-time status updates via storage listeners
   - Error handling and user feedback

7. **src/options/options.css** - Styling for options page

   - Modern card-based layout
   - Status indicator colors (green/red/yellow)
   - Form styling
   - Responsive design
   - Button states and hover effects

8. **src/renderer/resource-viewer.html** - Template for resource rendering tabs

   - Container div for sandboxed iframes
   - Error display section
   - Loading states with spinner
   - Header with resource URI and metadata

9. **src/renderer/resource-viewer.js** - Client-side logic for resource viewer
   - Receive resource data from background script
   - Render in sandbox with appropriate permissions
   - Handle CSP enforcement
   - Display errors gracefully
   - Handle different MIME types appropriately

**Files to Modify:**

1. **src/commands.js** → Refactor to **src/legacy-commands.js**

   - Keep existing GitHub commands as fallback
   - Mark as legacy with comments
   - Add method to merge with MCP-discovered tools
   - Maintain backward compatibility
   - Add deprecation notices in console

2. **src/prompt-handler.js**

   - Update `buildSystemPrompt()` to include MCP tools/resources/prompts from registry
   - Add logic to handle different command types in parsing
   - Update `parseCommand()` to identify server names and route appropriately
   - Add validation against MCP input schemas using Zod
   - Format MCP tool schemas for LLM understanding
   - Add examples for each command type

3. **src/background.js**

   - Initialize MCPClientManager on extension load
   - Load saved servers from storage and connect
   - Add connection monitoring with status updates
   - Handle new command types (register, list, remove servers)
   - Route parsed commands to appropriate handlers
   - Add `handleToolExecution()` for MCP tool calls
   - Add `handleResourceAccess()` for resource fetching and rendering
   - Add `handlePromptInvocation()` for prompt execution
   - Add `handleServerManagement()` for registration/removal
   - Enhanced error handling for MCP operations

4. **manifest.json**

   - Add `"options_page": "options/options.html"`
   - Ensure "storage" permission exists (already present)
   - Update description: "MCP client for executing commands via natural language"
   - Add `"content_security_policy"` if needed for resource rendering
   - Consider adding "webRequest" permission for advanced CSP handling

5. **package.json**

   - Add `"@modelcontextprotocol/sdk": "^1.0.0"` to dependencies
   - Update description to reflect MCP capabilities
   - Add scripts for potential testing

6. **build.js**
   - Add entry points: `["src/options/options.js", "src/renderer/resource-viewer.js"]`
   - Update `copyStaticFiles()` to copy options.html, options.css, resource-viewer.html
   - Ensure all CSS files are copied to dist/
   - Handle nested directory structure for options/ and renderer/

## Functions

Detailed breakdown of function modifications and additions.

**New Functions:**

**src/mcp-client.js:**

- `async connectToServer(config: MCPServerConfig): Promise<Client>` - Create Client instance, establish HTTP connection using StreamableHTTPClientTransport, return connected client
- `async disconnectFromServer(serverId: string): Promise<void>` - Get client from pool, call close() method, remove from pool, clear timers
- `async discoverCapabilities(serverId: string): Promise<void>` - Call listTools(), listResources(), listResourceTemplates(), listPrompts() on client, register all in MCPRegistry
- `async reconnectWithBackoff(serverId: string): Promise<void>` - Implement exponential backoff (1s, 2s, 4s, 8s, 16s max), increment retryCount, call connectToServer, reset retryCount on success
- `getConnectedServers(): MCPServerConfig[]` - Filter configs where connected === true
- `async executeToolOnServer(serverId: string, toolName: string, params: any): Promise<any>` - Get client, call client.callTool({name: toolName, arguments: params}), return result
- `async getResourceFromServer(serverId: string, uri: string): Promise<MCPResourceContent>` - Get client, call client.readResource({uri}), return content with metadata
- `async getPromptFromServer(serverId: string, promptName: string, args?: any): Promise<any>` - Get client, call client.getPrompt({name: promptName, arguments: args}), return messages

**src/mcp-storage.js:**

- `async saveServer(config: MCPServerConfig): Promise<void>` - Load existing servers, add/update config, save to chrome.storage.sync with key "mcpServers"
- `async loadServers(): Promise<StoredServers>` - Use chrome.storage.sync.get("mcpServers"), return parsed object or empty {}
- `async deleteServer(serverId: string): Promise<void>` - Load servers, delete serverId key, save back to storage
- `async updateServerStatus(serverId: string, connected: boolean): Promise<void>` - Load servers, update config.connected and config.lastConnected, save
- `generateServerId(): string` - Return crypto.randomUUID() or fallback UUID generation

**src/mcp-registry.js:**

- `registerTools(serverId: string, tools: MCPTool[]): void` - Add each tool to Map with key `${serverId}:${tool.name}`, store {serverId, tool}
- `registerResources(serverId: string, resources: MCPResource[]): void` - Add to Map with key = resource.uri
- `registerResourceTemplates(serverId: string, templates: MCPResourceTemplate[]): void` - Store templates with regex pattern matching for URI templates
- `registerPrompts(serverId: string, prompts: MCPPrompt[]): void` - Add to Map with key `${serverId}:${prompt.name}`
- `findTool(name: string, serverHint?: string): {serverId: string, tool: MCPTool} | null` - Search tools Map, filter by serverHint if provided, return match or null
- `findResource(uri: string): {serverId: string, resource: MCPResource} | null` - Direct lookup in resources Map by URI
- `findPrompt(name: string, serverHint?: string): {serverId: string, prompt: MCPPrompt} | null` - Search prompts Map, filter by serverHint
- `getAllCapabilities(): {tools: any[], resources: any[], prompts: any[]}` - Return all registered capabilities for system prompt
- `clearServerCapabilities(serverId: string): void` - Remove all entries from Maps where serverId matches

**src/resource-renderer.js:**

- `async renderResource(content: MCPResourceContent, tabId: number): Promise<void>` - Determine MIME type, call appropriate handler, inject into tab
- `createSandboxedHTML(content: MCPResourceContent): string` - Generate HTML with CSP meta tags, sandbox attributes, embed resource content
- `async createResourceTab(uri: string): Promise<number>` - Create new tab with chrome.tabs.create({url: chrome.runtime.getURL("renderer/resource-viewer.html")}), return tabId
- `handleHTMLResource(content: MCPResourceContent): string` - Extract HTML, apply CSP from \_meta, wrap in iframe with sandbox="allow-scripts allow-same-origin"
- `handleJSONResource(content: any): string` - JSON.stringify with indentation, wrap in <pre> with syntax highlighting classes
- `handleTextResource(text: string, mimeType?: string): string` - Wrap text in <pre> with appropriate classes
- `handleMarkdownResource(markdown: string): string` - Convert markdown to HTML (could use simple regex or markdown-it library)
- `applyCSPPolicy(html: string, csp?: any): string` - Generate CSP meta tag from OpenAI-style CSP object, prepend to HTML

**src/options/options.js:**

- `async loadServerList(): Promise<void>` - Load servers from storage, generate HTML for each, populate DOM
- `async addServer(name: string, url: string): Promise<void>` - Validate inputs, generate ID, create config object, save via mcp-storage, refresh UI
- `async removeServer(serverId: string): Promise<void>` - Show confirmation, delete via mcp-storage, refresh UI
- `async testConnection(serverId: string): Promise<boolean>` - Get config, attempt connection via mcp-client, return success/failure, update UI
- `updateServerUI(serverId: string, status: 'connected' | 'disconnected' | 'error'): void` - Find DOM element, update status indicator class and text
- `handleServerFormSubmit(event: Event): Promise<void>` - Prevent default, extract form values, validate, call addServer(), reset form

**Modified Functions:**

**src/prompt-handler.js:**

- `buildSystemPrompt()` - ENHANCED: Import MCPRegistry instance, call getAllCapabilities(), format tools with schemas, add resource URIs and templates, add prompt templates, append to existing system prompt, include examples for each capability type
- `parseCommand(userInput: string)` - ENHANCED: Add detection for command type keywords ("register", "show", "use prompt"), extract server hints from input, identify tool/resource/prompt names, validate parameters against MCP schemas from registry, return ParsedCommand with type field

**src/background.js:**

- `chrome.runtime.onInstalled` - ENHANCED: Instantiate MCPClientManager, call loadServers() from mcp-storage, iterate servers and call connectToServer() for each with autoReconnect=true, call discoverCapabilities() after connection
- `chrome.omnibox.onInputEntered` - ENHANCED: Check parsedCommand.type, route to handleToolExecution(), handleResourceAccess(), handlePromptInvocation(), or handleServerManagement() based on type
- NEW: `handleToolExecution(parsed: ParsedCommand)` - Find tool in registry, get serverId, validate params against inputSchema, call executeToolOnServer(), show notification with result
- NEW: `handleResourceAccess(parsed: ParsedCommand)` - Extract URI from params, find resource in registry, call getResourceFromServer(), create resource tab, render content
- NEW: `handlePromptInvocation(parsed: ParsedCommand)` - Find prompt in registry, extract arguments, call getPromptFromServer(), format messages, potentially feed to local LLM or display
- NEW: `handleServerManagement(parsed: ParsedCommand)` - If type="register": extract URL and name, create config, save to storage, connect server; If type="list": get all servers, show in notification; If type="remove": parse server name, delete from storage

## Classes

Detailed breakdown of class structures and their methods.

**MCPClientManager** (in src/mcp-client.js)

```typescript
class MCPClientManager {
  private clients: Map<string, Client>; // Map of serverId -> Client instance
  private configs: Map<string, MCPServerConfig>; // Map of serverId -> config
  private reconnectTimers: Map<string, NodeJS.Timeout>; // Map of serverId -> timer
  private registry: MCPRegistry; // Reference to global registry

  constructor(registry: MCPRegistry);

  // Connection Management
  async connect(config: MCPServerConfig): Promise<void> {
    // Create Client from @modelcontextprotocol/sdk/client/index.js
    // Create StreamableHTTPClientTransport with config.url
    // Call client.connect(transport)
    // Store in clients Map
    // Store config in configs Map
    // Update storage with connected=true
    // Setup reconnection handler
    // Call discoverAll()
  }

  async disconnect(serverId: string): Promise<void> {
    // Get client from Map
    // Call client.close()
    // Remove from clients Map
    // Update storage with connected=false
    // Clear reconnection timer
    // Clear capabilities from registry
  }

  async reconnect(serverId: string): Promise<void> {
    // Get config from Map
    // Increment retryCount
    // Calculate backoff delay: Math.min(1000 * Math.pow(2, retryCount), 16000)
    // Wait for delay
    // Try connect()
    // If success: reset retryCount, return
    // If failure and retryCount < maxRetries: schedule another reconnect
    // If maxRetries exceeded: log error, mark as disconnected
  }

  getClient(serverId: string): Client | undefined {
    // Return clients.get(serverId)
  }

  isConnected(serverId: string): boolean {
    // Return clients.has(serverId)
  }

  async discoverAll(serverId: string): Promise<void> {
    // Get client
    // Call client.listTools() -> register in registry
    // Call client.listResources() -> register in registry
    // Call client.listResourceTemplates() -> register in registry
    // Call client.listPrompts() -> register in registry
  }

  private setupReconnectionHandler(serverId: string): void {
    // Get client
    // Listen for disconnect/error events
    // On disconnect: check autoReconnect flag
    // If true: call reconnect() with backoff
  }

  private clearReconnectionTimer(serverId: string): void {
    // Get timer from Map
    // clearTimeout(timer)
    // Remove from Map
  }

  // Tool/Resource/Prompt Operations
  async callTool(serverId: string, name: string, params: any): Promise<any>;
  async readResource(
    serverId: string,
    uri: string
  ): Promise<MCPResourceContent>;
  async invokePrompt(serverId: string, name: string, args?: any): Promise<any>;
}
```

**MCPRegistry** (in src/mcp-registry.js)

```typescript
class MCPRegistry {
  private tools: Map<string, { serverId: string; tool: MCPTool }>;
  private resources: Map<string, { serverId: string; resource: MCPResource }>;
  private resourceTemplates: Map<
    string,
    { serverId: string; template: MCPResourceTemplate }
  >;
  private prompts: Map<string, { serverId: string; prompt: MCPPrompt }>;

  constructor();

  // Registration Methods
  registerTools(serverId: string, tools: MCPTool[]): void {
    // For each tool:
    //   const key = `${serverId}:${tool.name}`
    //   this.tools.set(key, {serverId, tool})
  }

  registerResources(serverId: string, resources: MCPResource[]): void {
    // For each resource:
    //   this.resources.set(resource.uri, {serverId, resource})
  }

  registerResourceTemplates(
    serverId: string,
    templates: MCPResourceTemplate[]
  ): void {
    // For each template:
    //   const key = `${serverId}:${template.uriTemplate}`
    //   this.resourceTemplates.set(key, {serverId, template})
  }

  registerPrompts(serverId: string, prompts: MCPPrompt[]): void {
    // For each prompt:
    //   const key = `${serverId}:${prompt.name}`
    //   this.prompts.set(key, {serverId, prompt})
  }

  // Lookup Methods
  findTool(
    name: string,
    serverHint?: string
  ): { serverId: string; tool: MCPTool } | null {
    // If serverHint: look for `${serverHint}:${name}`
    // Else: iterate tools.values(), find by tool.name match
    // Return first match or null
  }

  findResource(
    uri: string
  ): { serverId: string; resource: MCPResource } | null {
    // Direct lookup: this.resources.get(uri)
  }

  matchResourceTemplate(
    uri: string
  ): { serverId: string; template: MCPResourceTemplate } | null {
    // Iterate resourceTemplates
    // For each template, convert uriTemplate to regex
    // Test if uri matches pattern
    // Return first match or null
  }

  findPrompt(
    name: string,
    serverHint?: string
  ): { serverId: string; prompt: MCPPrompt } | null {
    // Similar to findTool logic
  }

  // Utility Methods
  getAllForPrompt(): string {
    // Format all tools, resources, prompts as text for system prompt
    // Include tool schemas, resource URIs, prompt descriptions
    // Return formatted string
  }

  clear(serverId: string): void {
    // Iterate all Maps
    // Remove entries where entry.serverId === serverId
  }
}
```

## Dependencies

Install and configure required packages.

**Add to package.json dependencies:**

```json
{
  "dependencies": {
    "zod": "^3.22.4",
    "@modelcontextprotocol/sdk": "^1.0.0"
  }
}
```

**Verification Steps:**

1. Check that `@modelcontextprotocol/sdk/client/index.js` works in browser (not Node-only)
2. Verify `@modelcontextprotocol/sdk/client/streamableHttp.js` exists and is browser-compatible
3. Check if SSE (Server-Sent Events) is used and ensure Chrome extension compatibility
4. May need to configure esbuild to polyfill or exclude Node.js-specific APIs (like 'fs', 'path')
5. Consider using esbuild's `platform: 'browser'` and `external: ['fs', 'path']` if needed

**Installation:**

```bash
npm install @modelcontextprotocol/sdk@latest
npm install  # Ensure all dependencies are installed
npm run build  # Verify build works with new dependencies
```

## Testing

Test scenarios and validation strategies.

**Server Registration Tests:**

1. Test omnibox registration command: `mcp register https://example.com/mcp as example-server`
   - Verify URL parsing and validation
   - Verify server name extraction
   - Check storage.sync contains new server
2. Test options page form submission with valid inputs
   - Verify form validation (URL format, non-empty name)
   - Check server appears in list immediately
3. Test duplicate server detection (same URL or name)
4. Test invalid URL handling (malformed, non-HTTP)

**Server Connection Tests:**

1. Test successful connection to valid MCP server
   - Verify client.connect() succeeds
   - Check connection status updates in storage
   - Verify capabilities are discovered
2. Test connection failure handling
   - Use unreachable URL
   - Verify error notification
   - Check status shows "error" in options page
3. Test auto-reconnect with backoff
   - Start server, connect, stop server
   - Verify reconnection attempts
   - Check exponential backoff timing
4. Test manual reconnect from options page
   - Click "Reconnect" button
   - Verify immediate connection attempt
5. Test capability discovery after connection
   - Mock MCP server with 2 tools, 1 resource
   - Verify registry contains all capabilities

**Tool Execution Tests:**

1. Natural language parsing: `get weather forecast for San Francisco`
   - Verify parseCommand identifies type="tool"
   - Check tool name and parameters extracted correctly
2. Tool parameter extraction and validation
   - Test missing required parameters
   - Test invalid parameter types
3. Tool execution with valid parameters
   - Verify client.callTool() is invoked
   - Check result is displayed in notification
4. Error handling for missing parameters
   - Verify error message shown
5. Server-specific routing: `use weather-server to get forecast`
   - Verify serverHint extracted correctly
   - Check correct server is used for execution

**Resource Access Tests:**

1. Static resource access: `show weather://SF/current`
   - Verify resource found in registry
   - Check resource content fetched
   - Verify new tab created
2. Resource template matching: `show weather://London/current`
   - Test URI template pattern matching
   - Verify parameters extracted from URI
3. HTML resource rendering with CSP
   - Mock HTML resource with CSP metadata
   - Verify iframe sandbox attributes
   - Check CSP meta tag in rendered HTML
4. JSON resource pretty-printing
   - Mock JSON resource
   - Verify indentation and syntax highlighting
5. Text and markdown resources
   - Test plain text rendering in <pre>
   - Test markdown conversion to HTML

**Options Page Tests:**

1. Server list display with connection status
   - Load page with 3 servers (connected, disconnected, error)
   - Verify correct status indicators
2. Add server form validation
   - Test empty name/URL
   - Test invalid URL format
   - Verify error messages
3. Delete server confirmation
   - Click delete button
   - Verify confirmation dialog
   - Check server removed from storage
4. Connection testing
   - Click "Test Connection" button
   - Verify loading state
   - Check result displayed
5. UI updates when servers connect/disconnect
   - Listen for storage changes
   - Verify status indicators update in real-time

**Test MCP Server Setup:**

Create a simple Node.js test server in a separate directory:

**test-mcp-server/package.json:**

```json
{
  "name": "test-mcp-server",
  "version": "1.0.0",
  "type": "module",
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "express": "^4.18.2"
  }
}
```

**test-mcp-server/server.js:**

```javascript
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";

// Implement simple MCP server with:
// - Tool: echo (params: {message: string})
// - Tool: timestamp (no params)
// - Resource: status.json (static)
// - ResourceTemplate: data://{id}
// - Prompt: greeting (params: {name: string})

// Run on http://localhost:3000/mcp
```

**Running test server:**

```bash
cd test-mcp-server
npm install
node server.js
```

Then test extension with: `mcp register http://localhost:3000/mcp as test-server`

## Implementation Order

Step-by-step sequence for implementing all features.

1. **Setup and Dependencies** (Foundation)

   - Run `npm install @modelcontextprotocol/sdk`
   - Update build.js: add entry points for options.js and resource-viewer.js
   - Update build.js: modify copyStaticFiles to include options.html, options.css, resource-viewer.html
   - Update manifest.json: add "options_page": "options/options.html"
   - Create directory structure: src/options/, src/renderer/
   - Run `npm run build` to verify configuration

2. **Storage Layer** (Data Persistence)

   - Create src/mcp-storage.js
   - Implement generateServerId() using crypto.randomUUID()
   - Implement saveServer(), loadServers(), deleteServer()
   - Implement updateServerStatus()
   - Test storage operations with console.log in background.js
   - Verify chrome.storage.sync.get/set works correctly

3. **Registry System** (Capability Management)

   - Create src/mcp-registry.js
   - Implement MCPRegistry class with Map properties
   - Implement registerTools(), registerResources(), registerResourceTemplates(), registerPrompts()
   - Implement findTool(), findResource(), findPrompt(), matchResourceTemplate()
   - Implement getAllForPrompt() to format capabilities for system prompt
   - Implement clear() to remove server capabilities
   - Test registry with mock data

4. **MCP Client Core** (Server Communication)

   - Create src/mcp-client.js
   - Import Client from '@modelcontextprotocol/sdk/client/index.js'
   - Import StreamableHTTPClientTransport from '@modelcontextprotocol/sdk/client/streamableHttp.js'
   - Implement MCPClientManager class constructor
   - Implement connect() method: create transport, create client, call client.connect()
   - Implement disconnect() method: call client.close(), update storage
   - Implement getClient() and isConnected()
   - Test basic connection to a mock HTTP server

5. **Reconnection Logic** (Reliability)

   - In MCPClientManager, implement reconnect() with exponential backoff
   - Add reconnectTimers Map to track timers
   - Implement setupReconnectionHandler() to listen for disconnect events
   - Implement clearReconnectionTimer()
   - Add retryCount and maxRetries logic
   - Test reconnection with a server that goes offline

6. **Background Integration** (Command Routing)

   - Modify src/background.js: import MCPClientManager and MCPRegistry
   - In chrome.runtime.onInstalled: instantiate MCPClientManager and MCPRegistry
   - Load servers from storage and auto-connect to each
   - Implement handleToolExecution(parsed) function
   - Implement handleResourceAccess(parsed) function
   - Implement handlePromptInvocation(parsed) function
   - Implement handleServerManagement(parsed) function
   - Update chrome.omnibox.onInputEntered to route based on parsed.type

7. **Prompt Handler Enhancement** (NL Parsing)

   - Modify src/prompt-handler.js
   - Update buildSystemPrompt() to call registry.getAllForPrompt()
   - Format MCP tools with their input schemas
   - Add examples for tool, resource, prompt commands
   - Update parseCommand() to detect command types (tool/resource/prompt/register)
   - Add server hint extraction from user input
   - Add parameter validation against MCP schemas
   - Test parsing with various command inputs

8. **Options Page UI** (User Management Interface)

   - Create src/options/options.html with semantic HTML
   - Add server list container (table or cards)
   - Add "Add Server" form with name, URL, description fields
   - Add connection status indicators (colored dots or badges)
   - Create src/options/options.css with modern styling
   - Style status indicators (green=connected, red=disconnected, yellow=error)
   - Style buttons and form elements
   - Create src/options/options.js
   - Implement loadServerList() to populate UI from storage
   - Implement handleServerFormSubmit() for adding servers
   - Add event listeners for delete buttons
   - Add chrome.storage.onChanged listener for real-time updates

9. **Resource Renderer** (Content Display)

   - Create src/resource-renderer.js
   - Implement renderResource() dispatcher function
   - Implement handleHTMLResource() with CSP enforcement
   - Implement handleJSONResource() with pretty-printing
   - Implement handleTextResource() for plain text
   - Implement handleMarkdownResource() with basic conversion
   - Implement createSandboxedHTML() to generate iframe wrapper
   - Implement applyCSPPolicy() to add meta tags
   - Create src/renderer/resource-viewer.html template
   - Create src/renderer/resource-viewer.js for client-side rendering
   - Test rendering with mock resources of each type

10. **Server Registration via Omnibox** (Convenience Feature)
    - In src/prompt-handler.js, add "register" command
    - - Add "register" command detection in parseCommand()

- Implement URL validation and parsing
- Add server name extraction
- Connect to storage layer for persistence
- Add feedback notifications

11. **Testing and Refinement** (Quality Assurance)

- Create simple test MCP server
- Test all command types with test server
- Test error scenarios and edge cases
- Test reconnection logic
- Test options page CRUD operations
- Test resource rendering for all MIME types
- Verify CSP enforcement

12. **Documentation and Polish** (User Experience)

- Update README.md with MCP client usage
- Add examples for server registration
- Document supported resource MIME types
- Add troubleshooting guide for connection issues
- Add screenshots of options page
