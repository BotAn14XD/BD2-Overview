// =====================================================================
//  Game modes for the team builder / evaluator
//
//  Every mode is `{ ...BASE, id, label, ...overrides }`.
//  NOTE: the spread is shallow — a mode that overrides `terms` should
//  start from `...BASE.terms` and replace only the keys it changes.
//
//  Turning a rule off in a mode: add its id to `disable`. That is the ONLY
//  switch. Every other setting is a fact about the mode or a number a
//  rule reads (never an on/off flag for a rule).
//
//  Who reads what is noted next to each setting
//  (rules = rules.mjs, ui = teambuild.mjs, engine = engine.mjs).
// =====================================================================

const BASE = {
  // --- Team setup ------------------------------------------------------
  teamSize: 5,               // ui: number of slots; team must be full to be evaluated
  starterTeam: false,        // ui: show the "new player starter team" button (Stages / Events only)
  uniqueBy: "character",     // ui + rules: "character" | "id" | null (no uniqueness limit)
  usesPotentials: true,      // ui + evaluation: are SP potentials selectable / counted

  // --- SP --------------------------------------------------------------
  usesSP: true,              // rules (sp-economy-exact, turn-one-offensive-impact) + ui SP bar
  startingSP: 15,            // rules (sp-economy-exact)

  // --- Rule thresholds -------------------------------------------------
  maxDps: 3,                 // rules (dps-count): warn when DPS count reaches this
  minCritSupports: 2,        // rules (crit-rate-support): advised number of Crit Rate supports
  minSupports: 1,            // rules (support-count): advised number of units with role "buffer"

  // --- Enemy facts -----------------------------------------------------
  enemyProperty: "varies",   // rules: "varies" | "neutral" (neutral = Property buffs do nothing)
  debuffsApply: true,        // rules: false = enemy is immune to debuffs (vulnerability, def/mres down ...),
                             //        so debuff effects are worthless
  hasSoloBosses: true,       // rules (focus-fire-tactical-note): false = fights always have several targets

  // --- Mode requirements (data for the "Mode requirements" rules) ------
  // Empty / null = this mode has no such requirement; the rule stays silent.
  immuneDamageType: null,    // "physical" | "magic": enemies take no damage of this type (immune-damage-dps)
  floors: [],                // [{ name, needs: { fire: 4 } }]: team should fit one floor; other slots are
                             //   wildcards (floor-property-fit)
  minTotalChains: null,      // team should generate at least this many chains in total (low-chain-team)
  chainerOrder: null,        // { high, low }: DPS with >= high base chains should act before DPS with <= low
                             //   chains in the same order-priority bracket (chainers-after-dps)
  highHitCount: null,        // units with at least this many base chains (unit.chains, no reinforcement) count
                             //   as "high-hit" (high-hit-units)
  discouragedUnits: {},      // { unitId: "reason" } costumes that underperform (discouraged-unit)
  discouragedEffects: [],    // [{ pattern: RegExp, reason }] skills that lower results (discouraged-skills)
  preferredUnits: [],        // [{ id, name }] costumes worth having (preferred-units)

  // --- Wording used in rule messages -----------------------------------
  terms: {
    turn1: "Turn 1",         // "All requirements for <turn1> ..." (engine)
    turn1On: "on Turn 1",    // "... full skillset <turn1On>" (rules)
    fights: "battles",       // "... clearing <fights>" (rules)
    // dps-count: "Your team consists of N DPS — <dpsHeavyNote>."
    dpsHeavyNote: "this can work early on, but you will quickly struggle without enough supports",
    // crit-rate-support: sentence after "Your team has <no / only N> Crit Rate support(s)"
    critAdvice: ({ n, min, fights }) =>
      `While it is ${n === 0 ? "" : "absolutely "}possible to clear ${fights} with ${n === 0 ? "no Crit Rate supports" : `${n} Crit Rate support${n > 1 ? "s" : ""}`}, ${min} ${min === 1 ? "is" : "are"} advised for less struggle.`
  },

  // --- Rules to skip in this mode (by rule id) -------------------------
  disable: []                // engine: rule ids to skip (the only way to turn a rule off)
};

// Wording shared by all towers
const TOWER_TERMS = {
  ...BASE.terms,
  dpsHeavyNote: "too few supports means your damage goes unbuffed, so balance your supports and DPS"
};

// All towers: several enemies per fight (no solo bosses), no "early on" progression.
// Mixing solo-target and AoE damage is fine (mixed-aoe-profile off); a team with ONLY
// solo-target damage is reported by solo-target-only-team.
const TOWER = {
  ...BASE,
  hasSoloBosses: false,
  terms: TOWER_TERMS,
  disable: ["mixed-aoe-profile"]
};

export const MODES = {
  general: { ...BASE, id: "general", label: "Stages / Events", starterTeam: true },
  desire:  { ...TOWER, id: "desire",  label: "Tower of Desire" },

  jealousy: {
    ...TOWER,
    id: "jealousy",
    label: "Tower of Jealousy",
    immuneDamageType: "magic",           // magic DPS deal nothing; supports still work
    disable: [...TOWER.disable, "mixed-damage-type"]   // magic DPS are reported by immune-damage-dps instead
  },

  wrath: {
    ...TOWER,
    id: "wrath",
    label: "Tower of Wrath",
    immuneDamageType: "physical",        // physical DPS deal nothing; supports still work
    disable: [...TOWER.disable, "mixed-damage-type"]
  },

  pride: {
    ...TOWER,
    id: "pride",
    label: "Tower of Pride",
    minCritSupports: 1,                  // Pride rarely fits 2 Crit Rate supports
    // Each floor wants one property set; the remaining slots are wildcards (any property)
    floors: [
      { name: "Floor 1", needs: { fire: 4 } },
      { name: "Floor 2", needs: { light: 4 } },
      { name: "Floor 3", needs: { water: 4 } },
      { name: "Floor 4", needs: { light: 4 } },
      { name: "Floor 5", needs: { wind: 3 } },
      { name: "Floor 6", needs: { light: 2, dark: 2 } }
    ],
    discouragedEffects: [
      {
        pattern: /^selfHpConsumption$/i, // HP-sacrificing skills
        reason: "sacrificing HP lowers the total score"
      }
    ],
    highHitCount: 4,                     // chains at which a unit counts as "high hit count"
    disable: [...TOWER.disable, "mixed-damage-type"]
  },

  lastNight: {
    ...BASE,
    id: "lastNight",
    label: "Last Night",
    teamSize: 20,
    uniqueBy: "id",
    usesPotentials: false,
    usesSP: false,
    startingSP: null,
    maxDps: 11,              // warn at 11+ DPS: 10 supports + 10 DPS is the usual split
    minSupports: 8,          // soft lower bound (the usual team runs ~10 supports)
    minCritSupports: 4,      // a 20-unit team wants 4+ Crit Rate supports
    minTotalChains: 50,      // low-chain teams are usually bad
    chainerOrder: { high: 5, low: 2 },  // high-hit DPS before low-hit nukers
    enemyProperty: "neutral",
    debuffsApply: false,     // the boss is immune to every debuff
    discouragedUnits: {
      reclaimed_destiny_sacred_justia: "its damage scales with the number of targets hit, which is low against a single boss",
      celebrity_bunny_loen: "its damage scales with the number of targets hit, which is low against a single boss",
      fallen_wings_olivier: "it relies on an SP bank, which is 0 in this mode",
      beachside_angel_teresse: "her buff only works at 5 or fewer chains, while this mode rewards stacking chains as high as possible, so she is close to useless"
    },
    preferredUnits: [
      { id: "new_hire_nebris", name: "New Hire Nebris" },
      { id: "pure_white_blessing_refithea", name: "Pure White Blessing Refithea" }
    ],
    terms: {
      ...BASE.terms,
      turn1: "the run",
      turn1On: "during the run",
      fights: "the run",
      dpsHeavyNote: "for the highest score, you should balance your supports and DPS amount",
      critAdvice: ({ min }) =>
        `At least ${min} ${min === 1 ? "is" : "are"} advised to avoid restarting the battle for the highest score.`
    },
    disable: [
      "sp-economy-exact",                     // no SP
      "conditional-elemental-support-present", // neutral boss
      "mixed-damage-type",                    // mixing damage types is fine
      "mixed-aoe-profile",                    // 1 tile: AoE is irrelevant
      "aoe-specialization-focus",
      "focus-fire-tactical-note"              // single boss, nothing to redirect
    ]
  }
};
