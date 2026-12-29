const DEFAULTS = {
  enabled: false,
  apps: { docs: true, sheets: true, slides: true, gmail: true, drive: true, classroom: true },
  showButton: true
};

const APPS = [
  ["docs", "Google Docs"],
  ["sheets", "Google Sheets"],
  ["slides", "Google Slides"],
  ["gmail", "Gmail"],
  ["drive", "Google Drive"],
  ["classroom", "Google Classroom"]
];

function detectApp(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (_error) {
    return null;
  }
  const { hostname, pathname } = parsed;
  if (hostname === "docs.google.com") {
    if (pathname.startsWith("/document")) return "docs";
    if (pathname.startsWith("/spreadsheets")) return "sheets";
    if (pathname.startsWith("/presentation")) return "slides";
    return null;
  }
  if (hostname === "mail.google.com") return "gmail";
  if (hostname === "drive.google.com") return "drive";
  if (hostname === "classroom.google.com") return "classroom";
  return null;
}

async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  return {
    enabled: Boolean(stored.enabled),
    apps: { ...DEFAULTS.apps, ...(stored.apps || {}) },
    showButton: stored.showButton !== false
  };
}

async function toggle(tab) {
  const settings = await getSettings();
  const enabled = !settings.enabled;
  const app = tab?.url ? detectApp(tab.url) : null;
  const apps = enabled && app ? { ...settings.apps, [app]: true } : settings.apps;
  await chrome.storage.sync.set({ enabled, apps });
}

function iconPaths(app) {
  const name = app || "extension-logo";
  return {
    16: `icons/${name}-16.png`,
    32: `icons/${name}-32.png`,
    48: `icons/${name}-48.png`,
    128: `icons/${name}-128.png`
  };
}

async function refreshTab(tab) {
  if (!tab?.id) return;
  const app = tab.url ? detectApp(tab.url) : null;
  const settings = await getSettings();
  const on = Boolean(app) && settings.enabled && settings.apps[app] !== false;

  try {
    await chrome.action.setIcon({ tabId: tab.id, path: iconPaths(app) });
    await chrome.action.setBadgeText({ tabId: tab.id, text: on ? "ON" : "" });
    await chrome.action.setTitle({
      tabId: tab.id,
      title: app
        ? `Google Dark: ${on ? "on" : "off"} (click or Alt+Shift+D to toggle)`
        : "Google Dark: open Docs, Sheets, Slides, Gmail, Drive or Classroom"
    });
  } catch (_error) {
    //The tab was closed while we were updating it.
  }
}

async function refreshAllTabs() {
  await chrome.action.setBadgeBackgroundColor({ color: "#c8102e" });
  await chrome.action.setBadgeTextColor?.({ color: "#ffffff" });
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(refreshTab));
}

async function buildMenu() {
  const settings = await getSettings();
  await chrome.contextMenus.removeAll();

  chrome.contextMenus.create({ id: "apps-header", title: "Apply Google Dark to:", contexts: ["action"], enabled: false });
  for (const [id, title] of APPS) {
    chrome.contextMenus.create({
      id: `app:${id}`,
      title,
      type: "checkbox",
      checked: settings.apps[id] !== false,
      contexts: ["action"]
    });
  }
  chrome.contextMenus.create({ id: "sep", type: "separator", contexts: ["action"] });
  chrome.contextMenus.create({
    id: "showButton",
    title: "Show floating on-page button",
    type: "checkbox",
    checked: settings.showButton,
    contexts: ["action"]
  });
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  const settings = await getSettings();
  if (info.menuItemId === "showButton") {
    await chrome.storage.sync.set({ showButton: Boolean(info.checked) });
    return;
  }
  if (typeof info.menuItemId === "string" && info.menuItemId.startsWith("app:")) {
    const id = info.menuItemId.slice(4);
    await chrome.storage.sync.set({ apps: { ...settings.apps, [id]: Boolean(info.checked) } });
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const legacy = await chrome.storage.local.get("darkDocsEnabled");
  const current = await chrome.storage.sync.get("enabled");
  if (typeof current.enabled !== "boolean") {
    await chrome.storage.sync.set({ enabled: legacy.darkDocsEnabled === true });
  }
  if ("darkDocsEnabled" in legacy) await chrome.storage.local.remove("darkDocsEnabled");

  await buildMenu();
  await refreshAllTabs();
});

chrome.runtime.onStartup.addListener(async () => {
  await buildMenu();
  await refreshAllTabs();
});

chrome.action.onClicked.addListener((tab) => {
  void toggle(tab);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "toggle-dark") return;
  const target = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  await toggle(target);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  void refreshAllTabs();
  if (changes.apps || changes.showButton) void buildMenu();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === "loading") void refreshTab(tab);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    void refreshTab(await chrome.tabs.get(tabId));
  } catch (_error) {
    //Tab vanished.
  }
});
