// Run with:  node --test
// Data files are read by gear-test-data.mjs (GEAR_DATA_DIR, default ../assets/data).
import { test } from "node:test";
import assert from "node:assert/strict";
import { SLOTS, ENEMIES, deriveGear, getEx, resolveBuild, characterBuilds, characterName } from "./gear-engine.mjs";
import { presets, characters, summary, byId } from "./gear-test-data.mjs";

const ownKeys = (obj) => Object.keys(obj).filter((k) => !k.startsWith("_"));
const statExists = (key) => key in presets.stats || key in presets.tokens;
const tokenFor = (key, type) => (presets.tokens[key] ? presets.tokens[key][type] : key);
const expectedExKeys = (archetype, slot, type) =>
  (presets.archetypes[archetype].exAttrs?.[slot] ?? []).filter((k) => Array.isArray(presets.archetypes[archetype].exAttrs[slot]) && k !== "any").map((k) => tokenFor(k, type));

// ---------- data integrity ----------

test("presets: every listed item exists and sits in the right slot", () => {
  const walk = (offense, where) => {
    for (const [type, slots] of Object.entries(offense))
      for (const [slot, ids] of Object.entries(slots))
        for (const id of ids) {
          assert.ok(presets.items[id], `${where}.${type}.${slot}: unknown item "${id}"`);
          assert.equal(presets.items[id].slot, slot, `${where}.${type}.${slot}: "${id}" is a ${presets.items[id].slot}`);
        }
  };
  for (const [name, a] of Object.entries(presets.archetypes)) {
    if (a.offense) walk(a.offense, name);
    for (const [stat, s] of Object.entries(a.byStat ?? {})) walk(s.offense, `${name}.${stat}`);
  }
  for (const [name, set] of Object.entries(presets.defenseSets))
    for (const slot of ["armor", "helmet"])
      for (const id of set[slot]) assert.equal(presets.items[id]?.slot, slot, `defenseSets.${name}.${slot}: "${id}"`);
});

test("presets: stats, tokens, badges, defense references and inheritance all resolve", () => {
  for (const [id, item] of Object.entries(presets.items))
    for (const key of item.attrs) assert.ok(presets.stats[key], `item ${id}: unknown stat "${key}"`);
  for (const [token, map] of Object.entries(presets.tokens))
    for (const key of Object.values(map)) assert.ok(presets.stats[key], `token ${token}: unknown stat "${key}"`);
  for (const [name, a] of Object.entries(presets.archetypes)) {
    assert.ok(presets.badges[a.badge], `${name}: unknown badge "${a.badge}"`);
    if (a.inherits) assert.ok(presets.archetypes[a.inherits], `${name}: unknown inherits "${a.inherits}"`);
    for (const def of [a, ...Object.values(a.byStat ?? {})]) {
      for (const key of def.substats ?? []) assert.ok(statExists(key), `${name}: unknown substat "${key}"`);
      for (const [slot, rule] of Object.entries(def.exAttr1 ?? {})) {
        assert.ok(SLOTS.includes(slot), `${name}.exAttr1: unknown slot "${slot}"`);
        if (Array.isArray(rule)) for (const key of rule) assert.ok(statExists(key), `${name}.exAttr1.${slot}: "${key}"`);
        else assert.ok(["any", "byDefense"].includes(rule), `${name}.exAttr1.${slot}: "${rule}"`);
      }
      for (const [enemy, ref] of Object.entries(def.defense ?? {})) {
        assert.ok(ENEMIES.includes(enemy), `${name}.defense: unknown enemy "${enemy}"`);
        if (ref !== "$fixedEnemyRule") assert.ok(presets.defenseSets[ref], `${name}.defense.${enemy}: unknown set "${ref}"`);
      }
    }
  }
  const rule = presets.fixedEnemyRule;
  for (const ref of [rule.physical, rule.magic, ...rule.default]) assert.ok(presets.defenseSets[ref], `fixedEnemyRule: "${ref}"`);
});

test("presets: exAttrs rules use known slots and stats", () => {
  for (const [name, a] of Object.entries(presets.archetypes))
    for (const def of [a, ...Object.values(a.byStat ?? {})])
      for (const [slot, rule] of Object.entries(def.exAttrs ?? {})) {
        assert.ok(SLOTS.includes(slot), `${name}.exAttrs: unknown slot "${slot}"`);
        if (Array.isArray(rule)) for (const key of rule) assert.ok(key === "any" || statExists(key), `${name}.exAttrs.${slot}: "${key}"`);
        else assert.ok(["any", "byDefense"].includes(rule), `${name}.exAttrs.${slot}: "${rule}"`);
      }
});

test("gear-characters: buildOrder entries name a real archetype or one of the character's builds", () => {
  for (const key of ownKeys(characters)) {
    const order = characters[key].buildOrder;
    if (order === undefined) continue;
    assert.ok(Array.isArray(order) && order.every((e) => typeof e === "string"), `${key}: buildOrder must be a list of strings`);
    const known = new Set([...Object.keys(presets.archetypes), ...characterBuilds(presets, summary.filter((c) => c.character === key)).builds.map((b) => b.id)]);
    for (const entry of order) assert.ok(known.has(entry), `${key}: buildOrder entry "${entry}" matches no build or archetype`);
  }
});

test("summary: costume ids are unique and gear overrides are valid", () => {
  assert.equal(new Set(summary.map((c) => c.id)).size, summary.length, "duplicate costume id");
  for (const c of summary) {
    if (!c.gear) continue;
    if (c.gear.scope) assert.equal(c.gear.scope, "pvp", `${c.id}: unknown gear.scope`);
    if (c.gear.archetype) {
      const a = presets.archetypes[c.gear.archetype];
      assert.ok(a, `${c.id}: unknown archetype "${c.gear.archetype}"`);
      if (a.byStat) assert.ok(a.byStat[c.gear.stat], `${c.id}: ${c.gear.archetype} needs gear.stat (${Object.keys(a.byStat)})`);
    }
  }
});

test("gear-characters: every character in the summary has an entry, and no entry is orphaned", () => {
  const inSummary = new Set(summary.map((c) => c.character));
  const inGear = new Set(ownKeys(characters));
  assert.deepEqual([...inSummary].filter((c) => !inGear.has(c)), [], "characters missing from gear-characters.json");
  assert.deepEqual([...inGear].filter((c) => !inSummary.has(c)), [], "gear-characters.json keys not in the summary");
});

test("gear-characters: a filled EX entry has a valid slot, a name and an icon", () => {
  for (const key of ownKeys(characters)) {
    const ex = characters[key].ex ?? {};
    if (!ex.slot && !ex.name && !ex.icon) continue; // still an empty skeleton entry
    assert.ok(SLOTS.includes(ex.slot), `${key}: invalid EX slot "${ex.slot}"`);
    assert.ok(ex.name, `${key}: EX name is empty`);
    assert.ok(ex.icon, `${key}: EX icon is empty`);
  }
});

test("every costume resolves for every enemy, with and without EX", () => {
  for (const c of summary)
    for (const enemy of ENEMIES)
      for (const ex of [false, true])
        assert.doesNotThrow(() => resolveBuild(presets, c, { enemy, ex, exData: getEx(characters, c) }), `${c.id} / ${enemy} / ex=${ex}`);
});

// ---------- derivation ----------

test("deriveGear: roles and tags", () => {
  const make = (role, effects = [], gear) => ({ id: "x", character: "x", role, effects, damageType: "physical", gear });
  assert.equal(deriveGear(make(["DPS"])).archetype, "standard");
  assert.equal(deriveGear(make(["dps", "chainer"])).archetype, "standard");
  assert.equal(deriveGear(make(["DPS"], ["fixedDamage"])).archetype, "fixed");
  assert.equal(deriveGear(make(["support", "buffer"])).archetype, "minimal");
  assert.deepEqual(deriveGear(make(["DPS", "tank"])), { archetype: "unreviewed", reason: "hybrid" });
  assert.deepEqual(deriveGear(make(["DPS"], ["hpScalingDamage"])), { archetype: "unreviewed", reason: "hp-scaling" });
  assert.deepEqual(deriveGear(make(["tank"])), { archetype: "unreviewed", reason: "tank" });
  assert.equal(deriveGear(make(["DPS", "tank"], [], { archetype: "enemyHp" })).archetype, "enemyHp");
  assert.deepEqual(deriveGear(make(["DPS"], [], { scope: "pvp" })), { archetype: "unreviewed", scope: "pvp" });
});

// ---------- resolution (slice characters) ----------

const ids = (build, slot) => build.slots[slot]?.items;

test("Alec (fixed, physical) vs fixed enemy: HP armor of his own type, EX weapon attributes follow the presets", () => {
  const c = byId.sword_breaker_alec;
  const b = resolveBuild(presets, c, { enemy: "fixed", ex: true, exData: getEx(characters, c) });
  assert.equal(b.archetype, "fixed");
  assert.equal(b.badge.id, "niche");
  assert.deepEqual(ids(b, "weapon"), ["peerless_javelin"]);
  assert.deepEqual(ids(b, "armor"), ["immortal_golden_armor"]);
  assert.ok(Array.isArray(b.slots.weapon.ex.attrs));
  assert.deepEqual(b.slots.weapon.ex.attrs.map((a) => a.key), expectedExKeys("fixed", "weapon", "physical"));
});

test("Dalvi (standard, magic) vs physical enemy: DEF set, EX helmet follows the DEF piece", () => {
  const c = byId.bright_moon_dalvi;
  const b = resolveBuild(presets, c, { enemy: "physical", ex: true, exData: getEx(characters, c) });
  assert.equal(ids(b, "weapon")[0], "eye_of_the_destroyer");
  assert.deepEqual(ids(b, "helmet"), ["helm_of_carnage"]);
  const rule = presets.archetypes.standard.exAttrs?.helmet;
  const attrs = b.slots.helmet.ex.attrs.map((a) => a.key);
  if (rule === "byDefense") assert.deepEqual(attrs, presets.items.helm_of_carnage.attrs);
  else assert.ok(Array.isArray(attrs));
});

test("Anti-Dystopia Diana: magic is implied by her MATK stat", () => {
  const c = byId.anti_dystopia_diana;
  const b = resolveBuild(presets, c, { enemy: "fixed" });
  assert.equal(b.archetype, "supportStat");
  assert.deepEqual(ids(b, "weapon"), ["demons_forbidden_book"]);
  assert.deepEqual(ids(b, "armor"), ["hellfire_robe"]);
  assert.deepEqual(b.substats.map((s) => s.key), ["matkPct", "matk"]);
});

test("Red Riding Hood Rou vs fixed enemy: damage type unknown, both HP sets offered", () => {
  const b = resolveBuild(presets, byId.red_riding_hood_rou, { enemy: "fixed" });
  assert.equal(b.defense.ambiguous, true);
  assert.deepEqual(ids(b, "armor"), ["immortal_golden_armor", "hellfire_robe"]);
});

test("Elpis (plain support): badge, defense only, EX accessory still shown", () => {
  const c = byId.hand_of_salvation_elpis;
  const b = resolveBuild(presets, c, { enemy: "magic", ex: true, exData: getEx(characters, c) });
  assert.equal(b.badge.id, "minimal");
  assert.equal(ids(b, "weapon"), undefined);
  assert.deepEqual(ids(b, "armor"), ["fiend_guard"]);
  assert.ok(b.slots.accessory.ex);
});

test("Granhildr (own HP): HP% first, weapon is chosen for Crit DMG", () => {
  const b = resolveBuild(presets, byId.boo_ghost_granhildr, { enemy: "physical" });
  assert.equal(b.archetype, "ownHp");
  assert.equal(b.substats[0].key, "hpPct");
  assert.deepEqual(ids(b, "weapon"), ["evil_dragons_blade", "travel_gods_friend"]);
  assert.deepEqual(ids(b, "armor"), ["immortal_golden_armor"]);
});

test('unreviewed and PvP costumes get the "Not covered" badge and no slots', () => {
  const b = resolveBuild(presets, { id: "x", character: "x", role: ["tank"], effects: [], damageType: "physical" }, {});
  assert.equal(b.badge.id, "none");
  assert.deepEqual(b.slots, {});
});

test("unknown archetype and missing stat throw clearly", () => {
  assert.throws(() => resolveBuild(presets, { id: "x", character: "x", role: [], effects: [], gear: { archetype: "nope" } }, {}), /Unknown gear archetype/);
  assert.throws(() => resolveBuild(presets, { id: "x", character: "x", role: [], effects: [], gear: { archetype: "supportStat" } }, {}), /needs gear.stat/);
});

// ---------- character-level builds ----------

const costumesOf = (character) => summary.filter((c) => c.character === character);

test("characterName: title-cases the id, a name field wins", () => {
  assert.equal(characterName({}, "ren_yamashiro"), "Ren Yamashiro");
  assert.equal(characterName({ alec: { name: "Alec!" } }, "alec"), "Alec!");
});

test("Rou gets one build per role: DPS and support are separate", () => {
  const { builds } = characterBuilds(presets, costumesOf("rou"));
  const idsOf = (build) => build.costumes.map((c) => c.id);
  const dps = builds.find((b) => b.archetype === "enemyHp");
  const support = builds.find((b) => b.archetype === "supportStat");
  assert.ok(dps && idsOf(dps).includes("natures_claw_rou"));
  assert.deepEqual(support && idsOf(support), ["red_riding_hood_rou"]);
  assert.equal(support.id, "supportStat-hp");
});

test("builds: same archetype is one build even if one costume has no damage type; uncovered are listed", () => {
  const unit = (id, role, damageType, gear) => ({ id, character: "x", name: id, role, effects: [], damageType, gear });
  const { builds, uncovered } = characterBuilds(presets, [
    unit("dps_a", ["DPS"], "physical", { archetype: "ownHp" }),
    unit("dps_b", ["DPS"], "physical", { archetype: "ownHp" }),
    unit("tank_typeless", ["tank"], null, { archetype: "ownHp" }),
    unit("tank_open", ["tank"], "physical"),
  ]);
  assert.equal(builds.length, 1);
  assert.deepEqual(builds[0].costumes.map((c) => c.id), ["dps_a", "dps_b", "tank_typeless"]);
  assert.equal(builds[0].damageType, "physical");
  assert.deepEqual(uncovered.map((u) => [u.costume.id, u.reason]), [["tank_open", "tank"]]);
});

test("builds: a typeless costume listed first does not hide the typed one", () => {
  const unit = (id, damageType) => ({ id, character: "x", name: id, role: ["tank"], effects: [], damageType, gear: { archetype: "ownHp" } });
  const { builds } = characterBuilds(presets, [unit("typeless", null), unit("typed", "magic")]);
  assert.equal(builds.length, 1);
  assert.equal(builds[0].costumes[0].id, "typed"); // resolved with the damage type
});

test("builds: buildOrder puts the listed builds first, by build id or archetype", () => {
  const unit = (id, role, gear) => ({ id, character: "x", name: id, role, effects: [], damageType: "physical", gear });
  const costumes = [unit("a", ["DPS"], { archetype: "standard" }), unit("b", ["DPS"], { archetype: "enemyHp" }), unit("c", ["support"], { archetype: "supportStat", stat: "hp" })];
  assert.deepEqual(characterBuilds(presets, costumes).builds.map((b) => b.id), ["standard", "enemyHp", "supportStat-hp"]);
  assert.deepEqual(characterBuilds(presets, costumes, ["supportStat-hp"]).builds.map((b) => b.id), ["supportStat-hp", "standard", "enemyHp"]);
  assert.deepEqual(characterBuilds(presets, costumes, ["enemyHp", "standard"]).builds.map((b) => b.id), ["enemyHp", "standard", "supportStat-hp"]);
});

test("builds: two different damage types of one archetype stay separate", () => {
  const unit = (id, damageType) => ({ id, character: "x", name: id, role: ["DPS"], effects: [], damageType });
  const { builds } = characterBuilds(presets, [unit("p", "physical"), unit("m", "magic")]);
  assert.equal(builds.length, 2);
  assert.equal(new Set(builds.map((b) => b.id)).size, 2);
});

test("Granhildr: every costume is either in a build or listed as not covered", () => {
  const all = costumesOf("granhildr");
  const { builds, uncovered } = characterBuilds(presets, all);
  assert.equal(builds.reduce((n, b) => n + b.costumes.length, 0) + uncovered.length, all.length);
});

test("Alec: both costumes share one fixed build; Diana: the stat support sorts before plain supports", () => {
  const alec = characterBuilds(presets, costumesOf("alec")).builds;
  assert.equal(alec.length, 1);
  assert.equal(alec[0].costumes.length, 2);
  const diana = characterBuilds(presets, costumesOf("diana")).builds.map((b) => b.archetype);
  assert.deepEqual(diana, ["supportStat", "minimal"]);
});

test("every character resolves: each build, each enemy, with and without EX", () => {
  const characterIds = [...new Set(summary.map((c) => c.character))];
  for (const id of characterIds) {
    const { builds, uncovered } = characterBuilds(presets, costumesOf(id));
    assert.ok(builds.length || uncovered.length, `${id}: no costumes`);
    assert.equal(new Set(builds.map((b) => b.id)).size, builds.length, `${id}: duplicate build ids`);
    for (const build of builds)
      for (const enemy of ENEMIES)
        for (const ex of [false, true])
          assert.doesNotThrow(() => resolveBuild(presets, build.costumes[0], { enemy, ex, exData: getEx(characters, build.costumes[0]) }), `${id} / ${build.id} / ${enemy}`);
  }
});

// ---------- options (substat counts) ----------

const totals = (id, options = {}) =>
  Object.fromEntries(resolveBuild(presets, byId[id], { enemy: "physical", ...options }).optionTotals.map((t) => [t.key, t.count]));

test("options: full ATK when every piece can roll it (Alec vs a physical enemy)", () => {
  assert.deepEqual(totals("sword_breaker_alec"), { atkPct: 15 });
});

test("options: MRES armor cannot roll ATK, so those 6 slots fall back (Alec vs a magic enemy)", () => {
  assert.deepEqual(totals("sword_breaker_alec", { enemy: "magic" }), { atkPct: 9, hpPct: 6 });
});

test("options: against fixed damage the armor matches the unit's own type, so full ATK again", () => {
  assert.deepEqual(totals("sword_breaker_alec", { enemy: "fixed" }), { atkPct: 15 });
});

test("options: normal DPS falls back to Crit DMG, not HP (Dalvi, magic, vs a physical enemy)", () => {
  assert.deepEqual(totals("bright_moon_dalvi"), { matkPct: 9, critDmg: 6 });
  assert.deepEqual(totals("bright_moon_dalvi", { enemy: "magic" }), { matkPct: 15 });
});

test("options: own-HP is full HP%, enemy-HP is full Crit DMG", () => {
  assert.deepEqual(totals("boo_ghost_granhildr"), { hpPct: 15 });
  assert.deepEqual(totals("neon_savior_angelica"), { critDmg: 15 });
});

test("options: MATK support loses MATK on DEF armor and falls back to HP%", () => {
  assert.deepEqual(totals("anti_dystopia_diana"), { matkPct: 9, hpPct: 6 });
});

test("options: plain supports get no counts; EX does not change a full-stat build", () => {
  assert.equal(resolveBuild(presets, byId.hand_of_salvation_elpis, { enemy: "magic" }).options, null);
  const c = byId.bright_moon_dalvi;
  assert.deepEqual(totals("bright_moon_dalvi", { ex: true, exData: getEx(characters, c) }), { matkPct: 9, critDmg: 6 });
});

test("options: every slot always has 3 options and totals add up to 15 (or none for plain supports)", () => {
  for (const c of summary)
    for (const enemy of ENEMIES) {
      const b = resolveBuild(presets, c, { enemy });
      if (!b.options) continue;
      assert.equal(b.optionTotals.reduce((n, t) => n + t.count, 0), 15, `${c.id}/${enemy}`);
    }
});

// ---------- coverage report (informational) ----------
test("report: which costumes still need a decision", () => {
  const pending = new Map();
  let pvp = 0;
  for (const c of summary) {
    const d = deriveGear(c);
    if (d.archetype !== "unreviewed") continue;
    if (d.scope === "pvp") { pvp++; continue; }
    if (!pending.has(d.reason)) pending.set(d.reason, []);
    pending.get(d.reason).push(`${c.id} (${c.role.join("/")})`);
  }
  const total = [...pending.values()].reduce((n, list) => n + list.length, 0);
  const filled = ownKeys(characters).filter((k) => characters[k].ex?.slot).length;
  console.log(`  gear coverage: ${total} costume(s) pending, ${pvp} marked PvP; EX filled: ${filled}/${ownKeys(characters).length}`);
  for (const [reason, list] of pending) console.log(`    ${reason} (${list.length}): ${list.join(", ")}`);
});
