const STORAGE_KEY = "darkDocsEnabled";
const DOCS_URL_PREFIX = "https://docs.google.com/document/";

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(STORAGE_KEY);

  if (typeof stored[STORAGE_KEY] !== "boolean") {
    await chrome.storage.local.set({ [STORAGE_KEY]: false });
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id || !tab.url?.startsWith(DOCS_URL_PREFIX)) {
    return;
  }

  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const enabled = !Boolean(stored[STORAGE_KEY]);

  await chrome.storage.local.set({ [STORAGE_KEY]: enabled });

  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: "DARK_DOCS_STATE_CHANGED",
      enabled
    });
  } catch (_error) {
    // The content script will read storage when the page finishes loading.
  }
});
