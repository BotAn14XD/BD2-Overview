// gear-render.mjs
// Turns a resolved build (gear-engine.mjs) into HTML. Pure string functions, no DOM,
// so it can be tested in Node. Image URLs are injected through `urls`:
//   urls.gear(stem) -> gear card image   urls.stat(stem) -> stat icon   urls.slot(stem) -> gear slot icon

import { SLOTS } from "./gear-engine.mjs";

export const SLOT_META = {
  weapon: { label: "Weapon", icon: "popupicon_equip1" },
  armor: { label: "Armor", icon: "popupicon_equip2" },
  helmet: { label: "Helmet", icon: "popupicon_equip3" },
  accessory: { label: "Accessory", icon: "popupicon_equip4" },
  gloves: { label: "Gloves", icon: "popupicon_equip5" },
};

export const ENEMY_LABELS = { physical: "Physical", magic: "Magic", fixed: "Fixed / True / Consumed" };
export const ENEMY_HINTS = {
  physical: "The enemy deals physical damage, so DEF armor is used.",
  magic: "The enemy deals magic damage, so MRES armor is used.",
  fixed: "Fixed, true and consumed damage ignore DEF and MRES, so HP armor of the unit's own damage type is used.",
};

const REASONS = {
  hybrid: "This unit has more than one role, so no gear build has been reviewed for it yet.",
  "hp-scaling": "This unit's damage scales with HP, and its build has not been reviewed yet.",
  tank: "Tank gear builds are not covered yet.",
  pvp: "PvP units are not covered by this tool.",
  default: "No gear build has been reviewed for this unit yet.",
};

const CALCULATOR_LINK = "https://browndust2-db.souseha.com/en/option-calculator";

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

const statChip = (key, presets, urls) => {
  const stat = presets.stats[key];
  return `<span class="gear-stat"><img class="mono" src="${esc(urls.stat(stat.icon))}" alt="" draggable="false">${esc(stat.label)}</span>`;
};

const itemBlock = (item, urls) => `
  <div class="gear-item">
    <div class="gear-art"><img src="${esc(urls.gear(item.icon))}" alt="" draggable="false"></div>
    <p class="gear-item-name">${esc(item.name)}</p>
  </div>`;

const optionLine = (build, slot, presets, urls) =>
  build.options?.[slot] ? `<p class="gear-options">${build.options[slot].count}× ${statChip(build.options[slot].key, presets, urls)}</p>` : "";

function renderSlot(slot, build, presets, urls) {
  const meta = SLOT_META[slot];
  const entry = build.slots[slot];
  const name = `<p class="gear-slot-name"><img class="gear-slot-icon mono " src="${esc(urls.slot(meta.icon))}" alt="">${meta.label}</p>`;

  if (!entry || (!entry.items.length && !entry.ex)) {
    return `<article class="gear-slot is-any">${name}
      <div class="gear-item"><div class="gear-art gear-art--any"><span>Any</span></div>
      <p class="gear-item-name">Not important</p></div>
      ${optionLine(build, slot, presets, urls)}</article>`;
  }

  const items = entry.items.map((id) => presets.items[id]);

  if (entry.ex) {
    const replaces = items.length === 1 ? items[0].name : items.length > 1 ? "the standard piece" : null;
    const attrs = entry.ex.attrs ?? [];
    const attrHtml = attrs.length
      ? attrs.map((a) => `<span class="gear-attr-line">${a ? statChip(a.key, presets, urls) : "Any main stat"}</span>`).join("")
      : `<span class="gear-attr-line">Any main stats</span>`;
    return `<article class="gear-slot is-ex">${name}
      <div class="gear-item">
        <span class="gear-ex-tag">EX</span>
        <div class="gear-art">
          <img src="${esc(urls.gear(entry.ex.icon))}" alt="" draggable="false">
          <div class="gear-attr">${attrHtml}</div>
        </div>
        <p class="gear-item-name">${esc(entry.ex.name)}</p>
      </div>
      ${optionLine(build, slot, presets, urls)}
      ${replaces ? `<p class="gear-small">Replaces ${esc(replaces)}</p>` : ""}</article>`;
  }

  const ambiguous = build.defense?.ambiguous && (slot === "armor" || slot === "helmet");
  if (ambiguous) {
    return `<article class="gear-slot">${name}
      <div class="gear-multi">${items.map((item) => itemBlock(item, urls)).join("")}</div>
      ${optionLine(build, slot, presets, urls)}
      <p class="gear-small">Either works</p></article>`;
  }

  const alternatives = items.slice(1);
  return `<article class="gear-slot">${name}${itemBlock(items[0], urls)}
    ${optionLine(build, slot, presets, urls)}
    ${alternatives.length ? `<p class="gear-small">Also good: ${alternatives.map((i) => esc(i.name)).join(", ")}</p>` : ""}</article>`;
}

export function renderBuild(build, presets, { title, appliesTo = [], uncovered = [], portraitUrl = null, urls }) {
  const head = `
    <div class="gear-head">
      ${portraitUrl ? `<img class="gear-portrait" src="${esc(portraitUrl)}" alt="" draggable="false">` : ""}
      <div>
        <p class="gear-title">${esc(title)}</p>
        <p class="gear-archetype">${esc(build.label)}</p>
        ${appliesTo.length ? `<p class="gear-applies">Costumes: ${appliesTo.map(esc).join(", ")}</p>` : ""}
      </div>
    </div>
    <div class="gear-badge gear-badge--${esc(build.badge.id)}" role="note">
      <strong>${esc(build.badge.label)}</strong> <span>${esc(build.badge.text)}</span>
    </div>`;

  if (build.archetype === "unreviewed") {
    return `${head}<p class="gear-reason">${esc(REASONS[build.reason] ?? REASONS.default)}</p>`;
  }

  const notes = [...build.notes];
  if (build.defense?.ambiguous) notes.push("This unit has no damage type of its own, so both HP armor sets are shown.");
  if (build.enemy === "fixed" && !build.defense?.ambiguous) notes.push("Armor is picked for its HP, since DEF and MRES do not reduce fixed damage.");

  const substats = build.optionTotals.length
    ? `<div class="gear-extra"><p class="gear-extra-title">Substats (${build.optionTotals.reduce((n, t) => n + t.count, 0)} option slots)</p>
        <ul class="gear-stats">${build.optionTotals.map((t) => `<li>${t.count}× ${statChip(t.key, presets, urls)}</li>`).join("")}</ul>
        <p class="gear-small">For the precise Substats (Option) distribution use the <a href="${CALCULATOR_LINK}">Gear Calculator</a>.</p></div>`
    : "";

  return `${head}
    <div class="gear-slots">${SLOTS.map((slot) => renderSlot(slot, build, presets, urls)).join("")}</div>
    ${substats}
    ${notes.length ? `<ul class="gear-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
    ${uncovered.length ? `<p class="gear-small">Not covered yet: ${uncovered.map((u) => esc(u.name)).join(", ")}.</p>` : ""}`;
}
