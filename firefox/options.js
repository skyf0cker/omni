const DEFAULT_SETTINGS = {
	showTabs: true,
	showBookmarks: true,
	showHistory: true,
	showActions: true,
	showSearch: true,
	panelOpacity: 85,
	disabledActions: []
};

const CATEGORY_ORDER = [
	"Tabs & Navigation",
	"Browser & Tools",
	"Privacy & Data",
	"Create & Web Shortcuts"
];

let currentSettings = Object.assign({}, DEFAULT_SETTINGS);
let actionCatalog = [];
let filterQuery = "";
let collapsedGroups = new Set(["Create & Web Shortcuts"]);
let saveTimer = null;
let opacitySaveTimer = null;

function normalizePanelOpacity(val) {
	const n = Number(val);
	if (!Number.isFinite(n)) return DEFAULT_SETTINGS.panelOpacity;
	return Math.max(20, Math.min(100, Math.round(n)));
}

function applyAppearanceToUI() {
	const pct = normalizePanelOpacity(currentSettings.panelOpacity);
	currentSettings.panelOpacity = pct;
	const slider = document.getElementById("opt-opacity");
	const valuePill = document.getElementById("opt-opacity-value");
	const preview = document.getElementById("opacity-preview-panel");
	if (slider) {
		slider.value = String(pct);
		const fillPct = ((pct - 20) / 80) * 100;
		slider.style.background = "linear-gradient(to right, var(--accent) 0%, var(--accent) " + fillPct + "%, var(--switch-off) " + fillPct + "%, var(--switch-off) 100%)";
	}
	if (valuePill) {
		valuePill.textContent = pct + "%";
	}
	if (preview) {
		preview.style.setProperty("--preview-alpha", (pct / 100).toFixed(2));
	}
}

function showSavedPill() {
	const pill = document.getElementById("save-pill");
	if (!pill) return;
	pill.classList.add("visible");
	clearTimeout(saveTimer);
	saveTimer = setTimeout(() => {
		pill.classList.remove("visible");
	}, 1600);
}

function saveSettings() {
	browser.storage.sync.set(currentSettings).then(() => {
		showSavedPill();
	});
}

function getDisabledSet() {
	return new Set(Array.isArray(currentSettings.disabledActions) ? currentSettings.disabledActions : []);
}

function setDisabledSet(disabledSet) {
	currentSettings.disabledActions = Array.from(disabledSet);
	saveSettings();
	renderActionGroups();
}

function applySourceTogglesToUI() {
	document.querySelectorAll("input[type='checkbox'][data-key]").forEach((input) => {
		const key = input.getAttribute("data-key");
		input.checked = Boolean(currentSettings[key]);
	});
	const section = document.getElementById("actions-section");
	const banner = document.getElementById("master-off-banner");
	if (section) {
		section.classList.toggle("is-dimmed", !currentSettings.showActions);
	}
	if (banner) {
		banner.hidden = Boolean(currentSettings.showActions);
	}
}

function createChevronSvg() {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "group-chevron");
	svg.setAttribute("viewBox", "0 0 16 16");
	svg.setAttribute("fill", "none");
	const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
	path.setAttribute("d", "M4 6L8 10L12 6");
	path.setAttribute("stroke", "currentColor");
	path.setAttribute("stroke-width", "1.6");
	path.setAttribute("stroke-linecap", "round");
	path.setAttribute("stroke-linejoin", "round");
	svg.appendChild(path);
	return svg;
}

function renderActionGroups() {
	const container = document.getElementById("actions-groups");
	const countPill = document.getElementById("actions-count-pill");
	if (!container) return;

	const disabledSet = getDisabledSet();
	const totalCount = actionCatalog.length;
	const enabledTotal = actionCatalog.filter((a) => !disabledSet.has(a.id)).length;
	if (countPill) {
		countPill.textContent = enabledTotal + " / " + totalCount + " enabled";
	}

	const q = filterQuery.trim().toLowerCase();
	const grouped = new Map();
	CATEGORY_ORDER.forEach((cat) => grouped.set(cat, []));

	actionCatalog.forEach((action) => {
		if (q) {
			const hay = (action.title + " " + action.desc + " " + action.category).toLowerCase();
			if (!hay.includes(q)) return;
		}
		if (!grouped.has(action.category)) {
			grouped.set(action.category, []);
		}
		grouped.get(action.category).push(action);
	});

	container.textContent = "";
	let renderedAny = false;

	grouped.forEach((items, category) => {
		if (!items.length) return;
		renderedAny = true;

		const isCollapsed = !q && collapsedGroups.has(category);
		const enabledInGroup = items.filter((a) => !disabledSet.has(a.id)).length;

		const groupEl = document.createElement("div");
		groupEl.className = isCollapsed ? "action-group collapsed" : "action-group";

		const headerEl = document.createElement("div");
		headerEl.className = "group-header";

		const titleWrap = document.createElement("div");
		titleWrap.className = "group-title-wrap";
		titleWrap.appendChild(createChevronSvg());

		const titleEl = document.createElement("span");
		titleEl.className = "group-title";
		titleEl.textContent = category;

		const countEl = document.createElement("span");
		countEl.className = "group-count";
		countEl.textContent = enabledInGroup + "/" + items.length;

		titleWrap.appendChild(titleEl);
		titleWrap.appendChild(countEl);

		const controlsEl = document.createElement("div");
		controlsEl.className = "group-controls";

		const toggleGroupBtn = document.createElement("button");
		toggleGroupBtn.type = "button";
		toggleGroupBtn.className = "mini-pill-btn";
		const allOn = enabledInGroup === items.length;
		toggleGroupBtn.textContent = allOn ? "All off" : "All on";
		toggleGroupBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			const next = getDisabledSet();
			items.forEach((a) => {
				if (allOn) {
					next.add(a.id);
				} else {
					next.delete(a.id);
				}
			});
			setDisabledSet(next);
		});

		controlsEl.appendChild(toggleGroupBtn);
		headerEl.appendChild(titleWrap);
		headerEl.appendChild(controlsEl);

		headerEl.addEventListener("click", () => {
			if (q) return;
			if (collapsedGroups.has(category)) {
				collapsedGroups.delete(category);
				groupEl.classList.remove("collapsed");
			} else {
				collapsedGroups.add(category);
				groupEl.classList.add("collapsed");
			}
		});

		const itemsWrap = document.createElement("div");
		itemsWrap.className = "group-items";

		items.forEach((action) => {
			const isEnabled = !disabledSet.has(action.id);
			const rowEl = document.createElement("label");
			rowEl.className = isEnabled ? "action-item-row" : "action-item-row is-disabled";

			const iconWell = document.createElement("div");
			iconWell.className = "action-icon-well";
			if (action.emoji) {
				iconWell.textContent = action.emojiChar || "•";
			} else if (action.favIconUrl) {
				const img = document.createElement("img");
				img.src = action.favIconUrl;
				img.alt = "";
				iconWell.appendChild(img);
			}

			const copyEl = document.createElement("div");
			copyEl.className = "row-copy";
			const nameEl = document.createElement("div");
			nameEl.className = "row-title";
			nameEl.textContent = action.title;
			const descEl = document.createElement("div");
			descEl.className = "row-desc";
			descEl.textContent = action.desc;
			copyEl.appendChild(nameEl);
			copyEl.appendChild(descEl);

			const switchEl = document.createElement("span");
			switchEl.className = "switch switch-sm";
			const cb = document.createElement("input");
			cb.type = "checkbox";
			cb.checked = isEnabled;
			cb.setAttribute("data-action-id", action.id);
			cb.addEventListener("change", () => {
				const next = getDisabledSet();
				if (cb.checked) {
					next.delete(action.id);
				} else {
					next.add(action.id);
				}
				setDisabledSet(next);
			});
			const slider = document.createElement("span");
			slider.className = "slider";
			switchEl.appendChild(cb);
			switchEl.appendChild(slider);

			rowEl.appendChild(iconWell);
			rowEl.appendChild(copyEl);
			rowEl.appendChild(switchEl);
			itemsWrap.appendChild(rowEl);
		});

		groupEl.appendChild(headerEl);
		groupEl.appendChild(itemsWrap);
		container.appendChild(groupEl);
	});

	if (!renderedAny) {
		const empty = document.createElement("div");
		empty.className = "empty-state";
		empty.textContent = q ? 'No actions matching "' + filterQuery + '"' : "No built-in actions found.";
		container.appendChild(empty);
	}
}

function loadAll() {
	browser.storage.sync.get(DEFAULT_SETTINGS).then((stored) => {
		currentSettings = Object.assign({}, DEFAULT_SETTINGS, stored || {});
		if (!Array.isArray(currentSettings.disabledActions)) {
			currentSettings.disabledActions = [];
		}
		applySourceTogglesToUI();
		applyAppearanceToUI();

		browser.runtime.sendMessage({ request: "get-action-catalog" }).then((response) => {
			actionCatalog = response && Array.isArray(response.catalog) ? response.catalog : [];
			renderActionGroups();
		}).catch(() => {
			actionCatalog = [];
			renderActionGroups();
		});
	});
}

document.addEventListener("DOMContentLoaded", () => {
	loadAll();

	document.querySelectorAll("input[type='checkbox'][data-key]").forEach((input) => {
		input.addEventListener("change", () => {
			const key = input.getAttribute("data-key");
			currentSettings[key] = input.checked;
			applySourceTogglesToUI();
		applyAppearanceToUI();
			saveSettings();
		});
	});

	const opacityInput = document.getElementById("opt-opacity");
	if (opacityInput) {
		opacityInput.addEventListener("input", () => {
			currentSettings.panelOpacity = normalizePanelOpacity(opacityInput.value);
			applyAppearanceToUI();
			clearTimeout(opacitySaveTimer);
			opacitySaveTimer = setTimeout(() => {
				saveSettings();
			}, 120);
		});
		opacityInput.addEventListener("change", () => {
			clearTimeout(opacitySaveTimer);
			currentSettings.panelOpacity = normalizePanelOpacity(opacityInput.value);
			applyAppearanceToUI();
			saveSettings();
		});
	}

	const filterInput = document.getElementById("action-filter");
	if (filterInput) {
		filterInput.addEventListener("input", () => {
			filterQuery = filterInput.value;
			renderActionGroups();
		});
	}

	const enableAllBtn = document.getElementById("enable-all-btn");
	if (enableAllBtn) {
		enableAllBtn.addEventListener("click", () => {
			setDisabledSet(new Set());
		});
	}

	const disableAllBtn = document.getElementById("disable-all-btn");
	if (disableAllBtn) {
		disableAllBtn.addEventListener("click", () => {
			setDisabledSet(new Set(actionCatalog.map((a) => a.id)));
		});
	}

	const resetBtn = document.getElementById("reset-btn");
	if (resetBtn) {
		resetBtn.addEventListener("click", () => {
			currentSettings = Object.assign({}, DEFAULT_SETTINGS, { disabledActions: [] });
			if (filterInput) {
				filterInput.value = "";
				filterQuery = "";
			}
			applySourceTogglesToUI();
		applyAppearanceToUI();
			saveSettings();
			renderActionGroups();
		});
	}
});
