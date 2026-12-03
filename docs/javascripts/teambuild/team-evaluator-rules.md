# Team Evaluator — Rules Reference

Human-readable description of every rule in `rules.mjs`, the modes in `modes.mjs`, and how `engine.mjs` / `teambuild.mjs` use them.
Kept in sync with the code: **update this file whenever a rule or mode changes** (see [§8](#8-recipes)).

**Contents**

1. [How rules are evaluated](#1-how-rules-are-evaluated)
2. [Modes](#2-modes)
3. [Rule × mode matrix](#3-rule--mode-matrix)
4. [Unit data and effect tags](#4-unit-data-and-effect-tags-used-by-rules)
5. [Rule details (by group)](#5-rule-details)
6. [Shared helpers](#6-shared-helpers)
7. [Known quirks and open questions](#7-known-quirks-and-open-questions)
8. [Recipes](#8-recipes)
9. [Change log](#9-change-log)

---

## 1. How rules are evaluated

### Rule shape

| Field | Required | Purpose |
|---|---|---|
| `id` | yes | Unique slug. This is what `mode.disable` lists. |
| `severity` | yes | `"error"`, `"warning"` or `"advice"`. |
| `check(team, ctx)` | yes | Inspects the team (array **in acting order**), returns any data. `ctx.mode` is the mode object. |
| `fire(result, ctx)` | yes | Decides whether the rule triggers. |
| `message(result, ctx)` | yes | HTML string **or array of strings** (one per problem). |

Rules have **no mode gates of their own**: a rule runs in every mode unless the mode lists its id in `disable`. Rules only *read* mode facts and numbers (`ctx.mode`).

### One way to turn a rule off

`mode.disable: ["rule-id", ...]` in `modes.mjs` is the **only** switch. Everything else in a mode is a fact (`usesSP`, `enemyProperty`, `debuffsApply`, …) or a number/data a rule reads (`maxDps`, `minSupports`, `minCritSupports`, `discouragedUnits`, `terms`).

The engine logs a console warning (once) when `disable` contains an id that matches no rule, so a typo or a renamed rule can't silently re-enable something.

**Mode-specific rules are data-driven.** Rules in the "Mode requirements" group read their own data from the mode (`floors`, `immuneDamageType`, `minTotalChains`, `highHitCount`, `discouragedUnits`, `discouragedEffects`, `preferredUnits`). A mode with no such data (empty list / `null`) is simply not affected, so these rules never need disabling elsewhere. To give a mode a new requirement, add data to that mode; no rule changes needed.

Some rules only make sense when a mode fact holds; a mode without that fact should disable them:

| Rule | Assumes | Disable it in modes where… |
|---|---|---|
| `sp-economy-exact` | the mode has SP (`startingSP`) | there is no SP (it also does nothing if `startingSP` isn't a number) |
| `conditional-elemental-support-present` | enemies vary in element | the boss is neutral |
| `mixed-damage-type` | mixing damage types is a problem | mixing is fine |
| `mixed-aoe-profile`, `aoe-specialization-focus` | AoE coverage matters | AoE is irrelevant (1 tile) |

### Engine flow (`engine.mjs`)

For each rule, in array order:

1. skip if `mode.disable` contains the rule id;
2. `check` → `fire` → `message`; each message becomes one result `{ id, severity, message }`.

Afterwards: if there is **no `error` and no `warning`** (advice is fine) and the team isn't empty, a green `team-all-clear` result (severity `success`) is added. Results are sorted by severity — **errors → warnings → success → advice** — and the sort is stable, so inside one severity the **order of rules in the array** decides the order.

### Severity as used today

| Severity | Meaning | Count |
|---|---|---|
| `error` | The team is invalid (SP overspend, duplicate unit) | 2 |
| `warning` | Likely to perform poorly / a unit's contribution is wasted | 16 |
| `advice` | Informational or optional | 10 |

### UI flow (`teambuild.mjs`)

- The team is evaluated only when **all** `mode.teamSize` slots are filled.
- Potentials are passed to evaluation only when `mode.usesPotentials`; effects, SP and `currentSP` are computed per unit before the rules see the team.
- The picker greys out units already in the team using the same `getUniqueKey()` as the `duplicate-unit` rule.
- Shared links (`?mode=…&team=…`) are loaded as-is; duplicates in a link are **not** removed, they simply trigger the `duplicate-unit` error.
- Each cell carries `data-slot="N"` (1-based) so a CSS badge can show slot numbers, which messages refer to (see [§7](#7-known-quirks-and-open-questions)).
- The new-player starter team button (`#bd2-preset-beginner`) is shown only when `mode.starterTeam` is true (Stages / Events); in other modes it is hidden and its click handler does nothing.

---

## 2. Modes

Every mode is `{ ...BASE, id, label, ...overrides }`; the towers (Desire, Jealousy, Wrath, Pride) start from a shared `TOWER` object (`{ ...BASE, hasSoloBosses: false, tower terms, disable: ["mixed-aoe-profile"] }`). The spreads are shallow — a mode that overrides `terms` should start from `...BASE.terms` and replace only the keys it changes.

| Setting | BASE (General) | Desire | Jealousy | Wrath | Pride | Last Night |
|---|---|---|---|---|---|---|
| `teamSize` | 5 | = | = | = | = | **20** |
| `starterTeam` (UI button) | **true** (General only) | false | false | false | false | false |
| `uniqueBy` | `"character"` | = | = | = | = | **`"id"`** |
| `usesPotentials` | true | = | = | = | = | **false** |
| `usesSP` / `startingSP` | true / 15 | = | = | = | = | **false / null** |
| `maxDps` | 3 | = | = | = | = | **11** |
| `minCritSupports` | 2 | = | = | = | **1** | **4** |
| `minSupports` | 1 | = | = | = | = | **8** |
| `enemyProperty` | `"varies"` | = | = | = | = | **`"neutral"`** |
| `debuffsApply` | true | = | = | = | = | **false** |
| `hasSoloBosses` | true | **false** | **false** | **false** | **false** | true |
| `immuneDamageType` | `null` | `null` | **`"magic"`** | **`"physical"`** | `null` | `null` |
| `floors` | `[]` | `[]` | `[]` | `[]` | **6 floors** (below) | `[]` |
| `minTotalChains` | `null` | `null` | `null` | `null` | `null` | **50** |
| `chainerOrder` | `null` | `null` | `null` | `null` | `null` | **`{ high: 5, low: 2 }`** |
| `highHitCount` | `null` | `null` | `null` | `null` | **4** (base `unit.chains`) | `null` |
| `discouragedUnits` | `{}` | `{}` | `{}` | `{}` | `{}` | **Reclaimed Destiny Sacred Justia, Celebrity Bunny Loen, Fallen Wings Olivier, Beachside Angel Teresse** |
| `discouragedEffects` | `[]` | `[]` | `[]` | `[]` | **HP sacrifice** (`selfHpConsumption`) | `[]` |
| `preferredUnits` | `[]` | `[]` | `[]` | `[]` | `[]` | **New Hire Nebris, Pure White Blessing Refithea** |
| `terms` | Turn 1 / on Turn 1 / battles; "can work early on…" DPS note; "less struggle" crit advice | tower DPS note | tower DPS note | tower DPS note | tower DPS note | **the run / during the run / the run**; "for the highest score…" DPS note; "avoid restarting the battle…" crit advice |
| `disable` | `[]` | **`mixed-aoe-profile`** | **`mixed-aoe-profile`, `mixed-damage-type`** | **`mixed-aoe-profile`, `mixed-damage-type`** | **`mixed-aoe-profile`, `mixed-damage-type`** | **`sp-economy-exact`, `conditional-elemental-support-present`, `mixed-damage-type`, `mixed-aoe-profile`, `aoe-specialization-focus`, `focus-fire-tactical-note`** |

`=` means "same as BASE".

**Pride floors** (each team has 5 slots; slots not required by the floor are wildcards, any property): Floor 1 — 4 Fire · Floor 2 — 4 Light · Floor 3 — 4 Water · Floor 4 — 4 Light · Floor 5 — 3 Wind · Floor 6 — 2 Light + 2 Dark.

Notes:

- `usesPotentials` is `false` in Last Night on purpose: potentials exist there but are nearly useless, so the UI hides them and evaluation ignores them.
- `maxDps` is a warn-at threshold (inclusive) and counts only DPS that can damage the enemy (see `immuneDamageType`). Last Night uses 11 because the usual team is ~10 supports + 10 DPS.
- `minSupports` is a soft lower bound (8 gives breathing room; the usual Last Night team runs ~10); "support" means role `"buffer"`. `minCritSupports` is 1 in Pride (it rarely fits 2) and 4 in Last Night.
- `minTotalChains` compares against the team's **effective** chains (base chains × chain reinforcement, as in `calculateUnitChains`). 50 is deliberately modest (the current best teams are around 172).
- `highHitCount` and `chainerOrder` compare against each unit's own **base `chains`** (used as the hit count), deliberately ignoring chain reinforcement.
- Towers: no solo bosses, so mixing solo-target and AoE damage is fine (`mixed-aoe-profile` off) and only teams with **solo-target damage only** are flagged (`solo-target-only-team`). Pride, Jealousy and Wrath also disable `mixed-damage-type`; Desire keeps it.
- `terms` also holds `dpsHeavyNote` (end of the `dps-count` message) and `critAdvice` (a function `({ n, min, fights }) => text` for the sentence after "Your team has no / only N Crit Rate supports"). All towers share `TOWER_TERMS`.
- `discouragedUnits` is `{ unitId: reason }`, plain data; a new mode can list its own without touching any rule.

### Who reads which setting

| Setting | Read by |
|---|---|
| `teamSize` | UI (slots, evaluation gate, presets), `floor-property-fit` (wildcard count) |
| `starterTeam` | UI only (shows / hides the starter team button) |
| `uniqueBy` | UI picker + randomize, rule `duplicate-unit` |
| `usesPotentials` | UI (potential buttons, SP bar), evaluation input, rule `sp-economy-exact` (message) |
| `usesSP` | UI SP bar, rule `turn-one-offensive-impact` (wording) |
| `startingSP` | rule `sp-economy-exact` |
| `maxDps` | rule `dps-count` |
| `minCritSupports` | rule `crit-rate-support` |
| `minSupports` | rule `support-count` |
| `enemyProperty` | rules `missing-atk-amp`, `turn-one-offensive-impact` |
| `debuffsApply` | rule `turn-one-offensive-impact` |
| `hasSoloBosses` | rules `focus-fire-tactical-note`, `solo-target-only-team`, `aoe-specialization-focus` |
| `immuneDamageType` | rules `immune-damage-dps`, `dps-count`, `missing-atk-amp`, `mismatched-support-amp` |
| `floors` | rule `floor-property-fit` |
| `minTotalChains` | rule `low-chain-team` |
| `chainerOrder` | rule `chainers-after-dps` |
| `highHitCount` | rule `high-hit-units` |
| `discouragedUnits` | rules `discouraged-unit`, `conditional-chain-threshold` and `chainers-after-dps` (both skip those units) |
| `discouragedEffects` | rule `discouraged-skills` |
| `preferredUnits` | rule `preferred-units` |
| `terms.turn1` | engine all-clear text |
| `terms.turn1On` | rules `sp-economy-exact`, `turn-one-offensive-impact` |
| `terms.fights` | rules `dps-count`, `crit-rate-support` |
| `terms.dpsHeavyNote` | rule `dps-count` |
| `terms.critAdvice` | rule `crit-rate-support` |
| `disable` | engine |

---

## 3. Rule × mode matrix

✅ active · — off (disabled in `mode.disable`, silent because the mode has no data / the fact doesn't apply). Rules are in code order (= display order within a severity).

| Group | Rule id | Severity | General | Desire | Jealousy | Wrath | Pride | Last Night |
|---|---|---|---|---|---|---|---|---|
| 1 Validity | `sp-economy-exact` | error | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| 1 Validity | `duplicate-unit` | error | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 2 Mode req. | `immune-damage-dps` | warning | — | — | ✅ | ✅ | — | — |
| 2 Mode req. | `floor-property-fit` | warning | — | — | — | — | ✅ | — |
| 2 Mode req. | `low-chain-team` | warning | — | — | — | — | — | ✅ |
| 2 Mode req. | `discouraged-unit` | warning | — | — | — | — | — | ✅ |
| 2 Mode req. | `preferred-units` | advice | — | — | — | — | — | ✅ |
| 2 Mode req. | `discouraged-skills` | advice | — | — | — | — | ✅ | — |
| 2 Mode req. | `high-hit-units` | advice | — | — | — | — | ✅ | — |
| 3 Composition | `dps-count` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 3 Composition | `support-count` | advice | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 3 Composition | `crit-rate-support` | advice | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 4 Damage buffs | `missing-atk-amp` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 4 Damage buffs | `mismatched-support-amp` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 4 Damage buffs | `mixed-damage-type` | warning | ✅ | ✅ | — | — | — | — |
| 4 Damage buffs | `conditional-elemental-support-present` | advice | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| 5 Turn order | `buffer-after-dps` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 5 Turn order | `chainers-after-dps` | advice | — | — | — | — | — | ✅ |
| 5 Turn order | `turn-one-offensive-impact` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 6 AoE | `mixed-aoe-profile` | warning | ✅ | — | — | — | — | — |
| 6 AoE | `solo-target-only-team` | warning | — | ✅ | ✅ | ✅ | ✅ | — |
| 6 AoE | `aoe-specialization-focus` | advice | ✅ | — | — | — | — | — |
| 7 Skills | `multiple-domains` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 7 Skills | `fixed-damage-pure-dps` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 7 Skills | `focus-fire-tactical-note` | advice | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| 8 Characters | `conditional-chain-threshold` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 8 Characters | `sunny-inn-helena-last` | warning | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 8 Characters | `budget-buffer-upgrade-advice` | advice | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

`aoe-specialization-focus` is "—" in towers because it only speaks in modes with solo bosses (`hasSoloBosses`); `solo-target-only-team` is its tower counterpart.

### Mode requirements: how each mode's notes map to the rules

**Last Night**

| Fact / requirement | Handled by |
|---|---|
| 20 individual costumes, unique by costume | `uniqueBy: "id"` → `duplicate-unit` |
| No SP | `usesSP: false`; `sp-economy-exact` disabled; `turn-one-…` uses its no-SP wording for preemptive summons |
| Potentials nearly useless | `usesPotentials: false` (hidden, ignored) |
| Neutral boss | `enemyProperty: "neutral"`; `conditional-elemental-…` disabled; Property DMG ignored in `missing-atk-amp` and `turn-one-…` (a unit whose only offensive effect is a Property buff gets a "no impact" message that says so) |
| Boss immune to debuffs | `debuffsApply: false` → debuffs don't count in `turn-one-…`. Focus Fire is a status effect, not a debuff, so it is not covered by this |
| 1 tile, AoE irrelevant; single boss | `mixed-aoe-profile`, `aoe-specialization-focus`, `focus-fire-tactical-note` disabled (Focus Fire has nothing to redirect) |
| Each ability fires once, in team order | order-based rules stay valid (`buffer-after-dps`, `sunny-inn-helena-last`, `conditional-chain-threshold`) |
| Supports act before DPS (except Sunny Inn Hand Helena) | `buffer-after-dps` (via `orderPriority`) + `sunny-inn-helena-last` |
| Within the DPS block, high-hit chainers act before low-hit nukers | `chainerOrder` → `chainers-after-dps` (advice) |
| Mixed damage types are fine | `mixed-damage-type` disabled |
| Low-chain teams are bad (total < 50) | `low-chain-team` (`minTotalChains: 50`) |
| Enough supports (~10), 4+ Crit Rate supports | `support-count` (8), `dps-count` (11), `crit-rate-support` (4) |
| Only offensive supports matter (taunt, summons, defensive / SP-battery buffs are irrelevant) | `turn-one-offensive-impact`: units with no hits and no offensive buff are "no impact"; every summon is flagged |
| Reclaimed Destiny Sacred Justia, Celebrity Bunny Loen, Fallen Wings Olivier are weak; Beachside Angel Teresse is close to useless | `discouragedUnits` → `discouraged-unit` (`conditional-chain-threshold` skips these units so Teresse is reported once) |
| Preferred units: New Hire Nebris, Pure White Blessing Refithea | `preferredUnits` → `preferred-units` (one advice line listing the missing ones) |
| Fixed damage still weak | `fixed-damage-pure-dps` |

**Tower of Pride**

| Requirement | Handled by |
|---|---|
| Team should fit a floor's property set; wildcards fill the rest | `floors` → `floor-property-fit` (silent if any floor fits, otherwise names the closest floor and what's missing) |
| HP-sacrificing units (`selfHpConsumption`) lower the total score | `discouragedEffects` → `discouraged-skills` (advice) |
| High hit-count units (base chains ≥ 4) do worse (no overkill) | `highHitCount: 4` → `high-hit-units` (advice) |
| Rest of the General rules apply | unchanged; `mixed-damage-type` and `mixed-aoe-profile` are disabled |

**Tower of Jealousy / Tower of Wrath**

| Requirement | Handled by |
|---|---|
| Enemies immune to magic (Jealousy) / physical (Wrath) damage: DPS of that type deal nothing, supports still work | `immuneDamageType` → `immune-damage-dps`; DPS of that type are also ignored by `dps-count`, `missing-atk-amp`, `mismatched-support-amp` (so a buff for the immune type is reported as wasted) |
| Rest of the General rules apply | unchanged, except `mixed-damage-type` is disabled (the immune-damage rule already explains it) |

**All towers (Desire, Jealousy, Wrath, Pride)**

| Requirement | Handled by |
|---|---|
| Fights always have several enemies (no solo bosses) | `hasSoloBosses: false`: tower wording for the DPS note and Focus Fire note; `aoe-specialization-focus` stays silent |
| Mixed solo-target + AoE teams are fine, solo-target-only teams are not | `mixed-aoe-profile` disabled; `solo-target-only-team` (warning) fires only when the team has Small / single-target damage and no Medium or Big AoE |

---

## 4. Unit data and effect tags used by rules

### Unit fields read by rules

| Field | Type | Used for |
|---|---|---|
| `id` | string | Character-specific rules, uniqueness (`uniqueBy: "id"`), "elpis"/"arines" substring checks |
| `name` | string | Messages |
| `character` | string | Uniqueness when `uniqueBy: "character"` (falls back to `id`) |
| `role` | string[] | `"DPS"` and `"buffer"` (case-sensitive) |
| `effects` | string[] | Effect tags. Missing = `[]`. Already includes/excludes potential effects (`teambuild.mjs`) |
| `chains` | number | Chain count (a damage multiplier). Missing = 0. Feeds `low-chain-team` (effective total), `high-hit-units` (base value, no reinforcement) and the chain rules |
| `orderPriority` | number | Turn-order check. Missing = 0. **Lower = should act earlier** (supports low, DPS high) |
| `currentSP` / `spCost` | number | SP economy (`currentSP`, set by the UI, wins; then `spCost`; then 0) |
| `damageType` | `"physical"` \| `"magic"` | ATK-amp checks, damage-mix check, `immune-damage-dps` |
| `element` | string | Elemental counter rule, `floor-property-fit` (case-insensitive) |
| `dupe` / `plus` / `upgradeLevel` | number | Upgrade level (first defined wins, default 0). The UI provides `dupe` |

### Effect tags referenced

Some tags are matched by **exact, case-sensitive** `includes`; others by **case-insensitive regex**.

| Tag / pattern | Match | Used by |
|---|---|---|
| `hpScalingDamage` | exact | `missing-atk-amp`, `mismatched-support-amp` |
| `propertyDmgAmp` | exact | `conditional-elemental-…`, `missing-atk-amp`, `turn-one-…` |
| `critDmgAmp`, `critRateAmp`, `dmgAmp`, `conditionalDmgAmp` | exact (in a list) | `missing-atk-amp` (HP-scaling check) |
| `/phys.*amp/i`, `/magic.*amp/i` | regex | `missing-atk-amp`, `mismatched-support-amp` |
| anything containing `self` | `/self/i` | excluded from "team-wide" effects in the two amp rules |
| `/critrate/i` | substring regex | `crit-rate-support` |
| `/^(critrate(amp)?\|chainreinforcement)$/i` | regex | `turn-one-offensive-impact` |
| `/^chainreinforcement$/i`, `/^chainreinforcementself/i` | regex | `calculateUnitChains` |
| `domain` | `/^domain$/i` | `multiple-domains`, `turn-one-…` |
| `summon`, `preemptive` | `/^…$/i` | `turn-one-offensive-impact` |
| `bigaoe` / `largeaoe` | `/^(big\|large)aoe$/i` | `getAoeProfile` |
| `smallaoe` / `lowaoe` / `singletarget` | `/^(small\|low)aoe$\|^singletarget$/i` | `getAoeProfile` |
| `fixedDamage` | exact | `fixed-damage-pure-dps` |
| `focusFire` | exact | `focus-fire-tactical-note` |
| `*Amp` (not self/barrier/energyguard/evasion/reactive/onhit) | regex | `turn-one-…` |
| `vulnerability`, `defdebuff`, `mresdebuff` (not reactive/onhit) | regex | `turn-one-…` |

---

## 5. Rule details

Team order = acting order. "DPS" = `role` includes `"DPS"`.

---

### Group 1 — Team validity

#### `sp-economy-exact` — error

- **Disabled in:** Last Night (no SP). Also silent if `startingSP` isn't a number.
- **Checks:** sum of `currentSP ?? spCost ?? 0` over all units.
- **Fires when:** total `> startingSP`.
- **Message:** team consumes N SP, exceeding the limit; adjust costume upgrades (& SP potentials **only if** `usesPotentials`) or switch costumes to afford the full skillset `terms.turn1On`.
- **Notes:** units with neither `currentSP` nor `spCost` count as 0.

#### `duplicate-unit` — error  *(was `duplicate-character`)*

- **Checks:** groups units by `getUniqueKey(unit, mode)` — `character || id` for `uniqueBy: "character"`, `id` for `"id"` — and keeps groups with more than one unit. A mode with no `uniqueBy` has nothing to check.
- **Fires when:** any duplicate group exists.
- **Message** (per group):
  - `uniqueBy: "character"` → multiple costumes of **[character]** *(listing the costumes)*; can't use different costumes of the same character in the same team.
  - `uniqueBy: "id"` → **[costume]** is on your team N times; each costume can only be used once.
- **Notes:** same key function as the UI picker, so UI and rule can't disagree. In the UI this mostly triggers for shared links containing duplicates.

### Group 2 — Mode requirements

Driven by data in `modes.mjs`; silent in modes without that data.

#### `immune-damage-dps` — warning

- **Checks:** DPS whose `damageType` equals `mode.immuneDamageType` (Jealousy: magic, Wrath: physical).
- **Message:** one line — **[units]** deal Magic damage, but enemies in [mode] are immune to it; they will deal no damage.
- **Notes:** supports of that damage type still work (they only buff / debuff) and are not flagged. `dps-count`, `missing-atk-amp` and `mismatched-support-amp` ignore these DPS. The Wrath note in the source text said "magic" twice; it is implemented as **physical** immunity.

#### `floor-property-fit` — warning

- **Checks:** for each floor in `mode.floors`, how many of the floor's required properties the team covers (`element`, case-insensitive; no element / neutral = wildcard). A floor fits when nothing is missing; extra units count as wildcards.
- **Fires when:** **no** floor fits.
- **Message:** the team doesn't match any floor; closest is **[floor]** ([needs + wildcards]) — it needs N more [property]. Ties go to the earliest floor.

#### `low-chain-team` — warning

- **Checks:** sum of effective chains over the team (`calculateUnitChains`, includes chain reinforcement).
- **Fires when:** `minTotalChains` is a number and the total is below it (Last Night: 50).
- **Message:** team generates only N chains in total; low-chain teams usually perform badly; aim for `minTotalChains`+.

#### `discouraged-unit` — warning

- **Checks:** units whose `id` is a key of `mode.discouragedUnits`.
- **Message:** per unit — **[unit]** is a poor pick for [mode]: [reason].
- **Notes:** Last Night: `reclaimed_destiny_sacred_justia`, `celebrity_bunny_loen` (damage scales with targets hit), `fallen_wings_olivier` (relies on an SP bank, 0 here), `beachside_angel_teresse` (buff needs ≤ 5 chains while the mode wants chains stacked high — close to useless). `conditional-chain-threshold` skips units listed here.

#### `preferred-units` — advice

- **Checks:** entries of `mode.preferredUnits` (`{ id, name }`) whose id isn't on the team.
- **Message:** one line — Recommended for [mode] but not on your team: [names].

#### `discouraged-skills` — advice

- **Checks:** for each `{ pattern, reason }` in `mode.discouragedEffects`, units with a matching effect tag.
- **Message:** one line per entry — **[units]** is / are a poor pick(s) for [mode]: [reason]. Pride: HP-sacrificing skills lower the total score.
- **Notes:** Pride matches the effect tag `selfHpConsumption`.

#### `high-hit-units` — advice

- **Checks:** units whose base `chains` is `>= mode.highHitCount` (Pride: 4). Chain reinforcement is deliberately ignored.
- **Message:** one line — **[unit] (N hits)** has a high hit count; high-hit units tend to perform worse in [mode] because overkill damage doesn't count, so hits after the enemy is dead are wasted.
- **Notes:** `chains` stands in for the hit count; the player-facing text says "hits".

---

### Group 3 — Team composition

#### `dps-count` — warning

- **Checks:** DPS that can damage the enemy (DPS of `immuneDamageType` don't count).
- **Fires when:** that count is `0` or `>= maxDps` (the threshold is inclusive — `maxDps: 3` warns at exactly 3).
- **Message:** 0 → no DPS, will struggle clearing `terms.fights`; otherwise "consists of N DPS — `terms.dpsHeavyNote`" (General: "can work early on, but you will quickly struggle without enough supports"; towers: "too few supports means your damage goes unbuffed, so balance your supports and DPS"; Last Night: "for the highest score, you should balance your supports and DPS amount").
- **Notes:** Last Night uses `maxDps: 11` so the usual 10 supports + 10 DPS team doesn't warn.

#### `support-count` — advice

- **Checks:** number of units with role `"buffer"`.
- **Fires when:** count `< minSupports` (1 normally, 8 in Last Night; the usual Last Night team runs ~10).
- **Message:** team has no / only N support(s); at least `minSupports` recommended, a mostly-DPS team lacks the buffs to make them effective.
- **Notes:** deliberately soft (advice). Overlaps with `dps-count` when a team is DPS-heavy; both can show.

#### `crit-rate-support` — advice

- **Checks:** units with role `"buffer"` and a **team-wide** effect containing `critrate` (`hasCritRateBuff`: case-insensitive substring, tags containing `self` ignored).
- **Fires when:** count `< minCritSupports` (2 normally, 1 in Pride, 4 in Last Night).
- **Message:** "Your team has no / only N Crit Rate support(s)" + `terms.critAdvice`. General / towers: "While it is possible to clear [fights] with N…, M advised for less struggle." Last Night: "At least M are advised to avoid restarting the battle for the highest score."

### Group 4 — Damage buffs vs. damage dealers

#### `missing-atk-amp` — warning

- **Checks:** team-wide effects = every unit's effects except `/self/i`; under `enemyProperty: "neutral"`, `propertyDmgAmp` is also dropped.
  1. **Standard DPS** (DPS without `hpScalingDamage`): physical DPS without any `/phys.*amp/i` → Physical warning; magic DPS without `/magic.*amp/i` → Magic warning.
  2. **HP-scaling DPS**: if present and no `critDmgAmp` / `critRateAmp` / `propertyDmgAmp` / `dmgAmp` / `conditionalDmgAmp` among team-wide effects → HP-scaling warning (lists the units).
- **Message:** one line per warning.
- **Notes:** the team-wide list includes effects on DPS units themselves.

#### `mismatched-support-amp` — warning

- **Checks:** for each unit's non-`self` effects:
  - phys **and** magic amp → flagged only if the team has **neither** physical nor magic standard DPS;
  - phys amp only, no physical standard DPS → flagged; magic amp only, no magic standard DPS → flagged.
- **Message:** one line per unit — provides [type] ATK buff but no standard [type] DPS benefits.
- **Notes:** a dual-type buffer is deliberately not flagged if at least one type benefits.

#### `mixed-damage-type` — warning

- **Disabled in:** Jealousy, Wrath, Pride, Last Night (only General / Desire keep it).
- **Fires when:** DPS include both `physical` and `magic`.
- **Notes:** counts HP-scaling DPS too (rules above don't).

#### `conditional-elemental-support-present` — advice

- **Disabled in:** Last Night (neutral boss).
- **Checks:** units with `propertyDmgAmp`; for each DPS whose `element` is in the advantage table, the enemy element it is strong against.
- **Advantage table:** Fire → Wind, Wind → Water, Water → Fire, Light → Dark, Dark → Light (Neutral has none).
- **Fires when:** a Property buffer exists (informational; fires every time).
- **Message:** per buffer — no DPS can use it, or "only triggers against [elements]" with a per-DPS breakdown and icons.

### Group 5 — Turn order and opening impact

#### `buffer-after-dps` — warning

- **Checks:** for each unit, the earlier units with a strictly **higher** `orderPriority` number (lower number = should act earlier). Slots are 1-based positions in the team.
- **Message:** one short line per out-of-order unit — "**X** (slot 12) acts after **Y** (slot 1) and 10 other units, but should act before them." Only the first 5 are listed, followed by "…and N more units acting too late."
- **Notes:** `Y` is the first unit (earliest slot) that should have come later.

#### `chainers-after-dps` — advice

- **Checks:** for each DPS with base `chains >= mode.chainerOrder.high` (Last Night: 5) — skipping units in `mode.discouragedUnits` — the earlier DPS with base `chains <= chainerOrder.low` (2) **and the same `orderPriority`**.
- **Fires when:** any such pair exists. A mode without `chainerOrder` has nothing to check.
- **Message:** one line per late high-hit DPS (max 5, then "…and N more"): "**X** (slot 12, 6 chains) acts after low-hit **Y** (slot 3) and N other low-hit DPS. High-hit DPS should act first so the chain multiplier stacks before the low-hit nukers."
- **Notes:** complements `buffer-after-dps`, which only orders across `orderPriority` brackets. Base chains are used (no chain reinforcement), same as `high-hit-units`.

#### `turn-one-offensive-impact` — warning

- **Checks (per unit):**
  - *active team amp*: effect ending in `Amp` (not self/barrier/energyguard/evasion/reactive/onhit), **ignoring `propertyDmgAmp` when enemies are neutral**;
  - *active debuff*: only if `debuffsApply`; (chains > 0 or Domain) and vulnerability/defdebuff/mresdebuff (not reactive/onhit);
  - *active support*: amp, debuff, Domain, `critrate`/`critrateAmp`, or `chainreinforcement`.
  - **no-impact** flag: `chains === 0`, no active support, no summon.
  - **summon** flag: any unit with `summon`.
- **Message** (wording uses `terms.turn1On`): no-impact (with a variant when the unit's only offensive effect is a Property buff against a neutral enemy); preemptive summon (dilutes SP where SP exists, otherwise "no direct impact"); active summon (can't act immediately).
- **Notes:** this also catches useless units in Last Night (taunt tanks, defensive / SP-regen / barrier supports): they have no hits and only excluded effect types (`self`, `barrier`, `energyguard`, `evasion`, non-`Amp` tags), so they count as "no impact". A taunt or preemptive unit that *does* land hits or give an offensive buff is not flagged.

### Group 6 — AoE profile

Both rules use `getAoeProfile`: *Big* = `bigaoe`/`largeaoe`; *Small* = `smallaoe`/`lowaoe`/`singletarget`, over **all** units' effects (not only DPS).

#### `mixed-aoe-profile` — warning

- **Disabled in:** all towers (Desire, Jealousy, Wrath, Pride) and Last Night. Active in General only.
- **Fires when:** Big and Small AoE are both present.
- **Message:** team mixes Big AOE and Low AOE attackers; can lead to inconsistent clears.

#### `solo-target-only-team` — warning

- **Fires when:** the mode has no solo bosses (`hasSoloBosses: false`, i.e. all towers) and the team has Small / single-target AoE damage but **no Medium and no Big** AoE. Any mix with Medium or Big AoE stays silent.
- **Message:** your team only has concentrated (Small / single-target) damage, but [mode] fights always have several enemies; add Medium or Big AoE attackers.
- **Notes:** this is the tower counterpart of `aoe-specialization-focus`. A team with no AoE-tagged units at all stays silent.

#### `aoe-specialization-focus` — advice

- **Silent in:** modes without solo bosses (towers use `solo-target-only-team`); disabled in Last Night (1 tile).
- **Result:** both kinds of AoE → silent (`mixed-aoe-profile` covers it); only Small → "boss"; only Big → "mob-wave"; neither → silent. Medium AoE is not counted on either side.
- **Message:** "boss" → best for single-target / boss encounters, may struggle with regular fights; "mob-wave" → ideal for AoE fights, may lack single-target burst against high-HP bosses.

---

### Group 7 — Skill interactions

#### `multiple-domains` — warning
Fires when 2+ units have `domain`. Only one Domain can be active; the latest overwrites the earlier.

#### `fixed-damage-pure-dps` — warning
Units whose `role` is **exactly** `["DPS"]` and that have `fixedDamage`. Fixed damage can't crit, so it doesn't scale with Crit buffs.

#### `focus-fire-tactical-note` — advice

- **Disabled in:** Last Night (single boss: nothing to redirect).
- **Checks:** units with `focusFire`. Always informational.
- **Message:** `hasSoloBosses` modes (General, Desire): no effect vs a single boss, redirects AoE in multi-target fights. Towers (Jealousy, Wrath, Pride): it redirects AoE patterns to that enemy, so wide-coverage attacks lose their spread.

---

### Group 8 — Character-specific (driven by tables at the top of `rules.mjs`)

#### `conditional-chain-threshold` — warning

- **Driven by:** the `CHAIN_THRESHOLD_UNITS` table at the top of `rules.mjs` (`{ mode: "max" | "min", limit, message }` per unit id).
- **Checks:** with chains from [`calculateUnitChains`](#6-shared-helpers), sums the chains of units acting **after** each listed unit:
  - `mode: "max"` → flagged when the sum is **> limit**. `beachside_angel_teresse`: buff works at ≤ 5 chains, `limit: 6` (the 6th subsequent hit lands on 5 chains, the 7th on 6).
  - `mode: "min"` → flagged when the sum is **< limit**. `onsen_manager_liberta`: needs a target with ≥ 10 chains (also flagged when she acts last).
- **Message:** the entry's own `message(unit, chains)`.
- **Notes:** units listed in `mode.discouragedUnits` are skipped (already reported by `discouraged-unit`). Adding a conditional-chain buffer = adding a table entry.

#### `sunny-inn-helena-last` — warning

- **Checks:** `sunny_inn_hand_helena` (`SUNNY_INN_HELENA_ID`), and strictly the **unit acting immediately after her**.
- **Fires when:** she acts last, or the next unit is not a DPS (it would absorb her single-target Augmentation, e.g. a hitting support).
- **Message:** she acts last → "no ally acting after her… wasted unless placed immediately before a DPS"; next unit isn't a DPS → "followed by **[unit]**, who is not a DPS, so her Augmentation is absorbed by them instead".

#### `budget-buffer-upgrade-advice` — advice

- **Driven by:** the `BUDGET_BUFFER_SWAPS` table at the top of `rules.mjs` (`{ id, maxDupe, replacement, excludeIfIncludes }`).
- **Checks:** the unit with that `id` is on the team, its upgrade level (`dupe ?? plus ?? upgradeLevel ?? 0`) is `<= maxDupe`, and no team unit's id contains `excludeIfIncludes`.

| Low-investment unit (id) | Suggested replacement | Blocked if a team id contains |
|---|---|---|
| `b_rank_idol_helena` | Hand of Salvation Elpis | `elpis` |
| `dark_saintess_liberta` | Arines | `arines` |
| `medical_club_teresse` | Kind Student Samay | `kind_student_samay` |

- **Message:** per suggestion — unit is at low upgrade (+0 / +1); replacing her with a maxed replacement is an upgrade.
- **Notes:** the message assumes the replacement is maxed and hardcodes "her".

---

## 6. Shared helpers

| Helper | What it does |
|---|---|
| `PROPERTY_ADVANTAGE` | Element → element it is strong against. |
| `ELEMENT_ICON_MAP`, `renderElementIcon(el)` | Element → icon `<img>` (`""` if unknown). |
| `isDps(u)`, `isBuffer(u)` | `role` includes `"DPS"` / `"buffer"`. |
| `effectsOf(u)`, `hasEffect(u, pattern)` | **All effect matching goes through these.** A string pattern is an exact, case-sensitive tag match; a RegExp is tested against each tag. |
| `isTeamEffect(e)`, `teamEffects(u)` | Team-wide effects only: tags containing `self` are dropped. |
| `hasPhysAmp(u)`, `hasMagicAmp(u)`, `hasCritRateBuff(u)` | Team-wide `phys.*amp` / `magic.*amp` / `critrate` (case-insensitive) effects. |
| `scalesWithHp`, `hasPropertyAmp`, `hasFixedDamage`, `hasFocusFire` | Exact tags `hpScalingDamage`, `propertyDmgAmp`, `fixedDamage`, `focusFire`. |
| `isDomain`, `isSummon`, `isPreemptive` | `^domain$`, `^summon$`, `^preemptive$` (case-insensitive). |
| `hasTeamChainReinforcement`, `hasSelfChainReinforcement` | `^chainreinforcement$` / `^chainreinforcementself`. |
| `isActiveTeamAmpTag(e, neutral)`, `isDebuffTag(e)`, `isOpeningSupportTag(e)` | Tag-level predicates for the opening-impact check (`turn-one-…`). `isOpeningSupportTag` matches crit rate **exactly** (`^critrate(amp)?$`), unlike `hasCritRateBuff`, on purpose. |
| `isBigAoeTag(e)`, `isMediumAoeTag(e)`, `isSmallAoeTag(e)` | `bigAOE` / `mediumAOE` / `smallAOE` (plus legacy `largeaoe`, `lowaoe`, `singletarget`), case-insensitive. |
| `UNIVERSAL_AMP_TAGS` | Amps that also help HP-scaling DPS (`missing-atk-amp`). |
| `CHAIN_THRESHOLD_UNITS`, `BUDGET_BUFFER_SWAPS`, `SUNNY_INN_HELENA_ID` | Character data for Group 8 (see [§5](#5-rule-details)). |
| `damagingDps(team, mode)` | DPS that can damage the enemy (`mode.immuneDamageType` excluded). |
| `names(list)` | `<strong>A</strong>, <strong>B</strong>`. |
| `getUniqueKey(unit, mode)` | `null` if the mode has no `uniqueBy`; `unit.id` for `"id"`; `character \|\| id` for `"character"`. **Exported** and used by `teambuild.mjs`. |
| `getAoeProfile(team)` | `{ hasBigAOE, hasMediumAOE, hasSmallAOE }`. |
| `calculateUnitChains(team)` | `chains × (1 + teamReinforcements + selfReinforce)` per unit; team reinforcements accumulate, **including the unit's own**; `chainreinforcementself*` only boosts that unit. |

---

## 7. Known quirks and open questions

### Open

- **Preemptive units without a summon** are only flagged when they have no hits and no offensive buff.
- **Role names:** `support-count` and `crit-rate-support` treat role `"buffer"` as "support" (the roster uses both `support` and `buffer`; every unit with a team crit-rate or ATK buff has both).
- `mixed-damage-type` counts HP-scaling DPS; `missing-atk-amp` / `mismatched-support-amp` don't.
- **`critRate` tag:** two units carry a plain `critRate` tag (not `critRateAmp`). The opening-impact check counts it, but the HP-scaling amp list (`UNIVERSAL_AMP_TAGS`) does not. Add it there if it is a real team crit buff.
- **Minor:** `maxDps` is a warn-at threshold (inclusive), not a maximum. `multiple-domains` reads "A and B and C" with 3+ (only 2 Domain units exist today).

### Resolved

- **Tower wording / Tower of Desire:** all towers share the tower wording and facts (`TOWER`); only General keeps "can work early on…".
- **Solo-target teams in towers:** `solo-target-only-team` (warning) fires only for teams with Small / single-target damage and no Medium or Big AoE; mixed teams stay silent (`mixed-aoe-profile` is off in towers).
- **Inconsistent effect matching:** every effect check goes through the helpers in [§6](#6-shared-helpers). Two differences remain **on purpose**: crit rate is matched by substring for support counting (`hasCritRateBuff`) but exactly for opening impact (`isOpeningSupportTag`); and "offensive contribution" for opening impact is a different question from "does this unit buff Phys / Magic ATK".
- **Character logic inline:** Group 8 reads `CHAIN_THRESHOLD_UNITS` and `BUDGET_BUFFER_SWAPS`.
- **High-hit chainers before low-chain DPS in Last Night:** `chainers-after-dps`.
- **`minSupports` 8 vs ~10:** intentional breathing room.

### Data audit (`character-summary.json`, 191 units)

Checked against the rules; the optional data tests in `team-evaluator.test.mjs` re-run these checks (`CHARACTER_SUMMARY=… node --test`).

- **Fixed:** the Last Night id `sacred_justia` does not exist; the unit is `reclaimed_destiny_sacred_justia`.
- **Confirmed:** all other ids used by the rules and modes exist, including `celebrity_bunny_loen`, `fallen_wings_olivier`, `new_hire_nebris` and `pure_white_blessing_refithea` (display names match); the effect tags the rules look for exist (`selfHpConsumption`, `focusFire`, `summon`, `preemptive`, `domain`, `propertyDmgAmp`, `chainReinforcement[Self]`, `physAttackAmp`, `magicAttackAmp`, `critRate[Amp]`, `smallAOE` / `mediumAOE` / `bigAOE`, …).
- **Roles in use:** `DPS`, `buffer`, `support`, `debuffer`, `chainer`, `tank`. All 6 units with a team crit-rate buff and all units with team Phys / Magic ATK or Property DMG buffs have role `buffer`. The 5 units with `critRateSelfAmp` are DPS, so ignoring self crit tags changes nothing for real teams.
- **Last Night "no impact" check:** 20 of the 46 non-DPS units are flagged (tanks and other units with no hits and no offensive buff). Every taunt / preemptive-only unit is a tank with no hits, so the generic check covers them; the 3 summoners are flagged as summons.
- **Pride high-hit (≥ 4 chains):** 43 of 191 units (38 DPS) qualify, i.e. about 22 % of the roster.
- **AoE tags:** each DPS has exactly one of `smallAOE` / `mediumAOE` / `bigAOE` (9 DPS have none), which is why `solo-target-only-team` treats Medium as AoE coverage.
- **Data to clean (does not break the rules):**
  - `dj_venaka` has `damageType` as the string `"null"` (everyone else uses a real `null`).
  - `haggard_delinquent_emma` and `pool_party_justia` are DPS without a `damageType`, so ATK-buff and immune-damage checks cannot see them.
  - `daydream_bunny_morpeah` has the effect tag `DPS` (a role name).
  - Tag case is inconsistent: `critDMGSelfAmp` vs `critDmgSelfAmp`, `Bleed` capitalised.

### Slot numbers in the UI

Messages refer to "slot N". Cells carry `data-slot="N"`; the badge CSS is in place:

```css
.cell { position: relative; }
.cell::before {
  content: attr(data-slot);
  position: absolute; top: 2px; left: 4px; z-index: 1;
  font-size: 0.7rem; font-weight: 700; opacity: 0.8;
}
```

### `teambuild.mjs` leftovers

- Fixed: the stray `...` attribute on the SP bar.
- Left as is on purpose: the "No warnings triggered." branch is unreachable today but harmless as a safety net; the team must be completely filled before anything is evaluated (20 slots in Last Night).

---

## 8. Recipes

### Tests

`node --test` runs `team-evaluator.test.mjs` (structure, engine, one fire / silent case per rule, wording per mode). Add a case there with every new rule or mode. With `CHARACTER_SUMMARY=path/to/character-summary.json` it also checks the real roster (ids, tags, roles) and fuzzes random real teams.

### Update checklist (keep this doc in sync)
After any change: update §2 (mode table / who-reads-what), §3 (matrix), §5 (rule details), and add a line to §9.

### Adapting an existing rule to a new mode

1. Find the rule in [§3](#3-rule--mode-matrix). Every rule runs in every mode unless the mode disables it.
2. Look for hardcoded assumptions: team size, SP, "Turn 1" wording, thresholds.
3. Drive differences from **mode facts / numbers** (add a field to `BASE`, override per mode, read via `ctx.mode`), not from mode ids inside the rule.
4. Wording that differs per mode comes from `ctx.mode.terms` (`turn1`, `turn1On`, `fights`, `dpsHeavyNote`, `critAdvice`). Add a term if a message needs a new phrase (BASE holds the default); modes override with `{ ...BASE.terms, key: … }`. Facts such as `hasSoloBosses` can pick between two wordings.
5. To switch a rule off for a mode: add its id to that mode's `disable`. That is the only switch.

### Adding a new rule

Put it in the group it belongs to in `rules.mjs` (or add a new group array and spread it into `rules`).

```js
{
  id: "my-new-rule",                       // unique, kebab-case
  severity: "warning",                     // "error" | "warning" | "advice"
  check: (team, ctx) => team.filter((u) => (u.effects || []).includes("someTag")),
  fire: (result, ctx) => result.length > 0,
  message: (result, ctx) =>
    result.map((u) => `<strong>${u.name}</strong> …explanation…`) // string or string[]
}
```

Checklist:

- [ ] `u.role || []` / `u.effects || []` — either can be missing.
- [ ] `team` is in acting order; use index/`slice` for order logic.
- [ ] Which modes must list it in `disable`? Think about Last Night (20 units, no SP, neutral, debuff-immune). Add it to those modes' `disable`, and to the table in [§1](#one-way-to-turn-a-rule-off) if it assumes a mode fact.
- [ ] Severity: *error* = invalid, *warning* = likely bad, *advice* = optional.
- [ ] Return an array of messages if several units can trigger separately; keep each line short (name + slot) and cap long lists.
- [ ] Mode-dependent wording → `ctx.mode.terms`, not literals.
- [ ] Match effect tags through the helpers (`hasEffect`, `teamEffects`, …); add a named predicate there instead of an inline regex ([§6](#6-shared-helpers)).
- [ ] Character-specific logic goes in a data table at the top of `rules.mjs` (see `CHAIN_THRESHOLD_UNITS`), not in `if (unit.id === …)` branches.
- [ ] Update §3, §5, §9 of this doc.

### Adding a new mode

1. Add `{ ...BASE, id, label, ...overrides }` to `MODES`.
2. Set explicit values wherever the mode differs: `teamSize`, `uniqueBy`, `usesSP`/`startingSP`, `usesPotentials`, `maxDps`, `minSupports`, `minCritSupports`, `enemyProperty`, `debuffsApply`, `discouragedUnits`, `terms` (all three keys).
3. Walk the [matrix](#3-rule--mode-matrix) and the table in [§1](#one-way-to-turn-a-rule-off): put every rule the mode doesn't want in `disable`.
3b. Add the mode's own requirements as **data** (`floors`, `immuneDamageType`, `minTotalChains`, `highHitCount`, `discouragedUnits`, `discouragedEffects`, `preferredUnits`); no rule changes needed.
4. Check the UI behaviour: the team must be full to be evaluated; the beginner preset fills at most 5 slots and clears the rest.

---

## 9. Change log

**2.0 prep: data audit, towers, starter button, tests**

- **Data audit against `character-summary.json`:** fixed the Last Night id `sacred_justia` → `reclaimed_destiny_sacred_justia`; everything else matched. Findings are recorded in §7.
- **All towers share one definition** (`TOWER`): Tower of Desire now uses the tower wording and `hasSoloBosses: false` like Pride, Jealousy and Wrath; `mixed-aoe-profile` is off in every tower.
- **New `solo-target-only-team`** (warning, towers): a team with Small / single-target damage only is flagged; any mix with Medium or Big AoE is silent. `aoe-specialization-focus` now speaks only in modes with solo bosses (General).
- **Starter team button** is shown only in Stages / Events (`mode.starterTeam`); hidden and inert elsewhere.
- **Tests:** added `team-evaluator.test.mjs` (`node --test`), including optional real-roster checks. `rules.mjs` now also exports the character tables for the tests.
- `teambuild.mjs`: removed the stray `...` attribute on the SP bar.

**Helper + table refactor, Helena fix, chainer ordering**

- **`sunny-inn-helena-last`** now checks strictly the unit acting right after Helena: it fires if she acts last or that unit isn't a DPS (a hitting support would absorb the Augmentation). Two message variants.
- **New `chainers-after-dps`** (advice, Last Night): a high-hit DPS (base chains ≥ 5) acting after a low-hit DPS (≤ 2) of the same `orderPriority`. It is driven by a new mode setting `chainerOrder` (`null` elsewhere) instead of piggy-backing on `minTotalChains`, and skips units in `discouragedUnits` (this covers Teresse in Last Night) instead of hardcoding her id.
- **Effect predicates centralised** (`hasEffect`, `teamEffects`, `hasPhysAmp`, `hasMagicAmp`, `hasCritRateBuff`, `isDomain`, `isSummon`, … see §6); every rule uses them. **Behaviour change:** `crit-rate-support` now ignores crit-rate effects whose tag contains `self` (only team-wide crit buffs count as a "support"). Everything else is unchanged (checked against the previous version on random teams in all modes).
- **Character rules are data-driven:** `CHAIN_THRESHOLD_UNITS` (Teresse, Liberta) and `BUDGET_BUFFER_SWAPS`; rule messages are unchanged.

**Hit count, tower AoE advice, Focus Fire in Last Night**

- `high-hit-units` uses the unit's base `chains` again (not a separate hits field, and not the reinforced total), threshold 4 in Pride.
- `aoe-specialization-focus` in modes without solo bosses (Jealousy, Wrath, Pride): concentrated / single-target teams are flagged ("fights always have several enemies"), wide-coverage teams are silent.
- `focus-fire-tactical-note` is now **disabled in Last Night** (single boss, nothing to redirect). Previously it still printed the generic "zero impact in single-target boss fights" note there.

**Pride / towers / Last Night tuning**

- Pride: HP-sacrifice tag set to `selfHpConsumption`; `high-hit-units` threshold 4 (briefly read a separate hits field; reverted to base chains, see the entry above); `minCritSupports` 2 → 1.
- New mode fact `hasSoloBosses` (false for Jealousy, Wrath, Pride): the Focus Fire note no longer mentions solo bosses there. Focus Fire is no longer treated as a debuff in Last Night (it is a status effect); its note uses the normal solo-boss wording.
- New `terms.dpsHeavyNote` and `terms.critAdvice`: towers drop "can work early on…"; Last Night says "for the highest score, you should balance your supports and DPS amount" and "At least 4 are advised to avoid restarting the battle for the highest score". General and Desire wording is unchanged.
- `terms` overrides now spread `...BASE.terms`. Confirmed: Last Night ids (`new_hire_nebris`, `pure_white_blessing_refithea`) and `minTotalChains: 50`.

**Mode requirements from `rules.txt`**

- New group "Mode requirements" (data-driven, silent without data): `immune-damage-dps`, `floor-property-fit`, `low-chain-team`, `preferred-units`, `discouraged-skills`, `high-hit-units`; `discouraged-unit` moved into it. New mode data: `immuneDamageType`, `floors`, `minTotalChains`, `highHitCount`, `discouragedEffects`, `preferredUnits`.
- **Last Night:** `minTotalChains: 50`, preferred units, Beachside Angel Teresse added to `discouragedUnits`; `conditional-chain-threshold` skips discouraged units so she is reported once.
- **Tower of Pride:** six-floor property fit, HP-sacrifice and high-hit advice (tag and thresholds were placeholders at the time; see the next entry); existing disables kept.
- **Tower of Jealousy / Wrath:** `immuneDamageType` magic / physical; DPS of that type are ignored by `dps-count`, `missing-atk-amp`, `mismatched-support-amp` and reported by `immune-damage-dps`; `mixed-damage-type` disabled.
- Groups renumbered (1 Validity, 2 Mode requirements, 3 Composition, 4 Damage buffs, 5 Turn order, 6 AoE, 7 Skills, 8 Characters).

**One switch, less noise**

- **`mode.disable` is now the only way to turn a rule off.** Removed `appliesWhen` from every rule, the `rule.modes` option from the engine, and the `damageMixWarning` / `damageAoEWarning` flags (plus the "0 = off" thresholds). Pride disables `mixed-damage-type` + `mixed-aoe-profile`; Last Night disables `sp-economy-exact`, `conditional-elemental-support-present`, `mixed-damage-type`, `mixed-aoe-profile`, `aoe-specialization-focus` (same behaviour as before). The engine warns about unknown ids in `disable`; `sp-economy-exact` stays silent when `startingSP` isn't a number.
- **`neutral-boss-property-buff` merged into `turn-one-offensive-impact`** (removed the rule and the `isOffensiveTeamBuff` helper): both fired for the same unit. The no-impact message now explains the Property-buff case. Side effect: a unit that lands hits and also carries a Property buff is no longer reported against neutral bosses.
- **`buffer-after-dps` rewritten**: one short line per out-of-order unit with slot numbers ("X (slot 12) acts after Y (slot 1) and N other units, but should act before them"), capped at 5 lines plus a "…and N more" line. Cells now carry `data-slot` for a CSS slot badge.
- Last Night `minCritSupports` 2 → 4.

**Last Night follow-up**

- Dropped the short-lived `ineffective-skills` rule / `ineffectiveEffects` setting: `turn-one-offensive-impact` already covers summons, taunt tanks and defensive / SP-regen / barrier supports (Last Night behaves like a Turn 1 simulator). Summons are flagged in every mode again; the preemptive-summon wording has a no-SP variant.
- New rule `support-count` (advice) reads `minSupports` (role `"buffer"`); previously the setting was unused.
- Last Night: `maxDps` 10 → 11 (the usual 10 supports + 10 DPS team no longer warns), `disable: ["aoe-specialization-focus"]`, unit ids in `discouragedUnits` confirmed.
- Corrected docs: `orderPriority` **lower = acts earlier** (the rule flags a unit acting after a higher-numbered one); the "Higher = earlier" wording in the previous version was wrong.

**Last Night semantics pass**

- New mode setting `debuffsApply` (true; **false** in Last Night = boss immune to debuffs). Debuffs no longer count as offensive contribution in `turn-one-offensive-impact` and `neutral-boss-property-buff` (`isOffensiveTeamBuff` now takes the mode); `focus-fire-tactical-note` says Focus Fire has no effect when debuffs don't apply; the "no impact" text only mentions debuffs where they apply.
- New data-driven rule `discouraged-unit` (mode setting `discouragedUnits`); Last Night lists Sacred Justia / Celebrity Bunny Loen / Fallen Wings Olivier.
- Added "Last Night: how its mechanics map to the rules" under §3.

**Mode-consistency pass + grouping**

- Rules regrouped into 7 themed arrays; one-line comment per rule; consistent formatting. Rule logic otherwise unchanged (verified against the previous version on thousands of random teams across all modes).
- `duplicate-character` → **`duplicate-unit`**: now honours `uniqueBy: "id"` (Last Night), lists the colliding costumes, and uses the shared `getUniqueKey()` (also used by the UI picker/randomize).
- **`mixed-aoe-profile` is now active** (`damageAoEWarning: true` in `BASE`; it was `undefined` everywhere). It now also recognises `singletarget`, matching `aoe-specialization-focus` — previously a Big + single-target team got neither message.
- `turn-one-offensive-impact`: wording via `terms.turn1On`; `propertyDmgAmp` doesn't count as an active amp vs neutral enemies; preemptive summons only flagged where `usesSP`.
- `crit-rate-support` reads `minCritSupports` (0 = off) and uses `terms.fights`.
- `dps-count` uses `terms.fights`; `sp-economy-exact` drops the "SP potentials" hint when `usesPotentials` is false and uses `terms.turn1On`.
- Engine all-clear text: "All requirements for {turn1} are fully met…" (was "All the run requirements…" in Last Night).
- Removed unused `uniqueCharacters`; added `terms.turn1On`; documented every mode setting in `modes.mjs`.
- `teambuild.mjs`: SP bar uses the same potentials as evaluation; randomize works for modes without `uniqueBy`; beginner preset clears remaining slots.
- Text fixes: "clean" → "clear", "adviced" → "advised", "lack of few supports" → "without enough supports".
