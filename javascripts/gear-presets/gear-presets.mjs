import { ENEMIES, getEx, resolveBuild, characterBuilds } from "./gear-engine.mjs";
import { renderBuild, ENEMY_LABELS, ENEMY_HINTS, SLOT_META, esc } from "./gear-render.mjs";
import { createCostumePicker, loadCharacterCatalog } from "../costume-picker.mjs";

// ---- Paths: adjust to your layout (one level up from this module) -----------------------------
const dataBase = new URL("../../assets/data/", import.meta.url);
const gearImageBase = new URL("../../assets/images/icons/gear/", import.meta.url);
const slotIconBase = new URL("../../assets/images/gear-system/icons/", import.meta.url);   // Weapon, Armor, Helmet...
const statIconBase = new URL("../../assets/images/icons/stats/", import.meta.url);          // ATK, HP, Crit DMG...
// -----------------------------------------------------------------------------------------------

const urls = {
  gear: (stem) => new URL(`${stem}.avif`, gearImageBase).href,
  slot: (stem) => new URL(`${stem}.avif`, slotIconBase).href,
  stat: (stem) => new URL(`${stem}.avif`, statIconBase).href,
};

const loadJson = (name) =>
  fetch(new URL(name, dataBase)).then((r) => {
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    return r.json();
  });

const keepAlive = []; // preloaded images, held so the browser keeps them decoded between renders

async function init(root) {
  let presets, characters, characterList;
  try {
    [presets, characters] = await Promise.all([
      loadJson("gear-presets.json"),
      loadJson("gear-characters.json"),
    ]);
    characterList = await loadCharacterCatalog(characters);
  } catch (err) {
    console.error("gear-presets: could not load data", err);
    root.innerHTML = `<p class="gear-empty">The gear data failed to load. Please refresh the page.</p>`;
    return;
  }

  // Preload every icon a build can use, so switching enemy or build never shows empty icons for a moment.
  const preload = (href) => { const img = new Image(); img.src = href; keepAlive.push(img); };
  Object.values(presets.stats).forEach((s) => preload(urls.stat(s.icon)));
  Object.values(SLOT_META).forEach((m) => preload(urls.slot(m.icon)));
  Object.values(presets.items).forEach((i) => preload(urls.gear(i.icon)));

  const roster = new Map(characterList.map((c) => [c.id, c]));
  const buildsCache = new Map();
  const buildsOf = (id) => {
    if (!buildsCache.has(id)) {
      buildsCache.set(id, characterBuilds(presets, roster.get(id).costumes, characters[id]?.buildOrder));
    }
    return buildsCache.get(id);
  };

  // ---- State from the URL (also understands the old ?costume= links) ----
  const q = new URLSearchParams(location.search);
  const state = {
    characterId: null,
    buildId: q.get("build"),
    enemy: ENEMIES.includes(q.get("enemy")) ? q.get("enemy") : "physical",
    ex: q.get("ex") === "1",
  };

  if (roster.has(q.get("character"))) {
    state.characterId = q.get("character");
  } else if (q.get("costume")) {
    const legacyChar = characterList.find((ch) => ch.costumes.some((c) => c.id === q.get("costume")));
    if (legacyChar) {
      state.characterId = legacyChar.id;
      state.buildId = buildsOf(legacyChar.id).builds.find((b) => b.costumes.some((c) => c.id === q.get("costume")))?.id ?? null;
    }
  }

  root.innerHTML = `
    <div class="gear-controls">
      <button type="button" class="gear-btn gear-pick" aria-haspopup="dialog"></button>
      <div class="gear-seg-group" role="radiogroup" aria-label="Enemy damage type">
        ${ENEMIES.map((e) => `
          <label class="gear-seg"><input type="radio" name="gear-enemy" value="${e}"><span>${esc(ENEMY_LABELS[e])}</span></label>`).join("")}
      </div>
      <label class="gear-ex" hidden><input type="checkbox"><span>Use Exclusive Gear</span></label>
      <button type="button" class="gear-btn gear-share">Copy link</button>
    </div>
    <div class="gear-builds" hidden>
      <span class="gear-builds-label">Build</span>
      <div class="gear-seg-group gear-build-group" role="radiogroup" aria-label="Build"></div>
    </div>
    <p class="gear-hint"></p>
    <div class="gear-result" aria-live="polite"></div>`;

  const pickBtn = root.querySelector(".gear-pick");
  const enemyRadios = [...root.querySelectorAll(".gear-seg input")];
  const exLabel = root.querySelector(".gear-ex");
  const exInput = exLabel.querySelector("input");
  const buildsRow = root.querySelector(".gear-builds");
  const buildGroup = root.querySelector(".gear-build-group");
  const hint = root.querySelector(".gear-hint");
  const result = root.querySelector(".gear-result");

  const picker = createCostumePicker({
    mode: "characters",
    items: characterList,
    onSelect: (c) => {
      state.characterId = c.id;
      state.buildId = null;
      update();
    },
  });
  picker.element.addEventListener("close", () => pickBtn.focus());
  root.append(picker.element);

  // New results are built off-screen and swapped in once their images are decoded (max 250 ms),
  // so a toggle changes everything at once instead of icons popping in afterwards.
  let renderToken = 0;
  const setResult = (html) => { renderToken++; result.innerHTML = html; };
  async function paint(html) {
    const token = ++renderToken;
    const stage = document.createElement("div");
    stage.innerHTML = html;
    const images = [...stage.querySelectorAll("img")];
    await Promise.race([
      Promise.all(images.map((img) => img.decode().catch(() => { img.hidden = true; }))),
      new Promise((resolve) => setTimeout(resolve, 250)),
    ]);
    if (token === renderToken) result.replaceChildren(...stage.childNodes);
  }

  // Gear images that are missing should just disappear instead of showing a broken icon.
  result.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.hidden = true; }, true);

  function encodeState() {
    const params = new URLSearchParams();
    if (state.characterId) params.set("character", state.characterId);
    if (state.buildId) params.set("build", state.buildId);
    params.set("enemy", state.enemy);
    if (state.ex) params.set("ex", "1");
    return `?${params}`;
  }

  // Build buttons are labelled by archetype; if two share a label, the costume names tell them apart.
  function buildLabels(builds) {
    const counts = new Map();
    builds.forEach((b) => counts.set(b.label, (counts.get(b.label) ?? 0) + 1));
    return builds.map((b) => (counts.get(b.label) > 1 ? `${b.label} (${b.costumes.map((c) => c.name).join(", ")})` : b.label));
  }

  function update() {
    const character = roster.get(state.characterId) ?? null;
    pickBtn.textContent = character ? character.name : "Choose a character";
    enemyRadios.forEach((r) => {
      r.checked = r.value === state.enemy;
      r.closest(".gear-seg").classList.toggle("is-active", r.checked);
    });
    hint.textContent = ENEMY_HINTS[state.enemy];

    if (!character) {
      buildsRow.hidden = true;
      exLabel.hidden = true;
      setResult(`<p class="gear-empty">Pick a character to see their gear.</p>`);
      return;
    }

    const { builds, uncovered } = buildsOf(character.id);
    const build = builds.find((b) => b.id === state.buildId) ?? builds[0] ?? null;
    state.buildId = builds.length > 1 ? build.id : null;

    // Build toggle: only characters with more than one build (e.g. a DPS costume and a support costume) get it.
    buildsRow.hidden = builds.length < 2;
    if (builds.length > 1) {
      const labels = buildLabels(builds);
      buildGroup.innerHTML = builds.map((b, i) => `
        <label class="gear-seg${b.id === build.id ? " is-active" : ""}"><input type="radio" name="gear-build" value="${esc(b.id)}"${b.id === build.id ? " checked" : ""}><span>${esc(labels[i])}</span></label>`).join("");
    }

    const representative = build ? build.costumes[0] : uncovered[0].costume;
    const exData = getEx(characters, representative);
    exLabel.hidden = !exData;
    exInput.checked = Boolean(exData) && state.ex;

    const buildCostumes = build ? build.costumes : uncovered.map((u) => u.costume);
    const portraitCostume = buildCostumes.find((c) => c.imageUrl) ?? representative;
    const portraitUrl = portraitCostume?.imageUrl ?? character.imageUrl;

    try {
      const resolved = resolveBuild(presets, representative, {
        enemy: state.enemy,
        ex: state.ex,
        exData,
        archetype: build?.archetype,
        stat: build?.stat,
      });
      paint(renderBuild(resolved, presets, {
        title: character.name,
        appliesTo: build ? build.costumes.map((c) => c.name) : [],
        uncovered: build ? uncovered.map((u) => ({ name: u.costume.name, reason: u.reason })) : [],
        portraitUrl,
        urls,
      }));
    } catch (err) {
      console.error(`gear-presets: could not resolve "${character.id}"`, err);
      setResult(`<p class="gear-empty">The gear data for this character is invalid. Please report it on Discord or GitHub.</p>`);
    }
    history.replaceState(null, "", encodeState());
  }

  // --- Controls ------------------------------------------------------------

  pickBtn.addEventListener("click", picker.open);
  enemyRadios.forEach((r) => r.addEventListener("change", () => { state.enemy = r.value; update(); }));
  buildGroup.addEventListener("change", (e) => { state.buildId = e.target.value; update(); });
  exInput.addEventListener("change", () => { state.ex = exInput.checked; update(); });

  root.querySelector(".gear-share").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(location.href);
      btn.textContent = "Copied!";
    } catch {
      prompt("Copy this link:", location.href);
    }
    setTimeout(() => (btn.textContent = "Copy link"), 1500);
  });

  update();
}

function setupFinder() {
  const root = document.getElementById("bd2-gear-finder");
  if (root && !root.dataset.initialized) {
    root.dataset.initialized = "true";
    init(root);
  }
}

if (typeof document$ !== "undefined") {
  document$.subscribe(setupFinder);
} else {
  document.addEventListener("DOMContentLoaded", setupFinder);
}