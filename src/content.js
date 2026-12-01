(function () {
	if (window.__omniContentScriptInitialized) {
		return;
	}
	window.__omniContentScriptInitialized = true;

	function isContextValid() {
		try {
			return Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
		} catch (e) {
			return false;
		}
	}

	function safeGetURL(path) {
		if (!isContextValid()) {
			return "";
		}
		try {
			return chrome.runtime.getURL(path);
		} catch (e) {
			return "";
		}
	}

	function safeSendMessage(message, callback, onError) {
		if (!isContextValid()) {
			if (onError) {
				onError(new Error("Extension context invalidated"));
			}
			return;
		}
		try {
			chrome.runtime.sendMessage(message, (response) => {
				if (chrome.runtime.lastError) {
					if (onError) {
						onError(chrome.runtime.lastError);
					}
					return;
				}
				if (callback) {
					callback(response);
				}
			});
		} catch (e) {
			if (onError) {
				onError(e);
			}
		}
	}

	var SHADOW_CSS = [
		":host {",
		"	all: initial;",
		"	color-scheme: light dark;",
		"	--omni-font: \"Paper Mono\", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;",
		"	--omni-shell-bg: linear-gradient(155deg, rgba(255, 255, 255, 0.86) 0%, rgba(246, 249, 255, 0.76) 52%, rgba(255, 255, 255, 0.82) 100%);",
		"	--omni-shell-border: rgba(255, 255, 255, 0.86);",
		"	--omni-shell-shadow: inset 0 1px 0 0 rgba(255, 255, 255, 0.96), inset 0 -1px 0 0 rgba(255, 255, 255, 0.36), 0 32px 72px -16px rgba(15, 23, 42, 0.26), 0 10px 24px -8px rgba(15, 23, 42, 0.14);",
		"	--omni-divider: rgba(15, 23, 42, 0.08);",
		"	--omni-text: #0F141E;",
		"	--omni-text-2: #1A2130;",
		"	--omni-text-3: #5E6778;",
		"	--omni-placeholder: rgba(29, 36, 51, 0.44);",
		"	--omni-search-icon: #57606A;",
		"	--omni-accent: #007AFF;",
		"	--omni-caret: #007AFF;",
		"	--omni-accent-pill-bg: linear-gradient(180deg, #1E8BFF 0%, #007AFF 100%);",
		"	--omni-accent-pill-border: rgba(255, 255, 255, 0.38);",
		"	--omni-accent-pill-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.44), 0 2px 6px rgba(0, 122, 255, 0.34);",
		"	--omni-active-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(255, 255, 255, 0.68) 100%);",
		"	--omni-active-border: rgba(255, 255, 255, 0.94);",
		"	--omni-active-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.96), 0 4px 14px -4px rgba(15, 23, 42, 0.10), 0 1px 3px rgba(15, 23, 42, 0.05);",
		"	--omni-icon-bg: rgba(255, 255, 255, 0.60);",
		"	--omni-icon-border: rgba(255, 255, 255, 0.78);",
		"	--omni-icon-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);",
		"	--omni-icon-active-bg: linear-gradient(180deg, rgba(0, 122, 255, 0.16) 0%, rgba(0, 122, 255, 0.08) 100%);",
		"	--omni-icon-active-border: rgba(0, 122, 255, 0.24);",
		"	--omni-key-bg: rgba(255, 255, 255, 0.68);",
		"	--omni-key-border: rgba(255, 255, 255, 0.88);",
		"	--omni-key-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 1px 2px rgba(15, 23, 42, 0.06);",
		"	--omni-key-text: #3B4454;",
		"	--omni-badge-bg: rgba(255, 255, 255, 0.56);",
		"	--omni-badge-border: rgba(255, 255, 255, 0.80);",
		"	--omni-badge-hover-bg: rgba(255, 255, 255, 0.82);",
		"	--omni-footer-bg: rgba(255, 255, 255, 0.28);",
		"	--omni-overlay: rgba(15, 23, 42, 0.28);",
		"	--omni-scrollbar: rgba(15, 23, 42, 0.18);",
		"	--omni-scrollbar-hover: rgba(15, 23, 42, 0.30);",
		"	--omni-toast-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(246, 249, 255, 0.76) 100%);",
		"	--omni-toast-border: rgba(255, 255, 255, 0.92);",
		"	--omni-toast-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.96), 0 14px 32px -8px rgba(15, 23, 42, 0.20), 0 4px 10px -2px rgba(15, 23, 42, 0.08);",
		"	--omni-toast-icon-bg: rgba(52, 199, 89, 0.16);",
		"	--omni-toast-icon-border: rgba(52, 199, 89, 0.30);",
		"	--omni-toast-check: #24A148;",
		"}",
		"@media (prefers-color-scheme: dark) {",
		"	:host {",
		"		--omni-shell-bg: linear-gradient(155deg, rgba(36, 41, 56, 0.84) 0%, rgba(20, 24, 34, 0.78) 55%, rgba(28, 33, 46, 0.82) 100%);",
		"		--omni-shell-border: rgba(255, 255, 255, 0.22);",
		"		--omni-shell-shadow: inset 0 1px 0 0 rgba(255, 255, 255, 0.28), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06), 0 36px 80px -16px rgba(0, 0, 0, 0.65), 0 12px 28px -8px rgba(0, 0, 0, 0.38);",
		"		--omni-divider: rgba(255, 255, 255, 0.09);",
		"		--omni-text: #F5F7FA;",
		"		--omni-text-2: #E8EEF8;",
		"		--omni-text-3: rgba(235, 241, 255, 0.60);",
		"		--omni-placeholder: rgba(235, 241, 255, 0.40);",
		"		--omni-search-icon: rgba(235, 241, 255, 0.62);",
		"		--omni-accent: #64D2FF;",
		"		--omni-caret: #0A84FF;",
		"		--omni-accent-pill-bg: linear-gradient(180deg, #2898FF 0%, #0A84FF 100%);",
		"		--omni-accent-pill-border: rgba(255, 255, 255, 0.28);",
		"		--omni-accent-pill-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.38), 0 2px 8px rgba(10, 132, 255, 0.42);",
		"		--omni-active-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.10) 100%);",
		"		--omni-active-border: rgba(255, 255, 255, 0.22);",
		"		--omni-active-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 6px 18px -6px rgba(0, 0, 0, 0.36);",
		"		--omni-icon-bg: rgba(255, 255, 255, 0.08);",
		"		--omni-icon-border: rgba(255, 255, 255, 0.13);",
		"		--omni-icon-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);",
		"		--omni-icon-active-bg: linear-gradient(180deg, rgba(10, 132, 255, 0.30) 0%, rgba(10, 132, 255, 0.16) 100%);",
		"		--omni-icon-active-border: rgba(10, 132, 255, 0.40);",
		"		--omni-key-bg: rgba(255, 255, 255, 0.09);",
		"		--omni-key-border: rgba(255, 255, 255, 0.16);",
		"		--omni-key-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);",
		"		--omni-key-text: rgba(235, 241, 255, 0.80);",
		"		--omni-badge-bg: rgba(255, 255, 255, 0.08);",
		"		--omni-badge-border: rgba(255, 255, 255, 0.16);",
		"		--omni-badge-hover-bg: rgba(255, 255, 255, 0.14);",
		"		--omni-footer-bg: rgba(255, 255, 255, 0.03);",
		"		--omni-overlay: rgba(2, 6, 18, 0.48);",
		"		--omni-scrollbar: rgba(255, 255, 255, 0.20);",
		"		--omni-scrollbar-hover: rgba(255, 255, 255, 0.34);",
		"		--omni-toast-bg: linear-gradient(180deg, rgba(44, 50, 66, 0.86) 0%, rgba(24, 28, 40, 0.80) 100%);",
		"		--omni-toast-border: rgba(255, 255, 255, 0.20);",
		"		--omni-toast-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), 0 18px 40px -8px rgba(0, 0, 0, 0.54);",
		"		--omni-toast-icon-bg: rgba(48, 209, 88, 0.20);",
		"		--omni-toast-icon-border: rgba(48, 209, 88, 0.36);",
		"		--omni-toast-check: #30D158;",
		"	}",
		"}",
		":host::backdrop { display: none !important; background: transparent !important; }",
		"*, *::before, *::after { box-sizing: border-box; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }",
		"::-webkit-scrollbar { width: 8px; height: 8px; }",
		"::-webkit-scrollbar-thumb { background-color: var(--omni-scrollbar); background-clip: padding-box; border: 2px solid transparent; border-radius: 999px; }",
		"::-webkit-scrollbar-thumb:hover { background-color: var(--omni-scrollbar-hover); }",
		"::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }",
		"#omni-root {",
		"	font-family: var(--omni-font);",
		"	font-size: 14px;",
		"	line-height: normal;",
		"	letter-spacing: normal;",
		"	text-align: left;",
		"	position: fixed;",
		"	inset: 0;",
		"	width: 100vw;",
		"	height: 100vh;",
		"	display: flex;",
		"	align-items: center;",
		"	justify-content: center;",
		"	isolation: isolate;",
		"}",
		"#omni-overlay {",
		"	position: fixed;",
		"	inset: 0;",
		"	width: 100%;",
		"	height: 100%;",
		"	background-color: var(--omni-overlay);",
		"	z-index: 1;",
		"}",
		"#omni-wrap {",
		"	position: relative;",
		"	width: 680px;",
		"	max-width: calc(100vw - 32px);",
		"	z-index: 2;",
		"	margin: 0;",
		"	padding: 0;",
		"}",
		"#omni {",
		"	position: relative;",
		"	width: 100%;",
		"	display: flex;",
		"	flex-direction: column;",
		"	background: linear-gradient(155deg, rgba(255, 255, 255, calc(var(--omni-panel-alpha, 0.85) * 1.02)) 0%, rgba(246, 249, 255, calc(var(--omni-panel-alpha, 0.85) * 0.90)) 52%, rgba(255, 255, 255, calc(var(--omni-panel-alpha, 0.85) * 0.96)) 100%);",
		"	backdrop-filter: blur(24px) saturate(170%);",
		"	-webkit-backdrop-filter: blur(24px) saturate(170%);",
		"	border: 1px solid var(--omni-shell-border);",
		"	border-radius: 26px;",
		"	box-shadow: var(--omni-shell-shadow);",
		"	overflow: hidden;",
		"	animation: omni-pop 90ms cubic-bezier(0.22, 1, 0.36, 1) both;",
		"}",
		"@media (prefers-color-scheme: dark) {",
		"	#omni {",
		"		background: linear-gradient(155deg, rgba(36, 41, 56, calc(var(--omni-panel-alpha, 0.85) * 1.0)) 0%, rgba(20, 24, 34, calc(var(--omni-panel-alpha, 0.85) * 0.92)) 55%, rgba(28, 33, 46, calc(var(--omni-panel-alpha, 0.85) * 0.96)) 100%);",
		"	}",
		"}",
		"@keyframes omni-pop {",
		"	from { opacity: 0.72; transform: scale(0.985) translateY(-4px); }",
		"	to { opacity: 1; transform: scale(1) translateY(0); }",
		"}",
		"#omni-search {",
		"	display: flex;",
		"	flex-direction: row;",
		"	align-items: center;",
		"	gap: 14px;",
		"	padding: 16px 22px;",
		"	border-bottom: 1px solid var(--omni-divider);",
		"	background: transparent;",
		"}",
		"#omni-search-icon {",
		"	display: flex;",
		"	align-items: center;",
		"	justify-content: center;",
		"	width: 22px;",
		"	height: 22px;",
		"	flex-shrink: 0;",
		"	color: var(--omni-search-icon);",
		"}",
		"#omni-search-icon svg { display: block; width: 20px; height: 20px; }",
		"#omni-search input {",
		"	flex: 1;",
		"	min-width: 0;",
		"	background: transparent;",
		"	border: 0;",
		"	outline: none;",
		"	box-shadow: none;",
		"	padding: 0;",
		"	margin: 0;",
		"	height: 28px;",
		"	line-height: 28px;",
		"	font-family: var(--omni-font);",
		"	font-size: 17px;",
		"	font-weight: 400;",
		"	letter-spacing: -0.02em;",
		"	color: var(--omni-text);",
		"	caret-color: var(--omni-caret);",
		"	appearance: none;",
		"	-webkit-appearance: none;",
		"}",
		"#omni-search input::placeholder { color: var(--omni-placeholder); opacity: 1; }",
		"#omni-header-actions { display: flex; flex-direction: row; align-items: center; gap: 6px; flex-shrink: 0; }",
		"#omni-settings-btn {",
		"	display: flex;",
		"	align-items: center;",
		"	justify-content: center;",
		"	width: 26px;",
		"	height: 24px;",
		"	padding: 0;",
		"	border-radius: 999px;",
		"	background: var(--omni-badge-bg);",
		"	border: 1px solid var(--omni-badge-border);",
		"	box-shadow: var(--omni-key-shadow);",
		"	color: var(--omni-text-3);",
		"	cursor: pointer;",
		"	flex-shrink: 0;",
		"	margin: 0;",
		"	transition: background 0.12s ease, color 0.12s ease;",
		"}",
		"#omni-settings-btn:hover { background: var(--omni-badge-hover-bg); color: var(--omni-text); }",
		"#omni-settings-btn svg { display: block; width: 14px; height: 14px; }",
		"#omni-esc-badge {",
		"	display: flex;",
		"	align-items: center;",
		"	justify-content: center;",
		"	padding: 4px 9px;",
		"	border-radius: 999px;",
		"	background: var(--omni-badge-bg);",
		"	border: 1px solid var(--omni-badge-border);",
		"	box-shadow: var(--omni-key-shadow);",
		"	font-family: var(--omni-font);",
		"	font-size: 11px;",
		"	line-height: 14px;",
		"	font-weight: 600;",
		"	letter-spacing: 0.02em;",
		"	color: var(--omni-text-3);",
		"	cursor: pointer;",
		"	flex-shrink: 0;",
		"	margin: 0;",
		"	transition: background 0.12s ease, color 0.12s ease;",
		"}",
		"#omni-esc-badge:hover { background: var(--omni-badge-hover-bg); color: var(--omni-text); }",
		"#omni-list {",
		"	width: 100%;",
		"	overflow-y: auto;",
		"	overflow-x: hidden;",
		"	max-height: 392px;",
		"	padding: 10px;",
		"	position: relative;",
		"	contain: layout style;",
		"}",
		"#omni-list-spacer { position: relative; width: 100%; }",
		"#omni-list-viewport { position: absolute; top: 0; left: 0; right: 0; }",
		".omni-item {",
		"	display: flex;",
		"	flex-direction: row;",
		"	align-items: center;",
		"	gap: 12px;",
		"	height: 56px;",
		"	min-height: 56px;",
		"	width: 100%;",
		"	padding: 0 14px;",
		"	margin: 0 0 4px 0;",
		"	border-radius: 14px;",
		"	border: 1px solid transparent;",
		"	outline: none;",
		"	background: transparent;",
		"	cursor: pointer;",
		"	position: relative;",
		"	contain: layout style;",
		"}",
		".omni-item-active {",
		"	background: var(--omni-active-bg);",
		"	border-color: var(--omni-active-border);",
		"	box-shadow: var(--omni-active-shadow);",
		"}",
		".omni-icon-wrap {",
		"	display: flex;",
		"	align-items: center;",
		"	justify-content: center;",
		"	width: 34px;",
		"	height: 34px;",
		"	border-radius: 10px;",
		"	background: var(--omni-icon-bg);",
		"	border: 1px solid var(--omni-icon-border);",
		"	box-shadow: var(--omni-icon-shadow);",
		"	flex-shrink: 0;",
		"	overflow: hidden;",
		"	color: var(--omni-text-3);",
		"}",
		".omni-item-active .omni-icon-wrap { background: var(--omni-icon-active-bg); border-color: var(--omni-icon-active-border); color: var(--omni-accent); }",
		".omni-icon { width: 18px; height: 18px; object-fit: contain; border-radius: 4px; display: block; margin: 0; }",
		".omni-globe-svg { width: 17px; height: 17px; display: block; }",
		".omni-emoji-action { display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; font-size: 16px; line-height: 1; margin: 0; text-align: center; }",
		".omni-item-details { display: flex; flex-direction: column; justify-content: center; gap: 2px; flex: 1; min-width: 0; margin: 0; padding: 0; }",
		".omni-item-name { color: var(--omni-text-2); font-family: var(--omni-font); font-size: 13.5px; line-height: 18px; font-weight: 500; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
		".omni-item-active .omni-item-name { color: var(--omni-text); font-weight: 600; }",
		".omni-item-desc { color: var(--omni-text-3); font-family: var(--omni-font); font-size: 11.5px; line-height: 16px; font-weight: 400; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
		".omni-keys { display: flex; flex-direction: row; align-items: center; gap: 4px; flex-shrink: 0; margin: 0; }",
		".omni-item-active .omni-keys { display: none; }",
		".omni-select { display: none; flex-direction: row; align-items: center; gap: 6px; flex-shrink: 0; color: var(--omni-accent); font-family: var(--omni-font); font-size: 12px; line-height: 16px; font-weight: 500; margin: 0; }",
		".omni-item-active .omni-select { display: flex; }",
		".omni-shortcut { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px; padding: 0 6px; border-radius: 7px; background: var(--omni-key-bg); border: 1px solid var(--omni-key-border); box-shadow: var(--omni-key-shadow); color: var(--omni-key-text); font-family: var(--omni-font); font-size: 11px; line-height: 14px; font-weight: 500; text-align: center; white-space: nowrap; }",
		".omni-select .omni-shortcut { min-width: 24px; height: 22px; padding: 0 7px; background: var(--omni-accent-pill-bg); border: 1px solid var(--omni-accent-pill-border); box-shadow: var(--omni-accent-pill-shadow); color: #FFFFFF; font-size: 12px; font-weight: 600; }",
		"#omni-footer { display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 20px; background: var(--omni-footer-bg); border-top: 1px solid var(--omni-divider); }",
		"#omni-results { color: var(--omni-text-3); font-family: var(--omni-font); font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap; }",
		"#omni-arrows { display: flex; flex-direction: row; align-items: center; gap: 5px; color: var(--omni-text-3); font-family: var(--omni-font); font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap; }",
		"#omni-arrows .omni-shortcut { min-width: 20px; height: 20px; padding: 0 5px; border-radius: 6px; font-size: 11px; }",
		".omni-hint-text, .omni-hint-dot { color: var(--omni-text-3); font-size: 12px; line-height: 16px; }",
		".omni-hint-dot { margin: 0 3px; opacity: 0.65; }",
		"#omni-toast {",
		"	display: inline-flex;",
		"	flex-direction: row;",
		"	align-items: center;",
		"	gap: 9px;",
		"	position: fixed;",
		"	bottom: 14px;",
		"	left: 50%;",
		"	transform: translateX(-50%);",
		"	width: fit-content;",
		"	max-width: calc(100vw - 32px);",
		"	padding: 10px 18px 10px 12px;",
		"	border-radius: 999px;",
		"	background: var(--omni-toast-bg);",
		"	backdrop-filter: blur(24px) saturate(170%);",
		"	-webkit-backdrop-filter: blur(24px) saturate(170%);",
		"	border: 1px solid var(--omni-toast-border);",
		"	box-shadow: var(--omni-toast-shadow);",
		"	color: var(--omni-text);",
		"	font-family: var(--omni-font);",
		"	font-size: 13px;",
		"	line-height: 18px;",
		"	font-weight: 500;",
		"	letter-spacing: -0.01em;",
		"	pointer-events: none;",
		"}",
		".omni-toast-icon { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 999px; background: var(--omni-toast-icon-bg); border: 1px solid var(--omni-toast-icon-border); color: var(--omni-toast-check); flex-shrink: 0; }",
		".omni-toast-icon svg { display: block; width: 12px; height: 12px; }",
		".omni-toast-text { color: var(--omni-text); font-family: var(--omni-font); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }"
	].join("\n");

	var ROW_HEIGHT = 60;
	var LIST_VIEWPORT_HEIGHT = 392;
	var LIST_PADDING_Y = 10;
	var OVERSCAN = 4;

	function parseShortcut(str) {
		if (!str || typeof str !== "string") {
			return null;
		}
		var trimmed = str.trim();
		if (!trimmed) {
			return null;
		}
		var spec = { meta: false, ctrl: false, alt: false, shift: false, key: "", code: "" };
		if (/[⌘⇧⌥⌃]/.test(trimmed)) {
			if (trimmed.indexOf("⌘") !== -1) spec.meta = true;
			if (trimmed.indexOf("⇧") !== -1) spec.shift = true;
			if (trimmed.indexOf("⌥") !== -1) spec.alt = true;
			if (trimmed.indexOf("⌃") !== -1) spec.ctrl = true;
			var rem = trimmed.replace(/[⌘⇧⌥⌃+\s]/g, "");
			if (!rem) return null;
			spec.key = rem.toLowerCase();
		} else {
			var parts = trimmed.split("+").map((p) => p.trim()).filter(Boolean);
			if (!parts.length) return null;
			for (var i = 0; i < parts.length; i++) {
				var p = parts[i].toLowerCase();
				if (p === "command" || p === "meta" || p === "cmd") spec.meta = true;
				else if (p === "ctrl" || p === "control" || p === "macctrl") spec.ctrl = true;
				else if (p === "alt" || p === "option") spec.alt = true;
				else if (p === "shift") spec.shift = true;
				else spec.key = p;
			}
		}
		if (!spec.key) {
			return null;
		}
		if (spec.key.length === 1 && /^[a-z]$/.test(spec.key)) {
			spec.code = "Key" + spec.key.toUpperCase();
		} else if (spec.key.length === 1 && /^[0-9]$/.test(spec.key)) {
			spec.code = "Digit" + spec.key;
		}
		return spec;
	}

	function matchesShortcutEvent(e, spec) {
		if (!spec || !e || e.isComposing || e.repeat) {
			return false;
		}
		if (Boolean(e.metaKey) !== spec.meta) return false;
		if (Boolean(e.ctrlKey) !== spec.ctrl) return false;
		if (Boolean(e.altKey) !== spec.alt) return false;
		if (Boolean(e.shiftKey) !== spec.shift) return false;
		if (spec.code && e.code === spec.code) {
			return true;
		}
		return Boolean(e.key && e.key.toLowerCase() === spec.key);
	}

	function getSearchableUrl(url) {
		if (!url) {
			return "";
		}
		var lower = url.toLowerCase();
		if (lower.indexOf("%") !== -1) {
			try {
				var decoded = decodeURIComponent(url).toLowerCase();
				if (decoded !== lower) {
					return lower + " " + decoded;
				}
			} catch (e) {}
		}
		return lower;
	}

	function createSvgElement(tag, attrs) {
		var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
		Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
		return el;
	}

	function createGlobeSvg() {
		var svg = createSvgElement("svg", { class: "omni-globe-svg", viewBox: "0 0 20 20", fill: "none" });
		svg.appendChild(createSvgElement("circle", { cx: "10", cy: "10", r: "7.2", stroke: "currentColor", "stroke-width": "1.5" }));
		svg.appendChild(createSvgElement("ellipse", { cx: "10", cy: "10", rx: "3.4", ry: "7.2", stroke: "currentColor", "stroke-width": "1.35" }));
		svg.appendChild(createSvgElement("path", { d: "M3.2 10H16.8M4.2 6.5H15.8M4.2 13.5H15.8", stroke: "currentColor", "stroke-width": "1.3" }));
		return svg;
	}

	function applyShadowStyles(shadowRoot) {
		if (typeof CSSStyleSheet !== "undefined" && "adoptedStyleSheets" in shadowRoot) {
			try {
				var sheet = new CSSStyleSheet();
				sheet.replaceSync(SHADOW_CSS);
				shadowRoot.adoptedStyleSheets = [sheet];
				return;
			} catch (e) {}
		}
		var styleEl = document.createElement("style");
		styleEl.textContent = SHADOW_CSS;
		shadowRoot.appendChild(styleEl);
	}

	function setHostBaseStyles(el, visible) {
		el.style.setProperty("all", "initial", "important");
		el.style.setProperty("position", "fixed", "important");
		el.style.setProperty("inset", "0", "important");
		el.style.setProperty("width", "100vw", "important");
		el.style.setProperty("height", "100vh", "important");
		el.style.setProperty("margin", "0", "important");
		el.style.setProperty("padding", "0", "important");
		el.style.setProperty("border", "0", "important");
		el.style.setProperty("background", "transparent", "important");
		el.style.setProperty("overflow", "visible", "important");
		el.style.setProperty("max-width", "none", "important");
		el.style.setProperty("max-height", "none", "important");
		el.style.setProperty("z-index", "2147483647", "important");
		el.style.setProperty("transform", "none", "important");
		el.style.setProperty("filter", "none", "important");
		el.style.setProperty("clip", "auto", "important");
		el.style.setProperty("clip-path", "none", "important");
		el.style.setProperty("display", visible ? "block" : "none", "important");
		el.style.setProperty("pointer-events", visible ? "auto" : "none", "important");
		el.style.setProperty("visibility", visible ? "visible" : "hidden", "important");
		el.style.setProperty("opacity", visible ? "1" : "0", "important");
	}

	function setToastHostStyles(el, visible) {
		el.style.setProperty("all", "initial", "important");
		el.style.setProperty("position", "fixed", "important");
		el.style.setProperty("inset", "0", "important");
		el.style.setProperty("width", "100vw", "important");
		el.style.setProperty("height", "100vh", "important");
		el.style.setProperty("margin", "0", "important");
		el.style.setProperty("padding", "0", "important");
		el.style.setProperty("border", "0", "important");
		el.style.setProperty("background", "transparent", "important");
		el.style.setProperty("overflow", "visible", "important");
		el.style.setProperty("z-index", "2147483647", "important");
		el.style.setProperty("pointer-events", "none", "important");
		el.style.setProperty("display", visible ? "block" : "none", "important");
	}

	var isOpen = false;

	function initOmni() {
		if (!isContextValid()) {
			return;
		}
		var actions = [];
		var actionsSignature = "";
		var settings = { showSearch: true, showHistory: true, panelOpacity: 85 };
		var visibleItems = [];
		var activeIndex = 0;
		var useUrlAsDescMode = false;
		var isAsyncFilterMode = false;
		var renderedStart = -1;
		var renderedEnd = -1;
		var scrollRafId = null;
		var focusRafId = null;
		var historySearchTimer = null;
		var historySearchSeq = 0;
		var lastSearchValue = "";
		var lastMouseX = null;
		var lastMouseY = null;
		var toastTimer = null;
		var openRequestSeq = 0;
		var lastLocalToggleAt = -Infinity;
		var openShortcutSpec = null;
		var isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;

		var hostEl, shadowRoot, rootEl, inputEl, listEl, spacerEl, viewportEl, resultsEl, overlayEl, escBtnEl, settingsBtnEl;
		var toastHostEl, toastShadowRoot, toastTextEl;

		function normalizePanelOpacity(val) {
			var n = Number(val);
			if (!isFinite(n)) {
				return 85;
			}
			return Math.max(20, Math.min(100, Math.round(n)));
		}

		function applyAppearanceSettings() {
			if (!rootEl) {
				return;
			}
			var pct = normalizePanelOpacity(settings && settings.panelOpacity);
			rootEl.style.setProperty("--omni-panel-alpha", (pct / 100).toFixed(2));
		}

		function updateShortcutSpec(shortcutStr) {
			if (typeof shortcutStr === "string") {
				openShortcutSpec = parseShortcut(shortcutStr);
			}
		}

		// Load configured shortcut and appearance directly from storage without waking Service Worker
		try {
			if (chrome.storage && chrome.storage.local) {
				chrome.storage.local.get("omniOpenShortcut", (res) => {
					if (!chrome.runtime.lastError && res && typeof res.omniOpenShortcut === "string") {
						updateShortcutSpec(res.omniOpenShortcut);
					}
				});
			}
			if (chrome.storage && chrome.storage.sync) {
				chrome.storage.sync.get({ panelOpacity: 85 }, (res) => {
					if (!chrome.runtime.lastError && res && res.panelOpacity !== undefined) {
						settings.panelOpacity = normalizePanelOpacity(res.panelOpacity);
						applyAppearanceSettings();
					}
				});
			}
			if (chrome.storage && chrome.storage.onChanged) {
				chrome.storage.onChanged.addListener((changes, area) => {
					if (area === "local" && changes && changes.omniOpenShortcut) {
						updateShortcutSpec(changes.omniOpenShortcut.newValue || "");
					}
					if (area === "sync" && changes && changes.panelOpacity) {
						settings.panelOpacity = normalizePanelOpacity(changes.panelOpacity.newValue);
						applyAppearanceSettings();
					}
				});
			}
		} catch (e) {}

		function getMountTarget() {
			return document.documentElement || document.body;
		}

		function isNewTabPage() {
			return window.location.href == safeGetURL("newtab.html") ||
				window.location.href == "chrome-extension://mpanekjjajcabgnlbabmopeenljeoggm/newtab.html";
		}

		function isSafeIconUrl(url) {
			if (!url || typeof url !== "string") {
				return false;
			}
			return /^(https?:|chrome-extension:|moz-extension:|data:image\/)/i.test(url);
		}

		function createShortcutCap(text, id) {
			var span = document.createElement("span");
			span.className = "omni-shortcut";
			if (id) {
				span.id = id;
			}
			span.textContent = text;
			return span;
		}

		function indexActions(rawList) {
			var list = Array.isArray(rawList) ? rawList : [];
			var sigParts = [String(list.length)];
			for (var i = 0; i < list.length; i++) {
				var a = list[i];
				if (!a) continue;
				a._searchTitle = (a.title || "").toLowerCase();
				a._searchDesc = (a.desc || "").toLowerCase();
				a._searchUrl = getSearchableUrl(a.url);
				a._isFallback = a.action === "search" || a.action === "goto";
				if (a.type === "tab" || i < 4 || i === list.length - 1) {
					sigParts.push((a.type || "") + "|" + (a.title || "") + "|" + (a.url || "") + "|" + (a.action || ""));
				}
			}
			return { list: list, signature: sigParts.join("\n") };
		}

		function applyActionsData(rawList, newSettings, newShortcut) {
			if (newSettings) {
				settings = Object.assign({}, settings, newSettings);
				applyAppearanceSettings();
			}
			if (typeof newShortcut === "string") {
				updateShortcutSpec(newShortcut);
			}
			if (!Array.isArray(rawList)) {
				return false;
			}
			var indexed = indexActions(rawList);
			var changed = indexed.signature !== actionsSignature;
			actions = indexed.list;
			actionsSignature = indexed.signature;
			return changed;
		}

		function isOverlayVisible() {
			if (!isOpen || !hostEl || !hostEl.isConnected) {
				return false;
			}
			if (hostEl.style.display === "none") {
				return false;
			}
			if (typeof hostEl.showPopover === "function") {
				try {
					if (hostEl.matches && !hostEl.matches(":popover-open")) {
						return false;
					}
				} catch (e) {}
			}
			return true;
		}

		function resetDetachedState() {
			if (focusRafId !== null) {
				cancelAnimationFrame(focusRafId);
				focusRafId = null;
			}
			if (scrollRafId !== null) {
				cancelAnimationFrame(scrollRafId);
				scrollRafId = null;
			}
			isOpen = false;
			if (hostEl) {
				setHostBaseStyles(hostEl, false);
			}
		}

		function createActionItemElement(action, index, isActive, useUrlAsDesc) {
			var item = document.createElement("div");
			item.className = isActive ? "omni-item omni-item-active" : "omni-item";
			item.setAttribute("data-vindex", String(index));
			if (action.type) {
				item.setAttribute("data-type", action.type);
			}
			if (action.url) {
				item.setAttribute("data-url", action.url);
			}

			var iconWrap = document.createElement("div");
			iconWrap.className = "omni-icon-wrap";
			if (action.emoji) {
				var emojiEl = document.createElement("span");
				emojiEl.className = "omni-emoji-action";
				emojiEl.textContent = action.emojiChar || "";
				iconWrap.appendChild(emojiEl);
			} else if (isSafeIconUrl(action.favIconUrl)) {
				var imgEl = document.createElement("img");
				imgEl.className = "omni-icon";
				imgEl.alt = "";
				imgEl.decoding = "async";
				imgEl.loading = "lazy";
				imgEl.referrerPolicy = "no-referrer";
				var swapToGlobe = () => {
					if (imgEl.parentNode === iconWrap) {
						iconWrap.replaceChild(createGlobeSvg(), imgEl);
					}
				};
				imgEl.addEventListener("error", swapToGlobe, { once: true });
				imgEl.addEventListener("load", () => {
					if (imgEl.naturalWidth === 0 && imgEl.naturalHeight === 0) {
						swapToGlobe();
					}
				}, { once: true });
				imgEl.src = action.favIconUrl;
				iconWrap.appendChild(imgEl);
			} else {
				iconWrap.appendChild(createGlobeSvg());
			}

			var details = document.createElement("div");
			details.className = "omni-item-details";

			var nameEl = document.createElement("div");
			nameEl.className = "omni-item-name";
			nameEl.textContent = action.title || "";

			var descEl = document.createElement("div");
			descEl.className = "omni-item-desc";
			descEl.textContent = useUrlAsDesc ? (action.url || "") : (action.desc || "");

			details.appendChild(nameEl);
			details.appendChild(descEl);

			item.appendChild(iconWrap);
			item.appendChild(details);

			if (action.keycheck && Array.isArray(action.keys) && action.keys.length) {
				var keysWrap = document.createElement("div");
				keysWrap.className = "omni-keys";
				for (var k = 0; k < action.keys.length; k++) {
					keysWrap.appendChild(createShortcutCap(action.keys[k]));
				}
				item.appendChild(keysWrap);
			}

			var selectWrap = document.createElement("div");
			selectWrap.className = "omni-select";
			selectWrap.appendChild(document.createTextNode("Select "));
			selectWrap.appendChild(createShortcutCap("⏎"));
			item.appendChild(selectWrap);

			return item;
		}

		function updateActiveClassesInViewport(prevIdx, nextIdx) {
			if (!viewportEl) {
				return;
			}
			if (prevIdx !== nextIdx) {
				var prevEl = viewportEl.querySelector('.omni-item[data-vindex="' + prevIdx + '"]');
				if (prevEl) {
					prevEl.classList.remove("omni-item-active");
				}
			}
			var nextEl = viewportEl.querySelector('.omni-item[data-vindex="' + nextIdx + '"]');
			if (nextEl) {
				nextEl.classList.add("omni-item-active");
			}
		}

		function renderVirtualWindow(force) {
			if (!listEl || !spacerEl || !viewportEl) {
				return;
			}
			var total = visibleItems.length;
			var totalHeight = total > 0 ? total * ROW_HEIGHT - 4 : 0;
			spacerEl.style.height = totalHeight + "px";

			if (total === 0) {
				if (renderedStart !== 0 || renderedEnd !== -1 || force) {
					viewportEl.textContent = "";
					viewportEl.style.transform = "translate3d(0, 0, 0)";
					renderedStart = 0;
					renderedEnd = -1;
				}
				return;
			}

			var scrollTop = Math.max(0, listEl.scrollTop - LIST_PADDING_Y);
			var viewHeight = listEl.clientHeight || LIST_VIEWPORT_HEIGHT;
			var start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
			var end = Math.min(total - 1, Math.ceil((scrollTop + viewHeight) / ROW_HEIGHT) + OVERSCAN);

			if (!force && start === renderedStart && end === renderedEnd) {
				return;
			}

			renderedStart = start;
			renderedEnd = end;
			viewportEl.style.transform = "translate3d(0, " + (start * ROW_HEIGHT) + "px, 0)";

			var fragment = document.createDocumentFragment();
			for (var i = start; i <= end; i++) {
				fragment.appendChild(createActionItemElement(visibleItems[i], i, i === activeIndex, useUrlAsDescMode));
			}
			viewportEl.textContent = "";
			viewportEl.appendChild(fragment);
		}

		function renderList(items, options) {
			var opts = options || {};
			visibleItems = items || [];
			useUrlAsDescMode = Boolean(opts.useUrlAsDesc);
			if (typeof opts.activeIndex === "number") {
				activeIndex = visibleItems.length ? Math.max(0, Math.min(visibleItems.length - 1, opts.activeIndex)) : 0;
			} else {
				activeIndex = 0;
			}
			if (!opts.preserveScroll && listEl) {
				listEl.scrollTop = 0;
			}
			if (resultsEl) {
				resultsEl.textContent = visibleItems.length + " results";
			}
			renderVirtualWindow(true);
		}

		function bindOmniEvents() {
			listEl.addEventListener("scroll", () => {
				if (scrollRafId !== null) {
					return;
				}
				scrollRafId = requestAnimationFrame(() => {
					scrollRafId = null;
					renderVirtualWindow(false);
				});
			}, { passive: true });

			listEl.addEventListener("mousemove", (e) => {
				if (lastMouseX === null || lastMouseY === null) {
					lastMouseX = e.clientX;
					lastMouseY = e.clientY;
					return;
				}
				if (e.clientX === lastMouseX && e.clientY === lastMouseY) {
					return;
				}
				lastMouseX = e.clientX;
				lastMouseY = e.clientY;
				var item = e.target && e.target.closest ? e.target.closest(".omni-item") : null;
				if (!item) {
					return;
				}
				var idx = Number(item.getAttribute("data-vindex"));
				if (!isNaN(idx) && idx !== activeIndex && idx >= 0 && idx < visibleItems.length) {
					var prev = activeIndex;
					activeIndex = idx;
					updateActiveClassesInViewport(prev, activeIndex);
				}
			});

			listEl.addEventListener("click", (e) => {
				var item = e.target && e.target.closest ? e.target.closest(".omni-item") : null;
				if (!item) {
					return;
				}
				var idx = Number(item.getAttribute("data-vindex"));
				if (!isNaN(idx) && idx >= 0 && idx < visibleItems.length) {
					var prev = activeIndex;
					activeIndex = idx;
					updateActiveClassesInViewport(prev, activeIndex);
					handleAction(e);
				}
			});

			inputEl.addEventListener("input", search);
			overlayEl.addEventListener("click", closeOmni);
			escBtnEl.addEventListener("click", closeOmni);
			settingsBtnEl.addEventListener("click", () => {
				closeOmni();
				safeSendMessage({ request: "omni-settings" });
			});

			// Prevent typing inside Shadow DOM from leaking out to host page shortcuts (e.g. x.com j/k/n//)
			var stopLeak = (e) => {
				if (isOpen) {
					e.stopPropagation();
				}
			};
			rootEl.addEventListener("keydown", stopLeak);
			rootEl.addEventListener("keypress", stopLeak);
			rootEl.addEventListener("keyup", stopLeak);
			rootEl.addEventListener("mousedown", stopLeak);
			rootEl.addEventListener("click", stopLeak);
		}

		function createOmniDom() {
			hostEl = document.createElement("div");
			hostEl.id = "omni-extension-host";
			if (typeof hostEl.showPopover === "function") {
				hostEl.setAttribute("popover", "manual");
			}
			setHostBaseStyles(hostEl, false);

			shadowRoot = hostEl.attachShadow({ mode: "open" });
			applyShadowStyles(shadowRoot);

			rootEl = document.createElement("div");
			rootEl.id = "omni-root";

			var wrap = document.createElement("div");
			wrap.id = "omni-wrap";

			var omni = document.createElement("div");
			omni.id = "omni";

			var searchBar = document.createElement("div");
			searchBar.id = "omni-search";

			var searchIcon = document.createElement("span");
			searchIcon.id = "omni-search-icon";
			searchIcon.setAttribute("aria-hidden", "true");
			var searchSvg = createSvgElement("svg", { width: "20", height: "20", viewBox: "0 0 20 20", fill: "none" });
			searchSvg.appendChild(createSvgElement("circle", { cx: "9", cy: "9", r: "6.25", stroke: "currentColor", "stroke-width": "1.8" }));
			searchSvg.appendChild(createSvgElement("path", { d: "M13.8 13.8L17.4 17.4", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round" }));
			searchIcon.appendChild(searchSvg);

			inputEl = document.createElement("input");
			inputEl.placeholder = "Type a command or search...";
			inputEl.autocomplete = "off";
			inputEl.spellcheck = false;

			var headerActions = document.createElement("div");
			headerActions.id = "omni-header-actions";

			settingsBtnEl = document.createElement("button");
			settingsBtnEl.type = "button";
			settingsBtnEl.id = "omni-settings-btn";
			settingsBtnEl.title = "Omni Preferences";
			settingsBtnEl.setAttribute("aria-label", "Omni Preferences");
			var gearSvg = createSvgElement("svg", { width: "14", height: "14", viewBox: "0 0 18 18", fill: "none" });
			gearSvg.appendChild(createSvgElement("circle", { cx: "9", cy: "9", r: "2.6", stroke: "currentColor", "stroke-width": "1.5" }));
			gearSvg.appendChild(createSvgElement("path", { d: "M9 2.2V3.8M9 14.2V15.8M2.2 9H3.8M14.2 9H15.8M4.2 4.2L5.3 5.3M12.7 12.7L13.8 13.8M13.8 4.2L12.7 5.3M5.3 12.7L4.2 13.8", stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round" }));
			settingsBtnEl.appendChild(gearSvg);

			escBtnEl = document.createElement("button");
			escBtnEl.type = "button";
			escBtnEl.id = "omni-esc-badge";
			escBtnEl.title = "Close (Esc)";
			escBtnEl.textContent = "ESC";

			headerActions.appendChild(settingsBtnEl);
			headerActions.appendChild(escBtnEl);

			searchBar.appendChild(searchIcon);
			searchBar.appendChild(inputEl);
			searchBar.appendChild(headerActions);

			listEl = document.createElement("div");
			listEl.id = "omni-list";

			spacerEl = document.createElement("div");
			spacerEl.id = "omni-list-spacer";

			viewportEl = document.createElement("div");
			viewportEl.id = "omni-list-viewport";

			spacerEl.appendChild(viewportEl);
			listEl.appendChild(spacerEl);

			var footer = document.createElement("div");
			footer.id = "omni-footer";

			resultsEl = document.createElement("div");
			resultsEl.id = "omni-results";
			resultsEl.textContent = "0 results";

			var arrows = document.createElement("div");
			arrows.id = "omni-arrows";
			arrows.appendChild(createShortcutCap("⌃P"));
			arrows.appendChild(createShortcutCap("⌃N"));
			arrows.appendChild(createShortcutCap("↑"));
			arrows.appendChild(createShortcutCap("↓"));

			var navText = document.createElement("span");
			navText.className = "omni-hint-text";
			navText.textContent = "navigate";
			arrows.appendChild(navText);

			var dot = document.createElement("span");
			dot.className = "omni-hint-dot";
			dot.setAttribute("aria-hidden", "true");
			dot.textContent = "·";
			arrows.appendChild(dot);

			arrows.appendChild(createShortcutCap(isMac ? "⌘⏎" : "Ctrl⏎", "omni-newtab-key"));

			var newTabText = document.createElement("span");
			newTabText.className = "omni-hint-text";
			newTabText.textContent = "new tab";
			arrows.appendChild(newTabText);

			var dot2 = document.createElement("span");
			dot2.className = "omni-hint-dot";
			dot2.setAttribute("aria-hidden", "true");
			dot2.textContent = "·";
			arrows.appendChild(dot2);

			arrows.appendChild(createShortcutCap("⌃X"));

			var closeTabText = document.createElement("span");
			closeTabText.className = "omni-hint-text";
			closeTabText.textContent = "close tab";
			arrows.appendChild(closeTabText);

			footer.appendChild(resultsEl);
			footer.appendChild(arrows);

			omni.appendChild(searchBar);
			omni.appendChild(listEl);
			omni.appendChild(footer);
			wrap.appendChild(omni);

			overlayEl = document.createElement("div");
			overlayEl.id = "omni-overlay";

			rootEl.appendChild(wrap);
			rootEl.appendChild(overlayEl);
			shadowRoot.appendChild(rootEl);
			applyAppearanceSettings();
		}

		function ensureMounted() {
			var target = getMountTarget();
			if (!target) {
				return false;
			}
			if (hostEl && (!shadowRoot || !inputEl || !listEl)) {
				resetDetachedState();
				if (hostEl.parentNode) {
					hostEl.remove();
				}
				hostEl = null;
			}
			if (!hostEl) {
				createOmniDom();
				bindOmniEvents();
			}
			if (!hostEl.isConnected) {
				if (isOpen) {
					resetDetachedState();
				}
				var strayOld = document.getElementById("omni-extension");
				if (strayOld) {
					strayOld.remove();
				}
				var strayHost = document.getElementById("omni-extension-host");
				if (strayHost && strayHost !== hostEl) {
					strayHost.remove();
				}
				target.appendChild(hostEl);
			}
			hostEl.inert = false;
			hostEl.removeAttribute("inert");
			hostEl.removeAttribute("aria-hidden");
			return true;
		}

		function ensureToastMounted() {
			var target = getMountTarget();
			if (!target) {
				return false;
			}
			if (!toastHostEl) {
				toastHostEl = document.createElement("div");
				toastHostEl.id = "omni-extension-toast-host";
				if (typeof toastHostEl.showPopover === "function") {
					toastHostEl.setAttribute("popover", "manual");
				}
				setToastHostStyles(toastHostEl, false);
				toastShadowRoot = toastHostEl.attachShadow({ mode: "open" });
				applyShadowStyles(toastShadowRoot);

				var toastEl = document.createElement("div");
				toastEl.id = "omni-toast";

				var toastIcon = document.createElement("span");
				toastIcon.className = "omni-toast-icon";
				toastIcon.setAttribute("aria-hidden", "true");
				var checkSvg = createSvgElement("svg", { width: "12", height: "12", viewBox: "0 0 14 14", fill: "none" });
				checkSvg.appendChild(createSvgElement("path", { d: "M3 7.4L5.6 10L11 4.2", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" }));
				toastIcon.appendChild(checkSvg);

				toastTextEl = document.createElement("span");
				toastTextEl.className = "omni-toast-text";
				toastTextEl.textContent = "The action has been successful";

				toastEl.appendChild(toastIcon);
				toastEl.appendChild(toastTextEl);
				toastShadowRoot.appendChild(toastEl);
			}
			if (!toastHostEl.isConnected) {
				var strayToast = document.getElementById("omni-extension-toast-host");
				if (strayToast && strayToast !== toastHostEl) {
					strayToast.remove();
				}
				target.appendChild(toastHostEl);
			}
			return true;
		}

		function showToast(action) {
			if (!ensureToastMounted()) {
				return;
			}
			toastTextEl.textContent = '"' + action.title + '" has been successfully performed';
			setToastHostStyles(toastHostEl, true);
			if (typeof toastHostEl.showPopover === "function") {
				try {
					if (!toastHostEl.matches || !toastHostEl.matches(":popover-open")) {
						toastHostEl.showPopover();
					}
				} catch (e) {}
			}
			clearTimeout(toastTimer);
			toastTimer = setTimeout(() => {
				if (toastHostEl) {
					if (typeof toastHostEl.hidePopover === "function") {
						try {
							if (toastHostEl.matches && toastHostEl.matches(":popover-open")) {
								toastHostEl.hidePopover();
							}
						} catch (e) {}
					}
					setToastHostStyles(toastHostEl, false);
				}
			}, 3000);
		}

		function clearDynamicHistory() {
			clearTimeout(historySearchTimer);
			historySearchSeq++;
		}

		function getDefaultVisibleActions() {
			var list = [];
			for (var i = 0; i < actions.length; i++) {
				var a = actions[i];
				if (a && !a._isFallback) {
					list.push(a);
				}
			}
			return list;
		}

		function populateOmni() {
			clearDynamicHistory();
			isAsyncFilterMode = false;
			renderList(getDefaultVisibleActions(), { useUrlAsDesc: false, activeIndex: 0 });
		}

		function scheduleLiveHistorySearch(query) {
			clearTimeout(historySearchTimer);
			var seq = ++historySearchSeq;
			historySearchTimer = setTimeout(() => {
				safeSendMessage({ request: "search-history", query: query, maxResults: 40 }, (response) => {
					if (!isOpen || isAsyncFilterMode || seq !== historySearchSeq) {
						return;
					}
					if (!response || !Array.isArray(response.history) || !response.history.length) {
						return;
					}
					var seenUrls = new Set();
					var insertPos = visibleItems.length;
					for (var i = 0; i < visibleItems.length; i++) {
						var cur = visibleItems[i];
						if (cur && cur.url) {
							seenUrls.add(cur.url);
						}
						if (cur && cur._isFallback && insertPos === visibleItems.length) {
							insertPos = i;
						}
					}

					var additions = [];
					for (var k = 0; k < response.history.length; k++) {
						var h = response.history[k];
						if (!h || !h.url || seenUrls.has(h.url)) {
							continue;
						}
						seenUrls.add(h.url);
						additions.push(h);
					}
					if (!additions.length) {
						return;
					}

					var currentItem = visibleItems[activeIndex];
					var wasFallbackActive = !currentItem || Boolean(currentItem._isFallback);
					var merged = visibleItems.slice(0, insertPos).concat(additions, visibleItems.slice(insertPos));
					var nextActive = wasFallbackActive ? insertPos : activeIndex;
					renderList(merged, { useUrlAsDesc: false, activeIndex: nextActive, preserveScroll: true });
				});
			}, 100);
		}

		function moveSelection(direction) {
			var total = visibleItems.length;
			if (!total || !listEl) {
				return;
			}
			var nextIndex = ((activeIndex + direction) % total + total) % total;
			if (nextIndex === activeIndex) {
				return;
			}
			var prevIndex = activeIndex;
			activeIndex = nextIndex;

			var rowTop = LIST_PADDING_Y + activeIndex * ROW_HEIGHT;
			var rowBottom = rowTop + 56;
			var viewTop = listEl.scrollTop;
			var viewBottom = viewTop + (listEl.clientHeight || LIST_VIEWPORT_HEIGHT);

			if (rowTop < viewTop + LIST_PADDING_Y) {
				listEl.scrollTop = Math.max(0, rowTop - LIST_PADDING_Y);
				renderVirtualWindow(false);
			} else if (rowBottom > viewBottom - LIST_PADDING_Y) {
				listEl.scrollTop = rowBottom - (listEl.clientHeight || LIST_VIEWPORT_HEIGHT) + LIST_PADDING_Y;
				renderVirtualWindow(false);
			}
			updateActiveClassesInViewport(prevIndex, activeIndex);
		}

		function focusInputNow() {
			if (!isOpen || !hostEl || !hostEl.isConnected || !inputEl) {
				return;
			}
			try {
				window.focus();
			} catch (e) {}
			try {
				inputEl.focus({ preventScroll: true });
			} catch (e) {
				try {
					inputEl.focus();
				} catch (e2) {}
			}
		}

		function revealOmni() {
			if (focusRafId !== null) {
				cancelAnimationFrame(focusRafId);
				focusRafId = null;
			}
			isOpen = true;
			lastSearchValue = "";
			lastMouseX = null;
			lastMouseY = null;
			inputEl.value = "";
			populateOmni();

			hostEl.inert = false;
			hostEl.removeAttribute("inert");
			hostEl.removeAttribute("aria-hidden");
			setHostBaseStyles(hostEl, true);

			if (typeof hostEl.showPopover === "function") {
				try {
					if (!hostEl.matches || !hostEl.matches(":popover-open")) {
						hostEl.showPopover();
					}
				} catch (e) {}
			}

			// Focus synchronously so first keystrokes after Cmd+K are never dropped
			focusInputNow();
			focusRafId = requestAnimationFrame(() => {
				focusRafId = null;
				if (isOpen && shadowRoot && shadowRoot.activeElement !== inputEl) {
					focusInputNow();
				}
			});
		}

		function openOmni(prefetchedPayload) {
			if (!ensureMounted()) {
				return;
			}
			if (prefetchedPayload) {
				applyActionsData(prefetchedPayload.actions, prefetchedPayload.settings, prefetchedPayload.shortcut);
			}
			var reqSeq = ++openRequestSeq;
			revealOmni();

			safeSendMessage({ request: "get-actions" }, (response) => {
				if (!response || !Array.isArray(response.actions)) {
					return;
				}
				var changed = applyActionsData(response.actions, response.settings, response.shortcut);
				if (reqSeq !== openRequestSeq || !isOpen || !hostEl || !hostEl.isConnected) {
					return;
				}
				if (!changed && visibleItems.length > 0) {
					return;
				}
				var currentInput = inputEl ? inputEl.value : "";
				if (currentInput === "") {
					populateOmni();
				} else {
					lastSearchValue = "";
					search();
				}
			});
		}

		function closeOmni() {
			if (focusRafId !== null) {
				cancelAnimationFrame(focusRafId);
				focusRafId = null;
			}
			clearDynamicHistory();
			openRequestSeq++;
			if (isNewTabPage()) {
				safeSendMessage({ request: "restore-new-tab" });
			} else {
				isOpen = false;
				if (hostEl) {
					if (typeof hostEl.hidePopover === "function") {
						try {
							if (hostEl.matches && hostEl.matches(":popover-open")) {
								hostEl.hidePopover();
							}
						} catch (e) {}
					}
					setHostBaseStyles(hostEl, false);
				}
			}
		}

		function checkShortHand(e, value) {
			var inputType = e && e.inputType ? e.inputType : "";
			var isDelete = inputType.startsWith("delete");
			if (!isDelete) {
				if (value == "/t") {
					inputEl.value = "/tabs ";
				} else if (value == "/b") {
					inputEl.value = "/bookmarks ";
				} else if (value == "/h") {
					inputEl.value = "/history ";
				} else if (value == "/r") {
					inputEl.value = "/remove ";
				} else if (value == "/a") {
					inputEl.value = "/actions ";
				}
			} else {
				if (value == "/tabs" || value == "/bookmarks" || value == "/actions" || value == "/remove" || value == "/history") {
					inputEl.value = "";
				}
			}
		}

		function addhttp(url) {
			if (!/^(?:f|ht)tps?\:\/\//.test(url)) {
				url = "http://" + url;
			}
			return url;
		}

		var URL_REGEX = /^(https?:\/\/)?((([a-z\d]([a-z\d-]*[a-z\d])*)\.)+[a-z]{2,}|((\d{1,3}\.){3}\d{1,3}))(:\d+)?(\/[-a-z\d%_.~+]*)*(\?[;&a-z\d%_.~+=-]*)?(#[-a-z\d_]*)?$/i;

		function validURL(str) {
			return URL_REGEX.test(str);
		}

		function matchesAction(action, q) {
			return action._searchTitle.indexOf(q) > -1 ||
				action._searchDesc.indexOf(q) > -1 ||
				action._searchUrl.indexOf(q) > -1;
		}

		function search(e) {
			var rawValue = inputEl.value;
			if (rawValue === lastSearchValue) {
				return;
			}
			var value = rawValue.toLowerCase();
			checkShortHand(e, value);
			rawValue = inputEl.value;
			lastSearchValue = rawValue;
			value = rawValue.toLowerCase();

			clearDynamicHistory();

			if (value.startsWith("/history")) {
				isAsyncFilterMode = true;
				var seqH = ++historySearchSeq;
				var tempvalue = value.replace("/history ", "");
				var query = tempvalue != "/history" ? tempvalue : "";
				safeSendMessage({ request: "search-history", query: query }, (response) => {
					if (!isOpen || seqH !== historySearchSeq) return;
					if (response && response.history) {
						renderList(response.history, { useUrlAsDesc: true, activeIndex: 0 });
					}
				});
				return;
			}

			if (value.startsWith("/bookmarks")) {
				isAsyncFilterMode = true;
				var seqB = ++historySearchSeq;
				var tempvalueB = value.replace("/bookmarks ", "");
				var bmQuery = tempvalueB != "/bookmarks" ? tempvalueB : "";
				safeSendMessage({ request: "search-bookmarks", query: bmQuery }, (response) => {
					if (!isOpen || seqB !== historySearchSeq) return;
					if (response && response.bookmarks) {
						renderList(response.bookmarks, { useUrlAsDesc: true, activeIndex: 0 });
					}
				});
				return;
			}

			isAsyncFilterMode = false;
			var matches = [];
			var searchFallback = null;
			var gotoFallback = null;

			if (value.startsWith("/tabs")) {
				var qTabs = value.replace("/tabs ", "");
				var allTabs = qTabs == "/tabs";
				for (var i = 0; i < actions.length; i++) {
					var a = actions[i];
					if (a && a.type === "tab" && (allTabs || matchesAction(a, qTabs))) {
						matches.push(a);
					}
				}
			} else if (value.startsWith("/remove")) {
				var qRem = value.replace("/remove ", "");
				var allRem = qRem == "/remove";
				for (var j = 0; j < actions.length; j++) {
					var b = actions[j];
					var isRem = b && (b.type === "bookmark" || b.type === "tab");
					if (isRem && (allRem || matchesAction(b, qRem))) {
						matches.push(b);
					}
				}
			} else if (value.startsWith("/actions")) {
				var qAct = value.replace("/actions ", "");
				var allAct = qAct == "/actions";
				for (var m = 0; m < actions.length; m++) {
					var c = actions[m];
					if (c && c.type === "action" && !c._isFallback && (allAct || matchesAction(c, qAct))) {
						matches.push(c);
					}
				}
			} else {
				for (var n = 0; n < actions.length; n++) {
					var item = actions[n];
					if (!item) continue;
					if (item.action === "search") {
						searchFallback = item;
						continue;
					}
					if (item.action === "goto") {
						gotoFallback = item;
						continue;
					}
					if (value === "" || matchesAction(item, value)) {
						matches.push(item);
					}
				}

				if (settings.showSearch !== false && value !== "") {
					if (!validURL(value) && searchFallback) {
						matches.push(Object.assign({}, searchFallback, { title: '"' + rawValue + '"', _isFallback: true }));
					} else if (validURL(value) && gotoFallback) {
						matches.push(Object.assign({}, gotoFallback, { title: rawValue, _isFallback: true }));
					}
				}
			}

			renderList(matches, { useUrlAsDesc: false, activeIndex: 0 });

			if (settings.showHistory !== false && rawValue.trim() !== "" && !value.startsWith("/")) {
				scheduleLiveHistorySearch(rawValue.trim());
			}
		}

		function openUrl(url, newTab) {
			if (!url) {
				return;
			}
			if (newTab) {
				safeSendMessage({ request: "open-url-new-tab", url: url });
			} else {
				window.open(url, "_self");
			}
		}

		function handleAction(e) {
			var action = visibleItems[activeIndex];
			if (!action) {
				return;
			}
			var newTab = Boolean(e && (e.ctrlKey || e.metaKey));
			var rawInput = inputEl.value;
			var inputVal = rawInput.toLowerCase();
			closeOmni();

			if (inputVal.startsWith("/remove")) {
				safeSendMessage({ request: "remove", type: action.type, action: action });
			} else if (inputVal.startsWith("/history") || inputVal.startsWith("/bookmarks")) {
				openUrl(action.url, newTab);
			} else {
				safeSendMessage({ request: action.action, tab: action, query: rawInput, newTab: newTab });
				switch (action.action) {
					case "bookmark":
					case "history-item":
						openUrl(action.url, newTab);
						break;
					case "scroll-bottom":
						window.scrollTo(0, document.body.scrollHeight);
						showToast(action);
						break;
					case "scroll-top":
						window.scrollTo(0, 0);
						break;
					case "navigation":
						openUrl(action.url, newTab);
						break;
					case "fullscreen":
						document.documentElement.requestFullscreen();
						break;
					case "new-tab":
						window.open("");
						break;
					case "email":
						window.open("mailto:");
						break;
					case "url":
						openUrl(action.url, newTab);
						break;
					case "goto":
						openUrl(addhttp(rawInput), newTab);
						break;
					case "print":
						window.print();
						break;
					case "remove-all":
					case "remove-history":
					case "remove-cookies":
					case "remove-cache":
					case "remove-local-storage":
					case "remove-passwords":
						showToast(action);
						break;
				}
			}
		}

		function closeSelectedTab() {
			var action = visibleItems[activeIndex];
			if (!action || action.type !== "tab" || typeof action.id !== "number") {
				return;
			}
			var targetId = action.id;
			safeSendMessage({ request: "remove", type: "tab", action: action });

			var nextActions = actions.filter((a) => !(a && a.type === "tab" && a.id === targetId));
			applyActionsData(nextActions);

			var nextVisible = visibleItems.filter((item, idx) => idx !== activeIndex && !(item && item.type === "tab" && item.id === targetId));
			var nextActive = nextVisible.length ? Math.min(activeIndex, nextVisible.length - 1) : 0;
			renderList(nextVisible, { useUrlAsDesc: useUrlAsDescMode, activeIndex: nextActive, preserveScroll: true });
		}

		function openShortcuts() {
			safeSendMessage({ request: "extensions/shortcuts" });
		}

		// New tab page workaround (only auto-mount on Omni's own newtab page)
		if (isNewTabPage()) {
			if (document.readyState === "loading") {
				document.addEventListener("DOMContentLoaded", () => openOmni(), { once: true });
			} else {
				openOmni();
			}
		}

		// Lightweight O(1) focus trap while Omni is open (replaces slow DOM-scanning focusLock)
		document.addEventListener("focusin", (e) => {
			if (!isOpen || !hostEl || !hostEl.isConnected || !inputEl) {
				return;
			}
			var path = e.composedPath ? e.composedPath() : [];
			if (path.indexOf(hostEl) === -1) {
				focusInputNow();
			}
		}, true);

		var down = [];

		// Capture-phase keyboard handler registered at document_start (runs before x.com and SPA listeners)
		window.addEventListener("keydown", (e) => {
			down[e.keyCode] = true;
			if (!isContextValid()) {
				return;
			}

			// Local instant toggle if the user's configured Omni shortcut reaches the page
			if (e.isTrusted && openShortcutSpec && matchesShortcutEvent(e, openShortcutSpec)) {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();
				lastLocalToggleAt = performance.now();
				if (isOverlayVisible()) {
					closeOmni();
				} else {
					openOmni();
				}
				return;
			}

			if (!isOpen) {
				return;
			}
			if (!hostEl || !hostEl.isConnected) {
				resetDetachedState();
				return;
			}

			var key = e.key ? e.key.toLowerCase() : "";
			var isPrev = e.keyCode === 38 || e.key === "ArrowUp" ||
				(e.ctrlKey && !e.metaKey && !e.altKey && (key === "p" || e.code === "KeyP" || e.keyCode === 80));
			var isNext = e.keyCode === 40 || e.key === "ArrowDown" ||
				(e.ctrlKey && !e.metaKey && !e.altKey && (key === "n" || e.code === "KeyN" || e.keyCode === 78));
			var isCloseTab = !e.isComposing && e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey &&
				(key === "x" || e.code === "KeyX" || e.keyCode === 88);

			if (isPrev) {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();
				moveSelection(-1);
			} else if (isNext) {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();
				moveSelection(1);
			} else if (isCloseTab) {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();
				closeSelectedTab();
			} else if (e.keyCode === 9 || e.key === "Tab") {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();
				moveSelection(e.shiftKey ? -1 : 1);
			} else if (e.keyCode === 27 || e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();
				closeOmni();
			} else if ((e.keyCode === 13 || e.key === "Enter") && !e.isComposing) {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();
				handleAction(e);
			}
		}, true);

		document.addEventListener("keyup", (e) => {
			if (e && e.key == "Escape" && isOverlayVisible()) {
				closeOmni();
			}
			if (down[18] && down[16] && down[80]) {
				if (actions.find(x => x.action == "pin") != undefined) {
					safeSendMessage({ request: "pin" });
				} else {
					safeSendMessage({ request: "unpin" });
				}
			} else if (down[18] && down[16] && down[77]) {
				if (actions.find(x => x.action == "mute") != undefined) {
					safeSendMessage({ request: "mute" });
				} else {
					safeSendMessage({ request: "unmute" });
				}
			} else if (down[18] && down[16] && down[67]) {
				window.open("mailto:");
			}
			down = [];
		});

		if (isContextValid()) {
			try {
				chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
					if (!message || !isContextValid()) {
						return;
					}
					if (message.request == "open-omni") {
						if (performance.now() - lastLocalToggleAt < 250) {
							applyActionsData(message.actions, message.settings, message.shortcut);
							if (sendResponse) sendResponse({ ok: true });
							return;
						}
						if (isOverlayVisible()) {
							closeOmni();
						} else {
							openOmni(message);
						}
						if (sendResponse) {
							sendResponse({ ok: true });
						}
					} else if (message.request == "close-omni") {
						closeOmni();
						if (sendResponse) {
							sendResponse({ ok: true });
						}
					}
				});
			} catch (e) {}
		}

		document.addEventListener("click", (e) => {
			if (e.target && e.target.closest && e.target.closest("#open-page-omni-extension-thing")) {
				openShortcuts();
			}
		});
	}

	initOmni();
})();
