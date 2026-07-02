chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_INFO') {
    fetch('http://localhost:9876/info')
      .then(res => {
        if (!res.ok) throw new Error('Status ' + res.status);
        return res.json();
      })
      .then(data => sendResponse({ success: true, data }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keep message channel open for async response
  }

  if (request.type === 'RECORD_ACTION') {
    fetch('http://localhost:9876/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: request.action,
        actionType: request.actionType || 'act',
        extraData: request.extraData
      })
    })
      .then(res => {
        if (!res.ok) throw new Error('Status ' + res.status);
        return res.json();
      })
      .then(data => sendResponse({ success: true, data }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keep message channel open for async response
  }

  if (request.type === 'CAPTURE_SCREENSHOT') {
    chrome.tabs.captureVisibleTab(null, { format: 'png', quality: 80 }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
        return;
      }
      sendResponse({ success: true, dataUrl });
    });
    return true; // Keep message channel open for async response
  }

  if (request.type === 'RECORD_AI_DIFF') {
    fetch('http://localhost:9876/ai-record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        beforeScreenshot: request.beforeScreenshot,
        afterScreenshot: request.afterScreenshot,
        x: request.x,
        y: request.y,
        viewportWidth: request.viewportWidth,
        viewportHeight: request.viewportHeight,
        devicePixelRatio: request.devicePixelRatio || 1
      })
    })
      .then(res => {
        if (!res.ok) throw new Error('Status ' + res.status);
        return res.json();
      })
      .then(data => sendResponse({ success: true, description: data.description, code: data.code }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keep message channel open for async response
  }

  if (request.type === 'RECORD_PAGE_CONTEXT') {
    chrome.tabs.captureVisibleTab(null, { format: 'png', quality: 80 }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
        return;
      }

      fetch('http://localhost:9876/ai-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenshot: dataUrl
        })
      })
        .then(res => {
          if (!res.ok) throw new Error('Status ' + res.status);
          return res.json();
        })
        .then(data => sendResponse({ success: true }))
        .catch(err => sendResponse({ success: false, error: err.message }));
    });
    return true;
  }
});
