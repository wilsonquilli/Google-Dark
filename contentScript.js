(() => {
  const STORAGE_KEY = "darkDocsEnabled";
  const ROOT_ATTR = "data-dark-docs";
  const BUTTON_ID = "dark-docs-toggle-button";

  let enabled = false;
  let bodyObserver = null;
  let extensionAlive = true;

  safeAddRuntimeListeners();
  initialize();

  function safeAddRuntimeListeners() {
    try {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message?.type !== "DARK_DOCS_STATE_CHANGED") {
          return;
        }

        enabled = Boolean(message.enabled);
        applyMode();
        sendResponse?.({ ok: true });
      });

      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !changes[STORAGE_KEY]) {
          return;
        }

        enabled = Boolean(changes[STORAGE_KEY].newValue);
        applyMode();
      });
    } catch (_error) {
      extensionAlive = false;
    }
  }

  async function initialize() {
    await waitForBody();

    enabled = await getSavedMode();

    injectToggleButton();
    applyMode();
    keepButtonMounted();
  }

  function waitForBody() {
    if (document.body) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      document.addEventListener("DOMContentLoaded", resolve, { once: true });
    });
  }

  function getSavedMode() {
    return new Promise((resolve) => {
      try {
        if (!extensionAlive || !chrome?.storage?.local) {
          resolve(false);
          return;
        }

        chrome.storage.local.get([STORAGE_KEY], (result) => {
          if (chrome.runtime.lastError) {
            extensionAlive = false;
            resolve(false);
            return;
          }

          resolve(Boolean(result?.[STORAGE_KEY]));
        });
      } catch (_error) {
        extensionAlive = false;
        resolve(false);
      }
    });
  }

  function setSavedMode(value) {
    return new Promise((resolve) => {
      try {
        if (!extensionAlive || !chrome?.storage?.local) {
          resolve(false);
          return;
        }

        chrome.storage.local.set({ [STORAGE_KEY]: value }, () => {
          if (chrome.runtime.lastError) {
            extensionAlive = false;
            resolve(false);
            return;
          }

          resolve(true);
        });
      } catch (_error) {
        extensionAlive = false;
        resolve(false);
      }
    });
  }

  async function toggleDarkDocs() {
    enabled = !enabled;

    applyMode();

    const saved = await setSavedMode(enabled);

    if (!saved) {
      updateButtonState("Reload extension/tab");
    }
  }

  function applyMode() {
    document.documentElement.toggleAttribute(ROOT_ATTR, enabled);
    document.body?.toggleAttribute(ROOT_ATTR, enabled);
    updateButtonState();
  }

  function injectToggleButton() {
    if (!document.body) {
      return;
    }

    let button = document.getElementById(BUTTON_ID);

    if (!button) {
      button = document.createElement("button");
      button.id = BUTTON_ID;
      button.type = "button";
      button.setAttribute("aria-label", "Toggle Dark Docs");
      button.addEventListener("click", () => {
        void toggleDarkDocs();
      });
    }

    if (button.parentElement !== document.body) {
      document.body.appendChild(button);
    }

    updateButtonState();
  }

  function updateButtonState(customText) {
    const button = document.getElementById(BUTTON_ID);

    if (!button) {
      return;
    }

    button.textContent = customText || (enabled ? "Dark Docs: ON" : "Dark Docs: OFF");
    button.setAttribute("aria-pressed", String(enabled));
    button.title = enabled
      ? "Click to turn Dark Docs off"
      : "Click to turn Dark Docs on";
  }

  function keepButtonMounted() {
    if (bodyObserver || !document.body) {
      return;
    }

    bodyObserver = new MutationObserver(() => {
      if (!document.getElementById(BUTTON_ID)) {
        injectToggleButton();
        applyMode();
      }
    });

    bodyObserver.observe(document.body, { childList: true });
  }
})();