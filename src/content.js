(() => {
  if (window.__googleDark) return;
  window.__googleDark = true;

  const ATTR = "data-google-dark";
  const APP_ATTR = "data-gd-app";
  const NATIVE_ATTR = "data-gd-native-dark";
  const BUTTON_ID = "google-dark-toggle";
  const CACHE_KEY = "google-dark-cache";
  const MEDIA_ATTR = "data-gd-media-view";

  const DEFAULTS = {
    enabled: false,
    apps: { docs: true, sheets: true, slides: true, gmail: true, drive: true, classroom: true },
    showButton: true
  };

  const APP_NAMES = {
    docs: "Docs", sheets: "Sheets", slides: "Slides",
    gmail: "Gmail", drive: "Drive", classroom: "Classroom"
  };

  const app = detectApp(location);
  if (!app) return;

  let settings = readCache() || DEFAULTS;
  let nativeDark = false;
  let mediaView = app === "drive" && location.pathname.startsWith("/file/");
  let logos = [];
  let logoOverlay = null;
  let alive = true;

  document.documentElement.setAttribute(APP_ATTR, app);
  render();

  loadSettings().then((loaded) => {
    settings = loaded;
    writeCache();
    render();
  });

  listen();
  whenBodyReady(() => {
    mountButton();
    render();
    watchForNativeDark();
    watchPage();
  });

  function detectApp({ hostname, pathname }) {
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

  function normalize(raw) {
    return {
      enabled: typeof raw?.enabled === "boolean" ? raw.enabled : DEFAULTS.enabled,
      apps: { ...DEFAULTS.apps, ...(raw?.apps || {}) },
      showButton: typeof raw?.showButton === "boolean" ? raw.showButton : DEFAULTS.showButton
    };
  }

  function loadSettings() {
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.get(DEFAULTS, (stored) => {
          if (chrome.runtime.lastError) return resolve(settings);
          resolve(normalize(stored));
        });
      } catch (_error) {
        alive = false;
        resolve(settings);
      }
    });
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? normalize(JSON.parse(raw)) : null;
    } catch (_error) {
      return null;
    }
  }

  function writeCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(settings));
    } catch (_error) {
      //Storage blocked: we simply fall back to chrome.storage on the next load.
    }
  }

  function listen() {
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "sync") return;
        const next = { ...settings };
        for (const key of Object.keys(DEFAULTS)) {
          if (changes[key]) next[key] = changes[key].newValue;
        }
        settings = normalize(next);
        writeCache();
        render();
      });
    } catch (_error) {
      alive = false;
    }
  }

  function toggle() {
    const enabled = !settings.enabled;
    const apps = enabled ? { ...settings.apps, [app]: true } : settings.apps;
    settings = normalize({ ...settings, enabled, apps });
    writeCache();
    render();

    try {
      chrome.storage.sync.set({ enabled, apps }, () => {
        if (chrome.runtime.lastError) showStale();
      });
    } catch (_error) {
      alive = false;
      showStale();
    }
  }

  function isOn() {
    return settings.enabled && settings.apps[app] !== false;
  }

  function render() {
    const root = document.documentElement;
    root.toggleAttribute(ATTR, isOn() && !nativeDark && !mediaView);
    root.toggleAttribute(NATIVE_ATTR, isOn() && nativeDark);
    root.toggleAttribute(MEDIA_ATTR, isOn() && mediaView);
    updateButton();
    if (document.body) placeLogo();
  }

  function watchForNativeDark() {
    const check = () => {
      const wasDark = nativeDark;
      nativeDark = pageIsNativelyDark();
      if (wasDark !== nativeDark) render();
    };
    check();
    window.addEventListener("load", check, { once: true });
    [1500, 4000, 9000].forEach((ms) => setTimeout(check, ms));
    window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => setTimeout(check, 500));
  }

  function pageIsNativelyDark() {
    const points = [
      [0.5, 0.5], [0.3, 0.6], [0.7, 0.4]
    ];
    let dark = 0;
    let light = 0;
    for (const [fx, fy] of points) {
      const luminance = backgroundLuminanceAt(innerWidth * fx, innerHeight * fy);
      if (luminance === null) continue;
      if (luminance < 0.2) dark += 1;
      else light += 1;
    }
    return dark > light;
  }

  function backgroundLuminanceAt(x, y) {
    const stack = document.elementsFromPoint?.(x, y) || [];
    for (const el of stack) {
      if (el.id === BUTTON_ID || el.closest?.(`#${BUTTON_ID}`)) continue;
      const match = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (!match) continue;
      const [r, g, b, a = 1] = match.map(Number);
      if (a < 0.5) continue;
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    }
    return null;
  }

  const LOGO_WORDS = {
    docs: ["docs"], sheets: ["sheets"], slides: ["slides"],
    gmail: ["gmail"], drive: ["drive"], classroom: ["classroom"]
  }[app];
  const LOGO_LABELS = new RegExp(`^(google )?(${LOGO_WORDS.join("|")})( home)?$`, "i");
  function findLogos() {
    const editorLogos = [...document.querySelectorAll(".docs-branding-icon")]
      .filter((el) => el.getBoundingClientRect().width > 0);
    if (editorLogos.length) {
      logos = editorLogos;
      return;
    }
    if (logos.length && logos.every((el) => el.isConnected)) return;

    const found = new Set();
    const inHeader = (el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.top < 110 && rect.left < innerWidth / 2;
    };

    for (const img of document.querySelectorAll('img[src*="branding/product"], img[src*="logo_"], img[alt]')) {
      const src = (img.getAttribute("src") || "").toLowerCase();
      const alt = (img.getAttribute("alt") || "").trim();
      const bySrc = (src.includes("branding/product") || src.includes("logo_")) &&
        LOGO_WORDS.some((word) => src.includes(word));
      if ((bySrc || LOGO_LABELS.test(alt)) && inHeader(img)) found.add(img);
    }

    for (const link of document.querySelectorAll("a[aria-label], a[title], [role=banner] a")) {
      const label = (link.getAttribute("aria-label") || link.getAttribute("title") || "").trim();
      if (!LOGO_LABELS.test(label) || !inHeader(link)) continue;
      const graphic = link.querySelector("img, svg");
      if (graphic && inHeader(graphic)) found.add(graphic);
    }

    for (const el of found) {
      el.classList.add(el.tagName.toLowerCase() === "img" ? "gd-logo-img" : "gd-logo-svg");
    }
    logos = [...found];
  }

  const COVERS = '[role="menu"], [role="dialog"], [role="listbox"], [role="tooltip"], dialog, .goog-menu, .docs-material-menu, .jfk-bubble';

  function logoCovered(target, rect) {
    const stack = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    for (const el of stack) {
      if (el === target || target.contains(el) || el.contains(target)) return false;
      if (el.id !== "google-dark-logo" && el.closest(COVERS)) return true;
    }
    return false;
  }

  function placeLogo() {
    const target = logos.find((el) => el.isConnected && el.getBoundingClientRect().width > 4);
    const rect = target?.getBoundingClientRect();
    const show = Boolean(isOn() && !nativeDark && !mediaView && rect && rect.height > 4 &&
      rect.bottom > 0 && rect.top < innerHeight && !logoCovered(target, rect));

    if (!show) {
      if (logoOverlay?.matches(":popover-open")) logoOverlay.hidePopover();
      return;
    }

    if (!logoOverlay) {
      logoOverlay = document.createElement("div");
      logoOverlay.id = "google-dark-logo";
      logoOverlay.setAttribute("popover", "manual");
      logoOverlay.setAttribute("aria-hidden", "true");
    }
    if (logoOverlay.parentElement !== document.body) document.body.appendChild(logoOverlay);
    const size = Math.min(rect.width, rect.height);
    let image = "";
    try {
      image = `url("${chrome.runtime.getURL(`icons/${app}-128.png`)}")`;
    } catch (_error) {
      return; 
    }
    const style = {
      inset: "auto",
      left: `${rect.left}px`,
      top: `${rect.top + (rect.height - size) / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
      "background-image": image
    };
    for (const [prop, value] of Object.entries(style)) {
      logoOverlay.style.setProperty(prop, value, "important");
    }

    if (typeof logoOverlay.showPopover === "function" && !logoOverlay.matches(":popover-open")) {
      try {
        logoOverlay.showPopover();
      } catch (_error) {
        //Not attached yet; the next scan will retry.
      }
    }
  }

  function detectMediaView() {
    if (!["drive", "gmail", "classroom"].includes(app)) return false;

    if (app === "drive" && /^\/file\//.test(location.pathname)) return true;

    const viewport = innerWidth * innerHeight;
    const big = (el, share) => {
      const rect = el.getBoundingClientRect();
      const w = Math.min(rect.right, innerWidth) - Math.max(rect.left, 0);
      const h = Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0);
      if (w <= 0 || h <= 0 || w * h < viewport * share) return false;
      const style = getComputedStyle(el);
      return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0;
    };

    const centered = (el) => {
      const rect = el.getBoundingClientRect();
      const x = (rect.left + rect.right) / 2;
      return Math.abs(x - innerWidth / 2) < innerWidth * 0.2;
    };

    for (const video of document.querySelectorAll("video")) {
      if (big(video, 0.04)) return true;
    }
    for (const frame of document.querySelectorAll("iframe")) {
      const src = frame.getAttribute("src") || "";
      if (app === "drive" ? big(frame, 0.25) && centered(frame) : /youtube|\/videoplayback|\/preview|video/i.test(src) && big(frame, 0.12)) {
        return true;
      }
    }
    for (const img of document.querySelectorAll('[role="dialog"] img, img[src^="blob:"]')) {
      if (big(img, 0.2)) return true;
    }
    if (app === "drive") {
      for (const img of document.querySelectorAll("img")) {
        if (big(img, 0.35)) return true;
      }
    }
    return false;
  }

  function watchPage() {
    let queued = false;
    const scan = () => {
      queued = false;
      findLogos();
      const next = detectMediaView() || Boolean(document.fullscreenElement);
      if (next !== mediaView) {
        mediaView = next;
        render();
      }
      placeLogo();
    };
    const queue = () => {
      if (queued) return;
      queued = true;
      setTimeout(scan, 400);
    };
    scan();
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", queue);
    window.addEventListener("scroll", () => placeLogo(), { capture: true, passive: true });
    document.addEventListener("fullscreenchange", queue);
    document.addEventListener("click", queue, true);
  }

  function whenBodyReady(callback) {
    if (document.body) return callback();
    const observer = new MutationObserver(() => {
      if (document.body) {
        observer.disconnect();
        callback();
      }
    });
    observer.observe(document.documentElement, { childList: true });
  }

  function mountButton() {
    let button = document.getElementById(BUTTON_ID);
    if (!button) {
      button = document.createElement("button");
      button.id = BUTTON_ID;
      button.type = "button";
      button.innerHTML = '<span class="gd-dot" aria-hidden="true"></span><span class="gd-label"></span>';
      makeDraggable(button);
      restorePosition(button);
    }
    if (button.parentElement !== document.body) document.body.appendChild(button);

    new MutationObserver(() => {
      if (!button.isConnected) document.body?.appendChild(button);
    }).observe(document.body, { childList: true });
  }

  function updateButton(customText) {
    const button = document.getElementById(BUTTON_ID);
    if (!button) return;

    const on = isOn();
    const name = APP_NAMES[app];
    let label = on ? "Dark: ON" : "Dark: OFF";
    let title = on
      ? `Turn Google Dark off (Alt+Shift+D). Drag to move.`
      : `Turn Google Dark on (Alt+Shift+D). Drag to move.`;

    if (on && nativeDark) {
      label = "Dark: native";
      title = `${name} is already using Google's own dark theme. Switch ${name} to its light theme and Google Dark will apply red & black.`;
    }
    if (settings.enabled && settings.apps[app] === false) {
      title = `Google Dark is switched off for ${name} (right-click the toolbar icon to change). Click to turn it back on here.`;
    }

    button.querySelector(".gd-label").textContent = customText || label;
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", `Google Dark for ${name}: ${on ? "on" : "off"}`);
    button.title = title;
    button.hidden = !settings.showButton;
  }

  function showStale() {
    updateButton("Reload tab");
    const button = document.getElementById(BUTTON_ID);
    if (button) button.title = "Google Dark was updated or reloaded. Reload this tab to reconnect it.";
  }

  const POSITION_KEY = `google-dark-button-${app}`;
  const DEFAULT_POSITION = {
    gmail: { side: "left", x: 18, bottom: 18 },
    sheets: { side: "right", x: 18, bottom: 52 },
    drive: { side: "right", x: 18, bottom: 18 }
  }[app] || { side: "right", x: 18, bottom: 18 };

  function applyPosition(button, pos) {
    const x = `${Math.max(0, pos.x)}px`;
    button.style.setProperty("left", pos.side === "left" ? x : "auto", "important");
    button.style.setProperty("right", pos.side === "right" ? x : "auto", "important");
    button.style.setProperty("bottom", `${Math.max(0, pos.bottom)}px`, "important");
  }

  function restorePosition(button) {
    applyPosition(button, DEFAULT_POSITION);
    try {
      chrome.storage.local.get(POSITION_KEY, (stored) => {
        if (!chrome.runtime.lastError && stored?.[POSITION_KEY]) {
          applyPosition(button, clampPosition(stored[POSITION_KEY]));
        }
      });
    } catch (_error) {
    }
  }

  function clampPosition(pos) {
    return {
      side: pos.side === "left" ? "left" : "right",
      x: Math.min(Math.max(0, pos.x), innerWidth - 60),
      bottom: Math.min(Math.max(0, pos.bottom), innerHeight - 40)
    };
  }

  function makeDraggable(button) {
    let start = null;
    let moved = false;

    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const rect = button.getBoundingClientRect();
      start = { x: event.clientX, y: event.clientY, rect };
      moved = false;
      button.setPointerCapture(event.pointerId);
    });

    button.addEventListener("pointermove", (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      button.setAttribute("data-dragging", "");
      const left = start.rect.left + dx;
      const right = innerWidth - start.rect.right - dx;
      const pos = {
        side: left < right ? "left" : "right",
        x: left < right ? left : right,
        bottom: innerHeight - start.rect.bottom - dy
      };
      applyPosition(button, clampPosition(pos));
    });

    const finish = () => {
      if (!start) return;
      start = null;
      button.removeAttribute("data-dragging");
      if (!moved) return;
      const rect = button.getBoundingClientRect();
      const left = rect.left;
      const right = innerWidth - rect.right;
      const pos = clampPosition({
        side: left < right ? "left" : "right",
        x: left < right ? left : right,
        bottom: innerHeight - rect.bottom
      });
      try {
        chrome.storage.local.set({ [POSITION_KEY]: pos });
      } catch (_error) {
      }
    };

    button.addEventListener("pointerup", finish);
    button.addEventListener("pointercancel", finish);

    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (moved) {
        moved = false;
        return;
      }
      if (!alive) return showStale();
      toggle();
    });

    button.addEventListener("mousedown", (event) => event.stopPropagation());
  }
})();