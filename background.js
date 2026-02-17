// Track the last active non-extension tab for capture from app page
let lastActiveTabId = null;

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url && !tab.url.startsWith('chrome-extension://')) {
      lastActiveTabId = activeInfo.tabId;
    }
  } catch {}
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'captureTab') {
    handleCapture(sender).then(sendResponse);
    return true; // async response
  }
  if (msg.type === 'openFullPage') {
    const url = chrome.runtime.getURL('app.html');
    chrome.tabs.create({ url });
  }
});

async function handleCapture(sender) {
  try {
    const senderTab = sender.tab;
    const isPopup = !senderTab; // popup has no tab

    if (isPopup) {
      // From popup: capture the active tab in current window
      const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
      return { success: true, dataUrl };
    } else {
      // From app page: capture the last known non-extension tab
      if (!lastActiveTabId) {
        return { success: false, error: 'キャプチャ対象のタブがありません。先にWebページのタブを開いてください。' };
      }
      try {
        const tab = await chrome.tabs.get(lastActiveTabId);
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        return { success: true, dataUrl };
      } catch {
        return { success: false, error: 'タブのキャプチャに失敗しました。対象タブがアクティブか確認してください。' };
      }
    }
  } catch (e) {
    return { success: false, error: e.message };
  }
}
