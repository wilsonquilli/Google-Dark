<p align="center">
  <img src="icons/extension-logo.webp" alt="Google Dark logo" width="140">
</p>

<h1 align="center">Google Dark</h1>

<p align="center"><strong>A Red & Black Dark Mode Extension for Google Workspace</strong></p>

<!--
  DEMO: replace screenshots/demo.gif with your own screen recording.
  Option 1 (GIF): save it as screenshots/demo.gif and nothing else needs to change.
  Option 2 (video): on GitHub, edit this README in the browser and drag your .mp4
  into the editor; GitHub uploads it and inserts a link. Put that link here,
  on its own line, in place of the <img> below.
-->
<p align="center">
  <img src="screenshots/demo.gif" alt="Google Dark switching a Google Doc from light to red and black" width="900">
</p>

Have you ever been working late at night in Google Docs, Slides, or another Google application, only to be greeted by an unexpected blast of bright white light? Beyond being distracting, these sudden brightness changes can make working in low-light environments uncomfortable.

**Google Dark** is a browser extension designed to address this problem by transforming supported Google applications into a sleek **red-and-black interface**. It provides a more comfortable, visually consistent experience for nighttime productivity while offering an alternative aesthetic to Google's traditional interface.

## Before & After

| Before | After |
|---|---|
| ![Google Docs in its normal light theme](screenshots/Before.png) | ![The same Google Doc with Google Dark on: black page, white text, red outlines and accents](screenshots/After.png) |

## Features

- **Red & Black Theme:** Replaces traditional bright interfaces with a dark color scheme featuring red and black accents.
- **Nighttime Productivity:** Helps create a more comfortable visual experience when working in low-light environments.
- **Google Workspace Integration:** Extends the theme across multiple commonly used Google applications.
- **Consistent Experience:** Provides a unified appearance across supported platforms.

## Supported Applications

Google Dark currently supports the following Google applications:

| Application | Support |
|---|---|
| Google Docs | ✅ |
| Google Slides | ✅ |
| Google Classroom | ✅ |
| Google Drive | ✅ |
| Gmail | ✅ |
| Google Sheets | ✅ |

> **Disclaimer:** Compatibility is currently limited to the applications listed above. Not all Google applications or interface elements may be fully supported.

## Installation

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome (or any Chromium browser such as Edge or Brave).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select this folder.

## Usage

- **Click the Google Dark icon** in the toolbar, press **Alt+Shift+D**, or click the floating **Dark: ON/OFF** button on the page. One click switches every supported app, in every open tab.
- **Drag the floating button** anywhere. Its position is remembered for each app.
- **Right-click the toolbar icon** to choose which apps Google Dark applies to, or to hide the floating button.
- **Google Slides:** the editor turns red & black, but your slides keep their real colors so you still see what your audience will see. While presenting, the deck is shown exactly as-is.
- **Photos, videos, avatars and thumbnails** keep their real colors.
- **Printing and PDF export** are never affected.
- Use each app's normal light theme: Google Dark turns it red & black. (Google's own dark themes would be flipped to light.)

## Technology Stack

| Layer | Technology | Used for |
|---|---|---|
| Platform | **Chrome Extensions, Manifest V3** | Runs in Chrome and other Chromium browsers (Edge, Brave, Opera) |
| Logic | **JavaScript (ES2020+)**, no frameworks or build step | Content scripts, background service worker |
| Styling | **CSS3** | The red & black engine and per-app touches |
| Browser APIs | `chrome.storage` (sync + local) | Remembers the on/off switch and per-app choices across devices, and the button position |
| | `chrome.action`, `chrome.contextMenus`, `chrome.commands` | Toolbar icon and badge, right-click menu, Alt+Shift+D shortcut |
| | `chrome.tabs`, `chrome.runtime` | Per-app toolbar icons, keeping every open tab in sync |
| Web platform | CSS `filter` (`invert()` + `hue-rotate()`) | Turns Google's whites black and its blues red, without relying on Google's class names |
| | Popover API (browser top layer) | Draws the red logos at full brightness, outside the page filter |
| | Canvas 2D API (`drawImage` + `ctx.filter`) | Keeps pictures in Google Docs in their real colors |
| | `MutationObserver`, `elementsFromPoint`, Fullscreen API | Follows Google's live page changes, spots photo/video previews and slideshows |
| | `localStorage` | Applies the theme before the page first paints, so there's no white flash |

**How the pieces fit:**

- `src/content.js` runs in every supported Google app. It turns the theme on or off, keeps tabs in sync, draws the floating button and the red logo, and steps aside while photos and videos are open.
- `src/docs-images.js` runs inside Google Docs' own page so pictures drawn on the document canvas keep their real colors.
- `src/background.js` is the service worker behind the toolbar icon, the keyboard shortcut and the right-click menu.
- `css/engine.css` is the shared red & black engine; `css/docs.css`, `css/slides.css`, `css/gmail.css` and `css/classroom.css` add small per-app touches.

## Feedback & Support

Encountered a bug, have a suggestion, or want to request a new feature? Feedback and contributions are welcome!

**Contact:** [wilo240105@gmail.com](mailto:wilo240105@gmail.com)

---

*Google Dark is an independently developed browser extension and is not affiliated with, endorsed by, or officially associated with Google.*