const DATA_DIR = new URL('../assets/data/', import.meta.url);
const TORSO_DIR = new URL('../assets/images/character-illustration/torso/', import.meta.url);

export const formatName = id =>
  String(id || '')
    .split('_')
    .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');

let rawDataPromise = null;

function loadRawCatalogData() {
  if (!rawDataPromise) {
    rawDataPromise = Promise.all([
      fetch(new URL('character-summary.json', DATA_DIR)).then(r => {
        if (!r.ok) throw new Error(`character-summary.json: ${r.status}`);
        return r.json();
      }),
      fetch(new URL('char-assets.json', DATA_DIR)).then(r => {
        if (!r.ok) throw new Error(`char-assets.json: ${r.status}`);
        return r.json();
      }),
    ]).catch(err => {
      rawDataPromise = null;
      throw err;
    });
  }
  return rawDataPromise;
}

/**
 * Loads normalized costume entries from character-summary.json + char-assets.json.
 * Preserves all raw fields (character, role, element, effects, etc.) for Team Builder / Gear Finder.
 */
export async function loadCostumeCatalog() {
  const [summary, charAssets] = await loadRawCatalogData();
  const torsoById = new Map(charAssets.map(a => [a.id, a.torso]));
  const rows = Array.isArray(summary)
    ? summary.map(e => [e.id, e])
    : Object.entries(summary);

  return rows
    .map(([id, e]) => {
      const torso = torsoById.get(id);
      const image = torso ? `${torso}.avif` : (e.image ?? e.portrait ?? null);
      const character = e.character ?? e.characterName ?? '';
      const characterName = formatName(character);
      const name = e.name ?? e.costume ?? formatName(id);
      return {
        ...e,
        id,
        name,
        character,
        characterName,
        image,
        imageUrl: image ? new URL(image, TORSO_DIR).href : '',
        limited: e.limited === true,
        tooltip: characterName ? `${name} — ${characterName}` : name,
        searchText: `${name} ${characterName} ${character} ${id}`.toLowerCase(),
      };
    })
    .sort((a, b) => a.characterName.localeCompare(b.characterName) || a.name.localeCompare(b.name));
}

/**
 * Loads character-grouped entries (each containing its costumes and primary torso image).
 */
export async function loadCharacterCatalog(characterMeta = {}) {
  const [summary, charAssets] = await loadRawCatalogData();
  const torsoById = new Map(charAssets.map(a => [a.id, a.torso]));
  const rows = Array.isArray(summary)
    ? summary
    : Object.entries(summary).map(([id, e]) => ({ id, ...e }));

  const roster = new Map();
  for (const raw of rows) {
    const charId = raw.character ?? raw.characterName;
    if (!charId) continue;

    const torso = torsoById.get(raw.id);
    const image = torso ? `${torso}.avif` : (raw.image ?? raw.portrait ?? null);
    const imageUrl = image ? new URL(image, TORSO_DIR).href : '';
    const costumeName = raw.name ?? raw.costume ?? formatName(raw.id);

    if (!roster.has(charId)) {
      const displayName = characterMeta?.[charId]?.name || formatName(charId);
      roster.set(charId, {
        id: charId,
        name: displayName,
        costumes: [],
        imageUrl: '',
        tooltip: displayName,
        searchText: '',
      });
    }

    const entry = roster.get(charId);
    entry.costumes.push({
      ...raw,
      name: costumeName,
      image,
      imageUrl,
    });
    if (!entry.imageUrl && imageUrl) entry.imageUrl = imageUrl;
  }

  for (const entry of roster.values()) {
    const costumeTokens = entry.costumes.map(c => `${c.name} ${c.id}`).join(' ');
    entry.searchText = `${entry.name} ${entry.id} ${costumeTokens}`.toLowerCase();
  }

  return [...roster.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function makeNoImgTile() {
  const fallback = document.createElement('span');
  fallback.className = 'bd2-picker__noimg';
  fallback.textContent = '?';
  return fallback;
}

export function createCostumePicker({
  mode = 'costumes',
  items: providedItems = null,
  costumes: legacyCostumes = null,
  characterMeta = {},
  onSelect,
  filter = null,
  isDisabled = null,
  placeholder,
  ariaLabel,
  emptyText,
}) {
  const isCharMode = mode === 'characters';
  const resolvedPlaceholder = placeholder ?? (isCharMode ? 'Search character or costume…' : 'Search costume or character…');
  const resolvedAriaLabel = ariaLabel ?? (isCharMode ? 'Choose a character' : 'Choose a costume');
  const resolvedEmptyText = emptyText ?? (isCharMode ? 'No characters match that search.' : 'No costumes match that search.');

  const dlg = document.createElement('dialog');
  dlg.className = 'bd2-picker';
  dlg.setAttribute('aria-label', resolvedAriaLabel);

  const bar = document.createElement('div');
  bar.className = 'bd2-picker__bar';

  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'bd2-picker__search';
  search.placeholder = resolvedPlaceholder;
  search.setAttribute('aria-label', resolvedPlaceholder);
  search.autocomplete = 'off';

  const count = document.createElement('span');
  count.className = 'bd2-picker__count';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'bd2-picker__close';
  close.textContent = 'Close';

  bar.append(search, count, close);

  const body = document.createElement('div');
  body.className = 'bd2-picker__body';

  const grid = document.createElement('div');
  grid.className = 'bd2-picker__grid';

  const empty = document.createElement('p');
  empty.className = 'bd2-picker__empty';
  empty.textContent = resolvedEmptyText;
  empty.hidden = true;

  body.append(grid, empty);
  dlg.append(bar, body);

  grid.addEventListener('error', e => {
    if (e.target.tagName === 'IMG') e.target.replaceWith(makeNoImgTile());
  }, true);

  let itemNodes = [];
  let initialized = false;

  function populate(rawList) {
    const list = filter ? rawList.filter(filter) : rawList;
    grid.replaceChildren();
    itemNodes = list.map(entry => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bd2-picker__item';
      btn.title = entry.tooltip || entry.name;
      btn.dataset.q = entry.searchText || `${entry.name} ${entry.characterName || ''} ${entry.character || ''} ${entry.id}`.toLowerCase();

      const frame = document.createElement('span');
      frame.className = 'bd2-picker__frame';

      if (entry.imageUrl) {
        const img = document.createElement('img');
        img.className = 'bd2-picker__img';
        img.src = entry.imageUrl;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.draggable = false;
        frame.append(img);
      } else {
        frame.append(makeNoImgTile());
      }

      const badge = document.createElement('span');
      badge.className = 'bd2-picker__badge';
      badge.hidden = true;
      frame.append(badge);

      const label = document.createElement('span');
      label.className = 'bd2-picker__name';
      label.textContent = entry.name;

      btn.append(frame, label);
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        dlg.close();
        onSelect(entry);
      });

      grid.append(btn);
      return { btn, badge, entry };
    });
    initialized = true;
  }

  const initialSource = providedItems ?? legacyCostumes;
  const readyPromise = initialSource
    ? (populate(initialSource), Promise.resolve())
    : (isCharMode ? loadCharacterCatalog(characterMeta) : loadCostumeCatalog()).then(populate).catch(err => {
    empty.textContent = `Couldn't load costumes (${err.message}).`;
    empty.hidden = false;
    initialized = true;
  });

  const applyFilter = () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const node of itemNodes) {
        const hit = !q || node.btn.dataset.q.includes(q);
        if (node.btn.hidden === hit) node.btn.hidden = !hit;
        if (hit) shown++;
    }
    count.textContent = q ? `${shown} / ${itemNodes.length}` : `${itemNodes.length}`;
    empty.hidden = shown > 0;
  };

  search.addEventListener('input', applyFilter);
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const first = itemNodes.find(node => !node.btn.hidden && !node.btn.disabled);
      if (first) {
        e.preventDefault();
        dlg.close();
        onSelect(first.entry);
      }
    }
  });

  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => {
    if (e.target === dlg) dlg.close();
  });

  const open = async () => {
    if (!initialized) await readyPromise;
    for (const node of itemNodes) {
      const res = isDisabled ? isDisabled(node.entry) : false;
      const disabled = Boolean(typeof res === 'object' ? res?.disabled : res);
      const badgeText = typeof res === 'object' ? res?.badge : '';
      node.btn.disabled = disabled;
      node.btn.classList.toggle('is-disabled', disabled);
      node.badge.textContent = badgeText || '';
      node.badge.hidden = !disabled || !badgeText;
      node.btn.title = (typeof res === 'object' && res?.title) || node.entry.tooltip || node.entry.name;
    }
    search.value = '';
    applyFilter();
    body.scrollTop = 0;
    dlg.showModal();
    search.focus();
  };

  return { element: dlg, open, close: () => dlg.close() };
}