console.log("Content script has started.")

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "MCP_WEBSITE_EVENT") {

    const targetOrigin = "http://localhost:3000";

    window.postMessage({
      source: "OMNIBOX_MCP",
      data: request.data
    }, targetOrigin);

    const event = new CustomEvent('extensionTriggeredEvent', {
      detail: {
        message: request.data,
        timestamp: Date.now()
      }
    });

    console.log('Sending event: ', event);
    window.dispatchEvent(event);
    console.log('Event sent');
    
    console.log('Event dispatched via message relay.');
  }
});

