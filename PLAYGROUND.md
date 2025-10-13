# MCP Command Playground

The MCP Command Playground is a comprehensive interface for viewing and debugging all command outputs from the Omnibox MCP Extension.

## Features

### 🎮 Persistent Tab Management

- **Single Tab Design**: All command results are displayed in one persistent playground tab
- **Auto-Focus**: When a command is executed, the playground tab automatically opens or focuses
- **Accumulative Display**: Results stack chronologically (newest at top) for easy tracking

### 📊 Result Display

Each result card shows:

- **Type Badge**: Tool, Resource, or Prompt
- **Command Name**: The executed command
- **Timestamp**: When the command was run
- **MIME Type**: Content type of the result
- **Expand/Collapse**: Toggle to view full content
- **Delete**: Remove individual results

### 🔍 Filtering and Search

- **Filter by Type**: Show only Tools, Resources, or Prompts
- **Search**: Find results by command name
- **Statistics**: See total result count

### 📋 JSON Viewer

For JSON results, the playground provides two viewing modes:

#### Raw JSON

- Syntax highlighted JSON display
- Formatted with proper indentation
- Copy-friendly format

#### Generated UI (Schema-Based)

The playground automatically detects the JSON structure and generates appropriate UI:

- **Arrays of Objects** → Interactive data tables with sortable columns
- **Objects** → Property grids with labels and values
- **Nested Structures** → Expandable tree views
- **Arrays of Primitives** → Clean list views
- **Special Values** → URLs, dates, booleans rendered with appropriate formatting

### 🌐 HTML Content Display

#### Standard HTML (text/html)

- Rendered in sandboxed iframe
- Prevents security issues with CSP
- Full styling and interactivity preserved

#### Skybridge Protocol (text/html+skybridge)

For content using the Skybridge protocol:

- **window.openai API**: Full implementation of OpenAI Apps SDK interface
- **Theme Detection**: Automatic light/dark mode based on system preferences
- **Device Detection**: Mobile/tablet/desktop responsive
- **State Persistence**: Widget state saved across sessions
- **MCP Tool Calling**: Skybridge apps can call MCP tools directly

## Skybridge API

The playground includes a clean-room implementation of the `window.openai` namespace:

### Available APIs

```javascript
// Call MCP tools
await window.openai.callTool(toolName, args);

// Send follow-up messages
await window.openai.sendFollowUpMessage({ prompt: "..." });

// Open external links
window.openai.openExternal({ href: "https://..." });

// Request display mode changes
await window.openai.requestDisplayMode({ mode: "fullscreen" });

// Persist widget state
await window.openai.setWidgetState(state);
```

### Globals

```javascript
window.openai.theme; // "light" | "dark"
window.openai.userAgent; // Device capabilities
window.openai.locale; // Browser locale
window.openai.maxHeight; // Available height
window.openai.displayMode; // Current display mode
window.openai.toolInput; // Input parameters
window.openai.toolOutput; // Result data
window.openai.widgetState; // Persistent state
```

### Events

```javascript
// Listen for global changes
window.addEventListener("openai:set_globals", (event) => {
  console.log("Changed:", event.detail.globals);
});
```

## Storage

Results are persisted using `chrome.storage.sync`:

- **Maximum**: 50 results (automatically trimmed)
- **Quota Management**: Automatic size checking and reduction
- **Sync Across Devices**: Results sync if Chrome sync is enabled
- **Clear All**: Option to clear history completely

## Usage

1. **Execute a Command**: Use the omnibox (`mcp` keyword) to run any command
2. **View in Playground**: The playground tab opens automatically with the result
3. **Explore Results**: Expand cards to view content, toggle JSON views, filter/search
4. **Manage Results**: Delete individual results or clear all history

## Architecture

### Key Components

- **PlaygroundManager** (`src/playground-manager.js`): Manages tab lifecycle
- **Playground UI** (`src/playground/playground.js`): Client-side rendering
- **Storage** (`src/playground-storage.js`): Persistent result management
- **JSON UI Generator** (`src/json-ui-generator.js`): Schema-based UI generation
- **Skybridge API** (`src/skybridge/skybridge-api.js`): window.openai implementation

### Data Flow

```
Command Execution (Omnibox)
         ↓
Background Script (background.js)
         ↓
PlaygroundManager.addResult()
         ↓
Opens/Focuses Playground Tab
         ↓
Sends Result via Chrome Message API
         ↓
Playground UI Receives & Displays
         ↓
Saves to chrome.storage.sync
```

## Keyboard Shortcuts

- **Click Header**: Toggle expand/collapse
- **Delete Button**: Remove result
- **Search Box**: Filter results by command name

## Browser Support

- **Minimum Chrome Version**: 129
- **Required Permissions**:
  - `tabs` - Tab management
  - `storage` - Result persistence
  - `notifications` - Error notifications (fallback)

## Dark Mode

The playground automatically adapts to system dark mode preferences:

- Detected via `prefers-color-scheme` media query
- Applied to all UI elements
- Synced to Skybridge apps via `window.openai.theme`

## Troubleshooting

### Results Not Appearing

- Check that playground tab is not manually closed during command execution
- Verify chrome.storage.sync is not at quota limit
- Check browser console for errors

### JSON UI Not Generating

- Verify JSON is valid
- Check browser console for schema detection errors
- Fall back to Raw JSON view

### Skybridge Apps Not Working

- Ensure content has `text/html+skybridge` MIME type
- Check that skybridge-api.js is loading in iframe
- Verify MCP tools are available in registry

## Future Enhancements

Possible improvements:

- Export results to JSON/CSV
- Keyboard shortcuts for navigation
- Result comparison mode
- Advanced JSON path filtering
- Performance metrics
- Result sharing via URL

## Security

- All HTML content rendered in sandboxed iframes
- CSP policies enforced
- No eval() or unsafe inline scripts
- External links open in new tabs
- XSS protection via HTML escaping
