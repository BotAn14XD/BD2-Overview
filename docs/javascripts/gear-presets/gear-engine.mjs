// gear-engine.mjs
// Pure logic for the gear finder: no DOM, no fetch, no fs. Works in the browser and in Node.
//
//   deriveGear(costume)                       -> { archetype, stat?, reason?, scope? }
//   getEx(characters, costume)                -> the character's EX entry, or null if not filled in
//   resolveBuild(presets, costume, options)   -> everything the page needs to render one build
//
// options: { enemy: "physical" | "magic" | "fixed", ex?: boolean, exData?: { slot, name, icon } }

export const SLOTS = ["weapon", "armor", "helmet", "accessory", "gloves"];
export const ENEMIES = ["physical", "magic", "fixed"];

const lower = (list = []) => list.map((r) => String(r).toLowerCase());

/** Returns all gear build descriptors for a costume (supports string or array `gear.archetype`). */
export function deriveGears(costume) {
  const gear = costume.gear ?? {};
  if (gear.scope === "pvp") return [{ archetype: "unreviewed", scope: "pvp" }];
  if (gear.archetype) {
    const archetypes = Array.isArray(gear.archetype) ? gear.archetype : [gear.archetype];
    const stats = Array.isArray(gear.stat) ? gear.stat : archetypes.map(() => gear.stat);
    return archetypes.map((archetype, i) => ({ archetype, stat: stats[i] }));
  }

  const roles = lower(costume.role);
  const effects = costume.effects ?? [];
  const dps = roles.includes("dps");
  const support = roles.includes("support");
  const tank = roles.includes("tank");

  if (dps && (support || tank)) return [{ archetype: "unreviewed", reason: "hybrid" }];
  if (dps) {
    if (effects.includes("fixedDamage")) return [{ archetype: "fixed" }];
    if (effects.includes("hpScalingDamage")) return [{ archetype: "unreviewed", reason: "hp-scaling" }];
    return [{ archetype: "standard" }];
  }
  if (tank) return [{ archetype: "unreviewed", reason: "tank" }];
  return [{ archetype: "minimal" }];
}

/** Explicit `gear` wins; otherwise derive from roles and effect tags. */
export function deriveGear(costume) {
  return deriveGears(costume)[0];
}

/** The character's EX entry, or null while it is still an empty skeleton entry. */
export function getEx(characters, costume) {
  const ex = characters?.[costume.character]?.ex;
  return ex && ex.slot ? ex : null;
}

// Damage type used for tokens and the fixed-enemy rule. Supports have none, so a stat implies it.
function effectiveType(costume, stat) {
  return costume.damageType ?? ({ matk: "magic", atk: "physical" }[stat] ?? null);
}

function archetypeDef(presets, name, stat) {
  const raw = presets.archetypes[name];
  if (!raw) throw new Error(`Unknown gear archetype "${name}"`);
  let def = raw.inherits ? { ...presets.archetypes[raw.inherits], ...raw } : { ...raw };
  if (def.byStat) {
    const byStat = def.byStat[stat];
    if (!byStat) throw new Error(`Archetype "${name}" needs gear.stat (one of ${Object.keys(def.byStat).join(", ")})`);
    def = { ...def, ...byStat };
  }
  return def;
}

function resolveStat(presets, key, type) {
  const token = presets.tokens?.[key];
  if (!token) return key;
  return type ? token[type] : null;
}

function resolveDefense(presets, def, enemy, type) {
  let ref = def.defense?.[enemy];
  if (!ref) return null;
  if (ref === "$fixedEnemyRule") {
    const rule = presets.fixedEnemyRule;
    ref = type && rule[type] ? rule[type] : rule.default;
  }
  const sets = Array.isArray(ref) ? ref : [ref];
  return { sets, ambiguous: sets.length > 1 };
}

// ---------- Options (substats) ----------
// Every piece has 3 option slots, so a full set has 15. Each slot takes the highest-priority stat that the
// piece can roll; if it cannot roll any stat on the archetype's list, the fallback list is used.
// Rules of thumb used here (verify against the in-game "?" screens): armor and helmets roll the ATK of
// their own type (DEF armor -> ATK, MRES armor -> MATK); weapons and gloves roll their own type;
// accessories can roll either; HP and crit stats can be rolled by every piece.
// Override with a top-level "optionRules" object in gear-presets.json: { "slotsPerPiece": 3, "fallback": ["hpPct", "hp"] }.

const DEFAULT_OPTION_RULES = { slotsPerPiece: 3, fallback: ["hpPct", "hp"] };
const ATK_FAMILY = { physical: ["atk", "atkPct"], magic: ["matk", "matkPct"] };

function pieceDamageType(item) {
  if (item.attrs?.[0] === "def") return "physical";
  if (item.attrs?.[0] === "mres") return "magic";
  return item.type ?? "any";
}

function canRoll(stat, pieceType) {
  if (ATK_FAMILY.physical.includes(stat)) return pieceType === "physical" || pieceType === "any";
  if (ATK_FAMILY.magic.includes(stat)) return pieceType === "magic" || pieceType === "any";
  return true;
}

function allocateOptions(presets, priority, slotPieces) {
  const rules = presets.optionRules ?? DEFAULT_OPTION_RULES;
  const list = [...priority, ...rules.fallback];
  const options = {};
  const totals = new Map();
  for (const slot of SLOTS) {
    const key = list.find((stat) => canRoll(stat, slotPieces[slot]));
    options[slot] = { key, ...presets.stats[key], count: rules.slotsPerPiece };
    totals.set(key, (totals.get(key) ?? 0) + rules.slotsPerPiece);
  }
  return {
    options,
    totals: [...totals].map(([key, count]) => ({ key, ...presets.stats[key], count })).sort((a, b) => b.count - a.count),
  };
}

function resolveExAttrs(presets, def, slot, type, defense) {
  const rule = def.exAttrs?.[slot];
  if (rule === "byDefense") {
    if (!defense || defense.ambiguous) return [];
    const itemId = presets.defenseSets[defense.sets[0]][slot]?.[0];
    return itemId ? presets.items[itemId].attrs : [];
  }
  if (Array.isArray(rule)) {
    return rule.map((k) => (k === "any" ? null : resolveStat(presets, k, type)));
  }
  return [];
}

export function resolveBuild(presets, costume, { enemy = "physical", ex = false, exData = null, archetype = null, stat = undefined } = {}) {
  const derived = archetype ? { archetype, stat } : deriveGear(costume);
  const def = archetypeDef(presets, derived.archetype, derived.stat);
  const badgeId = def.badge ?? "none";
  const result = {
    archetype: derived.archetype,
    label: def.label,
    badge: { id: badgeId, ...presets.badges[badgeId] },
    reason: derived.reason ?? derived.scope ?? null,
    notes: def.notes ?? [],
    enemy,
    damageType: costume.damageType ?? null,
    substats: [],
    options: null,
    optionTotals: [],
    slots: {},
    defense: null,
    ex: null,
  };
  if (derived.archetype === "unreviewed") return result;

  const type = effectiveType(costume, derived.stat);
  const offense = def.offense?.[type] ?? def.offense?.any ?? {};
  const defense = resolveDefense(presets, def, enemy, type);
  result.defense = defense;

  for (const [slot, ids] of Object.entries(offense)) result.slots[slot] = { items: [...ids], ex: null };
  if (defense) {
    for (const slot of ["armor", "helmet"]) {
      result.slots[slot] = { items: defense.sets.flatMap((set) => presets.defenseSets[set][slot]), ex: null };
    }
  }

  result.substats = (def.substats ?? [])
    .map((key) => resolveStat(presets, key, type))
    .filter(Boolean)
    .map((key) => ({ key, ...presets.stats[key] }));

  // The piece each slot's options are rolled on (EX replaces the standard piece in its slot).
  const slotPieces = Object.fromEntries(SLOTS.map((slot) => {
    const first = result.slots[slot]?.items[0];
    return [slot, first ? pieceDamageType(presets.items[first]) : type ?? "any"];
  }));

  if (ex && exData?.slot) {
    const entry = result.slots[exData.slot] ?? (result.slots[exData.slot] = { items: [], ex: null });
    const rawAttrs = resolveExAttrs(presets, def, exData.slot, type, defense);
    const attrs = rawAttrs.map((k) => (k ? { key: k, ...presets.stats[k] } : null));
    entry.ex = {
      name: exData.name,
      icon: exData.icon,
      attrs, // e.g. [ { key: "atkPct", label: "ATK%", ... }, { key: "atk", label: "ATK", ... } ]
    };
    result.ex = { slot: exData.slot, ...entry.ex };
    const firstAttr = rawAttrs[0];
    slotPieces[exData.slot] =
      firstAttr === "def" ? "physical"
      : firstAttr === "mres" ? "magic"
      : ["armor", "helmet"].includes(exData.slot) ? type ?? "physical"
      : exData.slot === "accessory" ? "any"
      : type ?? "any";
  }

  // Plain supports are fine with whatever options, so no counts for them.
  if (result.substats.length && badgeId !== "minimal") {
    const { options, totals } = allocateOptions(presets, result.substats.map((s) => s.key), slotPieces);
    result.options = options;
    result.optionTotals = totals;
  }
  return result;
}

/** "ren_yamashiro" -> "Ren Yamashiro". gear-characters.json may override it with a `name` field. */
export function characterName(characters, id) {
  return characters?.[id]?.name || id.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/**
 * Gear belongs to the character, but the archetype is decided per costume. This groups one character's
 * costumes by build, so a character like Rou gets one entry per distinct build (DPS, support...).
 * Costumes that are not covered yet (tanks, unreviewed hybrids, PvP) are returned separately.
 * preferredOrder (optional, from gear-characters.json `buildOrder`) lists build ids or archetype names to show first.
 *   -> { builds: [{ id, label, archetype, stat, damageType, costumes: [...] }], uncovered: [{ costume, reason }] }
 */
export function characterBuilds(presets, costumes, preferredOrder = null) {
  const groups = [];
  const uncovered = [];
  const ids = new Set();

  for (const costume of costumes) {
    for (const derived of deriveGears(costume)) {
      if (derived.archetype === "unreviewed") {
        uncovered.push({ costume, reason: derived.reason ?? derived.scope ?? null });
        continue;
      }
      // Same archetype (and stat) is one build. A costume without a damage type (a tank, a support) joins the
      // typed group instead of forming a duplicate; two different damage types stay separate.
      const type = costume.damageType ?? null;
      let group = groups.find((g) =>
        g.archetype === derived.archetype && g.stat === (derived.stat ?? null) && (g.damageType === null || type === null || g.damageType === type));
      if (group) {
        if (group.damageType === null && type !== null) {
          group.damageType = type;
          group.costumes.unshift(costume); // the first costume is the one the build is resolved with, so it carries the type
        } else {
          group.costumes.push(costume);
        }
        continue;
      }
      let id = derived.stat ? `${derived.archetype}-${derived.stat}` : derived.archetype;
      if (ids.has(id)) id = `${id}-${type ?? "none"}`;
      while (ids.has(id)) id += "x";
      ids.add(id);
      groups.push({
        id,
        label: presets.archetypes[derived.archetype]?.label ?? derived.archetype,
        archetype: derived.archetype,
        stat: derived.stat ?? null,
        damageType: type,
        costumes: [costume],
      });
    }
  }

  const defaultOrder = ["approx", "niche", "minimal", "none"];
  const rank = (g) => {
    if (Array.isArray(preferredOrder)) {
      const idx = preferredOrder.findIndex((key) => key === g.id || key === g.archetype);
      if (idx !== -1) return idx - 100; // explicitly listed builds always come first in exact order
    }
    return defaultOrder.indexOf(presets.archetypes[g.archetype]?.badge);
  };
  return { builds: groups.sort((a, b) => rank(a) - rank(b)), uncovered };
}
