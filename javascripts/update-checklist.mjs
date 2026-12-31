// Unlisted patch-update checklist with a lightweight passphrase gate.
// NOTE: Client-side gating on a public GitHub Pages repo is NOT real security.
// Never reuse a real password you use anywhere else.
//
// Placeholder passphrase: "changeme"
// To replace it, generate a SHA-256 hex hash of your new passphrase:
//   Node:  node -e "console.log(require('crypto').createHash('sha256').update('YOUR_PHRASE').digest('hex'))"
//   Browser console:
//     crypto.subtle.digest('SHA-256', new TextEncoder().encode('YOUR_PHRASE'))
//       .then(b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''))
const PASS_HASH = "3c8b8c9561fed0a66e4740efba166c91a57062cadf8f6586cb2f733301a733b4";

const SESSION_KEY = "bd2-update-checklist-unlocked";
const DONE_KEY = "bd2-update-checklist-done";

// Edit this array to match your patch-update workflow.
// Keep `id` values stable if you want checked state to persist cleanly.
const CHECKLIST_SECTIONS = [
  {
    title: "Assets & Character Data",
    items: [
      { id: "assets-torso",    label: "Add new torso illustrations to assets/images/character-illustration/torso/" },
      { id: "assets-char",     label: "Update assets/data/char-assets.json" },
      { id: "assets-summary",  label: "Update assets/data/character-summary.json" },
      { id: "assets-template", label: "Update assets/data/template-json.json" },
      { id: "assets-rapport",  label: "Update assets/data/rapport.json" }
    ],
  },
  {
    title: "Tools & Guides",
    items: [
      { id: "tool-breakpoints", label: "Update assets/data/costume-breakpoints.json" },
      { id: "tool-upgrade",     label: "Update assets/data/upgrade-priority.json" },
      { id: "tool-gear",        label: "Update assets/data/gear-presets.json (if needed)" },
      { id: "fiend-hunter",     label: "Update assets/data/fiend-hunter-bosses.json" },
      { id: "p2w-calc",         label: "Update assets/data/packages.json" }
    ],
  },
  {
    title: "Wrap-up",
    items: [
      { id: "wrap-changelog", label: "Add patch notes to docs/changelog.md" },
      { id: "announcement",   label: "Change javascripts/announcement.js" },
      { id: "badges",         label: "Change badges data in javascripts/main.js" },
      { id: "wrap-verify",    label: "Preview locally and check for broken images/links" },
    ],
  },
];

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const loadDone = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(DONE_KEY) || "[]");
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
};

const saveDone = (set) => {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage errors
  }
};

const isUnlocked = () => {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
};

const setUnlocked = (val) => {
  try {
    if (val) sessionStorage.setItem(SESSION_KEY, "1");
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
};

function renderGate(container, onUnlock) {
  container.textContent = "";

  const form = document.createElement("form");
  form.className = "uc-gate";

  const heading = document.createElement("h2");
  heading.className = "uc-gate-title";
  heading.textContent = "Update Checklist";

  const note = document.createElement("p");
  note.className = "uc-gate-note";
  note.textContent = "Enter the passphrase to view this checklist.";

  const row = document.createElement("div");
  row.className = "uc-gate-row";

  const input = document.createElement("input");
  input.type = "password";
  input.className = "uc-input";
  input.placeholder = "Passphrase";
  input.autocomplete = "current-password";
  input.required = true;

  const btn = document.createElement("button");
  btn.type = "submit";
  btn.className = "uc-btn uc-btn--primary";
  btn.textContent = "Unlock";

  const error = document.createElement("p");
  error.className = "uc-error";
  error.hidden = true;

  row.append(input, btn);
  form.append(heading, note, row, error);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const hash = await sha256Hex(input.value);
    if (hash === PASS_HASH) {
      setUnlocked(true);
      onUnlock();
    } else {
      error.textContent = "Incorrect passphrase.";
      error.hidden = false;
      input.select();
    }
  });

  container.appendChild(form);
  input.focus();
}

function renderChecklist(container, onLock) {
  container.textContent = "";

  const doneSet = loadDone();
  const totalItems = CHECKLIST_SECTIONS.reduce((sum, s) => sum + s.items.length, 0);

  const header = document.createElement("div");
  header.className = "uc-header";

  const titleWrap = document.createElement("div");
  const heading = document.createElement("h2");
  heading.className = "uc-title";
  heading.textContent = "Update Checklist";

  const progress = document.createElement("span");
  progress.className = "uc-progress";
  titleWrap.append(heading, progress);

  const actions = document.createElement("div");
  actions.className = "uc-actions";

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "uc-btn uc-btn--danger";
  resetBtn.textContent = "Reset checklist";

  const lockBtn = document.createElement("button");
  lockBtn.type = "button";
  lockBtn.className = "uc-btn";
  lockBtn.textContent = "Lock";

  actions.append(resetBtn, lockBtn);
  header.append(titleWrap, actions);

  const sectionsWrap = document.createElement("div");
  sectionsWrap.className = "uc-sections";

  const checkboxes = [];

  for (const section of CHECKLIST_SECTIONS) {
    const card = document.createElement("section");
    card.className = "uc-section";

    const sTitle = document.createElement("h3");
    sTitle.className = "uc-section-title";
    sTitle.textContent = section.title;

    const list = document.createElement("div");
    list.className = "uc-list";

    for (const item of section.items) {
      const label = document.createElement("label");
      label.className = "uc-item";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = doneSet.has(item.id);
      label.classList.toggle("is-done", cb.checked);

      cb.addEventListener("change", () => {
        if (cb.checked) doneSet.add(item.id);
        else doneSet.delete(item.id);
        label.classList.toggle("is-done", cb.checked);
        saveDone(doneSet);
        updateProgress();
      });

      const text = document.createElement("span");
      text.className = "uc-item-label";
      text.textContent = item.label;

      label.append(cb, text);
      list.appendChild(label);
      checkboxes.push({ id: item.id, cb, label });
    }

    card.append(sTitle, list);
    sectionsWrap.appendChild(card);
  }

  function updateProgress() {
    const doneCount = CHECKLIST_SECTIONS.reduce(
      (sum, s) => sum + s.items.filter((i) => doneSet.has(i.id)).length,
      0
    );
    progress.textContent = `${doneCount} / ${totalItems} completed`;
    resetBtn.disabled = doneCount === 0;
  }

  resetBtn.addEventListener("click", () => {
    if (doneSet.size === 0) return;
    if (!window.confirm("Reset all items in the update checklist?")) return;
    doneSet.clear();
    saveDone(doneSet);
    for (const { cb, label } of checkboxes) {
      cb.checked = false;
      label.classList.remove("is-done");
    }
    updateProgress();
  });

  lockBtn.addEventListener("click", () => {
    setUnlocked(false);
    onLock();
  });

  container.append(header, sectionsWrap);
  updateProgress();
}

function mount(container) {
  container.dataset.ready = "1";
  const show = () => {
    if (isUnlocked()) renderChecklist(container, show);
    else renderGate(container, show);
  };
  show();
}

const boot = () => {
  document.querySelectorAll("[data-update-checklist]").forEach((el) => {
    if (!el.dataset.ready) mount(el);
  });
};

if (typeof window !== "undefined") {
  if (window.document$) window.document$.subscribe(boot);
  else boot();
}
