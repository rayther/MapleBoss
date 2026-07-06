const STORAGE_KEY = "mapleBoss.v1";
const DEFAULT_STATE = {
  characters: {},
  selectedCharacterId: null,
  theme: "light"
};

const app = {
  bosses: [],
  meta: {},
  state: structuredClone(DEFAULT_STATE),
  search: "",
  sort: "default",
  saveTimer: null
};

const $ = (selector) => document.querySelector(selector);
const won = new Intl.NumberFormat("ko-KR");

const elements = {
  backToCharacters: $("#backToCharacters"),
  themeToggle: $("#themeToggle"),
  characterScreen: $("#characterScreen"),
  mainScreen: $("#mainScreen"),
  addCharacterForm: $("#addCharacterForm"),
  characterNameInput: $("#characterNameInput"),
  characterList: $("#characterList"),
  currentCharacterName: $("#currentCharacterName"),
  renameCharacterButton: $("#renameCharacterButton"),
  deleteCharacterButton: $("#deleteCharacterButton"),
  resetWeeklyButton: $("#resetWeeklyButton"),
  calculateButton: $("#calculateButton"),
  bossSearchInput: $("#bossSearchInput"),
  sortSelect: $("#sortSelect"),
  lootInput: $("#lootInput"),
  crystalTotal: $("#crystalTotal"),
  lootTotal: $("#lootTotal"),
  grandTotal: $("#grandTotal"),
  copyTotalButton: $("#copyTotalButton"),
  bossCountLabel: $("#bossCountLabel"),
  lastCalculatedLabel: $("#lastCalculatedLabel"),
  dataUpdatedLabel: $("#dataUpdatedLabel"),
  bossList: $("#bossList"),
  toast: $("#toast")
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  loadState();
  applyTheme();
  bindEvents();
  await loadBosses();
  ensureDefaultSelections();
  render();
}

async function loadBosses() {
  if (window.MAPLE_BOSSES_DATA) {
    app.bosses = window.MAPLE_BOSSES_DATA.bosses ?? [];
    app.meta = window.MAPLE_BOSSES_DATA.meta ?? {};
    return;
  }

  try {
    const response = await fetch("data/bosses.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`bosses.json ${response.status}`);
    const data = await response.json();
    app.bosses = data.bosses ?? [];
    app.meta = data.meta ?? {};
  } catch (error) {
    showToast("bosses.json\uc744 \ubd88\ub7ec\uc624\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
    console.error(error);
  }
}

function loadState() {
  try {
    app.state = { ...DEFAULT_STATE, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    app.state = structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  window.clearTimeout(app.saveTimer);
  app.saveTimer = window.setTimeout(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app.state));
  }, 80);
}

function bindEvents() {
  elements.addCharacterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    addCharacter(elements.characterNameInput.value);
  });

  elements.backToCharacters.addEventListener("click", () => {
    app.state.selectedCharacterId = null;
    saveState();
    render();
  });

  elements.themeToggle.addEventListener("click", () => {
    app.state.theme = app.state.theme === "dark" ? "light" : "dark";
    applyTheme();
    saveState();
  });

  elements.renameCharacterButton.addEventListener("click", renameCurrentCharacter);
  elements.deleteCharacterButton.addEventListener("click", deleteCurrentCharacter);
  elements.resetWeeklyButton.addEventListener("click", resetCurrentWeek);
  elements.calculateButton.addEventListener("click", calculateAndRender);

  elements.bossSearchInput.addEventListener("input", (event) => {
    app.search = event.target.value.trim();
    renderBossList();
  });

  elements.sortSelect.addEventListener("change", (event) => {
    app.sort = event.target.value;
    renderBossList();
  });

  elements.lootInput.addEventListener("input", (event) => {
    const character = getCurrentCharacter();
    if (!character) return;
    character.loot = parseMoney(event.target.value);
    event.target.value = character.loot ? won.format(character.loot) : "";
    saveState();
    renderTotals();
  });

  elements.copyTotalButton.addEventListener("click", copyGrandTotal);
}

function addCharacter(rawName) {
  const name = rawName.trim();
  if (!name) {
    showToast("\uce90\ub9ad\ud130 \uc774\ub984\uc744 \uc785\ub825\ud574 \uc8fc\uc138\uc694.");
    return;
  }

  const duplicated = Object.values(app.state.characters).some((character) => character.name === name);
  if (duplicated) {
    showToast("\uc774\ubbf8 \ub4f1\ub85d\ub41c \uce90\ub9ad\ud130\uc785\ub2c8\ub2e4.");
    return;
  }

  const id = `char_${Date.now().toString(36)}`;
  app.state.characters[id] = createCharacter(id, name);
  app.state.selectedCharacterId = id;
  elements.characterNameInput.value = "";
  ensureDefaultSelections();
  saveState();
  render();
}

function createCharacter(id, name) {
  return {
    id,
    name,
    loot: 0,
    lastCalculatedAt: null,
    bosses: {}
  };
}

function ensureDefaultSelections() {
  Object.values(app.state.characters).forEach((character) => {
    let includedCount = 0;
    app.bosses.forEach((boss, index) => {
      const firstDifficulty = boss.difficulties[0];
      if (!character.bosses[boss.id]) {
        character.bosses[boss.id] = {
          difficultyId: firstDifficulty.id,
          partySize: 1,
          included: index < 12,
          cleared: false
        };
      } else if (typeof character.bosses[boss.id].included !== "boolean") {
        character.bosses[boss.id].included = index < 12;
      }

      if (character.bosses[boss.id].included) {
        includedCount += 1;
        if (includedCount > 12) {
          character.bosses[boss.id].included = false;
          character.bosses[boss.id].cleared = false;
        }
      }
    });
  });
}

function getIncludedCount(character) {
  return app.bosses.reduce((count, boss) => count + Number(Boolean(character.bosses[boss.id]?.included)), 0);
}function render() {
  const hasSelected = Boolean(getCurrentCharacter());
  elements.characterScreen.classList.toggle("hidden", hasSelected);
  elements.mainScreen.classList.toggle("hidden", !hasSelected);
  elements.backToCharacters.classList.toggle("hidden", !hasSelected);

  if (hasSelected) {
    renderMainScreen();
  } else {
    renderCharacterList();
  }
}

function renderCharacterList() {
  const characters = Object.values(app.state.characters);
  if (characters.length === 0) {
    elements.characterList.innerHTML = `
      <article class="character-card">
        <strong>\uc544\uc9c1 \ub4f1\ub85d\ub41c \uce90\ub9ad\ud130\uac00 \uc5c6\uc2b5\ub2c8\ub2e4</strong>
        <p class="muted">\uc704 \uc785\ub825\ucc3d\uc5d0 \uc774\ub984\uc744 \ub123\uace0 \ucd94\uac00\ud558\uba74 \ubc14\ub85c \uc2dc\uc791\ud560 \uc218 \uc788\uc5b4\uc694.</p>
      </article>
    `;
    return;
  }

  elements.characterList.innerHTML = characters
    .map((character) => {
      const totals = calculateTotals(character);
      return `
        <article class="character-card">
          <div>
            <strong>${escapeHtml(character.name)}</strong>
            <p class="muted">\ucd5c\uadfc \ucd1d \uc218\uc775 ${formatMeso(totals.grandTotal)}</p>
          </div>
          <button class="primary-button" type="button" data-select-character="${character.id}">\uc120\ud0dd</button>
        </article>
      `;
    })
    .join("");

  elements.characterList.querySelectorAll("[data-select-character]").forEach((button) => {
    button.addEventListener("click", () => {
      app.state.selectedCharacterId = button.dataset.selectCharacter;
      saveState();
      render();
    });
  });
}

function renderMainScreen() {
  const character = getCurrentCharacter();
  elements.currentCharacterName.textContent = character.name;
  elements.lootInput.value = character.loot ? won.format(character.loot) : "";
  elements.dataUpdatedLabel.textContent = app.meta.updatedAt ? `\uac00\uaca9 \ub370\uc774\ud130: ${app.meta.updatedAt}` : "";
  renderTotals();
  renderBossList();
}

function renderBossList() {
  const character = getCurrentCharacter();
  if (!character) return;

  const filtered = getSortedBosses(character).filter((boss) => boss.name.includes(app.search));
  elements.bossCountLabel.textContent = filtered.length + "媛?蹂댁뒪 ?쒖떆 쨌 二쇨컙 ?좏깮 " + getIncludedCount(character) + "/12";

  elements.bossList.innerHTML = filtered.map((boss) => renderBossCard(boss, character)).join("");
  elements.bossList.querySelectorAll("[data-boss-id]").forEach((card) => bindBossCard(card, character));
}

function renderBossCard(boss, character) {
  const saved = character.bosses[boss.id] ?? {};
  const difficulty = boss.difficulties.find((item) => item.id === saved.difficultyId) ?? boss.difficulties[0];
  const included = Boolean(saved.included);
  const checked = Boolean(saved.cleared);
  const partySize = Number(saved.partySize || 1);
  const share = Math.floor(difficulty.price / partySize);
  const face = boss.face
    ? `<img src="${escapeHtml(boss.face)}" alt="${escapeHtml(boss.name)} \uc5bc\uad74" loading="lazy" />`
    : `<span>${escapeHtml(boss.name.slice(0, 2))}</span>`;

  return `
    <article class="boss-card ${checked ? "cleared" : ""}" data-boss-id="${boss.id}" style="--boss-accent: ${escapeHtml(boss.accent || "#2878ff")}">
      <div class="boss-face" aria-hidden="true">${face}</div>
      <label class="include-toggle" title="\uc8fc\uac04 \uc120\ud0dd">
        <input data-field="included" type="checkbox" ${included ? "checked" : ""} />
        <span></span>
      </label>
      <div class="boss-info">
        <h3>${escapeHtml(boss.name)}</h3>
      </div>
      <select data-field="difficulty" aria-label="${escapeHtml(boss.name)} \ub09c\uc774\ub3c4">
        ${boss.difficulties
          .map((item) => `<option value="${item.id}" ${item.id === difficulty.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`)
          .join("")}
      </select>
      <select data-field="partySize" aria-label="${escapeHtml(boss.name)} \ud30c\ud2f0 \uc778\uc6d0">
        ${[1, 2, 3, 4, 5, 6]
          .map((size) => `<option value="${size}" ${partySize === size ? "selected" : ""}>${size}\uc778</option>`)
          .join("")}
      </select>
      <strong class="boss-price">${formatMeso(share)}</strong>
      <label class="clear-toggle">
        <input data-field="cleared" type="checkbox" ${checked ? "checked" : ""} />
        <span>\ud074\ub9ac\uc5b4</span>
      </label>
    </article>
  `;
}

function bindBossCard(card, character) {
  const bossId = card.dataset.bossId;
  card.addEventListener("change", (event) => {
    const field = event.target.dataset.field;
    if (!field) return;

    const saved = character.bosses[bossId];
    if (field === "included") {
      const wantsIncluded = event.target.checked;
      if (wantsIncluded && getIncludedCount(character) >= 12) {
        event.target.checked = false;
        showToast("二쇨컙蹂댁뒪 12留덈━媛 理쒕??낅땲??");
        return;
      }
      saved.included = wantsIncluded;
      if (!wantsIncluded) saved.cleared = false;
    }
    if (field === "difficulty") saved.difficultyId = event.target.value;
    if (field === "partySize") saved.partySize = Number(event.target.value);
    if (field === "cleared") saved.cleared = event.target.checked;

    saveState();
    renderTotals();
    renderBossList();
  });
}

function getSortedBosses(character) {
  const bosses = [...app.bosses];
  const getSelectedPrice = (boss) => {
    const saved = character.bosses[boss.id] ?? {};
    const difficulty = boss.difficulties.find((item) => item.id === saved.difficultyId) ?? boss.difficulties[0];
    return difficulty.price;
  };

  if (app.sort === "name") return bosses.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  if (app.sort === "priceHigh") return bosses.sort((a, b) => getSelectedPrice(b) - getSelectedPrice(a));
  if (app.sort === "priceLow") return bosses.sort((a, b) => getSelectedPrice(a) - getSelectedPrice(b));
  if (app.sort === "checked") {
    return bosses.sort((a, b) => Number(character.bosses[b.id]?.cleared) - Number(character.bosses[a.id]?.cleared));
  }
  return bosses;
}

function calculateAndRender() {
  const character = getCurrentCharacter();
  if (!character) return;
  character.lastCalculatedAt = new Date().toISOString();
  saveState();
  renderTotals();
  showToast("\uacc4\uc0b0\uc774 \uc644\ub8cc\ub418\uc5c8\uc2b5\ub2c8\ub2e4.");
}

function calculateTotals(character) {
  const crystalTotal = app.bosses.reduce((sum, boss) => {
    const saved = character.bosses[boss.id];
    if (!saved?.included) return sum;
    const difficulty = boss.difficulties.find((item) => item.id === saved.difficultyId) ?? boss.difficulties[0];
    return sum + Math.floor(difficulty.price / Number(saved.partySize || 1));
  }, 0);
  const lootTotal = Number(character.loot || 0);
  return {
    crystalTotal,
    lootTotal,
    grandTotal: crystalTotal + lootTotal
  };
}

function renderTotals() {
  const character = getCurrentCharacter();
  if (!character) return;
  const totals = calculateTotals(character);
  elements.crystalTotal.textContent = formatMeso(totals.crystalTotal);
  elements.lootTotal.textContent = formatMeso(totals.lootTotal);
  elements.grandTotal.textContent = formatMeso(totals.grandTotal);
  elements.lastCalculatedLabel.textContent = `\ub9c8\uc9c0\ub9c9 \uacc4\uc0b0: ${formatDateTime(character.lastCalculatedAt)}`;
}

function renameCurrentCharacter() {
  const character = getCurrentCharacter();
  if (!character) return;
  const nextName = window.prompt("\uc0c8 \uce90\ub9ad\ud130 \uc774\ub984\uc744 \uc785\ub825\ud558\uc138\uc694.", character.name)?.trim();
  if (!nextName) return;
  character.name = nextName.slice(0, 16);
  saveState();
  render();
}

function deleteCurrentCharacter() {
  const character = getCurrentCharacter();
  if (!character) return;
  if (!window.confirm(`${character.name} \uce90\ub9ad\ud130 \ub370\uc774\ud130\ub97c \uc0ad\uc81c\ud560\uae4c\uc694?`)) return;
  delete app.state.characters[character.id];
  app.state.selectedCharacterId = null;
  saveState();
  render();
}

function resetCurrentWeek() {
  const character = getCurrentCharacter();
  if (!character) return;
  if (!window.confirm("\ud604\uc7ac \uce90\ub9ad\ud130\uc758 \uc8fc\uac04 \ud074\ub9ac\uc5b4\uc640 \ubb3c\uc695\ud15c \uae08\uc561\uc744 \ucd08\uae30\ud654\ud560\uae4c\uc694?")) return;
  Object.values(character.bosses).forEach((boss) => {
    boss.cleared = false;
  });
  character.loot = 0;
  character.lastCalculatedAt = null;
  saveState();
  renderMainScreen();
  showToast("\ud604\uc7ac \uce90\ub9ad\ud130\ub9cc \ucd08\uae30\ud654\ud588\uc2b5\ub2c8\ub2e4.");
}

async function copyGrandTotal() {
  const character = getCurrentCharacter();
  if (!character) return;
  const { grandTotal } = calculateTotals(character);
  await navigator.clipboard.writeText(String(grandTotal));
  showToast(`\ucd1d \uc218\uc775 ${formatMeso(grandTotal)} \ubcf5\uc0ac \uc644\ub8cc`);
}

function applyTheme() {
  document.body.classList.toggle("dark", app.state.theme === "dark");
}

function getCurrentCharacter() {
  return app.state.characters[app.state.selectedCharacterId] ?? null;
}

function formatMeso(value) {
  return `${won.format(Number(value || 0))} \uba54\uc18c`;
}

function formatDateTime(value) {
  if (!value) return "\uc5c6\uc74c";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function parseMoney(value) {
  return Number(String(value).replace(/[^\d]/g, "")) || 0;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (match) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[match];
  });
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.setTimeout(() => elements.toast.classList.remove("show"), 1800);
}
