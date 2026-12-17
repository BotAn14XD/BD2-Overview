// =====================================================================
//  Team evaluator rules
//
//  A rule is an object:
//    id          unique slug
//    severity    "error" | "warning" | "advice"
//    check       (team, ctx) => value    inspect the team (array in acting order)
//    fire        (value, ctx) => bool    should the rule trigger?
//    message     (value, ctx) => string | string[]   (HTML)
//
//  A rule runs in every mode unless the mode lists its id in
//  `mode.disable` (see modes.mjs / engine.mjs). Rules have no mode gates
//  of their own: they read mode facts and numbers (ctx.mode) only.
//
//  Rules are grouped by theme below. The final `rules` array lists the
//  groups in display order; inside one severity, messages appear in
//  that order.
// =====================================================================


// ---------------------------------------------------------------------
//  Constants
// ---------------------------------------------------------------------

// Element -> the element it is strong against.
const PROPERTY_ADVANTAGE = {
  fire: "Wind",
  wind: "Water",
  water: "Fire",
  light: "Dark",
  dark: "Light"
};

// Effect tags that buff any damage type (HP-scaling DPS ignore ATK / MATK buffs).
const UNIVERSAL_AMP_TAGS = ["critDmgAmp", "critRateAmp", "propertyDmgAmp", "dmgAmp", "conditionalDmgAmp"];

// Unit ids used by character-specific rules (Group 8) ------------------

const SUNNY_INN_HELENA_ID = "sunny_inn_hand_helena";

// Units whose buff depends on how many chains the units acting AFTER them generate.
//   mode "max": the buff is lost when subsequent chains exceed `limit`
//   mode "min": the buff needs at least `limit` subsequent chains
const CHAIN_THRESHOLD_UNITS = {
  beachside_angel_teresse: {
    mode: "max",
    limit: 6, // buff works at 5 or fewer chains: the 6th subsequent hit lands on 5, the 7th on 6
    message: (unit, chains) =>
      `<strong>${unit.name}</strong> only buffs attacks landed at 5 or fewer chains. Subsequent allies generate ${chains} chains total — attacks exceeding the 5-chain limit on a single target will lose the damage buff.`
  },
  onsen_manager_liberta: {
    mode: "min",
    limit: 10, // needs a target with at least 10 chains
    message: (unit, chains) =>
      `<strong>${unit.name}</strong> requires a target to have at least 10 chains to trigger her buff. Subsequent allies only generate ${chains} chain(s) total, failing to reach the threshold.`
  }
};

// Low-investment 5* buffers that a maxed alternative outclasses.
// A swap is suggested when the unit's upgrade level is <= maxDupe and no team unit's id
// contains `excludeIfIncludes` (the replacement is already on the team).
const BUDGET_BUFFER_SWAPS = [
  { id: "b_rank_idol_helena", maxDupe: 1, replacement: "Hand of Salvation Elpis", excludeIfIncludes: "elpis" },
  { id: "dark_saintess_liberta", maxDupe: 1, replacement: "Arines", excludeIfIncludes: "arines" },
  { id: "medical_club_teresse", maxDupe: 1, replacement: "Kind Student Samay", excludeIfIncludes: "kind_student_samay" }
];

const ELEMENT_ICON_MAP = {
  water: "elementicon1_1",
  fire: "elementicon2_2",
  wind: "elementicon3_3",
  light: "elementicon4_4",
  dark: "elementicon5_5",
  neutral: "elementicon6_6"
};


import { formatName } from "../costume-picker.mjs";



// ---------------------------------------------------------------------
//  Helpers
// ---------------------------------------------------------------------

// --- Roles -------------------------------------------------------------
const isDps = (u) => (u.role || []).includes("DPS");
const isBuffer = (u) => (u.role || []).includes("buffer");

// --- Effect predicates: ALL effect-tag matching goes through these -----
// hasEffect(unit, "tag")  -> exact, case-sensitive match
// hasEffect(unit, /re/)   -> regex match (patterns here are case-insensitive)
const effectsOf = (u) => u.effects || [];
const hasEffect = (u, pattern) =>
  effectsOf(u).some((e) => (typeof pattern === "string" ? e === pattern : pattern.test(e)));

// Team-wide effects only: tags containing "self" never reach the team
const isTeamEffect = (e) => !/self/i.test(e);
const teamEffects = (u) => effectsOf(u).filter(isTeamEffect);

const hasPhysAmp = (u) => teamEffects(u).some((e) => /phys.*amp/i.test(e));
const hasMagicAmp = (u) => teamEffects(u).some((e) => /magic.*amp/i.test(e));
const hasCritRateBuff = (u) => teamEffects(u).some((e) => /critrate/i.test(e));

const scalesWithHp = (u) => hasEffect(u, "hpScalingDamage");
const hasPropertyAmp = (u) => hasEffect(u, "propertyDmgAmp");
const hasFixedDamage = (u) => hasEffect(u, "fixedDamage");
const hasFocusFire = (u) => hasEffect(u, "focusFire");
const isDomain = (u) => hasEffect(u, /^domain$/i);
const isSummon = (u) => hasEffect(u, /^summon$/i);
const isPreemptive = (u) => hasEffect(u, /^preemptive$/i);
const hasTeamChainReinforcement = (u) => hasEffect(u, /^chainreinforcement$/i);
const hasSelfChainReinforcement = (u) => hasEffect(u, /^chainreinforcementself/i);

// Tag-level predicates used for the "does this unit contribute offensively?" check
const isActiveTeamAmpTag = (e, neutralEnemy) =>
  e.endsWith("Amp") &&
  !/(self|barrier|energyguard|evasion|reactive|onhit)/i.test(e) &&
  !(neutralEnemy && e === "propertyDmgAmp");
const isDebuffTag = (e) =>
  /(vulnerability|defdebuff|mresdebuff)/i.test(e) && !/(reactive|onhit)/i.test(e);
// Crit rate here is matched exactly (opening impact), unlike hasCritRateBuff (support counting)
const isOpeningSupportTag = (e) => /^(critrate(amp)?|chainreinforcement)$/i.test(e);

// AoE profile tags (the data uses smallAOE / mediumAOE / bigAOE)
const isBigAoeTag = (e) => /^(big|large)aoe$/i.test(e);
const isMediumAoeTag = (e) => /^mediumaoe$/i.test(e);
const isSmallAoeTag = (e) => /^(small|low)aoe$|^singletarget$/i.test(e);

// DPS that can actually damage the enemy in this mode
// (units of mode.immuneDamageType deal nothing).
const damagingDps = (team, mode) =>
  team.filter((u) => isDps(u) && (!mode.immuneDamageType || u.damageType !== mode.immuneDamageType));

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);


// "<strong>A</strong>, <strong>B</strong>"
const names = (list) => list.map((u) => `<strong>${u.name}</strong>`).join(", ");

function renderElementIcon(element) {
  if (!element) return "";
  const key = element.toLowerCase();
  const filename = ELEMENT_ICON_MAP[key];

  if (!filename) return "";
  const iconUrl = new URL(`../../assets/images/battle-system/icons/${filename}.avif`, import.meta.url).href;

  return `<img src="${iconUrl}" alt="${element}" class="icon" loading="lazy" />`;
}

// What makes two units "the same" in a mode (mode.uniqueBy).
// Shared with teambuild.mjs so the picker and the rule can never disagree.
function getUniqueKey(unit, mode) {
  if (!unit || !mode?.uniqueBy) return null;
  return mode.uniqueBy === "id" ? unit.id : (unit.character || unit.id);
}

// Effective chain output per unit, in acting order.
// Team chain reinforcements accumulate (including the unit's own);
// self reinforcement only boosts that unit.
function calculateUnitChains(team) {
  let activeTeamReinforcements = 0;

  return team.map((unit) => {
    const hasTeamReinforce = hasTeamChainReinforcement(unit);
    const hasSelfReinforce = hasSelfChainReinforcement(unit);

    if (hasTeamReinforce) {
      activeTeamReinforcements += 1;
    }

    const totalReinforcements =
      activeTeamReinforcements + (hasSelfReinforce ? 1 : 0);
    const chainsPerHit = 1 + totalReinforcements;
    const baseChains = unit.chains || 0;

    return baseChains * chainsPerHit;
  });
}

// Does the team contain wide-coverage and/or concentrated (small / single-target) damage?
function getAoeProfile(team) {
  const allEffects = team.flatMap(effectsOf);
  return {
    hasBigAOE: allEffects.some(isBigAoeTag),
    hasMediumAOE: allEffects.some(isMediumAoeTag),
    hasSmallAOE: allEffects.some(isSmallAoeTag)
  };
}


// =====================================================================
//  Group 1 — Team validity (the team is impossible / illegal)
// =====================================================================

const validityRules = [
  // Total SP of all skills exceeds the starting SP.
  {
    id: "sp-economy-exact",
    severity: "error",
    check: (team) => team.reduce((sum, u) => sum + (u.currentSP ?? u.spCost ?? 0), 0),
    fire: (total, ctx) => Number.isFinite(ctx.mode.startingSP) && total > ctx.mode.startingSP,   // no limit configured = nothing to check
    message: (total, ctx) => {
      const { startingSP, usesPotentials, terms } = ctx.mode;
      const levers = usesPotentials ? "Costumes upgrades & SP potentials" : "Costumes upgrades";
      return `This team consumes <strong>${total} SP</strong>, exceeding starting limit of <strong>${startingSP} SP</strong>. Either adjust ${levers} or switch Costumes to afford full skillset ${terms.turn1On}.`;
    }
  },

  // Same character (uniqueBy: "character") or same costume (uniqueBy: "id") used twice.
  {
    id: "duplicate-unit",
    severity: "error",
    check: (team, ctx) => {
      const groups = new Map();
      for (const unit of team) {
        const key = getUniqueKey(unit, ctx.mode);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(unit);
      }
      return [...groups.values()].filter((units) => units.length > 1);
    },
    fire: (duplicates) => duplicates.length > 0,
    message: (duplicates, ctx) =>
      duplicates.map((units) => {
        const charLabel = units[0].characterName || formatName(units[0].character) || units[0].name;
        return ctx.mode.uniqueBy === "id"
          ? `<strong>${units[0].name}</strong> is on your team ${units.length} times. Each costume can only be used once.`
          : `Your team has multiple costumes of <strong>${charLabel}</strong> (${names(units)}). You cannot use different costumes of the same character in the same team.`;
      })
  }
];


// =====================================================================
//  Group 2 — Mode requirements
//  Driven by data in modes.mjs. A mode without that data (empty list /
//  null) is simply not affected, so these rules never need disabling
//  in modes that don't use them.
// =====================================================================

const modeRequirementRules = [
  // DPS whose damage type the enemies are immune to (mode.immuneDamageType).
  {
    id: "immune-damage-dps",
    severity: "warning",
    check: (team, ctx) => {
      const type = ctx.mode.immuneDamageType;
      return type ? team.filter((u) => isDps(u) && u.damageType === type) : [];
    },
    fire: (units) => units.length > 0,
    message: (units, ctx) => {
      const many = units.length > 1;
      return `${names(units)} ${many ? "deal" : "deals"} ${capitalize(ctx.mode.immuneDamageType)} damage, but enemies in ${ctx.mode.label} are immune to it — ${many ? "they" : "it"} will deal no damage.`;
    }
  },

  // The team should fit one floor's property set (mode.floors); the other slots are wildcards.
  // Silent when at least one floor fits; otherwise reports the closest floor.
  {
    id: "floor-property-fit",
    severity: "warning",
    check: (team, ctx) => {
      const floors = ctx.mode.floors || [];
      if (floors.length === 0) return null;

      const have = {};
      for (const u of team) {
        const el = (u.element || "").toLowerCase();
        if (el) have[el] = (have[el] || 0) + 1;
      }

      const results = floors.map((floor) => {
        const required = Object.values(floor.needs).reduce((a, b) => a + b, 0);
        const shortBy = Object.entries(floor.needs)
          .map(([el, n]) => [el, n - Math.min(have[el] || 0, n)])
          .filter(([, short]) => short > 0);
        return { floor, required, shortBy, missing: shortBy.reduce((sum, [, n]) => sum + n, 0) };
      });

      if (results.some((r) => r.missing === 0)) return null;
      return results.reduce((best, r) => (r.missing < best.missing ? r : best));
    },
    fire: (closest) => closest !== null,
    message: (closest, ctx) => {
      const el = (name) => `${renderElementIcon(capitalize(name))} <strong>${capitalize(name)}</strong>`;
      const { floor, required, shortBy } = closest;

      const wildcards = ctx.mode.teamSize - required;
      const needs = Object.entries(floor.needs).map(([name, n]) => `${n} ${el(name)}`);
      if (wildcards > 0) needs.push(`${wildcards} wildcard${wildcards > 1 ? "s" : ""}`);

      const gap = shortBy.map(([name, n]) => `${n} more ${el(name)}`).join(" and ");
      return `Your team doesn't match any ${ctx.mode.label} floor. Closest is <strong>${floor.name}</strong> (${needs.join(" + ")}) — it needs ${gap}.`;
    }
  },

  // Total chains the team generates (mode.minTotalChains; null = no limit).
  {
    id: "low-chain-team",
    severity: "warning",
    check: (team) => calculateUnitChains(team).reduce((sum, c) => sum + c, 0),
    fire: (total, ctx) => Number.isFinite(ctx.mode.minTotalChains) && total < ctx.mode.minTotalChains,
    message: (total, ctx) =>
      `Your team generates only <strong>${total} chains</strong> in total. Low-chain teams usually perform badly in ${ctx.mode.label} — aim for ${ctx.mode.minTotalChains}+.`
  },

  // Costumes a mode marks as weak (mode.discouragedUnits: { unitId: reason }).
  {
    id: "discouraged-unit",
    severity: "warning",
    check: (team, ctx) =>
      team
        .filter((u) => u.id in ctx.mode.discouragedUnits)
        .map((u) => ({ unit: u, reason: ctx.mode.discouragedUnits[u.id] })),
    fire: (flagged) => flagged.length > 0,
    message: (flagged, ctx) =>
      flagged.map(
        ({ unit, reason }) =>
          `<strong>${unit.name}</strong> is a poor pick for ${ctx.mode.label}: ${reason}.`
      )
  },

  // Costumes a mode recommends but the team lacks (mode.preferredUnits: [{ id, name }]).
  {
    id: "preferred-units",
    severity: "advice",
    check: (team, ctx) =>
      (ctx.mode.preferredUnits || []).filter(({ id }) => !team.some((u) => u.id === id)),
    fire: (missing) => missing.length > 0,
    message: (missing, ctx) =>
      `Recommended for ${ctx.mode.label} but not on your team: ${missing.map((m) => `<strong>${m.name}</strong>`).join(", ")}.`
  },

  // Skills a mode says lower results (mode.discouragedEffects: [{ pattern, reason }]).
  {
    id: "discouraged-skills",
    severity: "advice",
    check: (team, ctx) =>
      (ctx.mode.discouragedEffects || []).flatMap(({ pattern, reason }) => {
        const units = team.filter((u) => hasEffect(u, pattern));
        return units.length > 0 ? [{ units, reason }] : [];
      }),
    fire: (groups) => groups.length > 0,
    message: (groups, ctx) =>
      groups.map(
        ({ units, reason }) =>
          `${names(units)} ${units.length > 1 ? "are poor picks" : "is a poor pick"} for ${ctx.mode.label}: ${reason}.`
      )
  },

  // Units with many hits (mode.highHitCount; null = no limit). Uses the unit's own base
  // `chains` as the hit count, deliberately WITHOUT chain reinforcement.
  {
    id: "high-hit-units",
    severity: "advice",
    check: (team, ctx) =>
      Number.isFinite(ctx.mode.highHitCount)
        ? team.filter((u) => (u.chains ?? 0) >= ctx.mode.highHitCount)
        : [],
    fire: (units) => units.length > 0,
    message: (units, ctx) =>
      `${units.map((u) => `<strong>${u.name}</strong> (${u.chains} hits)`).join(", ")} ${units.length > 1 ? "have" : "has"} a high hit count. High-hit units tend to perform worse in ${ctx.mode.label} because overkill damage doesn't count, so hits landing after the enemy is already dead are wasted.`
  }
];


// =====================================================================
//  Group 3 — Team composition (roles and supports)
// =====================================================================

const compositionRules = [
  // No DPS, or too many DPS (threshold: mode.maxDps). Only DPS that can damage the enemy count.
  {
    id: "dps-count",
    severity: "warning",
    check: (team, ctx) => damagingDps(team, ctx.mode).length,
    fire: (count, ctx) => count === 0 || count >= ctx.mode.maxDps,
    message: (count, ctx) =>
      count === 0
        ? `Your team <strong>does not have DPS</strong> — you will struggle with clearing ${ctx.mode.terms.fights}.`
        : `Your team consists of <strong>${count} DPS</strong> — ${ctx.mode.terms.dpsHeavyNote}.`
  },

  // Fewer supports than advised (mode.minSupports). A support = role "buffer".
  {
    id: "support-count",
    severity: "advice",
    check: (team) => team.filter(isBuffer).length,
    fire: (count, ctx) => count < ctx.mode.minSupports,
    message: (count, ctx) => {
      const min = ctx.mode.minSupports;
      const have = count === 0 ? "no supports" : `only ${count} support${count === 1 ? "" : "s"}`;
      return `Your team has ${have}. At least ${min} ${min === 1 ? "is" : "are"} recommended — a team that is mostly DPS lacks the buffs to make them effective.`;
    }
  },

  // Fewer Crit Rate supports than advised (mode.minCritSupports).
  {
    id: "crit-rate-support",
    severity: "advice",
    check: (team) =>
      team.filter((u) => isBuffer(u) && hasCritRateBuff(u)),
    fire: (supports, ctx) => supports.length < ctx.mode.minCritSupports,
    message: (supports, ctx) => {
      const { minCritSupports: min, terms } = ctx.mode;
      const n = supports.length;
      const have = n === 0
        ? "no Crit Rate supports"
        : `only ${n} Crit Rate support${n > 1 ? "s" : ""} <strong>(${supports.map((u) => u.name).join(", ")})</strong>`;
      return `Your team has ${have}. ${terms.critAdvice({ n, min, fights: terms.fights })}`;
    }
  }
];


// =====================================================================
//  Group 4 — Damage buffs vs. the team's damage dealers
// =====================================================================

const damageBuffRules = [
  // DPS present, but nobody provides the matching team-wide ATK / MATK buff.
  {
    id: "missing-atk-amp",
    severity: "warning",
    check: (team, ctx) => {
      // Team-wide buffs only (self-buffs excluded). Property DMG is ignored vs neutral enemies.
      const pooledEffects = team
        .flatMap(teamEffects)
        .filter((e) => !(ctx.mode.enemyProperty === "neutral" && e === "propertyDmgAmp"));

      const dpsUnits = damagingDps(team, ctx.mode);
      const warnings = [];

      // 1. Standard DPS (scale with Phys / Magic ATK)
      const standardDPS = dpsUnits.filter((u) => !scalesWithHp(u));
      const hasPhysDPS = standardDPS.some((u) => u.damageType === "physical");
      const hasMagicDPS = standardDPS.some((u) => u.damageType === "magic");

      const teamHasPhysAmp = team.some(hasPhysAmp);
      const teamHasMagicAmp = team.some(hasMagicAmp);

      if (hasPhysDPS && !teamHasPhysAmp) {
        warnings.push({
          type: "Physical",
          msg: "Your team has Physical DPS but no team-wide Physical ATK buffer. Without this buff, you will miss a significant amount of damage."
        });
      }
      if (hasMagicDPS && !teamHasMagicAmp) {
        warnings.push({
          type: "Magic",
          msg: "Your team has Magic DPS but no team-wide Magic ATK buffer. Without this buff, you will miss a significant amount of damage."
        });
      }

      // 2. HP-scaling DPS (e.g. Granhildr, Night of Death Mamonir) ignore ATK/MATK buffs
      const hpScalingDPS = dpsUnits.filter(scalesWithHp);

      if (hpScalingDPS.length > 0) {
        const hasUniversalAmp = pooledEffects.some((e) => UNIVERSAL_AMP_TAGS.includes(e));

        if (!hasUniversalAmp) {
          const dpsNames = hpScalingDPS.map((u) => u.name).join(", ");
          warnings.push({
            type: "HPScaling",
            msg: `Your team relies on HP-scaling DPS (${dpsNames}). Standard ATK/MATK buffs do not boost HP-scaling damage; consider adding Crit DMG, Property DMG, or Augmentation buffers.`
          });
        }
      }

      return warnings;
    },
    fire: (warnings) => warnings.length > 0,
    message: (warnings) => warnings.map((w) => w.msg)
  },

  // A unit gives Phys / Magic ATK buff, but no standard DPS of that type benefits.
  {
    id: "mismatched-support-amp",
    severity: "warning",
    check: (team, ctx) => {
      // Only DPS that actually scale off ATK / MATK (and can damage the enemy)
      const ampEligibleDPS = damagingDps(team, ctx.mode).filter((u) => !scalesWithHp(u));

      const hasPhysDPS = ampEligibleDPS.some((u) => u.damageType === "physical");
      const hasMagicDPS = ampEligibleDPS.some((u) => u.damageType === "magic");

      return team
        .map((u) => {
          // Self-only buffs are excluded by the helpers
          const givesPhys = hasPhysAmp(u);
          const givesMagic = hasMagicAmp(u);

          // Dual-type buffers (e.g. Kind Student Samay)
          if (givesPhys && givesMagic) {
            if (!hasPhysDPS && !hasMagicDPS) {
              return { unit: u, wastedType: "Physical & Magic" };
            }
            return null; // at least one type benefits, so the buff is not entirely wasted
          }

          // Pure Physical buffers (e.g. Homunculus Lathel)
          if (givesPhys && !hasPhysDPS) {
            return { unit: u, wastedType: "Physical" };
          }

          // Pure Magic buffers (e.g. Queen of Gluttis Granadair)
          if (givesMagic && !hasMagicDPS) {
            return { unit: u, wastedType: "Magic" };
          }

          return null;
        })
        .filter(Boolean);
    },
    fire: (mismatches) => mismatches.length > 0,
    message: (mismatches) =>
      mismatches.map(
        ({ unit, wastedType }) =>
          `<strong>${unit.name}</strong> provides ${wastedType} ATK Buff, but the team has no standard ${wastedType} DPS that benefits from it. Their buff does not impact the damage.`
      )
  },

  // Physical and Magic DPS on the same team (disabled per mode where mixing is fine).
  {
    id: "mixed-damage-type",
    severity: "warning",
    check: (team) => {
      const dps = team.filter(isDps);
      return {
        hasPhys: dps.some((u) => u.damageType === "physical"),
        hasMagic: dps.some((u) => u.damageType === "magic")
      };
    },
    fire: ({ hasPhys, hasMagic }) => hasPhys && hasMagic,
    message: () =>
      `Team mixes <strong class="yellow">Physical</strong> and <strong class="magenta">Magical</strong> DPS. It is possible if you run universal buffers, but each <strong class="yellow">ATK</strong> / <strong class="magenta">MATK</strong> buff helps only half of your DPS.`
  },

  // Property DMG buffers only work against the element the DPS is strong against.
  // Informational: fires whenever the team has a Property buffer. Meaningless vs neutral enemies (disable there).
  {
    id: "conditional-elemental-support-present",
    severity: "advice",
    check: (team) => {
      const propertyBuffers = team.filter(hasPropertyAmp);
      if (propertyBuffers.length === 0) return null;

      const targets = team
        .filter(isDps)
        .filter((dps) => dps.element && PROPERTY_ADVANTAGE[dps.element.toLowerCase()])
        .map((dps) => ({
          name: dps.name,
          element: dps.element.charAt(0).toUpperCase() + dps.element.slice(1),
          counters: PROPERTY_ADVANTAGE[dps.element.toLowerCase()]
        }));

      const uniqueTargetElements = [...new Set(targets.map((t) => t.counters))];

      return { buffers: propertyBuffers, targets, uniqueTargetElements };
    },
    fire: (data) => data !== null,
    message: ({ buffers, targets, uniqueTargetElements }) => {
      if (targets.length === 0) {
        return buffers.map(
          (b) =>
            `<strong>${b.name}</strong> provides an Elemental Counter Property buff, but the team has no DPS to utilize it.`
        );
      }

      const targetSummary = uniqueTargetElements
        .map((el) => `${renderElementIcon(el)} <strong>${el}</strong>`)
        .join(" and ");

      const breakdown = targets
        .map((t) => `<strong>${t.name} (${renderElementIcon(t.element)} ${t.element})</strong>`)
        .join(", ");

      return buffers.map(
        (b) =>
          `<strong>${b.name}</strong>'s Property buff only activates against weaker property targets. With your current DPS setup [${breakdown}], this buff will only trigger against <strong>${targetSummary}</strong> enemies.`
      );
    }
  }
];


// =====================================================================
//  Group 5 — Turn order and opening impact
// =====================================================================

const turnOrderRules = [
  // Lower orderPriority = should act earlier. A unit that comes AFTER units with a
  // higher number is out of order. One short line per unit (slots are 1-based);
  // only the first MAX_SHOWN are listed so a badly ordered team stays readable.
  {
    id: "buffer-after-dps",
    severity: "warning",
    check: (team) => {
      const late = [];
      team.forEach((unit, idx) => {
        const p = unit.orderPriority ?? 0;
        const before = [];
        for (let j = 0; j < idx; j++) {
          if ((team[j].orderPriority ?? 0) > p) before.push(j);
        }
        if (before.length > 0) {
          late.push({ unit, slot: idx + 1, first: team[before[0]], firstSlot: before[0] + 1, more: before.length - 1 });
        }
      });
      return late;
    },
    fire: (late) => late.length > 0,
    message: (late) => {
      const MAX_SHOWN = 5;
      const lines = late.slice(0, MAX_SHOWN).map(({ unit, slot, first, firstSlot, more }) => {
        const others = more > 0 ? ` and ${more} other unit${more > 1 ? "s" : ""}` : "";
        return `<strong>${unit.name}</strong> (slot ${slot}) acts after <strong>${first.name}</strong> (slot ${firstSlot})${others}, but should act before ${more > 0 ? "them" : "it"}.`;
      });
      if (late.length > MAX_SHOWN) {
        lines.push(`…and ${late.length - MAX_SHOWN} more unit${late.length - MAX_SHOWN > 1 ? "s" : ""} acting too late.`);
      }
      return lines;
    }
  },

  // Within one order-priority bracket, DPS with many hits should act before low-hit DPS so the
  // chain multiplier is already stacked (mode.chainerOrder = { high, low }; null = no such order).
  // Base chains are the hit count; units listed in mode.discouragedUnits are skipped.
  {
    id: "chainers-after-dps",
    severity: "advice",
    check: (team, ctx) => {
      const order = ctx.mode.chainerOrder;
      if (!order) return [];

      const discouraged = ctx.mode.discouragedUnits || {};
      const late = [];

      team.forEach((unit, idx) => {
        const chains = unit.chains ?? 0;
        if (!isDps(unit) || chains < order.high || unit.id in discouraged) return;

        const priority = unit.orderPriority ?? 0;
        const before = [];
        for (let j = 0; j < idx; j++) {
          const other = team[j];
          if (isDps(other) && (other.chains ?? 0) <= order.low && (other.orderPriority ?? 0) === priority) {
            before.push(j);
          }
        }

        if (before.length > 0) {
          late.push({ unit, slot: idx + 1, chains, first: team[before[0]], firstSlot: before[0] + 1, more: before.length - 1 });
        }
      });

      return late;
    },
    fire: (late) => late.length > 0,
    message: (late) => {
      const MAX_SHOWN = 5;
      const lines = late.slice(0, MAX_SHOWN).map(({ unit, slot, chains, first, firstSlot, more }) => {
        const others = more > 0 ? ` and ${more} other low-hit DPS` : "";
        return `<strong>${unit.name}</strong> (slot ${slot}, ${chains} chains) acts after low-hit <strong>${first.name}</strong> (slot ${firstSlot})${others}. High-hit DPS should act first so the chain multiplier stacks before the low-hit nukers.`;
      });
      if (late.length > MAX_SHOWN) {
        lines.push(`…and ${late.length - MAX_SHOWN} more high-hit DPS acting too late.`);
      }
      return lines;
    }
  },

  // Units that contribute nothing to the opening clear, and summons.
  // Wording follows the mode (terms.turn1On); SP wording only where SP exists.
  {
    id: "turn-one-offensive-impact",
    severity: "warning",
    check: (team, ctx) => {
      const neutral = ctx.mode.enemyProperty === "neutral";
      const flagged = [];

      for (const unit of team) {
        const chains = unit.chains ?? 0;
        const effects = effectsOf(unit);

        const hasSummon = isSummon(unit);
        const preemptive = isPreemptive(unit);
        const hasDomain = isDomain(unit);

        // Active team amps (exclude self-only, defensive, reactive/counter amps,
        // and Property DMG when enemies are neutral)
        const hasActiveTeamAmp = effects.some((e) => isActiveTeamAmpTag(e, neutral));

        // Debuffs only count if applied via an attack or a Domain aura,
        // and only if the enemy can be debuffed
        const hasActiveDebuff =
          ctx.mode.debuffsApply && (chains > 0 || hasDomain) && effects.some(isDebuffTag);

        const hasActiveSupport =
          hasActiveTeamAmp ||
          hasActiveDebuff ||
          hasDomain ||
          effects.some(isOpeningSupportTag);

        if (chains === 0 && !hasActiveSupport && !hasSummon) {
          // Neutral enemy: a Property buff is the reason this unit has no impact
          flagged.push({ unit, type: "no-impact", propertyOnly: neutral && hasPropertyAmp(unit) });
        }

        if (hasSummon) {
          flagged.push({ unit, type: "summon", isPreemptive: preemptive });
        }
      }

      return flagged;
    },
    fire: (flagged) => flagged.length > 0,
    message: (flagged, ctx) => {
      const when = ctx.mode.terms.turn1On;
      return flagged.map(({ unit, type, isPreemptive, propertyOnly }) => {
        if (type === "no-impact") {
          return propertyOnly
            ? `<strong>${unit.name}</strong> lands no hits, and its Property buff does nothing against neutral enemies, offering no clearing impact ${when}.`
            : `<strong>${unit.name}</strong> lands no hits and provides no offensive ${ctx.mode.debuffsApply ? "buffs or debuffs" : "buffs"}, offering no clearing impact ${when}.`;
        }
        if (isPreemptive) {
          return ctx.mode.usesSP
            ? `<strong>${unit.name}</strong> relies on a Preemptive Summon. While usable ${when}, summons dilute SP compared to direct attackers or dedicated buffers.`
            : `<strong>${unit.name}</strong> relies on a Preemptive Summon. While usable ${when}, summons provide no direct impact compared to direct attackers or dedicated buffers.`;
        }
        return `<strong>${unit.name}</strong> relies on an active Summon. Non-preemptive summons cannot act immediately ${when}, offering no direct impact toward an opening clear rotation.`;
      });
    }
  }
];


// =====================================================================
//  Group 6 — AoE profile
// =====================================================================

const aoeRules = [
  // Both wide and concentrated damage on one team (disabled per mode where AoE is irrelevant).
  {
    id: "mixed-aoe-profile",
    severity: "warning",
    check: (team) => getAoeProfile(team),
    fire: ({ hasBigAOE, hasSmallAOE }) => hasBigAOE && hasSmallAOE,
    message: () =>
      `Team mixes Big AOE and Low AOE attackers. Combining such DPS can lead to inconsistent clears.`
  },

  // Modes without solo bosses: every fight has several enemies, so a team with ONLY
  // concentrated (small / single-target) damage struggles. A mix of solo-target and
  // Medium / Big AoE damage is fine and stays silent.
  {
    id: "solo-target-only-team",
    severity: "warning",
    check: (team, ctx) => {
      if (ctx.mode.hasSoloBosses) return false;
      const { hasBigAOE, hasMediumAOE, hasSmallAOE } = getAoeProfile(team);
      return hasSmallAOE && !hasBigAOE && !hasMediumAOE;
    },
    fire: (soloOnly) => soloOnly,
    message: (soloOnly, ctx) =>
      `Your team only has concentrated (Small / single-target) damage, but ${ctx.mode.label} fights always have several enemies. Add Medium or Big AoE attackers, or this team will struggle to clear them.`
  },

  // Only one kind of AoE: tell the player what the team is good / bad at.
  // Silent when both kinds are present (mixed-aoe-profile covers that).
  {
    id: "aoe-specialization-focus",
    severity: "advice",
    check: (team) => {
      const { hasBigAOE, hasSmallAOE } = getAoeProfile(team);

      if (hasBigAOE && hasSmallAOE) return null;
      if (hasSmallAOE) return "boss";
      if (hasBigAOE) return "mob-wave";
      return null;
    },
    // Only meaningful where solo bosses exist (towers use solo-target-only-team instead).
    fire: (focus, ctx) => focus !== null && ctx.mode.hasSoloBosses,
    message: (focus) =>
      focus === "boss"
        ? "Your team focuses on concentrated damage (Small/Medium AoE). This setup is best suited for single-target and boss encounters, but may struggle to clear regular fights easily."
        : "Your team focuses on wide coverage (Big/Medium AoE). This setup is ideal for AoE fights, but may lack concentrated single-target burst against high-HP bosses."
  }
];


// =====================================================================
//  Group 7 — Skill interactions (effect-based notes)
// =====================================================================

const skillRules = [
  // Only one Domain can be active at a time.
  {
    id: "multiple-domains",
    severity: "warning",
    check: (team) =>
      team.filter(isDomain),
    fire: (domainUnits) => domainUnits.length >= 2,
    message: (domainUnits) =>
      `Your team includes multiple Domain skills (${domainUnits.map((u) => `<strong>${u.name}</strong>`).join(" and ")}). Only one Domain can be active at a time — the latest applied Domain will overwrite the previous one, wasting the earlier buff.`
  },

  // Fixed Damage cannot crit; a DPS whose only role is DPS gets no scaling from Crit buffs.
  {
    id: "fixed-damage-pure-dps",
    severity: "warning",
    check: (team) =>
      team.filter((u) => {
        const roles = u.role || [];
        const isPureDPS = roles.length === 1 && roles[0] === "DPS";
        return isPureDPS && hasFixedDamage(u);
      }),
    fire: (fixedDps) => fixedDps.length > 0,
    message: (fixedDps) =>
      fixedDps.map(
        (u) =>
          `<strong>${u.name}</strong> relies on Fixed Damage as a DPS. Because Fixed Damage cannot land Critical Hits, their damage ceiling does not scale with Crit buffs and falls off heavily in high-end content.`
      )
  },

  // Focus Fire redirects all following attacks to one enemy: pointless vs a single boss,
  // and it redirects AoE patterns when there are several targets.
  {
    id: "focus-fire-tactical-note",
    severity: "advice",
    check: (team) => team.filter(hasFocusFire),
    fire: (focusUnits) => focusUnits.length > 0,
    message: (focusUnits, ctx) =>
      focusUnits.map(
        (u) =>
          `<strong>${u.name}</strong> applies Focus Fire, redirecting all following attacks to the enemy under the effect. ` +
          (ctx.mode.hasSoloBosses
            ? "This has zero impact in single-target boss fights, but will redirect AoE patterns in multi-target battles."
            : "This will redirect AoE patterns to that enemy, so wide-coverage attacks lose their spread.")
      )
  }
];


// =====================================================================
//  Group 8 — Character-specific rules (hardcoded unit ids)
//  Adding / changing a character means editing code here.
// =====================================================================

const characterRules = [
  // Units whose buff depends on the chains generated AFTER them (CHAIN_THRESHOLD_UNITS).
  {
    id: "conditional-chain-threshold",
    severity: "warning",
    check: (team, ctx) => {
      const unitChains = calculateUnitChains(team);
      const warnings = [];

      team.forEach((unit, idx) => {
        const config = CHAIN_THRESHOLD_UNITS[unit.id];
        if (!config) return;

        // already reported by discouraged-unit (don't repeat the same unit)
        if (unit.id in (ctx.mode.discouragedUnits || {})) return;

        const chains = unitChains.slice(idx + 1).reduce((sum, count) => sum + count, 0);
        const failed = config.mode === "max" ? chains > config.limit : chains < config.limit;

        if (failed) warnings.push({ unit, chains, config });
      });

      return warnings;
    },
    fire: (warnings) => warnings.length > 0,
    message: (warnings) => warnings.map(({ unit, chains, config }) => config.message(unit, chains))
  },

  // Sunny Inn Hand Helena's single-target Augmentation goes to the unit acting right after her,
  // so that unit must be a DPS.
  {
    id: "sunny-inn-helena-last",
    severity: "warning",
    check: (team) => {
      const helenaIdx = team.findIndex((u) => u.id === SUNNY_INN_HELENA_ID);
      if (helenaIdx === -1) return null;

      const next = team[helenaIdx + 1];             // undefined when she acts last
      return !next || !isDps(next) ? { next } : null;
    },
    fire: (problem) => problem !== null,
    message: ({ next }) =>
      next
        ? `<strong>Sunny Inn Hand Helena</strong> is followed by <strong>${next.name}</strong>, who is not a DPS, so her Augmentation is absorbed by them instead. Place her immediately before a DPS.`
        : `<strong>Sunny Inn Hand Helena</strong> has no ally acting after her. Her Augmentation is completely wasted unless placed immediately before a DPS.`
  },

  // Low-upgrade 5* buffers that a maxed alternative outclasses (BUDGET_BUFFER_SWAPS).
  {
    id: "budget-buffer-upgrade-advice",
    severity: "advice",
    check: (team) => {
      const getPlus = (u) => u.dupe ?? u.plus ?? u.upgradeLevel ?? 0;

      return BUDGET_BUFFER_SWAPS.flatMap(({ id, maxDupe, replacement, excludeIfIncludes }) => {
        const unit = team.find((u) => u.id === id);
        const replacementOnTeam = team.some((u) => (u.id || "").includes(excludeIfIncludes));

        return unit && getPlus(unit) <= maxDupe && !replacementOnTeam
          ? [{ unit, replacement }]
          : [];
      });
    },
    fire: (suggestions) => suggestions.length > 0,
    message: (suggestions) =>
      suggestions.map(
        ({ unit, replacement }) =>
          `<strong>${unit.name}</strong> is at low upgrade (+0 / +1). Replacing her with a maxed <strong>${replacement}</strong> is an upgrade for the team, providing better buffs.`
      )
  }
];


// =====================================================================
//  Final list (display order within the same severity)
// =====================================================================

const rules = [
  ...validityRules,
  ...modeRequirementRules,
  ...compositionRules,
  ...damageBuffRules,
  ...turnOrderRules,
  ...aoeRules,
  ...skillRules,
  ...characterRules
];

// getUniqueKey is shared with teambuild.mjs; the data tables are exported for the tests.
export { rules, getUniqueKey, CHAIN_THRESHOLD_UNITS, BUDGET_BUFFER_SWAPS, SUNNY_INN_HELENA_ID };
