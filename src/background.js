let actions = [];
let newtaburl = "";

const DEFAULT_SETTINGS = {
	showTabs: true,
	showBookmarks: true,
	showHistory: true,
	showActions: true,
	showSearch: true,
	panelOpacity: 85,
	disabledActions: []
};

const BOOKMARKS_TTL_MS = 30000;
const HISTORY_TTL_MS = 15000;

let cachedSettings = null;
let cachedBookmarks = null;
let bookmarksFetchedAt = 0;
let cachedHistory = null;
let historyFetchedAt = 0;
let cachedTabs = null;
let tabsDirty = true;
let cachedShortcut = null;
let buildInFlight = null;

const getSettings = (force) => new Promise((resolve) => {
	if (!force && cachedSettings) {
		resolve(cachedSettings);
		return;
	}
	try {
		chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
			if (chrome.runtime.lastError) {
				resolve(Object.assign({}, DEFAULT_SETTINGS));
				return;
			}
			cachedSettings = Object.assign({}, DEFAULT_SETTINGS, stored || {});
			resolve(cachedSettings);
		});
	} catch (e) {
		resolve(Object.assign({}, DEFAULT_SETTINGS));
	}
});

const syncOpenShortcut = () => {
	if (!chrome.commands || !chrome.commands.getAll) {
		return;
	}
	try {
		chrome.commands.getAll((commands) => {
			if (chrome.runtime.lastError || !Array.isArray(commands)) {
				return;
			}
			const cmd = commands.find((c) => c.name === "open-omni");
			const shortcut = cmd && typeof cmd.shortcut === "string" ? cmd.shortcut : "";
			if (shortcut !== cachedShortcut) {
				cachedShortcut = shortcut;
				try {
					chrome.storage.local.set({ omniOpenShortcut: shortcut });
				} catch (e) {}
			}
		});
	} catch (e) {}
};

const getHostname = (url) => {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch (e) {
		return "";
	}
};

// Get the current tab
const getCurrentTab = async () => {
	let [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
	if (!tab) {
		[tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	}
	return tab;
};

// Build default browser actions
const getDefaultActions = async (currentTab) => {
	const response = currentTab || await getCurrentTab();
	const isMac = typeof navigator !== "undefined" && navigator.platform && navigator.platform.toUpperCase().indexOf("MAC") >= 0;
	let muteaction = {id:"mute-tab", category:"Tabs & Navigation", title:"Mute tab", desc:"Mute the current tab", type:"action", action:"mute", emoji:true, emojiChar:"🔇", keycheck:true, keys:['⌥','⇧', 'M']};
	let pinaction = {id:"pin-tab", category:"Tabs & Navigation", title:"Pin tab", desc:"Pin the current tab", type:"action", action:"pin", emoji:true, emojiChar:"📌", keycheck:true, keys:['⌥','⇧', 'P']};
	if (response && response.mutedInfo && response.mutedInfo.muted) {
		muteaction = {id:"mute-tab", category:"Tabs & Navigation", title:"Unmute tab", desc:"Unmute the current tab", type:"action", action:"unmute", emoji:true, emojiChar:"🔈", keycheck:true, keys:['⌥','⇧', 'M']};
	}
	if (response && response.pinned) {
		pinaction = {id:"pin-tab", category:"Tabs & Navigation", title:"Unpin tab", desc:"Unpin the current tab", type:"action", action:"unpin", emoji:true, emojiChar:"📌", keycheck:true, keys:['⌥','⇧', 'P']};
	}
	const defaultActions = [
		{id:"new-tab", category:"Tabs & Navigation", title:"New tab", desc:"Open a new tab", type:"action", action:"new-tab", emoji:true, emojiChar:"✨", keycheck:true, keys:['⌘','T']},
		{id:"create-bookmark", category:"Browser & Tools", title:"Bookmark", desc:"Create a bookmark", type:"action", action:"create-bookmark", emoji:true, emojiChar:"📕", keycheck:true, keys:['⌘','D']},
		pinaction,
		{id:"fullscreen", category:"Tabs & Navigation", title:"Fullscreen", desc:"Make the page fullscreen", type:"action", action:"fullscreen", emoji:true, emojiChar:"🖥", keycheck:true, keys:['⌘', 'Ctrl', 'F']},
		muteaction,
		{id:"reload", category:"Tabs & Navigation", title:"Reload", desc:"Reload the page", type:"action", action:"reload", emoji:true, emojiChar:"♻️", keycheck:true, keys:['⌘','⇧', 'R']},
		{id:"omni-settings", category:"Browser & Tools", title:"inmo settings", desc:"Configure sources, actions, and appearance in inmo", type:"action", action:"omni-settings", emoji:true, emojiChar:"🎛️", keycheck:false},
		{id:"help", category:"Browser & Tools", title:"Help", desc:"View inmo on GitHub", type:"action", action:"url", url:"https://github.com/skyf0cker/omni", emoji:true, emojiChar:"🤔", keycheck:false},
		{id:"compose-email", category:"Create & Web Shortcuts", title:"Compose email", desc:"Compose a new email", type:"action", action:"email", emoji:true, emojiChar:"✉️", keycheck:true, keys:['⌥','⇧', 'C']},
		{id:"print-page", category:"Browser & Tools", title:"Print page", desc:"Print the current page", type:"action", action:"print", emoji:true, emojiChar:"🖨️", keycheck:true, keys:['⌘', 'P']},
		{id:"new-notion", category:"Create & Web Shortcuts", title:"New Notion page", desc:"Create a new Notion page", type:"action", action:"url", url:"https://notion.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-notion.png"), keycheck:false},
		{id:"new-sheets", category:"Create & Web Shortcuts", title:"New Sheets spreadsheet", desc:"Create a new Google Sheets spreadsheet", type:"action", action:"url", url:"https://sheets.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-sheets.png"), keycheck:false},
		{id:"new-docs", category:"Create & Web Shortcuts", title:"New Docs document", desc:"Create a new Google Docs document", type:"action", action:"url", emoji:false, url:"https://docs.new", favIconUrl:chrome.runtime.getURL("assets/logo-docs.png"), keycheck:false},
		{id:"new-slides", category:"Create & Web Shortcuts", title:"New Slides presentation", desc:"Create a new Google Slides presentation", type:"action", action:"url", url:"https://slides.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-slides.png"), keycheck:false},
		{id:"new-forms", category:"Create & Web Shortcuts", title:"New form", desc:"Create a new Google Forms form", type:"action", action:"url", url:"https://forms.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-forms.png"), keycheck:false},
		{id:"new-medium", category:"Create & Web Shortcuts", title:"New Medium story", desc:"Create a new Medium story", type:"action", action:"url", url:"https://story.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-medium.png"), keycheck:false},
		{id:"new-github-repo", category:"Create & Web Shortcuts", title:"New GitHub repository", desc:"Create a new GitHub repository", type:"action", action:"url", url:"https://github.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-github.png"), keycheck:false},
		{id:"new-github-gist", category:"Create & Web Shortcuts", title:"New GitHub gist", desc:"Create a new GitHub gist", type:"action", action:"url", url:"https://gist.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-github.png"), keycheck:false},
		{id:"new-codepen", category:"Create & Web Shortcuts", title:"New CodePen pen", desc:"Create a new CodePen pen", type:"action", action:"url", url:"https://pen.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-codepen.png"), keycheck:false},
		{id:"new-excel", category:"Create & Web Shortcuts", title:"New Excel spreadsheet", desc:"Create a new Excel spreadsheet", type:"action", action:"url", url:"https://excel.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-excel.png"), keycheck:false},
		{id:"new-powerpoint", category:"Create & Web Shortcuts", title:"New PowerPoint presentation", desc:"Create a new PowerPoint presentation", type:"action", action:"url", url:"https://powerpoint.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-powerpoint.png"), keycheck:false},
		{id:"new-word", category:"Create & Web Shortcuts", title:"New Word document", desc:"Create a new Word document", type:"action", action:"url", url:"https://word.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-word.png"), keycheck:false},
		{id:"new-whiteboard", category:"Create & Web Shortcuts", title:"Create a whiteboard", desc:"Create a collaborative whiteboard", type:"action", action:"url", url:"https://whiteboard.new", emoji:true, emojiChar:"🧑‍🏫", keycheck:false},
		{id:"new-recording", category:"Create & Web Shortcuts", title:"Record a video", desc:"Record and edit a video", type:"action", action:"url", url:"https://recording.new", emoji:true, emojiChar:"📹", keycheck:false},
		{id:"new-figma", category:"Create & Web Shortcuts", title:"Create a Figma file", desc:"Create a new Figma file", type:"action", action:"url", url:"https://figma.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-figma.png"), keycheck:false},
		{id:"new-figjam", category:"Create & Web Shortcuts", title:"Create a FigJam file", desc:"Create a new FigJam file", type:"action", action:"url", url:"https://figjam.new", emoji:true, emojiChar:"🖌", keycheck:false},
		{id:"new-producthunt", category:"Create & Web Shortcuts", title:"Hunt a product", desc:"Submit a product to Product Hunt", type:"action", action:"url", url:"https://www.producthunt.com/posts/new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-producthunt.png"), keycheck:false},
		{id:"new-tweet", category:"Create & Web Shortcuts", title:"Make a tweet", desc:"Make a tweet on Twitter", type:"action", action:"url", url:"https://twitter.com/intent/tweet", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-twitter.png"), keycheck:false},
		{id:"new-playlist", category:"Create & Web Shortcuts", title:"Create a playlist", desc:"Create a Spotify playlist", type:"action", action:"url", url:"https://playlist.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-spotify.png"), keycheck:false},
		{id:"new-canva", category:"Create & Web Shortcuts", title:"Create a Canva design", desc:"Create a new design with Canva", type:"action", action:"url", url:"https://design.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-canva.png"), keycheck:false},
		{id:"new-podcast", category:"Create & Web Shortcuts", title:"Create a new podcast episode", desc:"Create a new podcast episode with Anchor", type:"action", action:"url", url:"https://episode.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-anchor.png"), keycheck:false},
		{id:"new-photoshop", category:"Create & Web Shortcuts", title:"Edit an image", desc:"Edit an image with Adobe Photoshop", type:"action", action:"url", url:"https://photo.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-photoshop.png"), keycheck:false},
		{id:"new-pdf", category:"Create & Web Shortcuts", title:"Convert to PDF", desc:"Convert a file to PDF", type:"action", action:"url", url:"https://pdf.new", emoji:true, emojiChar:"📄", keycheck:false},
		{id:"new-qr", category:"Create & Web Shortcuts", title:"Scan a QR code", desc:"Scan a QR code with your camera", type:"action", action:"url", url:"https://scan.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-qr.png"), keycheck:false},
		{id:"new-asana", category:"Create & Web Shortcuts", title:"Add a task to Asana", desc:"Create a new task in Asana", type:"action", action:"url", url:"https://task.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-asana.png"), keycheck:false},
		{id:"new-linear", category:"Create & Web Shortcuts", title:"Add an issue to Linear", desc:"Create a new issue in Linear", type:"action", action:"url", url:"https://linear.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-linear.png"), keycheck:false},
		{id:"new-wip", category:"Create & Web Shortcuts", title:"Add a task to WIP", desc:"Create a new task in WIP", type:"action", action:"url", url:"https://todo.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-wip.png"), keycheck:false},
		{id:"new-calendar", category:"Create & Web Shortcuts", title:"Create an event", desc:"Add an event to Google Calendar", type:"action", action:"url", url:"https://cal.new", emoji:false, favIconUrl:chrome.runtime.getURL("assets/logo-calendar.png"), keycheck:false},
		{id:"new-keep", category:"Create & Web Shortcuts", title:"Add a note", desc:"Add a note to Google Keep", type:"action", action:"url", emoji:false, url:"https://note.new", favIconUrl:chrome.runtime.getURL("assets/logo-keep.png"), keycheck:false},
		{id:"new-meet", category:"Create & Web Shortcuts", title:"New meeting", desc:"Start a Google Meet meeting", type:"action", action:"url", emoji:false, url:"https://meet.new", favIconUrl:chrome.runtime.getURL("assets/logo-meet.png"), keycheck:false},
		{id:"browsing-history", category:"Browser & Tools", title:"Browsing history", desc:"Browse through your browsing history", type:"action", action:"history", emoji:true, emojiChar:"🗂", keycheck:true, keys:['⌘','Y']},
		{id:"incognito", category:"Tabs & Navigation", title:"Incognito mode", desc:"Open an incognito window", type:"action", action:"incognito", emoji:true, emojiChar:"🕵️", keycheck:true, keys:['⌘','⇧', 'N']},
		{id:"downloads", category:"Browser & Tools", title:"Downloads", desc:"Browse through your downloads", type:"action", action:"downloads", emoji:true, emojiChar:"📦", keycheck:true, keys:['⌘','⇧', 'J']},
		{id:"extensions", category:"Browser & Tools", title:"Extensions", desc:"Manage your Chrome Extensions", type:"action", action:"extensions", emoji:true, emojiChar:"🧩", keycheck:false, keys:['⌘','D']},
		{id:"browser-settings", category:"Browser & Tools", title:"Chrome settings", desc:"Open the Chrome settings", type:"action", action:"settings", emoji:true, emojiChar:"⚙️", keycheck:true, keys:['⌘',',']},
		{id:"scroll-bottom", category:"Tabs & Navigation", title:"Scroll to bottom", desc:"Scroll to the bottom of the page", type:"action", action:"scroll-bottom", emoji:true, emojiChar:"👇", keycheck:true, keys:['⌘','↓']},
		{id:"scroll-top", category:"Tabs & Navigation", title:"Scroll to top", desc:"Scroll to the top of the page", type:"action", action:"scroll-top", emoji:true, emojiChar:"👆", keycheck:true, keys:['⌘','↑']},
		{id:"go-back", category:"Tabs & Navigation", title:"Go back", desc:"Go back in history for the current tab", type:"action", action:"go-back", emoji:true, emojiChar:"👈",  keycheck:true, keys:['⌘','←']},
		{id:"go-forward", category:"Tabs & Navigation", title:"Go forward", desc:"Go forward in history for the current tab", type:"action", action:"go-forward", emoji:true, emojiChar:"👉", keycheck:true, keys:['⌘','→']},
		{id:"duplicate-tab", category:"Tabs & Navigation", title:"Duplicate tab", desc:"Make a copy of the current tab", type:"action", action:"duplicate-tab", emoji:true, emojiChar:"📋", keycheck:true, keys:['⌥','⇧', 'D']},
		{id:"close-tab", category:"Tabs & Navigation", title:"Close tab", desc:"Close the current tab", type:"action", action:"close-tab", emoji:true, emojiChar:"🗑", keycheck:true, keys:['⌘','W']},
		{id:"close-window", category:"Tabs & Navigation", title:"Close window", desc:"Close the current window", type:"action", action:"close-window", emoji:true, emojiChar:"💥", keycheck:true, keys:['⌘','⇧', 'W']},
		{id:"manage-data", category:"Privacy & Data", title:"Manage browsing data", desc:"Manage your browsing data", type:"action", action:"manage-data", emoji:true, emojiChar:"🔬", keycheck:true, keys:['⌘','⇧', 'Delete']},
		{id:"remove-all", category:"Privacy & Data", title:"Clear all browsing data", desc:"Clear all of your browsing data", type:"action", action:"remove-all", emoji:true, emojiChar:"🧹", keycheck:false, keys:['⌘','D']},
		{id:"remove-history", category:"Privacy & Data", title:"Clear browsing history", desc:"Clear all of your browsing history", type:"action", action:"remove-history", emoji:true, emojiChar:"🗂", keycheck:false, keys:['⌘','D']},
		{id:"remove-cookies", category:"Privacy & Data", title:"Clear cookies", desc:"Clear all cookies", type:"action", action:"remove-cookies", emoji:true, emojiChar:"🍪", keycheck:false, keys:['⌘','D']},
		{id:"remove-cache", category:"Privacy & Data", title:"Clear cache", desc:"Clear the cache", type:"action", action:"remove-cache", emoji:true, emojiChar:"🗄", keycheck:false, keys:['⌘','D']},
		{id:"remove-local-storage", category:"Privacy & Data", title:"Clear local storage", desc:"Clear the local storage", type:"action", action:"remove-local-storage", emoji:true, emojiChar:"📦", keycheck:false, keys:['⌘','D']},
		{id:"remove-passwords", category:"Privacy & Data", title:"Clear passwords", desc:"Clear all saved passwords", type:"action", action:"remove-passwords", emoji:true, emojiChar:"🔑", keycheck:false, keys:['⌘','D']},
	];

	if (!isMac) {
		for (const action of defaultActions) {
			switch (action.action) {
				case "reload":
					action.keys = ['F5'];
					break;
				case "fullscreen":
					action.keys = ['F11'];
					break;
				case "downloads":
					action.keys = ['Ctrl', 'J'];
					break;
				case "settings":
					action.keycheck = false;
					break;
				case "history":
					action.keys = ['Ctrl', 'H'];
					break;
				case "go-back":
					action.keys = ['Alt','←'];
					break;
				case "go-forward":
					action.keys = ['Alt','→'];
					break;
				case "scroll-top":
					action.keys = ['Home'];
					break;
				case "scroll-bottom":
					action.keys = ['End'];
					break;
			}
			for (const key in action.keys) {
				if (action.keys[key] === "⌘") {
					action.keys[key] = "Ctrl";
				} else if (action.keys[key] === "⌥") {
					action.keys[key] = "Alt";
				}
			}
		}
	}
	return defaultActions;
};

const isRestrictedUrl = (url) => {
	if (!url || typeof url !== "string") {
		return true;
	}
	const lower = url.toLowerCase();
	if (
		lower.startsWith("chrome://") ||
		lower.startsWith("edge://") ||
		lower.startsWith("about:") ||
		lower.startsWith("chrome-extension://") ||
		lower.startsWith("devtools://") ||
		lower.startsWith("view-source:")
	) {
		return true;
	}
	try {
		const parsed = new URL(url);
		const host = parsed.hostname.toLowerCase();
		if (host === "chrome.google.com" || host === "chromewebstore.google.com") {
			return true;
		}
	} catch (e) {
		return true;
	}
	return false;
};

const isOwnNewTabUrl = (url) => {
	if (!url || typeof url !== "string") {
		return false;
	}
	try {
		return url === chrome.runtime.getURL("newtab.html");
	} catch (e) {
		return false;
	}
};

const injectOmniIntoTab = async (tabId) => {
	const manifest = chrome.runtime.getManifest();
	const contentScript = manifest.content_scripts && manifest.content_scripts[0];
	if (!contentScript) {
		return;
	}
	const cssFiles = Array.isArray(contentScript.css) ? contentScript.css : [];
	const jsFiles = Array.isArray(contentScript.js) ? contentScript.js : [];

	if (cssFiles.length) {
		try {
			await chrome.scripting.insertCSS({
				target: { tabId },
				files: cssFiles,
			});
		} catch (e) {
			// Shadow DOM has embedded styles; CSS insert failure must not block script injection
		}
	}
	if (jsFiles.length) {
		await chrome.scripting.executeScript({
			target: { tabId },
			files: jsFiles,
		});
	}
};

const buildOpenPayload = () => {
	const payload = { request: "open-omni" };
	if (actions.length > 0) {
		payload.actions = actions;
		payload.settings = cachedSettings || DEFAULT_SETTINGS;
	}
	if (cachedShortcut !== null) {
		payload.shortcut = cachedShortcut;
	}
	return payload;
};

const sendOpenToTopFrame = async (tabId, payload) => {
	const res = await chrome.tabs.sendMessage(tabId, payload, { frameId: 0 });
	return Boolean(res && res.ok);
};

const openOmniInTab = async (tab) => {
	if (!tab || typeof tab.id !== "number") {
		return;
	}
	const payload = buildOpenPayload();
	try {
		if (await sendOpenToTopFrame(tab.id, payload)) {
			return;
		}
	} catch (err) {
		// Content script may not be injected yet (e.g. pre-existing tab or reloaded extension)
	}
	if (isRestrictedUrl(tab.url)) {
		return;
	}
	try {
		await injectOmniIntoTab(tab.id);
		await sendOpenToTopFrame(tab.id, payload);
	} catch (err) {
		// Ignore restricted or closed tabs
	}
};

// Open on install
chrome.runtime.onInstalled.addListener((object) => {
	syncOpenShortcut();
	chrome.windows.getAll({ populate: true }, (windows) => {
		for (const currentWindow of windows || []) {
			for (const currentTab of currentWindow.tabs || []) {
				if (
					currentTab &&
					typeof currentTab.id === "number" &&
					currentTab.url &&
					/^https?:\/\//i.test(currentTab.url) &&
					!isRestrictedUrl(currentTab.url)
				) {
					injectOmniIntoTab(currentTab.id).catch(() => {});
				}
			}
		}
	});

	if (object.reason === "install") {
		chrome.tabs.create({ url: "https://alyssax.com/omni/" });
	}
});

chrome.runtime.onStartup.addListener(() => {
	syncOpenShortcut();
});

// Check when the extension button is clicked
chrome.action.onClicked.addListener((tab) => {
	openOmniInTab(tab).catch(() => {});
});

// Listen for the open omni shortcut
chrome.commands.onCommand.addListener((command, tab) => {
	if (command === "open-omni") {
		const handleTab = (targetTab) => {
			if (!targetTab) return;
			if (!isRestrictedUrl(targetTab.url) || isOwnNewTabUrl(targetTab.url)) {
				openOmniInTab(targetTab).catch(() => {});
			} else {
				chrome.tabs.create({
					url: "./newtab.html"
				}).then(() => {
					newtaburl = targetTab.url;
					chrome.tabs.remove(targetTab.id);
				}).catch(() => {});
			}
		};
		if (tab && typeof tab.id === "number") {
			handleTab(tab);
		} else {
			getCurrentTab().then(handleTab).catch(() => {});
		}
		syncOpenShortcut();
	}
});

// Restore the new tab page (workaround to show Omni in new tab page)
function restoreNewTab() {
	getCurrentTab().then((response) => {
		if (!response) return;
		chrome.tabs.create({
			url: newtaburl || "chrome://newtab"
		}).then(() => {
			chrome.tabs.remove(response.id);
		});
	});
}

const getTabsList = (force) => new Promise((resolve) => {
	if (!force && !tabsDirty && cachedTabs) {
		resolve(cachedTabs);
		return;
	}
	chrome.tabs.query({}, (tabs) => {
		const mapped = (tabs || []).map((tab) => {
			const url = tab.url || tab.pendingUrl || "";
			const host = getHostname(url);
			return {
				id: tab.id,
				index: tab.index,
				windowId: tab.windowId,
				active: Boolean(tab.active),
				pinned: Boolean(tab.pinned),
				mutedInfo: tab.mutedInfo || null,
				title: tab.title || host || url,
				url: url,
				favIconUrl: tab.favIconUrl || "",
				desc: host ? "Chrome tab · " + host : "Chrome tab",
				keycheck: false,
				action: "switch-tab",
				type: "tab"
			};
		});
		cachedTabs = mapped;
		tabsDirty = false;
		resolve(mapped);
	});
});

const getBookmarksList = (force) => new Promise((resolve) => {
	if (!force && cachedBookmarks && Date.now() - bookmarksFetchedAt < BOOKMARKS_TTL_MS) {
		resolve(cachedBookmarks);
		return;
	}
	const list = [];
	const process_bookmark = (bookmarks) => {
		for (const bookmark of bookmarks || []) {
			if (bookmark.url) {
				list.push({title:bookmark.title || bookmark.url, desc:"Bookmark", id:bookmark.id, url:bookmark.url, type:"bookmark", action:"bookmark", emoji:true, emojiChar:"⭐️", keycheck:false});
			}
			if (bookmark.children) {
				process_bookmark(bookmark.children);
			}
		}
	};
	chrome.bookmarks.getRecent(100, (bookmarks) => {
		process_bookmark(bookmarks);
		cachedBookmarks = list;
		bookmarksFetchedAt = Date.now();
		resolve(list);
	});
});

const getHistoryList = (force) => new Promise((resolve) => {
	if (!force && cachedHistory && Date.now() - historyFetchedAt < HISTORY_TTL_MS) {
		resolve(cachedHistory);
		return;
	}
	chrome.history.search({ text: "", maxResults: 150, startTime: 0 }, (items) => {
		const seen = new Set();
		const list = [];
		for (const item of items || []) {
			if (!item.url || seen.has(item.url)) continue;
			seen.add(item.url);
			const host = getHostname(item.url);
			list.push({
				title: item.title || host || item.url,
				desc: host ? "History · " + host : item.url,
				id: item.id,
				url: item.url,
				type: "history",
				action: "history-item",
				emoji: true,
				emojiChar: "🏛",
				keycheck: false
			});
		}
		cachedHistory = list;
		historyFetchedAt = Date.now();
		resolve(list);
	});
});

const buildActions = async (senderTab) => {
	if (buildInFlight) {
		return buildInFlight;
	}
	buildInFlight = (async () => {
		const settings = await getSettings();
		const disabledSet = new Set(Array.isArray(settings.disabledActions) ? settings.disabledActions : []);
		const [tabs, bookmarks, history] = await Promise.all([
			settings.showTabs ? getTabsList() : Promise.resolve([]),
			settings.showBookmarks ? getBookmarksList() : Promise.resolve([]),
			settings.showHistory ? getHistoryList() : Promise.resolve([])
		]);
		const activeTab = senderTab || tabs.find((t) => t.active) || null;
		const rawDefaultActions = settings.showActions ? await getDefaultActions(activeTab) : [];
		const defaultActions = rawDefaultActions.filter((item) => !item.id || !disabledSet.has(item.id));
		const search = settings.showSearch ? [
			{title:"Search", desc:"Search for a query", type:"action", action:"search", emoji:true, emojiChar:"🔍", keycheck:false},
			{title:"Search", desc:"Go to website", type:"action", action:"goto", emoji:true, emojiChar:"🔍", keycheck:false}
		] : [];
		actions = tabs.concat(defaultActions, bookmarks, history, search);
		return { actions, settings, shortcut: cachedShortcut };
	})();
	try {
		return await buildInFlight;
	} finally {
		buildInFlight = null;
	}
};

// Lightweight cache invalidation (no background API storms on every tab event)
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
	if (
		changeInfo &&
		(changeInfo.title !== undefined ||
			changeInfo.url !== undefined ||
			changeInfo.favIconUrl !== undefined ||
			changeInfo.pinned !== undefined ||
			changeInfo.mutedInfo !== undefined ||
			changeInfo.status === "complete")
	) {
		tabsDirty = true;
	}
});
chrome.tabs.onCreated.addListener(() => { tabsDirty = true; });
chrome.tabs.onRemoved.addListener(() => { tabsDirty = true; });
chrome.tabs.onMoved.addListener(() => { tabsDirty = true; });

if (chrome.bookmarks) {
	const invalidateBookmarks = () => { cachedBookmarks = null; bookmarksFetchedAt = 0; };
	chrome.bookmarks.onCreated.addListener(invalidateBookmarks);
	chrome.bookmarks.onRemoved.addListener(invalidateBookmarks);
	chrome.bookmarks.onChanged.addListener(invalidateBookmarks);
	chrome.bookmarks.onMoved.addListener(invalidateBookmarks);
}

if (chrome.storage && chrome.storage.onChanged) {
	chrome.storage.onChanged.addListener((changes, area) => {
		if (area === "sync") {
			cachedSettings = null;
		}
	});
}

// Lots of different actions
const switchTab = (tab) => {
	if (tab && typeof tab.id === "number") {
		chrome.tabs.update(tab.id, { active: true }).catch(() => {});
	} else if (tab) {
		chrome.tabs.highlight({
			tabs: tab.index,
			windowId: tab.windowId
		});
	}
	if (tab && typeof tab.windowId === "number") {
		chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
	}
};
const goBack = (tab) => {
	if (tab && typeof tab.id === "number") {
		chrome.tabs.goBack(tab.id).catch(() => {});
	} else {
		chrome.tabs.goBack().catch(() => {});
	}
};
const goForward = (tab) => {
	if (tab && typeof tab.id === "number") {
		chrome.tabs.goForward(tab.id).catch(() => {});
	} else {
		chrome.tabs.goForward().catch(() => {});
	}
};
const duplicateTab = () => {
	getCurrentTab().then((response) => {
		if (response) chrome.tabs.duplicate(response.id);
	});
};
const createBookmark = () => {
	getCurrentTab().then((response) => {
		if (!response) return;
		chrome.bookmarks.create({
			title: response.title,
			url: response.url
		});
	});
};
const muteTab = (mute) => {
	getCurrentTab().then((response) => {
		if (response) chrome.tabs.update(response.id, { muted: mute });
	});
};
const reloadTab = () => {
	chrome.tabs.reload();
};
const pinTab = (pin) => {
	getCurrentTab().then((response) => {
		if (response) chrome.tabs.update(response.id, { pinned: pin });
	});
};
const clearAllData = () => {
	chrome.browsingData.remove({
		"since": (new Date()).getTime()
	}, {
		"appcache": true,
		"cache": true,
		"cacheStorage": true,
		"cookies": true,
		"downloads": true,
		"fileSystems": true,
		"formData": true,
		"history": true,
		"indexedDB": true,
		"localStorage": true,
		"passwords": true,
		"serviceWorkers": true,
		"webSQL": true
	});
};
const clearBrowsingData = () => {
	chrome.browsingData.removeHistory({"since": 0});
};
const clearCookies = () => {
	chrome.browsingData.removeCookies({"since": 0});
};
const clearCache = () => {
	chrome.browsingData.removeCache({"since": 0});
};
const clearLocalStorage = () => {
	chrome.browsingData.removeLocalStorage({"since": 0});
};
const clearPasswords = () => {
	chrome.browsingData.removePasswords({"since": 0});
};
const openChromeUrl = (url) => {
	chrome.tabs.create({url: 'chrome://'+url+'/'});
};
const openIncognito = () => {
	chrome.windows.create({"incognito": true});
};
const closeWindow = (id) => {
	chrome.windows.remove(id);
};
const closeTab = (tab) => {
	if (tab && typeof tab.id === "number") {
		tabsDirty = true;
		chrome.tabs.remove(tab.id).catch(() => {});
	}
};
const closeCurrentTab = () => {
	getCurrentTab().then(closeTab);
};
const removeBookmark = (bookmark) => {
	if (bookmark && bookmark.id) {
		chrome.bookmarks.remove(bookmark.id);
	}
};

// Receive messages from any tab
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
	switch (message.request) {
		case "get-actions":
			if (cachedShortcut === null) {
				syncOpenShortcut();
			}
			buildActions(sender && sender.tab ? sender.tab : null).then((payload) => {
				sendResponse(payload);
			}).catch(() => {
				sendResponse({ actions: actions, settings: cachedSettings || DEFAULT_SETTINGS, shortcut: cachedShortcut });
			});
			return true;
		case "get-action-catalog":
			getDefaultActions(sender && sender.tab ? sender.tab : null).then((list) => {
				const catalog = list.map((a) => ({
					id: a.id,
					category: a.category || "Other",
					title: a.id === "pin-tab" ? "Pin / Unpin tab" : a.id === "mute-tab" ? "Mute / Unmute tab" : a.title,
					desc: a.desc,
					emoji: Boolean(a.emoji),
					emojiChar: a.emojiChar || "",
					favIconUrl: a.favIconUrl || ""
				}));
				sendResponse({ catalog });
			}).catch(() => {
				sendResponse({ catalog: [] });
			});
			return true;
		case "omni-settings":
			chrome.runtime.openOptionsPage();
			break;
		case "switch-tab":
			switchTab(message.tab);
			break;
		case "go-back":
			goBack(sender && sender.tab ? sender.tab : message.tab);
			break;
		case "go-forward":
			goForward(sender && sender.tab ? sender.tab : message.tab);
			break;
		case "duplicate-tab":
			duplicateTab();
			break;
		case "create-bookmark":
			createBookmark();
			break;
		case "mute":
			muteTab(true);
			break;
		case "unmute":
			muteTab(false);
			break;
		case "reload":
			reloadTab();
			break;
		case "pin":
			pinTab(true);
			break;
		case "unpin":
			pinTab(false);
			break;
		case "remove-all":
			clearAllData();
			break;
		case "remove-history":
			clearBrowsingData();
			break;
		case "remove-cookies":
			clearCookies();
			break;
		case "remove-cache":
			clearCache();
			break;
		case "remove-local-storage":
			clearLocalStorage();
			break;
		case "remove-passwords":
			clearPasswords();
			break;
		case "history":
		case "downloads":
		case "extensions":
		case "settings":
		case "extensions/shortcuts":
			openChromeUrl(message.request);
			break;
		case "manage-data":
			openChromeUrl("settings/clearBrowserData");
			break;
		case "incognito":
			openIncognito();
			break;
		case "close-window":
			if (sender && sender.tab) closeWindow(sender.tab.windowId);
			break;
		case "close-tab":
			closeCurrentTab();
			break;
		case "search-history":
			chrome.history.search({text:message.query || "", maxResults:message.maxResults || 0, startTime:0}).then((data) => {
				const seen = new Set();
				const list = [];
				for (const item of data || []) {
					if (!item.url || seen.has(item.url)) continue;
					seen.add(item.url);
					const host = getHostname(item.url);
					list.push({
						title: item.title || host || item.url,
						desc: host ? "History · " + host : item.url,
						id: item.id,
						url: item.url,
						type: "history",
						action: "history-item",
						emoji: true,
						emojiChar: "🏛",
						keycheck: false
					});
				}
				sendResponse({history:list});
			});
			return true;
		case "search-bookmarks":
			if (!message.query) {
				getBookmarksList(true).then((data) => sendResponse({ bookmarks: data }));
				return true;
			}
			chrome.bookmarks.search({query:message.query}).then((data) => {
				const filtered = (data || []).filter(x => Boolean(x.url)).map((action) => {
					action.type = "bookmark";
					action.emoji = true;
					action.emojiChar = "⭐️";
					action.action = "bookmark";
					action.keycheck = false;
					return action;
				});
				sendResponse({bookmarks:filtered});
			});
			return true;
		case "remove":
			if (message.type == "bookmark") {
				removeBookmark(message.action);
			} else {
				closeTab(message.action);
			}
			break;
		case "open-url-new-tab":
			if (message.url) {
				chrome.tabs.create({ url: message.url });
			}
			break;
		case "search":
			chrome.search.query({
				text: message.query,
				disposition: message.newTab ? "NEW_TAB" : "CURRENT_TAB"
			});
			break;
		case "restore-new-tab":
			restoreNewTab();
			break;
		case "close-omni":
			getCurrentTab().then((response) => {
				if (response && typeof response.id === "number") {
					chrome.tabs.sendMessage(response.id, {request: "close-omni"}, { frameId: 0 }).catch(() => {});
				}
			}).catch(() => {});
			break;
	}
});
