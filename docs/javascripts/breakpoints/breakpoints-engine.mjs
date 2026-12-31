// Pure logic for the costume breakpoints page (no DOM) — shared by the page and the tests.

export const MAX_DUPE = 5;
export const TIERS = ['key', 'good', 'minor'];
export const DEFAULT_NOTE = 'As baseline for further upgrades';

// {} or missing          -> 'unreviewed'
// { breakpoints: [] }    -> 'baseline'  (reviewed, nothing worth chasing)
// { breakpoints: [...] } -> 'reviewed'
export function statusOf(entry) {
  if (!entry || !Array.isArray(entry.breakpoints)) return 'unreviewed';
  return entry.breakpoints.length ? 'reviewed' : 'baseline';
}

// Lets old HTML entities in the data still render as arrows.
export function cleanText(s) {
  return String(s).replace(/&rarr;/g, '⟶').replace(/\s+/g, ' ').trim();
}

export function viewModel(entry) {
  const status = statusOf(entry);
  const breakpoints = status === 'reviewed'
    ? [...entry.breakpoints]
        .sort((a, b) => a.dupe - b.dupe)
        .map(b => ({
          dupe: b.dupe,
          tier: TIERS.includes(b.tier) ? b.tier : 'minor',
          effects: (b.effects || []).map(cleanText),
          note: b.note ? cleanText(b.note) : null,
        }))
    : [];
  const note = entry?.note ? cleanText(entry.note) : status === 'baseline' ? DEFAULT_NOTE : null;
  return { status, breakpoints, note };
}

// ADJUST HERE if character-summary.json uses other field names.
// Accepts either an object keyed by costume id or an array of entries with `id`.
export function normalizeSummary(summary) {
  const rows = Array.isArray(summary)
    ? summary.map(e => [e.id, e])
    : Object.entries(summary);
  return rows.map(([id, e]) => ({
    id,
    name: e.name ?? e.costume ?? prettify(id),
    character: e.character ?? e.characterName ?? '',
    image: e.image ?? e.portrait ?? null,
    limited: e.limited === true,
  }));
}

function prettify(id) {
  return id.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

export function validate(bpData, costumeIds) {
  const known = new Set(costumeIds);
  const errors = [];
  const unknown = Object.keys(bpData).filter(id => !known.has(id));
  const unreviewed = costumeIds.filter(id => statusOf(bpData[id]) === 'unreviewed');

  for (const [id, entry] of Object.entries(bpData)) {
    if (statusOf(entry) !== 'reviewed') continue;
    const seen = new Set();
    entry.breakpoints.forEach((b, i) => {
      const at = `${id} breakpoint #${i + 1}`;
      if (!Number.isInteger(b.dupe) || b.dupe < 0 || b.dupe > MAX_DUPE) errors.push(`${at}: dupe must be 0-${MAX_DUPE}`);
      if (seen.has(b.dupe)) errors.push(`${at}: duplicate dupe +${b.dupe}`);
      seen.add(b.dupe);
      if (!TIERS.includes(b.tier)) errors.push(`${at}: tier must be one of ${TIERS.join(', ')}`);
      if (!Array.isArray(b.effects) || !b.effects.length || b.effects.some(e => typeof e !== 'string' || !e.trim()))
        errors.push(`${at}: effects must be a non-empty list of text`);
    });
  }
  return { errors, unknown, unreviewed };
}
