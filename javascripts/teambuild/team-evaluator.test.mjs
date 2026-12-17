// =====================================================================
//  Team evaluator tests        run:  node --test
//
//  Place next to rules.mjs / modes.mjs / engine.mjs.
//  Optional data checks against the real roster:
//    CHARACTER_SUMMARY=path/to/character-summary.json node --test
// =====================================================================

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { rules, getUniqueKey, CHAIN_THRESHOLD_UNITS, BUDGET_BUFFER_SWAPS, SUNNY_INN_HELENA_ID } from "./rules.mjs";
import { MODES } from "./modes.mjs";
import { evaluateTeam } from "./engine.mjs";

// ---------------------------------------------------------------------
//  Fixtures
// ---------------------------------------------------------------------

const unit = (id, o = {}) => ({
  id, name: id, character: id,
  role: ["buffer"], effects: [], chains: 0, orderPriority: 0,
  damageType: null, element: "fire", currentSP: 0, ...o
});
const dps = (id, o = {}) => unit(id, { role: ["DPS"], chains: 3, orderPriority: 10, damageType: "physical", ...o });
const buf = (id, o = {}) => unit(id, { role: ["support", "buffer"], ...o });
const tank = (id, o = {}) => unit(id, { role: ["tank"], ...o });
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));

const run = (mode, team) => evaluateTeam(team, { mode: MODES[mode] }, rules);
const fired = (mode, team, id) => run(mode, team).some((r) => r.id === id);
const text = (mode, team, id) =>
  run(mode, team).filter((r) => r.id === id).map((r) => r.message.replace(/<[^>]+>/g, "")).join(" | ");

const ALL_MODES = Object.keys(MODES);
const TOWERS = ["desire", "jealousy", "wrath", "pride"];

// ---------------------------------------------------------------------
//  Structure
// ---------------------------------------------------------------------

test("structure: rule ids are unique and well formed", () => {
  const ids = rules.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate rule id");
  for (const r of rules) {
    assert.ok(["error", "warning", "advice"].includes(r.severity), `${r.id}: bad severity`);
    for (const fn of ["check", "fire", "message"]) assert.equal(typeof r[fn], "function", `${r.id}.${fn}`);
    assert.equal(r.appliesWhen, undefined, `${r.id}: rules must not have mode gates (use mode.disable)`);
  }
});

test("structure: every mode's disable list names existing rules", () => {
  const ids = new Set(rules.map((r) => r.id));
  for (const [key, mode] of Object.entries(MODES)) {
    for (const id of mode.disable) assert.ok(ids.has(id), `${key} disables unknown rule "${id}"`);
  }
});

test("structure: modes are complete", () => {
  for (const [key, mode] of Object.entries(MODES)) {
    assert.equal(mode.id, key);
    assert.ok(mode.label, `${key}: label`);
    for (const t of ["turn1", "turn1On", "fights", "dpsHeavyNote", "critAdvice"]) {
      assert.ok(mode.terms[t], `${key}: terms.${t}`);
    }
    assert.equal(typeof mode.terms.critAdvice, "function");
    assert.ok(mode.teamSize > 0);
    for (const floor of mode.floors) {
      const needed = Object.values(floor.needs).reduce((a, b) => a + b, 0);
      assert.ok(needed <= mode.teamSize, `${key}/${floor.name}: needs more units than the team has`);
      for (const el of Object.keys(floor.needs)) assert.ok(["fire", "water", "wind", "light", "dark"].includes(el), `${key}/${floor.name}: element "${el}"`);
    }
  }
});

test("structure: starter team button is for Stages / Events only", () => {
  for (const [key, mode] of Object.entries(MODES)) assert.equal(mode.starterTeam, key === "general", key);
});

test("structure: towers share the tower defaults", () => {
  for (const key of TOWERS) {
    assert.equal(MODES[key].hasSoloBosses, false, key);
    assert.ok(MODES[key].disable.includes("mixed-aoe-profile"), key);
    assert.ok(!/early on/.test(MODES[key].terms.dpsHeavyNote), `${key}: "early on" wording`);
  }
  assert.equal(MODES.general.hasSoloBosses, true);
});

test("getUniqueKey follows mode.uniqueBy", () => {
  const u = { id: "a_b", character: "b" };
  assert.equal(getUniqueKey(u, { uniqueBy: "id" }), "a_b");
  assert.equal(getUniqueKey(u, { uniqueBy: "character" }), "b");
  assert.equal(getUniqueKey({ id: "x" }, { uniqueBy: "character" }), "x");
  assert.equal(getUniqueKey(u, { uniqueBy: null }), null);
});

// ---------------------------------------------------------------------
//  Engine
// ---------------------------------------------------------------------

test("engine: sorts errors, warnings, then advice; disable and all-clear work", () => {
  const mk = (id, severity) => ({ id, severity, check: () => true, fire: () => true, message: () => id });
  const set = [mk("a", "advice"), mk("w", "warning"), mk("e", "error")];
  const mode = { ...MODES.general, disable: [] };

  assert.deepEqual(evaluateTeam([unit("x")], { mode }, set).map((r) => r.id), ["e", "w", "a"]);

  const adviceOnly = evaluateTeam([unit("x")], { mode }, [mk("a", "advice")]);
  assert.deepEqual(adviceOnly.map((r) => r.severity), ["success", "advice"]);

  const disabled = evaluateTeam([unit("x")], { mode: { ...mode, disable: ["w"] } }, set);
  assert.ok(!disabled.some((r) => r.id === "w"));
});

test("engine: warns once about unknown ids in disable", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const mode = { ...MODES.general, id: "typo-mode", disable: ["no-such-rule"] };
  evaluateTeam([unit("x")], { mode }, rules);
  evaluateTeam([unit("x")], { mode }, rules);
  assert.equal(warn.mock.callCount(), 1);
});

test("engine: bare units never throw in any mode", () => {
  for (const mode of ALL_MODES) {
    const team = many(MODES[mode].teamSize, (i) => ({ id: `bare${i}` }));
    assert.doesNotThrow(() => run(mode, team), mode);
  }
});

// ---------------------------------------------------------------------
//  Rules: fires / stays silent
// ---------------------------------------------------------------------

test("sp-economy-exact", () => {
  assert.ok(fired("general", many(5, (i) => unit("u" + i, { currentSP: 4 })), "sp-economy-exact"));
  assert.ok(!fired("general", many(5, (i) => unit("u" + i, { currentSP: 3 })), "sp-economy-exact"));
  assert.ok(!fired("lastNight", many(20, (i) => unit("u" + i, { currentSP: 4 })), "sp-economy-exact"), "disabled in Last Night");
});

test("duplicate-unit", () => {
  const sameChar = [unit("a1", { character: "x" }), unit("b1", { character: "x" })];
  assert.ok(fired("general", sameChar, "duplicate-unit"));
  assert.ok(!fired("general", [unit("a1"), unit("b1")], "duplicate-unit"));
  assert.ok(fired("lastNight", [unit("same"), unit("same")], "duplicate-unit"));
  assert.ok(!fired("lastNight", sameChar, "duplicate-unit"), "Last Night is unique by costume id");
});

test("immune-damage-dps", () => {
  assert.ok(fired("jealousy", [dps("m", { damageType: "magic" })], "immune-damage-dps"));
  assert.ok(!fired("jealousy", [dps("p")], "immune-damage-dps"));
  assert.ok(!fired("general", [dps("m", { damageType: "magic" })], "immune-damage-dps"));
  assert.ok(fired("wrath", [dps("p")], "immune-damage-dps"));
  assert.ok(!fired("wrath", [buf("b", { damageType: "physical" })], "immune-damage-dps"), "supports are not flagged");
});

test("floor-property-fit", () => {
  const els = (...list) => list.map((el, i) => dps("u" + i, { element: el }));
  assert.ok(!fired("pride", els("fire", "fire", "fire", "fire", "water"), "floor-property-fit"), "floor 1 + wildcard");
  assert.ok(!fired("pride", els("light", "light", "dark", "dark", "fire"), "floor-property-fit"), "floor 6 + wildcard");
  assert.ok(!fired("pride", els("wind", "wind", "wind", "fire", "dark"), "floor-property-fit"), "floor 5 + 2 wildcards");
  assert.ok(fired("pride", els("water", "water", "water", "fire", "fire"), "floor-property-fit"));
  assert.match(text("pride", els("water", "water", "water", "fire", "fire"), "floor-property-fit"), /Closest is Floor 3/);
  assert.ok(!fired("general", els("water", "fire", "wind", "dark", "light"), "floor-property-fit"));
});

test("low-chain-team", () => {
  assert.ok(fired("lastNight", many(20, (i) => unit("u" + i, { chains: 2 })), "low-chain-team"));
  assert.ok(!fired("lastNight", many(20, (i) => unit("u" + i, { chains: 3 })), "low-chain-team"));
  assert.ok(!fired("general", many(5, (i) => unit("u" + i)), "low-chain-team"));
});

test("discouraged-unit", () => {
  assert.ok(fired("lastNight", [unit("reclaimed_destiny_sacred_justia")], "discouraged-unit"));
  assert.ok(fired("lastNight", [unit("beachside_angel_teresse")], "discouraged-unit"));
  assert.ok(!fired("general", [unit("reclaimed_destiny_sacred_justia")], "discouraged-unit"));
});

test("preferred-units", () => {
  assert.ok(fired("lastNight", [unit("x")], "preferred-units"));
  assert.ok(!fired("lastNight", [unit("new_hire_nebris"), unit("pure_white_blessing_refithea")], "preferred-units"));
  assert.ok(!fired("general", [unit("x")], "preferred-units"));
});

test("discouraged-skills (HP sacrifice in Pride)", () => {
  assert.ok(fired("pride", [unit("lathel", { effects: ["selfHpConsumption"] })], "discouraged-skills"));
  assert.ok(!fired("general", [unit("lathel", { effects: ["selfHpConsumption"] })], "discouraged-skills"));
});

test("high-hit-units", () => {
  assert.ok(fired("pride", [dps("a", { chains: 4 })], "high-hit-units"));
  assert.ok(!fired("pride", [dps("a", { chains: 3 })], "high-hit-units"));
  assert.ok(!fired("general", [dps("a", { chains: 9 })], "high-hit-units"));
  assert.ok(!fired("pride", [dps("a", { chains: 3, effects: ["chainReinforcement"] })], "high-hit-units"), "reinforcement is ignored");
});

test("dps-count", () => {
  assert.ok(fired("general", many(3, (i) => dps("d" + i)), "dps-count"));
  assert.ok(!fired("general", [...many(2, (i) => dps("d" + i)), ...many(3, (i) => buf("b" + i))], "dps-count"));
  assert.ok(fired("general", many(5, (i) => buf("b" + i)), "dps-count"), "no DPS at all");
  assert.match(text("jealousy", many(3, (i) => dps("m" + i, { damageType: "magic" })), "dps-count"), /does not have DPS/, "immune DPS do not count");
});

test("support-count", () => {
  assert.ok(fired("general", many(5, (i) => dps("d" + i)), "support-count"));
  assert.ok(!fired("general", [buf("b"), ...many(4, (i) => dps("d" + i))], "support-count"));
  assert.ok(fired("lastNight", [...many(7, (i) => buf("b" + i)), ...many(13, (i) => dps("d" + i))], "support-count"));
  assert.ok(!fired("lastNight", [...many(8, (i) => buf("b" + i)), ...many(12, (i) => dps("d" + i))], "support-count"));
});

test("crit-rate-support", () => {
  const crit = (i, tag = "critRateAmp") => buf("c" + i, { effects: [tag] });
  assert.ok(fired("general", [crit(0), dps("d")], "crit-rate-support"));
  assert.ok(!fired("general", [crit(0), crit(1), dps("d")], "crit-rate-support"));
  assert.ok(!fired("pride", [crit(0), dps("d")], "crit-rate-support"), "Pride needs only 1");
  assert.ok(fired("general", [crit(0, "critRateSelfAmp"), crit(1, "critRateSelfAmp")], "crit-rate-support"), "self-only crit does not count");
  assert.ok(fired("lastNight", many(3, (i) => crit(i)), "crit-rate-support"), "Last Night wants 4");
  assert.ok(!fired("lastNight", many(4, (i) => crit(i)), "crit-rate-support"));
});

test("missing-atk-amp / mismatched-support-amp", () => {
  assert.ok(fired("general", [dps("p")], "missing-atk-amp"));
  assert.ok(!fired("general", [dps("p"), buf("b", { effects: ["physAttackAmp"] })], "missing-atk-amp"));
  assert.ok(fired("general", [dps("p"), buf("b", { effects: ["magicAttackAmp"] })], "mismatched-support-amp"));
  assert.ok(!fired("general", [dps("m", { damageType: "magic" }), buf("b", { effects: ["magicAttackAmp"] })], "mismatched-support-amp"));
  assert.ok(!fired("general", [dps("p"), buf("b", { effects: ["physAttackSelfAmp"] })], "mismatched-support-amp"), "self buffs are ignored");
  // magic-immune tower: a magic buff is wasted even though a magic DPS exists
  assert.ok(fired("jealousy", [dps("m", { damageType: "magic" }), dps("p"), buf("b", { effects: ["magicAttackAmp"] })], "mismatched-support-amp"));
});

test("mixed-damage-type", () => {
  const mixed = [dps("p"), dps("m", { damageType: "magic" })];
  assert.ok(fired("general", mixed, "mixed-damage-type"));
  for (const mode of ["desire", "jealousy", "wrath", "pride"].filter((m) => MODES[m].disable.includes("mixed-damage-type"))) {
    assert.ok(!fired(mode, mixed, "mixed-damage-type"), mode);
  }
  assert.ok(!fired("lastNight", mixed, "mixed-damage-type"));
});

test("conditional-elemental-support-present", () => {
  assert.ok(fired("general", [buf("b", { effects: ["propertyDmgAmp"] }), dps("d")], "conditional-elemental-support-present"));
  assert.ok(!fired("lastNight", [buf("b", { effects: ["propertyDmgAmp"] }), dps("d")], "conditional-elemental-support-present"));
});

test("buffer-after-dps", () => {
  assert.ok(fired("general", [dps("d"), buf("b")], "buffer-after-dps"));
  assert.ok(!fired("general", [buf("b"), dps("d")], "buffer-after-dps"));
  assert.match(text("general", [dps("d"), buf("b")], "buffer-after-dps"), /b \(slot 2\) acts after d \(slot 1\)/);
});

test("chainers-after-dps", () => {
  const low = dps("low", { chains: 1 });
  const high = dps("high", { chains: 6 });
  assert.ok(fired("lastNight", [low, high], "chainers-after-dps"));
  assert.ok(!fired("lastNight", [high, low], "chainers-after-dps"));
  assert.ok(!fired("lastNight", [dps("low", { chains: 1, orderPriority: 5 }), high], "chainers-after-dps"), "different priority bracket");
  assert.ok(!fired("general", [low, high], "chainers-after-dps"), "only modes with chainerOrder");
  assert.ok(!fired("lastNight", [low, dps("beachside_angel_teresse", { chains: 7 })], "chainers-after-dps"), "discouraged units are skipped");
});

test("turn-one-offensive-impact", () => {
  assert.ok(fired("general", [tank("t")], "turn-one-offensive-impact"));
  assert.ok(!fired("general", [dps("d")], "turn-one-offensive-impact"));
  assert.ok(fired("general", [unit("s", { effects: ["summon"] })], "turn-one-offensive-impact"));
  assert.ok(!fired("general", [buf("b", { effects: ["physAttackAmp"] })], "turn-one-offensive-impact"));
  assert.ok(fired("general", [buf("b", { effects: ["barrierAmp", "spRegen"] })], "turn-one-offensive-impact"), "barrier / SP regen is not offensive");
  // neutral boss: property-only buffer is explained
  assert.match(text("lastNight", [buf("b", { effects: ["propertyDmgAmp"] })], "turn-one-offensive-impact"), /Property buff does nothing/);
  assert.ok(!fired("general", [buf("b", { effects: ["propertyDmgAmp"] })], "turn-one-offensive-impact"), "counts vs varying enemies");
  // debuff immunity: a debuff-only unit is no impact in Last Night
  assert.ok(fired("lastNight", [unit("d", { chains: 0, effects: ["vulnerability"], role: ["debuffer"] })], "turn-one-offensive-impact"));
});

test("AoE rules", () => {
  const big = dps("big", { effects: ["bigAOE"] });
  const medium = dps("med", { effects: ["mediumAOE"] });
  const small = dps("small", { effects: ["smallAOE"] });

  assert.ok(fired("general", [big, small], "mixed-aoe-profile"));
  for (const mode of TOWERS) assert.ok(!fired(mode, [big, small], "mixed-aoe-profile"), `${mode}: mixing is fine`);

  for (const mode of TOWERS) {
    assert.ok(fired(mode, [small, small], "solo-target-only-team"), `${mode}: only solo-target`);
    assert.ok(!fired(mode, [small, medium], "solo-target-only-team"), `${mode}: solo + medium`);
    assert.ok(!fired(mode, [small, big], "solo-target-only-team"), `${mode}: solo + big`);
    assert.ok(!fired(mode, [medium, big], "solo-target-only-team"), `${mode}: no solo-target`);
  }
  assert.ok(!fired("general", [small], "solo-target-only-team"));
  assert.ok(!fired("lastNight", [small], "solo-target-only-team"));

  assert.ok(fired("general", [small], "aoe-specialization-focus"));
  assert.ok(fired("general", [big], "aoe-specialization-focus"));
  assert.ok(!fired("general", [big, small], "aoe-specialization-focus"));
  for (const mode of [...TOWERS, "lastNight"]) assert.ok(!fired(mode, [small], "aoe-specialization-focus"), mode);
});

test("multiple-domains / fixed-damage-pure-dps", () => {
  assert.ok(fired("general", [buf("a", { effects: ["domain"] }), buf("b", { effects: ["domain"] })], "multiple-domains"));
  assert.ok(!fired("general", [buf("a", { effects: ["domain"] })], "multiple-domains"));
  assert.ok(fired("general", [dps("d", { effects: ["fixedDamage"] })], "fixed-damage-pure-dps"));
  assert.ok(!fired("general", [dps("d", { role: ["DPS", "chainer"], effects: ["fixedDamage"] })], "fixed-damage-pure-dps"));
});

test("focus-fire-tactical-note", () => {
  const ff = [unit("z", { effects: ["focusFire"] })];
  assert.match(text("general", ff, "focus-fire-tactical-note"), /single-target boss fights/);
  for (const mode of TOWERS) {
    const msg = text(mode, ff, "focus-fire-tactical-note");
    assert.match(msg, /redirect AoE patterns to that enemy/, mode);
    assert.doesNotMatch(msg, /boss/, mode);
  }
  assert.ok(!fired("lastNight", ff, "focus-fire-tactical-note"));
});

test("conditional-chain-threshold", () => {
  const T = "beachside_angel_teresse", L = "onsen_manager_liberta";
  assert.ok(fired("general", [buf(T), dps("a", { chains: 7 })], "conditional-chain-threshold"));
  assert.ok(!fired("general", [buf(T), dps("a", { chains: 6 })], "conditional-chain-threshold"));
  assert.ok(fired("general", [buf(L), dps("a", { chains: 9 })], "conditional-chain-threshold"));
  assert.ok(!fired("general", [buf(L), dps("a", { chains: 10 })], "conditional-chain-threshold"));
  // chain reinforcement from a unit acting before the carrier multiplies later chains
  assert.ok(!fired("general", [buf(L), buf("r", { effects: ["chainReinforcement"] }), dps("a", { chains: 5 })], "conditional-chain-threshold"));
  // Last Night already reports Teresse as a poor pick: no second message
  assert.ok(!fired("lastNight", [buf(T), dps("a", { chains: 7 })], "conditional-chain-threshold"));
  assert.ok(fired("lastNight", [buf(T)], "discouraged-unit"));
  assert.deepEqual(Object.keys(CHAIN_THRESHOLD_UNITS).sort(), [L, T].sort());
});

test("sunny-inn-helena-last", () => {
  const H = unit(SUNNY_INN_HELENA_ID, { role: ["support", "buffer"] });
  assert.ok(!fired("general", [H, dps("d")], "sunny-inn-helena-last"));
  assert.ok(fired("general", [H, buf("b"), dps("d")], "sunny-inn-helena-last"), "next unit is not a DPS");
  assert.ok(fired("general", [dps("d"), H], "sunny-inn-helena-last"), "acts last");
  assert.ok(!fired("general", [dps("d")], "sunny-inn-helena-last"), "no Helena");
});

test("budget-buffer-upgrade-advice", () => {
  assert.ok(fired("general", [unit("b_rank_idol_helena", { dupe: 1 })], "budget-buffer-upgrade-advice"));
  assert.ok(!fired("general", [unit("b_rank_idol_helena", { dupe: 2 })], "budget-buffer-upgrade-advice"));
  assert.ok(!fired("general", [unit("b_rank_idol_helena", { dupe: 0 }), unit("hand_of_salvation_elpis")], "budget-buffer-upgrade-advice"));
  assert.equal(BUDGET_BUFFER_SWAPS.length, 3);
});

// ---------------------------------------------------------------------
//  Mode wording
// ---------------------------------------------------------------------

test("wording: DPS-heavy note per mode", () => {
  const heavy = many(5, (i) => dps("d" + i));
  assert.match(text("general", heavy, "dps-count"), /early on/);
  for (const mode of TOWERS) {
    const msg = text(mode, mode === "jealousy" || mode === "wrath" ? many(5, (i) => dps("d" + i, { damageType: mode === "jealousy" ? "physical" : "magic" })) : heavy, "dps-count");
    assert.doesNotMatch(msg, /early on/, mode);
    assert.match(msg, /balance your supports and DPS/, mode);
  }
  assert.match(text("lastNight", many(20, (i) => dps("d" + i)), "dps-count"), /for the highest score/);
});

test("wording: crit advice per mode", () => {
  const one = [buf("c", { effects: ["critRateAmp"] }), dps("d")];
  assert.match(text("general", one, "crit-rate-support"), /less struggle/);
  assert.match(text("lastNight", one, "crit-rate-support"), /restarting the battle/);
});

// ---------------------------------------------------------------------
//  Real roster (optional)
// ---------------------------------------------------------------------

const DATA_PATH = process.env.CHARACTER_SUMMARY;
const roster = DATA_PATH ? JSON.parse(fs.readFileSync(DATA_PATH, "utf8")) : [];
const dataTest = (name, fn) => test(`data: ${name}`, { skip: DATA_PATH ? false : "set CHARACTER_SUMMARY to run" }, fn);

dataTest("every unit has the fields the rules read", () => {
  const ids = new Set();
  for (const u of roster) {
    assert.ok(u.id && !ids.has(u.id), `bad or duplicate id: ${u.id}`);
    ids.add(u.id);
    assert.ok(u.name, `${u.id}: name`);
    assert.ok(Array.isArray(u.role) && u.role.length > 0, `${u.id}: role`);
    assert.ok(Array.isArray(u.effects), `${u.id}: effects`);
    assert.equal(typeof u.chains, "number", `${u.id}: chains`);
    assert.equal(typeof u.orderPriority, "number", `${u.id}: orderPriority`);
  }
});

dataTest("roles, elements and damage types are known values", () => {
  for (const u of roster) {
    for (const r of u.role) assert.ok(["DPS", "buffer", "support", "debuffer", "chainer", "tank"].includes(r), `${u.id}: role "${r}"`);
    assert.ok(["fire", "water", "wind", "light", "dark"].includes(u.element), `${u.id}: element "${u.element}"`);
    // the string "null" is a data typo (reported in the hygiene test); rules treat it like null
    assert.ok([null, "null", "physical", "magic"].includes(u.damageType), `${u.id}: damageType "${u.damageType}"`);
  }
});

dataTest("ids used by rules and modes exist", () => {
  const ids = new Set(roster.map((u) => u.id));
  const need = [
    SUNNY_INN_HELENA_ID,
    ...Object.keys(CHAIN_THRESHOLD_UNITS),
    ...BUDGET_BUFFER_SWAPS.map((s) => s.id),
    ...Object.values(MODES).flatMap((m) => [...Object.keys(m.discouragedUnits), ...m.preferredUnits.map((p) => p.id)])
  ];
  for (const id of need) assert.ok(ids.has(id), `unknown unit id: ${id}`);
  for (const s of BUDGET_BUFFER_SWAPS) assert.ok(roster.some((u) => u.id.includes(s.excludeIfIncludes)), `no unit id contains "${s.excludeIfIncludes}"`);
  for (const mode of Object.values(MODES)) for (const p of mode.preferredUnits) {
    assert.equal(roster.find((u) => u.id === p.id).name, p.name, `${p.id}: display name`);
  }
});

dataTest("effect tags the rules depend on exist", () => {
  const tags = new Set(roster.flatMap((u) => u.effects));
  for (const tag of ["hpScalingDamage", "propertyDmgAmp", "fixedDamage", "focusFire", "domain", "summon", "preemptive",
                     "selfHpConsumption", "chainReinforcement", "chainReinforcementSelf", "critRateAmp", "critDmgAmp", "dmgAmp",
                     "conditionalDmgAmp", "physAttackAmp", "magicAttackAmp", "smallAOE", "mediumAOE", "bigAOE",
                     "defDebuff", "mresDebuff", "vulnerability", "taunt", "spRegen", "barrierAmp"]) {
    assert.ok(tags.has(tag), `no unit has the tag "${tag}" (renamed in the data?)`);
  }
});

dataTest("data hygiene (reported, not failing)", (t) => {
  const tags = [...new Set(roster.flatMap((u) => u.effects))];
  const roles = new Set(roster.flatMap((u) => u.role));
  for (const tag of tags) if (roles.has(tag)) t.diagnostic(`effect tag equals a role name: "${tag}"`);
  const byLower = {};
  for (const tag of tags) (byLower[tag.toLowerCase()] ??= []).push(tag);
  for (const group of Object.values(byLower)) if (group.length > 1) t.diagnostic(`tags differ only by case: ${group.join(", ")}`);
  for (const u of roster) if (u.damageType === "null") t.diagnostic(`damageType is the string "null": ${u.id}`);
  for (const u of roster) if (u.role.includes("DPS") && (u.damageType === null || u.damageType === "null")) t.diagnostic(`DPS without damageType: ${u.id}`);
});

dataTest("random real teams never throw and keep all-clear consistent", () => {
  let seed = 5;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  for (const key of ALL_MODES) {
    for (let n = 0; n < 200; n++) {
      const team = many(MODES[key].teamSize, () => ({ ...roster[Math.floor(rnd() * roster.length)] }));
      const results = run(key, team);
      const blocked = results.some((r) => r.severity === "error" || r.severity === "warning");
      assert.equal(results.some((r) => r.id === "team-all-clear"), !blocked, `${key}: all-clear mismatch`);
      for (const r of results) assert.ok(typeof r.message === "string" && r.message.length > 0, `${key}/${r.id}: empty message`);
    }
  }
});
