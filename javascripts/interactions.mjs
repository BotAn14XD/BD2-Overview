const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "className") node.className = v;
    else if (k === "dataset") Object.assign(node.dataset, v);
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    node.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

// FIX: "className" used to be set as a literal `classname` attribute on SVG nodes,
// so .fg-svg-overlay never applied and the SVG rendered below the image.
function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k === "className" ? "class" : k, v);
  }
  return node;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A hotspot has either `coords` (single zone) or `zones` (several zones, same reaction).
// Ellipse zone: [cx, cy, rx, ry]. Swipe zone: [x1, y1, x2, y2].
const zonesOf = (hs) => hs.zones || (hs.coords ? [hs.coords] : []);

const VIDEO_RE = /\.(mp4|webm|m4v)(\?|$)/i;

// Accepts 1, 1.46, "1/1", "1:1", "4 : 5", "1.46x1" -> valid CSS aspect-ratio, or null.
function cssRatio(r) {
  if (r == null || r === "") return null;
  if (typeof r === "number") return r > 0 ? String(r) : null;
  const m = String(r).trim().match(/^(\d+(?:\.\d+)?)\s*[:/x×]\s*(\d+(?:\.\d+)?)$/i);
  if (m) return `${m[1]} / ${m[2]}`;
  const n = parseFloat(r);
  return n > 0 ? String(n) : null;
}

// remembers real clip ratios so re-opening an outcome never jumps
const measuredRatio = new Map();

// `media` can be one URL or an array of URLs (e.g. [webm, mp4]).
function buildMedia(media, label) {
  const list = Array.isArray(media) ? media : [media];
  const videos = list.filter((u) => VIDEO_RE.test(u));
  if (videos.length) {
    const video = el("video", {
      className: "fg-outcome-media",
      loop: "",
      autoplay: "",
      playsinline: "",
      preload: "metadata",
      "aria-label": label || "Outcome preview"
    });
    video.muted = true; // required for autoplay in most browsers
    for (const src of videos) {
      video.append(
        el("source", { src, type: /\.webm/i.test(src) ? "video/webm" : "video/mp4" })
      );
    }
    video.play?.().catch(() => {});
    return video;
  }
  return el("img", {
    src: list[0],
    alt: label || "Outcome preview",
    className: "fg-outcome-media",
    loading: "lazy"
  });
}

class InteractionViewer {
  constructor(root) {
    this.root = root;
    this.dataUrl = root.dataset.src || "../assets/data/fated-guests.json";
    this.params = new URLSearchParams(window.location.search);
    this.isTestMode = this.params.has("test") || this.params.has("edit");
    this.drawTool = "tap"; // "tap" | "hold" | "swipe"
    this.addToSelected = false; // editor: draw new shapes into the selected hotspot
    this.showMarkers = true;
    this.guests = [];
    this.currentGuestId = this.params.get("guest") || null;
    this.currentPhaseId = null;
    this.hoverId = null;
    this.selectedId = null;
    this.outcomeIndex = 0;
    this.legendEl = null;
    this.openItemEl = null;
    this.outcomeTextEl = null;
    this.outcomeFrameEl = null;
  }

  async init() {
    try {
      const res = await fetch(this.dataUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      this.guests = payload.guests || [];
      if (this.guests.length === 0) {
        this.root.innerHTML = `<p class="fg-error">No Fated Guest data found.</p>`;
        return;
      }
      const initialGuest =
        this.guests.find((g) => g.id === this.currentGuestId) || this.guests[0];
      this.selectGuest(initialGuest.id, false);
    } catch (err) {
      this.root.innerHTML = `<p class="fg-error">Failed to load interaction data (${err.message}).</p>`;
    }
  }

  getGuest() {
    return this.guests.find((g) => g.id === this.currentGuestId) || this.guests[0];
  }

  getPhase() {
    const guest = this.getGuest();
    return guest.phases.find((p) => p.id === this.currentPhaseId) || guest.phases[0];
  }

  selectGuest(guestId, syncUrl = true) {
    const guest = this.guests.find((g) => g.id === guestId);
    if (!guest) return;

    this.currentGuestId = guest.id;
    this.currentPhaseId = guest.initialPhase || guest.phases[0]?.id;
    this.hoverId = null;
    this.selectedId = null;
    this.outcomeIndex = 0;

    if (syncUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set("guest", guest.id);
      window.history.replaceState({}, "", url);
    }
    this.render();
  }

  setPhase(phaseId) {
    const guest = this.getGuest();
    if (!guest.phases.some((p) => p.id === phaseId)) return;
    this.currentPhaseId = phaseId;
    this.hoverId = null;
    this.selectedId = null;
    this.outcomeIndex = 0;
    this.render();
  }

  // ---- selection / highlight (no full re-render, so videos don't restart) ----

  setHighlight(hotspotId) {
    this.hoverId = hotspotId;
    this.syncClasses();
  }

  select(hotspotId, { toggle = false, reveal = false } = {}) {
    const next = toggle && this.selectedId === hotspotId ? null : hotspotId;
    if (next !== this.selectedId) this.outcomeIndex = 0;
    this.selectedId = next;
    this.syncClasses();
    this.renderOpenItem();
    if (reveal && next) {
      this.openItemEl?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  syncClasses() {
    this.root.querySelectorAll("[data-hotspot]").forEach((node) => {
      const id = node.dataset.hotspot;
      node.classList.toggle("is-active", id === this.hoverId || id === this.selectedId);
    });
  }

  selectedHotspot(phase) {
    return (phase.hotspots || []).find((h) => h.id === this.selectedId) || null;
  }

  nextAutoId(phase) {
    const used = new Set((phase.hotspots || []).map((h) => h.id));
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(65 + i);
      if (!used.has(letter)) return letter;
    }
    return `H${(phase.hotspots?.length || 0) + 1}`;
  }

  // ---- building blocks ----

  buildZone(hs, zone, index, vw, vh, markerId) {
    const g = svgEl("g", { class: "fg-zone", "data-zone": index });
    let bx;
    let by;

    if (hs.type === "swipe") {
      const [x1, y1, x2, y2] = zone;
      g.append(
        // wide invisible line = easy to hit on touch screens
        svgEl("line", { x1, y1, x2, y2, class: "fg-swipe-hit" }),
        svgEl("line", {
          x1, y1, x2, y2,
          class: "fg-swipe-line",
          "marker-end": `url(#${markerId})`
        })
      );
      bx = (x1 + x2) / 2;
      by = (y1 + y2) / 2;
    } else {
      const [cx, cy, rx, ry] = zone;
      g.append(svgEl("ellipse", { cx, cy, rx, ry, class: "fg-zone-shape" }));
      if (hs.type === "hold") {
        g.append(
          svgEl("ellipse", {
            cx, cy,
            rx: Math.max(8, rx - 10),
            ry: Math.max(8, ry - 10),
            class: "fg-zone-inner"
          })
        );
      }
      // badge sits on the top-left edge of the ellipse so it doesn't cover the target
      bx = cx - rx * 0.7;
      by = cy - ry * 0.7;
    }

    bx = clamp(bx, 18, vw - 18);
    by = clamp(by, 18, vh - 18);

    const badgeTxt = svgEl("text", {
      x: bx,
      y: by,
      class: "fg-badge-text",
      "dominant-baseline": "central",
      "text-anchor": "middle"
    });
    badgeTxt.textContent = hs.id;
    g.append(svgEl("circle", { cx: bx, cy: by, r: 16, class: "fg-badge-bg" }), badgeTxt);
    return g;
  }

  // Expands the selected legend row in place (no separate panel -> no duplicate header).
  renderOpenItem() {
    const hs = this.selectedHotspot(this.getPhase());
    this.openItemEl = null;
    if (!this.legendEl) return;
    for (const item of this.legendEl.children) {
      const open = !!hs && item.dataset.hotspot === hs.id;
      item.classList.toggle("is-open", open);
      item.querySelector(".fg-item-body")?.remove();
      item.querySelector(".fg-legend-head")?.setAttribute("aria-expanded", String(open));
      if (open) {
        item.append(this.buildItemBody(hs));
        this.openItemEl = item;
      }
    }
  }

  buildItemBody(hs) {
    const guest = this.getGuest();
    const outcomes = hs.outcomes || [];
    const hasMedia = outcomes.some((o) => o.media);
    const body = el("div", { className: `fg-item-body ${hasMedia ? "has-media" : ""}` });

    const text = el("div", { className: "fg-body-text" });
    if (hs.desc) text.append(el("p", { className: "fg-detail-desc" }, [hs.desc]));

    if (hs.nextPhase) {
      const target = guest.phases.find((p) => p.id === hs.nextPhase);
      const btn = el("button", { type: "button", className: "fg-jump-btn" }, [
        `Go to ${target ? target.label : "next phase"} →`
      ]);
      btn.addEventListener("click", () => this.setPhase(hs.nextPhase));
      text.append(el("div", { className: "fg-jump-row" }, [btn]));
    }

    if (outcomes.length > 1) {
      const chipEls = outcomes.map((o, i) => {
        const chip = el(
          "button",
          {
            type: "button",
            className: `fg-chip ${i === this.outcomeIndex ? "is-current" : ""}`
          },
          [o.label || `Outcome ${i + 1}`]
        );
        chip.addEventListener("click", () => {
          this.outcomeIndex = i;
          chipEls.forEach((c, j) => c.classList.toggle("is-current", j === i));
          this.renderOutcome(hs); // swaps only the outcome text + media, nothing else moves
        });
        return chip;
      });
      text.append(el("div", { className: "fg-chips" }, chipEls));
    }

    this.outcomeTextEl = el("div", { className: "fg-outcome-text" });
    text.append(this.outcomeTextEl);
    body.append(text);

    // The frame is created once and keeps its aspect ratio while outcomes swap,
    // so the page height doesn't collapse while a clip loads.
    this.outcomeFrameEl = null;
    if (hasMedia) {
      this.outcomeFrameEl = el("div", { className: "fg-media-frame" });
      body.append(el("div", { className: "fg-media-col" }, [this.outcomeFrameEl]));
    }

    this.renderOutcome(hs);
    return body;
  }

  renderOutcome(hs) {
    const guest = this.getGuest();
    const [vw, vh] = guest.viewBox || [1280, 720];
    const outcomes = hs.outcomes || [];
    const cur = outcomes[Math.min(this.outcomeIndex, outcomes.length - 1)];

    this.outcomeTextEl.replaceChildren();
    if (cur) {
      if (outcomes.length === 1 && cur.label) {
        this.outcomeTextEl.append(el("strong", {}, [cur.label]));
      }
      if (cur.desc) {
        this.outcomeTextEl.append(el("p", { className: "fg-detail-desc" }, [cur.desc]));
      }
    }

    const frame = this.outcomeFrameEl;
    if (!frame) return;

    if (!cur?.media) {
      frame.style.aspectRatio = cssRatio(hs.mediaAspect) || cssRatio(this.getPhase().mediaAspect) ||
        cssRatio(guest.mediaAspect) || `${vw} / ${vh}`;
      frame.replaceChildren(
        el("span", { className: "fg-media-empty" }, ["No preview for this outcome yet"])
      );
      return;
    }

    // explicit ratio (outcome > hotspot > phase > guest) wins; otherwise use the clip's real
    // ratio: cached if we've seen it, else measured on load (one small jump the first time)
    const key = Array.isArray(cur.media) ? cur.media[0] : cur.media;
    const explicit = [cur.mediaAspect, hs.mediaAspect, this.getPhase().mediaAspect, guest.mediaAspect]
      .map(cssRatio)
      .find(Boolean);
    frame.style.aspectRatio = explicit || measuredRatio.get(key) || `${vw} / ${vh}`;

    const media = buildMedia(cur.media, cur.label || hs.title);
    if (!explicit) {
      const fit = () => {
        const w = media.videoWidth || media.naturalWidth;
        const h = media.videoHeight || media.naturalHeight;
        if (!w || !h) return;
        const ratio = `${w} / ${h}`;
        measuredRatio.set(key, ratio);
        frame.style.aspectRatio = ratio;
      };
      media.addEventListener(media.tagName === "VIDEO" ? "loadedmetadata" : "load", fit);
      if (media.readyState >= 1 || media.complete) fit();
    }
    frame.replaceChildren(media);
  }

  // ---- main render ----

  render() {
    const guest = this.getGuest();
    const phase = this.getPhase();
    const [vw, vh] = guest.viewBox || [1280, 720];
    const markerId = `fg-arrow-${guest.id}`;
    this.root.innerHTML = "";

    // 1. Toolbar: guest select (only if >1 guest) + phase stepper + marker toggle
    const toolbarItems = [];

    if (this.guests.length > 1) {
      const select = el(
        "select",
        { className: "share-btn fg-guest-select", "aria-label": "Select Fated Guest" },
        this.guests.map((g) => {
          const opt = el("option", { value: g.id }, [g.name]);
          if (g.id === guest.id) opt.selected = true;
          return opt;
        })
      );
      select.addEventListener("change", (e) => this.selectGuest(e.target.value));
      toolbarItems.push(select);
    }

    const stepper = el(
      "div",
      { className: "fg-stepper" },
      guest.phases.map((p) => {
        const btn = el(
          "button",
          {
            type: "button",
            className: `fg-step-btn ${p.id === phase.id ? "is-current" : ""}`
          },
          [p.label]
        );
        btn.addEventListener("click", () => this.setPhase(p.id));
        return btn;
      })
    );
    toolbarItems.push(stepper);

    const markerBtn = el("button", { type: "button", className: "fg-step-btn" }, [
      this.showMarkers ? "Hide markers" : "Show markers"
    ]);
    markerBtn.addEventListener("click", () => {
      this.showMarkers = !this.showMarkers;
      stage.classList.toggle("fg-markers-off", !this.showMarkers);
      markerBtn.textContent = this.showMarkers ? "Hide markers" : "Show markers";
    });
    toolbarItems.push(markerBtn);

    const toolbar = el("div", { className: "fg-toolbar" }, toolbarItems);

    // 2. Stage: image + SVG overlay
    const img = el("img", {
      src: phase.image,
      alt: `${guest.name} — ${phase.label}`,
      className: "fg-stage-img",
      draggable: "false"
    });

    const svg = svgEl("svg", {
      viewBox: `0 0 ${vw} ${vh}`,
      preserveAspectRatio: "none",
      className: "fg-svg-overlay"
    });

    const defs = svgEl("defs");
    const marker = svgEl("marker", {
      id: markerId,
      markerWidth: "8",
      markerHeight: "8",
      refX: "6",
      refY: "3",
      orient: "auto"
    });
    marker.append(svgEl("path", { d: "M0,0 L0,6 L7,3 z", fill: "#ff69b4" }));
    defs.append(marker);
    svg.append(defs);

    for (const hs of phase.hotspots || []) {
      const group = svgEl("g", {
        class: `fg-hotspot fg-type-${hs.type}`,
        "data-hotspot": hs.id,
        tabindex: "0",
        role: "button",
        "aria-label": hs.title || `Interaction ${hs.id}`
      });

      zonesOf(hs).forEach((zone, i) => {
        group.append(this.buildZone(hs, zone, i, vw, vh, markerId));
      });

      group.addEventListener("mouseenter", () => this.setHighlight(hs.id));
      group.addEventListener("mouseleave", () => this.setHighlight(null));
      group.addEventListener("click", (e) => {
        e.stopPropagation();
        this.select(hs.id, { toggle: true, reveal: true });
      });
      group.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.select(hs.id, { toggle: true, reveal: true });
        }
      });

      svg.append(group);
    }

    // reserve the space up front: no layout shift, overlay aligned from first frame
    const stage = el(
      "div",
      {
        className: `fg-stage ${this.showMarkers ? "" : "fg-markers-off"}`,
        style: `aspect-ratio: ${vw} / ${vh}`
      },
      [img, svg]
    );

    // 3. ?test workbench
    let testBar = null;
    if (this.isTestMode) {
      const built = this.buildTestToolbar(guest, phase);
      testBar = built.bar;
      this.attachEditor(svg, phase, vw, vh, built.status);
    }

    // 4. Accordion legend: compact rows, the selected row expands in place
    const legend = el(
      "div",
      { className: "fg-legend" },
      (phase.hotspots || []).map((hs) => {
        const outcomeCount = (hs.outcomes || []).length;
        const zoneCount = zonesOf(hs).length;
        const headerKids = [
          el("strong", {}, [hs.title || `Interaction ${hs.id}`]),
          el("span", { className: `fg-tag fg-tag-${hs.type}` }, [(hs.type || "tap").toUpperCase()])
        ];
        if (outcomeCount > 1) headerKids.push(el("span", { className: "fg-tag" }, [`${outcomeCount} outcomes`]));
        if (zoneCount > 1) headerKids.push(el("span", { className: "fg-tag" }, [`${zoneCount} zones`]));

        const head = el(
          "div",
          { className: "fg-legend-head", tabindex: "0", role: "button", "aria-expanded": "false" },
          [
            el("span", { className: "fg-legend-id" }, [hs.id]),
            el("div", { className: "fg-legend-header" }, headerKids),
            el("span", { className: "fg-chevron", "aria-hidden": "true" }, ["▾"])
          ]
        );
        const item = el("div", { className: "fg-legend-item", dataset: { hotspot: hs.id } }, [head]);

        item.addEventListener("mouseenter", () => this.setHighlight(hs.id));
        item.addEventListener("mouseleave", () => this.setHighlight(null));
        // handlers live on the head only, so clicking chips/video inside the body doesn't collapse it
        head.addEventListener("click", () => this.select(hs.id, { toggle: true, reveal: true }));
        head.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            this.select(hs.id, { toggle: true, reveal: true });
          }
        });
        return item;
      })
    );
    this.legendEl = legend;
    this.renderOpenItem();

    this.root.append(
      toolbar,
      ...(testBar ? [testBar] : []),
      ...(phase.note ? [el("p", { className: "fg-phase-note" }, [phase.note])] : []),
      stage,
      el("p", { className: "fg-legend-hint" }, [
        "Tap a marker on the image, or an interaction below, to see what it does."
      ]),
      legend
    );

    this.syncClasses();

    // preload the other phases so switching doesn't flash
    for (const p of guest.phases) {
      if (p.id !== phase.id && p.image) new Image().src = p.image;
    }
  }

  // ---- ?test editor ----

  buildTestToolbar(guest, phase) {
    const status = el("span", { className: "fg-test-status" }, [
      "Drag empty area = new zone · Drag a marker = move it · Shift = swipe · Click empty = deselect"
    ]);

    const tools = ["tap", "hold", "swipe"].map((t) => {
      const btn = el(
        "button",
        { type: "button", className: `fg-step-btn ${this.drawTool === t ? "is-current" : ""}` },
        [t.toUpperCase()]
      );
      btn.addEventListener("click", () => {
        this.drawTool = t;
        this.render();
      });
      return btn;
    });

    const addBtn = el(
      "button",
      { type: "button", className: `fg-step-btn ${this.addToSelected ? "is-current" : ""}` },
      ["Add zone to selected"]
    );
    addBtn.addEventListener("click", () => {
      this.addToSelected = !this.addToSelected;
      this.render();
    });

    const deleteBtn = el("button", { type: "button", className: "fg-step-btn" }, [
      "Delete selected"
    ]);
    deleteBtn.addEventListener("click", () => {
      if (!this.selectedId) return;
      phase.hotspots = (phase.hotspots || []).filter((h) => h.id !== this.selectedId);
      this.selectedId = null;
      this.render();
    });

    const undoBtn = el("button", { type: "button", className: "fg-step-btn" }, ["Undo last"]);
    undoBtn.addEventListener("click", () => {
      if (phase.hotspots?.length) {
        const removed = phase.hotspots.pop();
        if (removed.id === this.selectedId) this.selectedId = null;
        this.render();
      }
    });

    const copyPhaseBtn = el("button", { type: "button", className: "fg-step-btn" }, [
      "Copy phase JSON"
    ]);
    copyPhaseBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(JSON.stringify(phase, null, 2));
      status.textContent = `Copied "${phase.id}" JSON (${phase.hotspots.length} hotspots)!`;
    });

    const copyGuestBtn = el("button", { type: "button", className: "fg-step-btn" }, [
      "Copy guest JSON"
    ]);
    copyGuestBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(JSON.stringify(guest, null, 2));
      status.textContent = `Copied full "${guest.name}" JSON!`;
    });

    const bar = el("div", { className: "fg-test-bar" }, [
      el("div", { className: "fg-test-controls" }, [
        ...tools,
        addBtn,
        deleteBtn,
        undoBtn,
        copyPhaseBtn,
        copyGuestBtn
      ]),
      status
    ]);
    return { bar, status };
  }

  attachEditor(svg, phase, vw, vh, status) {
    let drag = null;
    svg.style.cursor = "crosshair";
    svg.style.touchAction = "none";

    const toViewBox = (e) => {
      const rect = svg.getBoundingClientRect();
      return [
        clamp(Math.round(((e.clientX - rect.left) / rect.width) * vw), 0, vw),
        clamp(Math.round(((e.clientY - rect.top) / rect.height) * vh), 0, vh)
      ];
    };

    svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const pt = toViewBox(e);
      svg.setPointerCapture(e.pointerId);

      // grabbed an existing zone -> select + move it
      const zoneEl = e.target.closest?.("[data-zone]");
      const groupEl = zoneEl?.closest("[data-hotspot]");
      if (zoneEl && groupEl) {
        const hs = (phase.hotspots || []).find((h) => h.id === groupEl.dataset.hotspot);
        if (hs) {
          this.select(hs.id);
          drag = { mode: "move", pt, hs, index: Number(zoneEl.dataset.zone), zoneEl };
          return;
        }
      }

      // otherwise draw a new zone (or add one to the selected hotspot)
      const sel = this.selectedHotspot(phase);
      const into = this.addToSelected && sel ? sel : null;
      const tool = into
        ? into.type === "swipe" ? "swipe" : "tap"
        : e.shiftKey ? "swipe" : this.drawTool;

      const ghost =
        tool === "swipe"
          ? svgEl("line", {
              x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1],
              stroke: "#4caf50", "stroke-width": 4, "stroke-dasharray": "8 4"
            })
          : svgEl("ellipse", {
              cx: pt[0], cy: pt[1], rx: 1, ry: 1,
              fill: "rgba(76, 175, 80, 0.25)", stroke: "#4caf50", "stroke-width": 3
            });
      svg.append(ghost);
      drag = { mode: "draw", pt, tool, ghost, into };
    });

    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const [x2, y2] = toViewBox(e);
      const [x1, y1] = drag.pt;

      if (drag.mode === "move") {
        drag.zoneEl.setAttribute("transform", `translate(${x2 - x1} ${y2 - y1})`);
        return;
      }
      if (drag.tool === "swipe") {
        drag.ghost.setAttribute("x2", x2);
        drag.ghost.setAttribute("y2", y2);
      } else {
        drag.ghost.setAttribute("cx", Math.round((x1 + x2) / 2));
        drag.ghost.setAttribute("cy", Math.round((y1 + y2) / 2));
        drag.ghost.setAttribute("rx", Math.max(10, Math.round(Math.abs(x2 - x1) / 2)));
        drag.ghost.setAttribute("ry", Math.max(10, Math.round(Math.abs(y2 - y1) / 2)));
      }
    });

    svg.addEventListener("pointercancel", () => {
      if (drag?.ghost) drag.ghost.remove();
      drag = null;
    });

    svg.addEventListener("pointerup", (e) => {
      if (!drag) return;
      const [x2, y2] = toViewBox(e);
      const [x1, y1] = drag.pt;
      const moved = Math.hypot(x2 - x1, y2 - y1);

      if (drag.mode === "move") {
        if (moved >= 1) {
          const dx = x2 - x1;
          const dy = y2 - y1;
          const zone = zonesOf(drag.hs)[drag.index]; // mutated in place
          zone[0] += dx;
          zone[1] += dy;
          if (drag.hs.type === "swipe") {
            zone[2] += dx;
            zone[3] += dy;
          }
          drag = null;
          this.render();
        } else {
          drag = null;
        }
        return;
      }

      drag.ghost.remove();

      // a plain click on empty space just deselects
      if (moved < 6) {
        drag = null;
        this.select(null);
        return;
      }

      const isSwipe = drag.tool === "swipe";
      const zone = isSwipe
        ? [x1, y1, x2, y2]
        : [
            Math.round((x1 + x2) / 2),
            Math.round((y1 + y2) / 2),
            Math.max(15, Math.round(Math.abs(x2 - x1) / 2)),
            Math.max(15, Math.round(Math.abs(y2 - y1) / 2))
          ];

      if (drag.into) {
        const hs = drag.into;
        hs.zones = [...zonesOf(hs), zone];
        delete hs.coords;
        status.textContent = `Added zone ${hs.zones.length} to ${hs.id}`;
      } else {
        const id = this.nextAutoId(phase);
        phase.hotspots = phase.hotspots || [];
        phase.hotspots.push({
          id,
          type: drag.tool === "swipe" ? "swipe" : drag.tool,
          ...(isSwipe ? {} : { shape: "ellipse" }),
          coords: zone,
          title: `Interaction ${id}`,
          desc: "Describe reaction here."
        });
        this.selectedId = id;
        this.outcomeIndex = 0;
      }

      drag = null;
      this.render();
    });
  }
}

function mountViewers() {
  document.querySelectorAll(".fg-viewer:not([data-mounted])").forEach((node) => {
    node.dataset.mounted = "true";
    new InteractionViewer(node).init();
  });
}

if (typeof document$ !== "undefined") {
  document$.subscribe(mountViewers);
} else {
  document.addEventListener("DOMContentLoaded", mountViewers);
}
