import { rules, getUniqueKey } from "./rules.mjs";
import { evaluateTeam } from "./engine.mjs";
import { MODES } from "./modes.mjs";
import { createCostumePicker, loadCostumeCatalog } from "../costume-picker.mjs";

const upgradeIconBase = new URL("../../assets/images/icons/upgrades/", import.meta.url);
const potentialIconBase = new URL("../../assets/images/icons/range/", import.meta.url);

const RECOMMENDED_STARTER_TEAM = [
  "b_rank_idol_helena",
  "hand_of_salvation_elpis",
  "kind_student_samay",
  "summer_vacation_dalvi",
  "dream_bride_eclipse"
];

function resolveUnitEffects(unit, activePotentials = new Set()) {
  const effects = new Set(unit?.effects || []);

  if (unit?.potentials && activePotentials) {
    for (const pot of unit.potentials) {
      if (activePotentials.has(pot.id)) {
        if (Array.isArray(pot.removeEffects)) {
          pot.removeEffects.forEach(e => effects.delete(e));
        }
        if (Array.isArray(pot.addEffects)) {
          pot.addEffects.forEach(e => effects.add(e));
        }
      }
    }
  }

  return Array.from(effects);
}

function calculateUnitSP(unit, dupe = 5, activePotentials = new Set()) {
  if (!unit) return 0;
  let cost = unit.spCost ?? 0;

  if (unit.spBreak) {
    const breakTiers = Object.keys(unit.spBreak)
      .map(Number)
      .sort((a, b) => a - b);
    for (const tier of breakTiers) {
      if (dupe >= tier) {
        cost = unit.spBreak[tier];
      }
    }
  }

  if (unit.potentials && activePotentials) {
    for (const pot of unit.potentials) {
      if (activePotentials.has(pot.id) && pot.spDelta) {
        const delta = parseInt(pot.spDelta, 10);
        if (!isNaN(delta)) cost += delta;
      }
    }
  }

  return Math.max(0, cost);
}

const createEmptySlot = () => ({ id: null, dupe: 5, potentials: new Set() });

async function init(root) {
  function uniqueKey(unit) {
    return getUniqueKey(unit, currentMode);
  }

  let units;
  try {
    units = await loadCostumeCatalog();
  } catch (err) {
    console.error("bd2-checker: could not load costume data", err);
    root.innerHTML = `<p class="empty-msg">Costume data failed to load. Please refresh the page.</p>`;
    return;
  }

  const unitsById = new Map(units.map(u => [u.id, u]));

  function encodeState() {
    const team = teamState.map(s => {
      if (!s.id) return "";
      const pots = [...s.potentials].join("+");
      if (s.dupe === 5 && !pots) return s.id;
      return `${s.id}~${s.dupe}${pots ? "~" + pots : ""}`;
    }).join(",");
    return `?mode=${currentMode.id}&team=${team}`;
  }

  function readURL() {
    const q = new URLSearchParams(location.search);
    const mode = MODES[q.get("mode")];
    if (!mode) return null;

    const slots = (q.get("team") || "").split(",").slice(0, mode.teamSize).map(part => {
      const [id, dupeRaw, potsRaw] = part.split("~");
      const unit = unitsById.get(id);
      if (!unit) return createEmptySlot();
      const n = parseInt(dupeRaw, 10);
      const dupe = Number.isNaN(n) ? 5 : Math.min(5, Math.max(0, n));
      const pots = (potsRaw ? potsRaw.split("+") : [])
        .filter(p => unit.potentials?.some(x => x.id === p));
      return { id, dupe, potentials: new Set(pots) };
    });
    while (slots.length < mode.teamSize) slots.push(createEmptySlot());
    return { mode, slots };
  }

  const initial = readURL();
  let currentMode = initial?.mode ?? MODES[root.dataset.mode] ?? MODES.general;
  const teamState = initial?.slots
    ?? Array.from({ length: currentMode.teamSize }, createEmptySlot);
  let activeSlot = null;

  const cellsDiv = root.querySelector("#bd2-cells");
  cellsDiv.style.setProperty("--slot-count", currentMode.teamSize);

  // Remove legacy static picker markup if still present in the page HTML
  root.querySelector("#bd2-picker")?.remove();

  let takenKeys = new Set();
  const picker = createCostumePicker({
    items: units,
    isDisabled: unit => {
      const key = uniqueKey(unit);
      if (key === null || !takenKeys.has(key)) return false;
      return {
        disabled: true,
        badge: "In Team",
        title: `${unit.name} (Already in another slot)`,
      };
    },
    onSelect: unit => {
      if (activeSlot === null) return;
      teamState[activeSlot] = { id: unit.id, dupe: 5, potentials: new Set() };
      renderCells();
      runEvaluation();
    },
  });
  picker.element.addEventListener("close", () => {
    const slotEl = activeSlot !== null ? cellsDiv.children[activeSlot] : null;
    activeSlot = null;
    slotEl?.focus();
  });
  root.append(picker.element);

  function openPicker(slotIndex) {
    activeSlot = slotIndex;
    takenKeys = new Set(
      teamState
        .filter((slot, idx) => idx !== activeSlot && slot.id)
        .map(slot => uniqueKey(unitsById.get(slot.id)))
    );
    picker.open();
  }

  const modeSelect = root.querySelector("#bd2-mode");
  if (modeSelect) {
    for (const m of Object.values(MODES)) modeSelect.add(new Option(m.label, m.id));
    modeSelect.value = currentMode.id;
    modeSelect.addEventListener("change", () => setMode(MODES[modeSelect.value]));
  }

  function setMode(mode) {
    currentMode = mode;
    while (teamState.length < mode.teamSize) teamState.push(createEmptySlot());
    teamState.length = mode.teamSize;
    cellsDiv.style.setProperty("--slot-count", mode.teamSize);
    updateModeControls();
    renderCells();
    runEvaluation();
  }

  function updateModeControls() {
    const presetBtn = root.querySelector("#bd2-preset-beginner");
    if (!presetBtn) return;
    presetBtn.hidden = !currentMode.starterTeam;
    presetBtn.style.display = currentMode.starterTeam ? "" : "none";
  }
  updateModeControls();

  // --- Cells -----------------------------------------------------------

  function renderCells() {
    cellsDiv.innerHTML = "";

    const teamHasPotentials = currentMode.usesPotentials && teamState.some(slot => {
      if (!slot.id) return false;
      const unit = unitsById.get(slot.id);
      return (unit?.potentials?.length ?? 0) > 0;
    });

    teamState.forEach((slot, i) => {
      const unit = slot.id ? unitsById.get(slot.id) : null;
      const spPotentials = currentMode.usesPotentials ? slot.potentials : new Set();
      const currentSP = unit ? calculateUnitSP(unit, slot.dupe, spPotentials) : null;
      const potentials = unit?.potentials || [];

      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.slot = i + 1;
      cell.tabIndex = 0;
      cell.setAttribute("role", "button");
      cell.setAttribute("aria-label", unit ? `Slot ${i + 1}: ${unit.name}` : `Slot ${i + 1}: empty`);

      cell.innerHTML = `
        <div class="cell-image-wrap">
          ${unit
            ? (unit.imageUrl
                ? `<img src="${unit.imageUrl}" alt="${unit.name}" loading="lazy" draggable="false">`
                : `<span class="cell-placeholder">?</span>`)
            : `<span class="cell-placeholder">+</span>`}

          ${unit ? `
            <div class="cell-dupe-wrap">
              <button type="button" class="cell-dupe-trigger" title="Change upgrade tier (+0 to +5)" aria-haspopup="listbox" aria-label="Upgrade level">
                <img class="cell-dupe-img" src="${new URL(`upgrade_${slot.dupe}.avif`, upgradeIconBase).href}" alt="+${slot.dupe}">
              </button>
              <div class="cell-dupe-menu" hidden role="listbox">
                ${[0, 1, 2, 3, 4, 5].map(lvl => `
                  <button type="button" 
                          class="cell-dupe-item ${slot.dupe === lvl ? "active" : ""}" 
                          data-level="${lvl}"
                          role="option"
                          aria-selected="${slot.dupe === lvl}">
                    <img src="${new URL(`upgrade_${lvl}.avif`, upgradeIconBase).href}" alt="+${lvl}">
                  </button>
                `).join("")}
              </div>
            </div>
          ` : ""}

          ${unit && currentMode.usesSP ? `<div class="cell-sp-bar">${currentSP} SP</div>` : ""}
        </div>

        <div class="cell-drag-bar">
          <button type="button" 
                  class="cell-drag-handle" 
                  title="Drag or use Left/Right arrows to reorder" 
                  aria-label="Reorder slot ${i + 1}">
            <svg viewBox="0 0 16 16" width="16" height="12" aria-hidden="true">
              <circle cx="3" cy="5" r="1.3"></circle>
              <circle cx="8" cy="5" r="1.3"></circle>
              <circle cx="13" cy="5" r="1.3"></circle>
              <circle cx="3" cy="11" r="1.3"></circle>
              <circle cx="8" cy="11" r="1.3"></circle>
              <circle cx="13" cy="11" r="1.3"></circle>
            </svg>
          </button>
        </div>

        <div class="cell-name ${unit ? "" : "empty"}">
          ${unit ? unit.name : `Slot ${i + 1}`}
        </div>

        ${teamHasPotentials ? `
          <div class="cell-potentials-row">
            ${potentials.map(p => {
              const iconName = p.icon || p.id.replace(/_\d+$/, "");
              const isChecked = slot.potentials.has(p.id);
              return `
                <button type="button" 
                        class="cell-pot-btn ${isChecked ? "active" : ""}" 
                        data-pot-id="${p.id}"
                        title="${p.label || p.id} (Click to toggle)"
                        aria-pressed="${isChecked}">
                  <img src="${new URL(`${iconName}.avif`, potentialIconBase).href}" alt="${p.label || p.id}">
                </button>
              `;
            }).join("")}
          </div>
        ` : ""}
      `;

      cell.addEventListener("click", (e) => {
        if (e.target.closest("button") || e.target.closest(".cell-dupe-wrap")) return;
        openPicker(i);
      });
      cell.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPicker(i);
        }
      });

      const dupeWrap = cell.querySelector(".cell-dupe-wrap");
      if (dupeWrap) {
        const trigger = dupeWrap.querySelector(".cell-dupe-trigger");
        const menu = dupeWrap.querySelector(".cell-dupe-menu");

        trigger.addEventListener("click", (e) => {
          e.stopPropagation();
          cellsDiv.querySelectorAll(".cell-dupe-menu").forEach(m => {
            if (m !== menu) m.hidden = true;
          });
          menu.hidden = !menu.hidden;
        });

        menu.querySelectorAll(".cell-dupe-item").forEach(item => {
          item.addEventListener("click", (e) => {
            e.stopPropagation();
            slot.dupe = Number(item.dataset.level);
            menu.hidden = true;
            renderCells();
            runEvaluation();
          });
        });
      }

      cell.querySelectorAll(".cell-pot-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const potId = btn.dataset.potId;
          if (slot.potentials.has(potId)) {
            slot.potentials.delete(potId);
          } else {
            slot.potentials.add(potId);
          }
          renderCells();
          runEvaluation();
        });
      });

      const dragHandle = cell.querySelector(".cell-drag-handle");
      if (dragHandle) {
        dragHandle.addEventListener("keydown", (e) => {
          if (e.key === "ArrowLeft" && i > 0) {
            e.preventDefault();
            swapCells(i, i - 1);
            setTimeout(() => cellsDiv.children[i - 1]?.querySelector(".cell-drag-handle")?.focus(), 0);
          } else if (e.key === "ArrowRight" && i < currentMode.teamSize - 1) {
            e.preventDefault();
            swapCells(i, i + 1);
            setTimeout(() => cellsDiv.children[i + 1]?.querySelector(".cell-drag-handle")?.focus(), 0);
          }
        });

        attachDragHandle(dragHandle, i);
      }

      cellsDiv.appendChild(cell);
    });
  }

  function swapCells(i, j) {
    if (j < 0 || j >= currentMode.teamSize) return;
    [teamState[i], teamState[j]] = [teamState[j], teamState[i]];
    renderCells();
    runEvaluation();
  }

  function moveSlot(from, to) {
    if (from === to) return;
    const [item] = teamState.splice(from, 1);
    teamState.splice(to, 0, item);
    renderCells();
    runEvaluation();
  }

  // --- Drag & drop reordering --------------------------------------------

  let dragCtx = null;
  const DRAG_THRESHOLD_PX = 4;

  function attachDragHandle(handle, index) {
    if (!handle) return;
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      startDrag(e, index, handle);
    });
  }

  function startDrag(e, index, handle) {
    const sourceCell = cellsDiv.children[index];
    if (!sourceCell) return;
    const rect = sourceCell.getBoundingClientRect();

    handle.setPointerCapture(e.pointerId);

    const ghost = sourceCell.cloneNode(true);
    ghost.classList.add("drag-ghost");
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    document.body.appendChild(ghost);

    sourceCell.classList.add("dragging");

    dragCtx = {
      pointerId: e.pointerId,
      handle,
      ghost,
      fromIndex: index,
      currentIndex: index,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      startX: e.clientX,
      startY: e.clientY,
      moved: false
    };

    handle.addEventListener("pointermove", onDragMove);
    handle.addEventListener("pointerup", onDragEnd);
    handle.addEventListener("pointercancel", onDragEnd);
  }

  function onDragMove(e) {
    if (!dragCtx || e.pointerId !== dragCtx.pointerId) return;

    if (!dragCtx.moved) {
      const dist = Math.hypot(e.clientX - dragCtx.startX, e.clientY - dragCtx.startY);
      if (dist < DRAG_THRESHOLD_PX) return;
      dragCtx.moved = true;
    }

    dragCtx.ghost.style.left = `${e.clientX - dragCtx.offsetX}px`;
    dragCtx.ghost.style.top = `${e.clientY - dragCtx.offsetY}px`;

    const cells = Array.from(cellsDiv.children);
    let nearestIndex = dragCtx.currentIndex;
    let nearestDist = Infinity;
    cells.forEach((cell, idx) => {
      const r = cell.getBoundingClientRect();
      const dist = Math.hypot(
        e.clientX - (r.left + r.width / 2),
        e.clientY - (r.top + r.height / 2)
      );
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIndex = idx;
      }
    });

    cells.forEach((cell, idx) => {
      cell.classList.toggle("drag-over", idx === nearestIndex && idx !== dragCtx.fromIndex);
    });
    dragCtx.currentIndex = nearestIndex;
  }

  function onDragEnd(e) {
    if (!dragCtx || e.pointerId !== dragCtx.pointerId) return;

    const { handle, ghost, fromIndex, currentIndex, moved } = dragCtx;

    if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
    handle.removeEventListener("pointermove", onDragMove);
    handle.removeEventListener("pointerup", onDragEnd);
    handle.removeEventListener("pointercancel", onDragEnd);

    ghost.remove();
    Array.from(cellsDiv.children).forEach(cell => cell.classList.remove("dragging", "drag-over"));

    dragCtx = null;

    if (moved && currentIndex !== fromIndex) {
      moveSlot(fromIndex, currentIndex);
    }
  }

  document.addEventListener("click", () => {
    cellsDiv.querySelectorAll(".cell-dupe-menu").forEach(m => (m.hidden = true));
  });

  // --- Evaluation --------------------------------------------------------

  function runEvaluation() {
    const team = teamState
      .map(slot => {
        if (!slot?.id) return null;
        const unit = unitsById.get(slot.id);
        if (!unit) return null;
        const pots = currentMode.usesPotentials ? slot.potentials : new Set();
        return {
          ...unit,
          dupe: slot.dupe,
          activePotentials: pots,
          currentSP: calculateUnitSP(unit, slot.dupe, pots),
          effects: resolveUnitEffects(unit, pots)
        };
      })
      .filter(Boolean);

    const resultsDiv = root.querySelector("#bd2-results");
    resultsDiv.innerHTML = "";

    if (team.length > 0 || location.search) {
      history.replaceState(null, "", encodeState());
    }

    if (team.length < currentMode.teamSize) {
      resultsDiv.innerHTML = `<p class="empty-msg">Select all ${currentMode.teamSize} costumes to evaluate the team.</p>`;
      return;
    }

    const results = evaluateTeam(team, { mode: currentMode }, rules);

    if (results.length === 0) {
      resultsDiv.innerHTML = `<p class="empty-msg">No warnings triggered.</p>`;
      return;
    }

    for (const r of results) {
      const div = document.createElement("div");
      div.className = `result ${r.severity}`;
      div.innerHTML = `<span class="tag">${r.severity}</span>${r.message}`;
      resultsDiv.appendChild(div);
    }
  }

  root.querySelector("#bd2-randomize")?.addEventListener("click", () => {
    const shuffled = shuffle([...units]);
    const selectedUnits = [];
    const seenKeys = new Set();

    for (const u of shuffled) {
      const key = uniqueKey(u);
      if (key !== null && seenKeys.has(key)) continue;
      if (key !== null) seenKeys.add(key);
      selectedUnits.push(u);
      if (selectedUnits.length === currentMode.teamSize) break;
    }

    selectedUnits.forEach((u, i) => {
      teamState[i] = { id: u.id, dupe: 5, potentials: new Set() };
    });
    for (let i = selectedUnits.length; i < currentMode.teamSize; i++) {
      teamState[i] = createEmptySlot();
    }
    renderCells();
    runEvaluation();
  });

  root.querySelector("#bd2-preset-beginner")?.addEventListener("click", () => {
    if (!currentMode.starterTeam) return;
    for (let i = 0; i < teamState.length; i++) teamState[i] = createEmptySlot();
    RECOMMENDED_STARTER_TEAM.slice(0, currentMode.teamSize).forEach((id, i) => {
      teamState[i] = { id, dupe: 5, potentials: new Set() };
    });
    renderCells();
    runEvaluation();
  });

  root.querySelector("#bd2-share")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const shareUrl = new URL(encodeState(), location.href).href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      btn.textContent = "Copied!";
    } catch {
      prompt("Copy this link:", shareUrl);
    }
    setTimeout(() => (btn.textContent = "Copy link"), 1500);
  });

  renderCells();
  runEvaluation();
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function setupChecker() {
  const root = document.getElementById("bd2-checker");
  if (root && !root.dataset.initialized) {
    root.dataset.initialized = "true";
    init(root);
  }
}

if (typeof document$ !== "undefined") {
  document$.subscribe(setupChecker);
} else {
  document.addEventListener("DOMContentLoaded", setupChecker);
}