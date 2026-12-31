import { MAX_DUPE, viewModel } from './breakpoints-engine.mjs';
import { createCostumePicker, loadCostumeCatalog } from '../costume-picker.mjs';

const BP_DATA_URL = new URL('../../assets/data/costume-breakpoints.json', import.meta.url);
const UPGRADES = new URL('../../assets/images/icons/upgrades/', import.meta.url);
const MINOR_KEY = 'bp-show-minor';

const upgradeIcon = d => new URL(`upgrade_${d}.avif`, UPGRADES).href;
const TIER_LABEL = { key: 'Key', good: 'Good', minor: 'Minor' };

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const img = (src, cls, alt = '') => {
  const i = el('img', cls);
  i.src = src;
  i.alt = alt;
  i.loading = 'lazy';
  i.decoding = 'async';
  return i;
};

function renderEffectText(container, text) {
  const match = text.match(/^(.*?)(\[\s*[^[\]]+?\s*\])(.*)$/);
  if (!match) {
    container.textContent = text;
    return;
  }
  const [, before, delta, after] = match;
  if (before) container.append(document.createTextNode(before));
  container.append(el('span', 'bp-delta', delta));
  if (after) container.append(document.createTextNode(after));
}

async function init(root) {
  root.dataset.ready = '1';
  root.textContent = 'Loading costumes…';

  let costumes, bpData;
  try {
    [costumes, bpData] = await Promise.all([
      loadCostumeCatalog(),
      fetch(BP_DATA_URL).then(r => {
        if (!r.ok) throw new Error(`costume-breakpoints.json: ${r.status}`);
        return r.json();
      }),
    ]);
  } catch (err) {
    root.textContent = `Couldn't load costume data (${err.message}). Reload the page to try again.`;
    return;
  }

  const byId = new Map(costumes.map(c => [c.id, c]));

  root.textContent = '';
  const slot = el('button', 'bp-slot');
  slot.type = 'button';
  slot.setAttribute('aria-haspopup', 'dialog');

  const info = el('section', 'bp-info');
  info.setAttribute('aria-live', 'polite');

  const picker = createCostumePicker({
    costumes,
    onSelect: c => select(c.id),
  });

  let currentId = null;
  let showMinor = false;
  try { showMinor = localStorage.getItem(MINOR_KEY) === '1'; } catch {}

  root.append(slot, info, picker.element);
  slot.addEventListener('click', picker.open);

  function select(id) {
    const c = byId.get(id);
    if (!c) { currentId = null; return renderEmpty(); }
    currentId = id;
    history.replaceState(null, '', `#${id}`);
    renderSlot(c);
    renderInfo(c, viewModel(bpData[id]));
  }

  function renderEmpty() {
    slot.classList.add('bp-slot--empty');
    slot.replaceChildren(
      el('span', 'bp-slot__plus', '+'),
      el('span', 'bp-slot__hint', 'Choose a costume')
    );
    slot.setAttribute('aria-label', 'Choose a costume');
    info.replaceChildren(
      el('p', 'bp-muted', 'Click the card to pick a costume and see which copies are worth chasing.')
    );
  }

  function renderSlot(c) {
    slot.classList.remove('bp-slot--empty');
    slot.replaceChildren(
      img(c.imageUrl, 'bp-slot__img', c.name),
      el('span', 'bp-slot__change', 'Change costume')
    );
    slot.title = 'Change costume';
    slot.setAttribute('aria-label', `${c.name}. Change costume`);
  }

  function renderInfo(c, vm) {
    const head = el('header', 'bp-head');
    const titleLine = el('div', 'bp-titleline');
    titleLine.append(el('h2', 'bp-title', c.name));
    if (c.limited) titleLine.append(el('span', 'bp-badge bp-badge--limited', 'Limited'));

    const actions = el('div', 'bp-actions');
    const toggleLabel = el('label', 'bp-toggle');
    const toggleInput = document.createElement('input');
    toggleInput.type = 'checkbox';
    toggleInput.checked = showMinor;
    toggleInput.addEventListener('change', () => {
      showMinor = toggleInput.checked;
      try { localStorage.setItem(MINOR_KEY, showMinor ? '1' : '0'); } catch {}
      if (currentId) renderInfo(c, viewModel(bpData[currentId]));
    });
    toggleLabel.append(toggleInput, document.createTextNode(' Show minor'));

    const copyBtn = el('button', 'bp-copy', 'Copy link');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', async () => {
      const shareUrl = new URL(`#${c.id}`, location.href).href;
      try {
        await navigator.clipboard.writeText(shareUrl);
        copyBtn.textContent = 'Copied!';
      } catch {
        prompt('Copy this link:', shareUrl);
      }
      setTimeout(() => { copyBtn.textContent = 'Copy link'; }, 1500);
    });

    actions.append(toggleLabel, copyBtn);
    titleLine.append(actions);
    head.append(titleLine);

    const parts = [head];

    if (vm.status === 'unreviewed') {
      parts.push(el('p', 'bp-muted', 'This costume hasn’t been reviewed yet.'));
    } else if (vm.status === 'baseline') {
      parts.push(buildTrack([]), row(0, null, [vm.note]));
    } else {
      const visible = showMinor ? vm.breakpoints : vm.breakpoints.filter(b => b.tier !== 'minor');
      parts.push(buildTrack(visible));
      if (visible.length) {
        const list = el('div', 'bp-list');
        visible.forEach(b => list.append(row(b.dupe, b.tier, b.effects, b.note)));
        parts.push(list);
      }
      const noteText = vm.note || (!visible.length ? 'This Costume does not have Key or Good breakpoints.' : null);
      if (noteText) parts.push(el('p', 'bp-note bp-note--general', noteText));
    }
    info.replaceChildren(...parts);
  }

  select(window.location.hash.slice(1));
}

function buildTrack(breakpoints) {
  const byDupe = new Map(breakpoints.map(b => [b.dupe, b.tier]));
  const track = el('div', 'bp-track');
  track.setAttribute('aria-hidden', 'true');
  for (let d = 0; d <= MAX_DUPE; d++) {
    const tier = byDupe.get(d);
    track.append(el('div', tier ? `bp-pip bp-pip--${tier}` : 'bp-pip', `+${d}`));
  }
  return track;
}

function row(dupe, tier, effects, note) {
  const r = el('div', tier ? `bp-row bp-row--${tier}` : 'bp-row');
  r.append(img(upgradeIcon(dupe), 'bp-dupe', `+${dupe}`));

  const body = el('div', 'bp-body');
  effects.forEach(t => {
    const line = el('div', 'bp-effect');
    renderEffectText(line, t);
    body.append(line);
  });
  if (note) body.append(el('div', 'bp-note', note));
  r.append(body);

  if (tier) {
    r.append(el('span', `bp-tier bp-tier--${tier}`, TIER_LABEL[tier]));
  }
  return r;
}

const boot = () => {
  const root = document.getElementById('bp-app');
  if (root && !root.dataset.ready) init(root);
};

if (typeof window !== 'undefined') {
  if (window.document$) window.document$.subscribe(boot);
  else boot();
}