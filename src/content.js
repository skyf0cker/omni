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
			// Extension context invalidated after reload
			if (onError) {
				onError(e);
			}
		}
	}

	var isOpen = false;

	function initOmni() {
		if (!isContextValid()) {
			return;
		}
		var actions = [];
		var settings = { showSearch: true, showHistory: true };
		var isFiltered = false;
		var filteredActions = [];
		var filteredActiveIndex = 0;
		var dynamicHistoryActions = [];
		var historySearchTimer = null;
		var historySearchSeq = 0;
		var virtualList = null;
		var lastSearchValue = "";
		var lastMouseX = null;
		var lastMouseY = null;
		var focusTimer = null;
		var hidePopoverTimer = null;
		var toastTimer = null;
		var openRequestSeq = 0;
		var fallbackGlobeUrl = safeGetURL("/assets/globe.svg");
		var isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;

		var rootEl, inputEl, listEl, resultsEl, overlayEl, escBtnEl, settingsBtnEl, toastEl, toastTextEl;

		function getMountTarget() {
			return document.body || document.documentElement;
		}

		function isNewTabPage() {
			return window.location.href == safeGetURL("newtab.html") ||
				window.location.href == "chrome-extension://mpanekjjajcabgnlbabmopeenljeoggm/newtab.html";
		}

		function createSvgElement(tag, attrs) {
			var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
			Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
			return el;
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

		function resetDetachedState() {
			clearTimeout(focusTimer);
			clearTimeout(hidePopoverTimer);
			isOpen = false;
			if (inputEl && typeof focusLock !== "undefined" && focusLock.off) {
				try {
					focusLock.off(inputEl);
				} catch (e) {}
			}
			if (rootEl) {
				rootEl.classList.add("omni-closing");
			}
		}

		function bindOmniEvents() {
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
				if (item && !item.classList.contains("omni-item-active")) {
					setActiveItem(item);
				}
			});

			listEl.addEventListener("click", (e) => {
				var item = e.target && e.target.closest ? e.target.closest(".omni-item") : null;
				if (item) {
					setActiveItem(item);
					handleAction(e);
				}
			});

			inputEl.addEventListener("input", search);
			overlayEl.addEventListener("click", closeOmni);
			escBtnEl.addEventListener("click", closeOmni);
			settingsBtnEl.addEventListener("click", () => {
				closeOmni();
				safeSendMessage({request:"omni-settings"});
			});
		}

		// Build Omni UI with pure DOM APIs (zero innerHTML, zero jQuery, Trusted-Types safe)
		function createOmniDom() {
			rootEl = document.createElement("div");
			rootEl.id = "omni-extension";
			rootEl.className = "omni-closing omni-extension";
			if (typeof rootEl.showPopover === "function") {
				rootEl.setAttribute("popover", "manual");
			}

			var wrap = document.createElement("div");
			wrap.id = "omni-wrap";

			var omni = document.createElement("div");
			omni.id = "omni";

			// Search Header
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

			// List Container
			listEl = document.createElement("div");
			listEl.id = "omni-list";

			// Footer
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
		}

		function ensureMounted() {
			var target = getMountTarget();
			if (!target) {
				return false;
			}
			if (rootEl && (!inputEl || !listEl || !rootEl.contains(inputEl) || !rootEl.contains(listEl))) {
				destroyVirtualList();
				resetDetachedState();
				if (rootEl.parentNode) {
					rootEl.remove();
				}
				rootEl = null;
			}
			if (!rootEl) {
				createOmniDom();
				bindOmniEvents();
			}
			if (!rootEl.isConnected) {
				if (isOpen) {
					resetDetachedState();
				}
				var strayExt = document.getElementById("omni-extension");
				if (strayExt && strayExt !== rootEl) {
					strayExt.remove();
				}
				target.appendChild(rootEl);
			}
			rootEl.inert = false;
			rootEl.removeAttribute("inert");
			rootEl.removeAttribute("aria-hidden");
			return true;
		}

		function createToastDom() {
			toastEl = document.createElement("div");
			toastEl.id = "omni-extension-toast";
			toastEl.className = "omni-extension-toast";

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
		}

		function ensureToastMounted() {
			var target = getMountTarget();
			if (!target) {
				return false;
			}
			if (toastEl && (!toastTextEl || !toastEl.contains(toastTextEl))) {
				if (toastEl.parentNode) {
					toastEl.remove();
				}
				toastEl = null;
			}
			if (!toastEl) {
				createToastDom();
			}
			if (!toastEl.isConnected) {
				var strayToast = document.getElementById("omni-extension-toast");
				if (strayToast && strayToast !== toastEl) {
					strayToast.remove();
				}
				target.appendChild(toastEl);
			}
			return true;
		}

	function destroyVirtualList() {
		if (virtualList) {
			if (virtualList.container && virtualList.handleScroll) {
				virtualList.container.removeEventListener("scroll", virtualList.handleScroll);
			}
			virtualList = null;
		}
	}

	function setActiveItem(targetEl) {
		var actives = listEl.querySelectorAll(".omni-item-active");
		for (var i = 0; i < actives.length; i++) {
			actives[i].classList.remove("omni-item-active");
		}
		if (targetEl) {
			targetEl.classList.add("omni-item-active");
			if (isFiltered) {
				filteredActiveIndex = Number(targetEl.getAttribute("data-index")) || 0;
			}
		}
	}

	function createActionItemElement(action, index, isActive, useUrlAsDesc) {
		var item = document.createElement("div");
		item.className = isActive ? "omni-item omni-item-active" : "omni-item";
		item.setAttribute("data-index", String(index));
		if (action.type) {
			item.setAttribute("data-type", action.type);
		}
		if (action.url) {
			item.setAttribute("data-url", action.url);
		}
		if (!useUrlAsDesc && (action.action == "search" || action.action == "goto")) {
			item.style.display = "none";
		}

		// Icon well
		var iconWrap = document.createElement("div");
		iconWrap.className = "omni-icon-wrap";
		if (action.emoji) {
			var emojiEl = document.createElement("span");
			emojiEl.className = "omni-emoji-action";
			emojiEl.textContent = action.emojiChar || "";
			iconWrap.appendChild(emojiEl);
		} else {
			var imgEl = document.createElement("img");
			imgEl.className = "omni-icon";
			imgEl.alt = "";
			imgEl.decoding = "async";
			imgEl.referrerPolicy = "no-referrer";
			var iconUrl = isSafeIconUrl(action.favIconUrl) ? action.favIconUrl : fallbackGlobeUrl;
			imgEl.addEventListener("error", () => {
				if (imgEl.src !== fallbackGlobeUrl) {
					imgEl.src = fallbackGlobeUrl;
				}
			});
			imgEl.addEventListener("load", () => {
				if (imgEl.naturalWidth === 0 && imgEl.naturalHeight === 0 && imgEl.src !== fallbackGlobeUrl) {
					imgEl.src = fallbackGlobeUrl;
				}
			});
			imgEl.src = iconUrl;
			iconWrap.appendChild(imgEl);
		}

		// Details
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

		// Shortcut keys
		if (action.keycheck && Array.isArray(action.keys) && action.keys.length) {
			var keysWrap = document.createElement("div");
			keysWrap.className = "omni-keys";
			action.keys.forEach((key) => {
				keysWrap.appendChild(createShortcutCap(key));
			});
			item.appendChild(keysWrap);
		}

		// Active select pill
		var selectWrap = document.createElement("div");
		selectWrap.className = "omni-select";
		selectWrap.appendChild(document.createTextNode("Select "));
		selectWrap.appendChild(createShortcutCap("⏎"));
		item.appendChild(selectWrap);

		return item;
	}

	function clearDynamicHistory() {
		clearTimeout(historySearchTimer);
		historySearchSeq++;
		dynamicHistoryActions = [];
		if (listEl) {
			var dynNodes = listEl.querySelectorAll(".omni-dynamic-history");
			for (var i = 0; i < dynNodes.length; i++) {
				dynNodes[i].remove();
			}
		}
	}

	function scheduleLiveHistorySearch(query) {
		clearTimeout(historySearchTimer);
		var seq = ++historySearchSeq;
		historySearchTimer = setTimeout(() => {
			safeSendMessage({request:"search-history", query:query, maxResults:40}, (response) => {
				if (!isOpen || isFiltered || seq !== historySearchSeq) {
					return;
				}
				if (!response || !Array.isArray(response.history)) {
					return;
				}
				// Clear previous dynamic history nodes
				var oldNodes = listEl.querySelectorAll(".omni-dynamic-history");
				for (var i = 0; i < oldNodes.length; i++) {
					oldNodes[i].remove();
				}
				dynamicHistoryActions = [];

				// Deduplicate against already visible items (tabs, bookmarks, recent history)
				var seenUrls = new Set();
				var existing = listEl.querySelectorAll(".omni-item");
				for (var j = 0; j < existing.length; j++) {
					if (existing[j].style.display !== "none") {
						var u = existing[j].getAttribute("data-url");
						if (u) seenUrls.add(u);
					}
				}

				var fragment = document.createDocumentFragment();
				var firstAddedEl = null;
				for (var k = 0; k < response.history.length; k++) {
					var item = response.history[k];
					if (!item || !item.url || seenUrls.has(item.url)) {
						continue;
					}
					seenUrls.add(item.url);
					var dynIndex = dynamicHistoryActions.length;
					dynamicHistoryActions.push(item);
					var el = createActionItemElement(item, dynIndex, false, false);
					el.classList.add("omni-dynamic-history");
					el.setAttribute("data-dynamic-index", String(dynIndex));
					if (!firstAddedEl) {
						firstAddedEl = el;
					}
					fragment.appendChild(el);
				}

				if (!firstAddedEl) {
					return;
				}

				// Insert before fallback search/goto rows so history matches rank above generic web search
				var searchIdx = actions.findIndex(x => x.action == "search");
				var gotoIdx = actions.findIndex(x => x.action == "goto");
				var anchorEl = listEl.querySelector(".omni-item[data-index='" + searchIdx + "']") ||
					listEl.querySelector(".omni-item[data-index='" + gotoIdx + "']");
				if (anchorEl && anchorEl.parentNode === listEl) {
					listEl.insertBefore(fragment, anchorEl);
				} else {
					listEl.appendChild(fragment);
				}

				var visible = getVisibleItems();
				resultsEl.textContent = visible.length + " results";

				// Only promote the new history match if active item is missing or is a fallback search/goto row
				var currentActive = listEl.querySelector(".omni-item-active");
				var isFallbackActive = !currentActive ||
					currentActive.getAttribute("data-index") === String(searchIdx) ||
					currentActive.getAttribute("data-index") === String(gotoIdx);
				if (isFallbackActive) {
					setActiveItem(firstAddedEl);
				}
			});
		}, 100);
	}

	// Add actions to the omni
	function populateOmni() {
		clearDynamicHistory();
		destroyVirtualList();
		isFiltered = false;
		filteredActions = [];
		filteredActiveIndex = 0;

		if (!listEl || !resultsEl) {
			return;
		}

		listEl.classList.remove("omni-list-virtual");
		listEl.textContent = "";

		var fragment = document.createDocumentFragment();
		var hasActive = false;
		var visibleCount = 0;
		actions.forEach((action, index) => {
			var isHidden = action.action == "search" || action.action == "goto";
			var isActive = false;
			if (!isHidden) {
				visibleCount++;
				if (!hasActive) {
					isActive = true;
					hasActive = true;
				}
			}
			fragment.appendChild(createActionItemElement(action, index, isActive, false));
		});
		listEl.appendChild(fragment);
		resultsEl.textContent = visibleCount + " results";
	}

	// Add filtered actions to the omni
	function populateOmniFilter(filteredList) {
		destroyVirtualList();
		isFiltered = true;
		filteredActions = filteredList || [];
		filteredActiveIndex = 0;

		if (!listEl || !resultsEl) {
			return;
		}

		listEl.classList.add("omni-list-virtual");
		listEl.textContent = "";

		if (!filteredActions.length) {
			resultsEl.textContent = "0 results";
			return;
		}

		const renderRow = (index) => {
			const action = filteredActions[index];
			if (!action) {
				var empty = document.createElement("div");
				empty.style.display = "none";
				return empty;
			}
			return createActionItemElement(action, index, index === filteredActiveIndex, true);
		};

		virtualList = new VirtualizedList.default(listEl, {
			height: 392,
			rowHeight: 60,
			rowCount: filteredActions.length,
			renderRow,
			onMount: () => {
				resultsEl.textContent = filteredActions.length + " results";
			},
		});
		virtualList.render();
	}

	function getVisibleItems() {
		if (!listEl) {
			return [];
		}
		var items = listEl.querySelectorAll(".omni-item");
		var visible = [];
		for (var i = 0; i < items.length; i++) {
			if (items[i].style.display !== "none") {
				visible.push(items[i]);
			}
		}
		return visible;
	}

	// Move active selection up (-1) or down (+1)
	function moveSelection(direction) {
		if (isFiltered) {
			if (!filteredActions.length) {
				return;
			}
			var nextIndex = Math.max(0, Math.min(filteredActions.length - 1, filteredActiveIndex + direction));
			if (nextIndex === filteredActiveIndex) {
				return;
			}
			filteredActiveIndex = nextIndex;
			var rowHeight = 60;
			var rowTop = filteredActiveIndex * rowHeight;
			var rowBottom = rowTop + rowHeight;
			if (rowTop < listEl.scrollTop) {
				listEl.scrollTop = rowTop;
			} else if (rowBottom > listEl.scrollTop + listEl.clientHeight) {
				listEl.scrollTop = rowBottom - listEl.clientHeight;
			}
			if (virtualList) {
				virtualList.state.offset = listEl.scrollTop;
				virtualList.render();
			}
			return;
		}

		var visible = getVisibleItems();
		if (!visible.length) {
			return;
		}
		var activeEl = listEl.querySelector(".omni-item-active");
		var currentIdx = activeEl ? visible.indexOf(activeEl) : -1;
		var targetIdx = currentIdx === -1
			? 0
			: Math.max(0, Math.min(visible.length - 1, currentIdx + direction));
		var targetEl = visible[targetIdx];
		if (targetEl && targetEl !== activeEl) {
			setActiveItem(targetEl);
			targetEl.scrollIntoView({block:"nearest", inline:"nearest"});
		}
	}

	function revealOmni() {
		clearTimeout(focusTimer);
		clearTimeout(hidePopoverTimer);
		isOpen = true;
		lastSearchValue = "";
		lastMouseX = null;
		lastMouseY = null;
		inputEl.value = "";
		populateOmni();
		rootEl.inert = false;
		rootEl.removeAttribute("inert");
		rootEl.removeAttribute("aria-hidden");
		rootEl.classList.remove("omni-closing");
		if (typeof rootEl.showPopover === "function") {
			try {
				if (!rootEl.matches || !rootEl.matches(":popover-open")) {
					rootEl.showPopover();
				}
			} catch (e) {}
		}
		focusTimer = window.setTimeout(() => {
			if (!isOpen || !rootEl || !rootEl.isConnected || !inputEl) {
				return;
			}
			inputEl.focus();
			if (typeof focusLock !== "undefined" && focusLock.on) {
				try {
					focusLock.on(inputEl);
				} catch (e) {}
			}
			inputEl.focus();
		}, 100);
	}

	// Open the omni
	function openOmni() {
		if (!ensureMounted()) {
			return;
		}
		var reqSeq = ++openRequestSeq;
		// Open immediately with cached actions so transient SW delays/errors never block opening
		revealOmni();

		safeSendMessage({request:"get-actions"}, (response) => {
			if (!response || !Array.isArray(response.actions)) {
				return;
			}
			actions = response.actions;
			if (response.settings) {
				settings = response.settings;
			}
			if (reqSeq !== openRequestSeq || !isOpen || !rootEl || !rootEl.isConnected) {
				return;
			}
			var currentInput = inputEl ? inputEl.value : "";
			populateOmni();
			if (currentInput !== "" && inputEl) {
				inputEl.value = currentInput;
				lastSearchValue = "";
				search();
			}
		});
	}

	// Close the omni
	function closeOmni() {
		clearTimeout(focusTimer);
		clearTimeout(hidePopoverTimer);
		openRequestSeq++;
		if (isNewTabPage()) {
			safeSendMessage({request:"restore-new-tab"});
		} else {
			isOpen = false;
			if (inputEl && typeof focusLock !== "undefined" && focusLock.off) {
				try {
					focusLock.off(inputEl);
				} catch (e) {}
			}
			if (rootEl) {
				rootEl.classList.add("omni-closing");
				if (typeof rootEl.hidePopover === "function") {
					hidePopoverTimer = window.setTimeout(() => {
						if (!isOpen && rootEl && rootEl.isConnected) {
							try {
								if (!rootEl.matches || rootEl.matches(":popover-open")) {
									rootEl.hidePopover();
								}
							} catch (e) {}
						}
					}, 220);
				}
			}
		}
	}

	// Show a toast when an action has been performed
	function showToast(action) {
		if (!ensureToastMounted()) {
			return;
		}
		toastTextEl.textContent = '"' + action.title + '" has been successfully performed';
		toastEl.classList.add("omni-show-toast");
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			if (toastEl) {
				toastEl.classList.remove("omni-show-toast");
			}
		}, 3000);
	}

	// Autocomplete commands. Since they all start with different letters, it can be the default behavior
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

	// Add protocol
	function addhttp(url) {
		if (!/^(?:f|ht)tps?\:\/\//.test(url)) {
			url = "http://" + url;
		}
		return url;
	}

	// Check if valid url
	function validURL(str) {
		var pattern = new RegExp('^(https?:\\/\\/)?'+ // protocol
			'((([a-z\\d]([a-z\\d-]*[a-z\\d])*)\\.)+[a-z]{2,}|'+ // domain name
			'((\\d{1,3}\\.){3}\\d{1,3}))'+ // OR ip (v4) address
			'(\\:\\d+)?(\\/[-a-z\\d%_.~+]*)*'+ // port and path
			'(\\?[;&a-z\\d%_.~+=-]*)?'+ // query string
			'(\\#[-a-z\\d_]*)?$','i'); // fragment locator
		return !!pattern.test(str);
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

	// Search for an action in the omni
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

		var searchIdx = actions.findIndex(x => x.action == "search");
		var gotoIdx = actions.findIndex(x => x.action == "goto");
		clearDynamicHistory();

		if (value.startsWith("/history")) {
			var tempvalue = value.replace("/history ", "");
			var query = tempvalue != "/history" ? tempvalue : "";
			safeSendMessage({request:"search-history", query:query}, (response) => {
				if (response && response.history) {
					populateOmniFilter(response.history);
				}
			});
		} else if (value.startsWith("/bookmarks")) {
			var tempvalue = value.replace("/bookmarks ", "");
			var bmQuery = tempvalue != "/bookmarks" ? tempvalue : "";
			safeSendMessage({request:"search-bookmarks", query:bmQuery}, (response) => {
				if (response && response.bookmarks) {
					populateOmniFilter(response.bookmarks);
				}
			});
		} else {
			if (isFiltered) {
				populateOmni();
				isFiltered = false;
			}
			var items = listEl.querySelectorAll(".omni-item");
			var searchItem = listEl.querySelector(".omni-item[data-index='" + searchIdx + "']");
			var gotoItem = listEl.querySelector(".omni-item[data-index='" + gotoIdx + "']");

			for (var i = 0; i < items.length; i++) {
				var item = items[i];
				var itemType = item.getAttribute("data-type");
				var nameText = (item.querySelector(".omni-item-name")?.textContent || "").toLowerCase();
				var descText = (item.querySelector(".omni-item-desc")?.textContent || "").toLowerCase();
				var urlText = getSearchableUrl(item.getAttribute("data-url"));
				var show = false;

				if (value.startsWith("/tabs")) {
					var q = value.replace("/tabs ", "");
					show = q == "/tabs" ? itemType == "tab" : (nameText.indexOf(q) > -1 || descText.indexOf(q) > -1 || urlText.indexOf(q) > -1) && itemType == "tab";
				} else if (value.startsWith("/remove")) {
					var q = value.replace("/remove ", "");
					var isRemovable = itemType == "bookmark" || itemType == "tab";
					show = q == "/remove" ? isRemovable : (nameText.indexOf(q) > -1 || descText.indexOf(q) > -1 || urlText.indexOf(q) > -1) && isRemovable;
				} else if (value.startsWith("/actions")) {
					var q = value.replace("/actions ", "");
					show = q == "/actions" ? itemType == "action" : (nameText.indexOf(q) > -1 || descText.indexOf(q) > -1 || urlText.indexOf(q) > -1) && itemType == "action";
				} else {
					show = nameText.indexOf(value) > -1 || descText.indexOf(value) > -1 || urlText.indexOf(value) > -1;
				}

				item.style.display = show ? "" : "none";
			}

			if (settings.showSearch === false || value.startsWith("/tabs") || value.startsWith("/remove") || value.startsWith("/actions") || value == "") {
				if (searchItem) searchItem.style.display = "none";
				if (gotoItem) gotoItem.style.display = "none";
			} else if (!validURL(value)) {
				if (searchItem) {
					searchItem.style.display = "";
					var sName = searchItem.querySelector(".omni-item-name");
					if (sName) sName.textContent = '"' + rawValue + '"';
				}
				if (gotoItem) gotoItem.style.display = "none";
			} else {
				if (searchItem) searchItem.style.display = "none";
				if (gotoItem) {
					gotoItem.style.display = "";
					var gName = gotoItem.querySelector(".omni-item-name");
					if (gName) gName.textContent = rawValue;
				}
			}

			var visible = getVisibleItems();
			resultsEl.textContent = visible.length + " results";
			setActiveItem(visible[0] || null);

			if (settings.showHistory !== false && rawValue.trim() !== "" && !value.startsWith("/")) {
				scheduleLiveHistorySearch(rawValue.trim());
			}
		}
	}

	function openUrl(url, newTab) {
		if (!url) {
			return;
		}
		if (newTab) {
			safeSendMessage({request:"open-url-new-tab", url:url});
		} else {
			window.open(url, "_self");
		}
	}

	// Handle actions from the omni
	function handleAction(e) {
		var activeEl = listEl.querySelector(".omni-item-active");
		if (!activeEl) {
			return;
		}
		var newTab = Boolean(e && (e.ctrlKey || e.metaKey));
		var rawInput = inputEl.value;
		var inputVal = rawInput.toLowerCase();
		var action = isFiltered
			? filteredActions[filteredActiveIndex]
			: activeEl.hasAttribute("data-dynamic-index")
				? dynamicHistoryActions[Number(activeEl.getAttribute("data-dynamic-index"))]
				: actions[Number(activeEl.getAttribute("data-index"))];
		closeOmni();
		if (inputVal.startsWith("/remove")) {
			if (action) {
				safeSendMessage({request:"remove", type:action.type, action:action});
			}
		} else if (inputVal.startsWith("/history") || inputVal.startsWith("/bookmarks")) {
			var targetUrl = activeEl.getAttribute("data-url") || (action && action.url);
			openUrl(targetUrl, newTab);
		} else if (action) {
			safeSendMessage({request:action.action, tab:action, query:rawInput, newTab:newTab});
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

		// Fetch actions again
		safeSendMessage({request:"get-actions"}, (response) => {
			if (response && Array.isArray(response.actions)) {
				actions = response.actions;
				if (rootEl && rootEl.isConnected) {
					populateOmni();
				}
			}
		});
	}

	// Customize the shortcut to open the Omni box
	function openShortcuts() {
		safeSendMessage({request:"extensions/shortcuts"});
	}

	// Pre-fetch actions in memory without mutating the page DOM
	safeSendMessage({request:"get-actions"}, (response) => {
		if (response && Array.isArray(response.actions)) {
			actions = response.actions;
			if (response.settings) {
				settings = response.settings;
			}
			if (isNewTabPage() && rootEl && rootEl.isConnected && inputEl && inputEl.value === "") {
				populateOmni();
			}
		}
	});

	// New tab page workaround (only auto-mount on Omni's own newtab page)
	if (isNewTabPage()) {
		if (document.readyState === "loading") {
			document.addEventListener("DOMContentLoaded", openOmni, { once: true });
		} else {
			openOmni();
		}
	}

	// Check which keys are down (for global Alt+Shift combos)
	var down = [];

	window.addEventListener("keydown", (e) => {
		down[e.keyCode] = true;
		if (!isOpen || !isContextValid()) {
			return;
		}
		if (!rootEl || !rootEl.isConnected) {
			resetDetachedState();
			return;
		}
		var key = e.key ? e.key.toLowerCase() : "";
		var isPrev = e.keyCode === 38 || e.key === "ArrowUp" ||
			(e.ctrlKey && !e.metaKey && !e.altKey && (key === "p" || e.code === "KeyP" || e.keyCode === 80));
		var isNext = e.keyCode === 40 || e.key === "ArrowDown" ||
			(e.ctrlKey && !e.metaKey && !e.altKey && (key === "n" || e.code === "KeyN" || e.keyCode === 78));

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
		} else if (e.keyCode === 27 || e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			closeOmni();
		} else if ((e.keyCode === 13 || e.key === "Enter") && !e.isComposing) {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
			handleAction(e);
		}
	}, true);

	document.addEventListener("keyup", (e) => {
		if (e && e.key == "Escape" && isOpen && rootEl && rootEl.isConnected) {
			safeSendMessage({request:"close-omni"});
		}
		if (down[18] && down[16] && down[80]) {
			if (actions.find(x => x.action == "pin") != undefined) {
				safeSendMessage({request:"pin-tab"});
			} else {
				safeSendMessage({request:"unpin-tab"});
			}
			safeSendMessage({request:"get-actions"}, (response) => {
				if (response && Array.isArray(response.actions)) {
					actions = response.actions;
					if (rootEl && rootEl.isConnected) {
						populateOmni();
					}
				}
			});
		} else if (down[18] && down[16] && down[77]) {
			if (actions.find(x => x.action == "mute") != undefined) {
				safeSendMessage({request:"mute-tab"});
			} else {
				safeSendMessage({request:"unmute-tab"});
			}
			safeSendMessage({request:"get-actions"}, (response) => {
				if (response && Array.isArray(response.actions)) {
					actions = response.actions;
					if (rootEl && rootEl.isConnected) {
						populateOmni();
					}
				}
			});
		} else if (down[18] && down[16] && down[67]) {
			window.open("mailto:");
		}

		down = [];
	});

	// Receive messages from background
	if (isContextValid()) {
		try {
			chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
				if (!message || !isContextValid()) {
					return;
				}
				if (message.request == "open-omni") {
					if (isOpen && rootEl && rootEl.isConnected) {
						closeOmni();
					} else {
						openOmni();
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
