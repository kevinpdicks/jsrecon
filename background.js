// JSRecon - Background Script
// Captures response headers per tab for backend framework detection

const tabHeaders = {};

browser.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.type !== "main_frame") return;

    const tabId = details.tabId;
    const headers = {};

    for (const header of details.responseHeaders) {
      headers[header.name.toLowerCase()] = header.value;
    }

    tabHeaders[tabId] = {
      headers,
      url: details.url,
      capturedAt: Date.now()
    };

    // Store in session storage for popup to retrieve
    browser.storage.session?.set({ [`headers_${tabId}`]: tabHeaders[tabId] }).catch(() => {
      // Fallback: store in local storage with TTL
      browser.storage.local.set({ [`headers_${tabId}`]: tabHeaders[tabId] });
    });
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders"]
);

// Clean up when tab is closed
browser.tabs.onRemoved.addListener((tabId) => {
  delete tabHeaders[tabId];
  browser.storage.local.remove(`headers_${tabId}`);
});

// Message handler — handles requests from both popup and devtools panel
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {

  // Header data
  if (message.type === "GET_HEADERS") {
    const tabId = message.tabId;
    const data = tabHeaders[tabId];
    if (data) {
      sendResponse({ success: true, data });
    } else {
      browser.storage.local.get(`headers_${tabId}`).then((result) => {
        sendResponse({ success: true, data: result[`headers_${tabId}`] || null });
      });
      return true;
    }
  }

  // Tab info — devtools panel cannot use browser.tabs directly
  if (message.type === "GET_TAB_INFO") {
    browser.tabs.get(message.tabId).then((tab) => {
      sendResponse({ url: tab.url, title: tab.title });
    }).catch(() => sendResponse({ url: null, title: null }));
    return true;
  }

  // Run content script detection in tab
  if (message.type === "RUN_DETECTION_IN_TAB") {
    const tabId = message.tabId;
    browser.tabs.sendMessage(tabId, { type: "RUN_DETECTION" })
      .then((response) => {
        const result = Array.isArray(response) ? response[0]?.result : response?.result;
        sendResponse({ result: result || null });
      })
      .catch(() => {
        browser.tabs.executeScript(tabId, { file: "/content.js" })
          .then(() => browser.tabs.sendMessage(tabId, { type: "RUN_DETECTION" }))
          .then((response) => {
            const result = Array.isArray(response) ? response[0]?.result : response?.result;
            sendResponse({ result: result || null });
          })
          .catch(() => sendResponse({ result: null }));
      });
    return true;
  }

  // Open URL in new tab — devtools panel cannot use browser.tabs.create
  if (message.type === "OPEN_TAB") {
    browser.tabs.create({ url: message.url });
    sendResponse({ success: true });
  }

  return false;
});
