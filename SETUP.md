# Setup Instructions

## Quick Start

1. **Install Dependencies**

   ```bash
   npm install
   ```

2. **Build the Extension**

   ```bash
   npm run build
   ```

3. **Load the Extension**

   - Open Chrome and navigate to chrome://extensions/
   - Enable "Developer mode" (toggle in top right)
   - Click "Load unpacked"
   - Select the `dist` directory (not the root directory)

4. **Enable Chrome Prompt API**

   The Chrome Prompt API is experimental. You need to:

   - Use Chrome 129 or later
   - Enable the API (it may be available by default in Dev/Canary builds)
   - If not available, you may need to:
     - Enable the flag at `chrome://flags/#optimization-guide-on-device-model`
     - Or join the origin trial at https://developer.chrome.com/origintrials/

5. **Add an Icon (Optional)**

   The extension references `icon.png` for notifications. To add one:

   - Create or download a 128x128 PNG icon
   - Save it as `icon.png` in the extension root directory
   - Optionally, add icon definitions to manifest.json:
     ```json
     "icons": {
       "16": "icon.png",
       "48": "icon.png",
       "128": "icon.png"
     }
     ```

## Testing the Extension

1. **Check Service Worker**

   - Go to `chrome://extensions/`
   - Find "Omnibox Command Extension"
   - Click "service worker" to open DevTools
   - Look for "Prompt API session initialized" in console

2. **Test Command Parsing**

   - Click in the address bar
   - Type `@` and press space
   - Type: `figma open document TestDoc`
   - You should see a suggestion showing the parsed command
   - Press Enter to execute

3. **Expected Behavior**
   - The LLM parses your command
   - A suggestion shows what will be executed
   - Pressing Enter executes the command
   - A notification confirms the action
   - For Figma commands, a new tab opens

## Troubleshooting

### "Chrome Prompt API not available"

**Solution 1: Check Chrome Version**

```bash
# Open chrome://version/ and ensure version >= 129
```

**Solution 2: Enable the API**

- Go to `chrome://flags/#optimization-guide-on-device-model`
- Set to "Enabled"
- Restart Chrome

**Solution 3: Download the Model**

- The API may need to download the language model
- Check the service worker console for download status
- Wait for the download to complete

### Commands Not Working

**Check Console Logs:**

1. Open the service worker DevTools
2. Type a command in the omnibox
3. Look for:
   - "LLM Response:" - Shows what the AI returned
   - Parsing errors
   - Execution errors

**Common Issues:**

- The LLM may need more specific instructions
- Check that your command matches the available providers
- Verify the schema in `commands.js` matches your input

### No Suggestions Appearing

- Ensure you typed `@` followed by a space
- Check that the service worker is running
- Look for errors in the service worker console

## Development Tips

### Adding Commands

Edit `commands.js`:

```javascript
export const commands = {
  yourProvider: {
    yourCommand: {
      description: "What this command does",
      inputSchema: z.object({
        param1: z.string(),
      }),
      exec: async (params) => {
        // Your implementation
        return { success: true, message: "Done!" };
      },
    },
  },
};
```

The LLM automatically learns about new commands from their descriptions.

### Debugging AI Responses

The system prompt in `prompt-handler.js` teaches the LLM about available commands. If the LLM isn't parsing correctly:

1. Check the system prompt includes your command
2. Add more examples to the prompt
3. Make command descriptions more specific
4. Adjust the JSON schema format

### Testing Without AI

For testing without the Prompt API, you can modify `parseCommand` in `prompt-handler.js` to return mock responses:

```javascript
export async function parseCommand(userInput) {
  // Mock response for testing
  return {
    provider: "figma",
    command: "open",
    params: { documentName: "TestDoc" },
  };
}
```

## Next Steps

1. Test the basic Figma commands
2. Add your own custom commands
3. Extend the exec functions to use real APIs
4. Consider adding browser automation with Puppeteer

## Support

For issues with:

- **Chrome Prompt API**: Check Chrome developer documentation
- **Extension bugs**: Review the console logs in service worker DevTools
- **Command execution**: Check the implementation in `commands.js`
