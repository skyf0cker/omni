# inmo

A fast, Liquid Glass command palette for Chrome and Firefox — switch tabs, search bookmarks & full browsing history (by title or URL), and run browser actions with your keyboard.

> Forked from [Omni](https://github.com/alyssaxuu/omni) (MIT License).

## Install

### Chrome
1. Open `chrome://extensions/` and enable **Developer mode**.
2. Click **Load unpacked** and select the [`src/`](src/) folder.
3. *(Optional)* Customize the toggle shortcut at `chrome://extensions/shortcuts` (e.g. `⌘K` on macOS).

### Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `firefox/manifest.json`.

## Usage

### Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘⇧K` / `Ctrl+Shift+K` | Open / close inmo *(customizable in browser extension shortcuts)* |
| `⌃N` / `⌃P` / `↑` / `↓` / `Tab` | Navigate results (wraps around top & bottom) |
| `⏎` | Switch tab / open URL / run selected action |
| `⌘⏎` / `Ctrl⏎` | Open URL or web search in a new tab |
| `⌃X` | Close the selected open tab without leaving inmo |
| `Esc` | Close inmo |

### Search & Slash Filters

Start typing to filter open tabs, bookmarks, recent & live browsing history, and built-in actions — matching titles, hostnames, and full URLs.

- `/t` → `/tabs` — Filter open tabs
- `/b` → `/bookmarks` — Search bookmarks
- `/h` → `/history` — Search full browsing history
- `/a` → `/actions` — Filter browser actions
- `/r` → `/remove` — Close a tab or delete a bookmark

### Preferences

Click the gear icon in the top-right corner of the palette (or run `inmo settings`) to:
- Toggle individual search sources (tabs, bookmarks, history, actions, web search)
- Enable or disable specific built-in actions
- Adjust **Palette opacity** (`20%` – `100%`) with live preview

## License

MIT — originally created by [Alyssa X](https://github.com/alyssaxuu/omni).
