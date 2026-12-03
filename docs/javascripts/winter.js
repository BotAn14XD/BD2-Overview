// Seasonal winter effect: light snowfall + a class for frosty CSS accents.
// - Turns itself on in Dec-Feb (local time) and off the rest of the year.
// - Visitors can toggle snow; the choice is remembered.
// - Respects prefers-reduced-motion (off by default for those users).
// - Testing: ?snow=1 / ?snow=0 forces snow on/off, ?winter=1 forces the frosty CSS.
(() => {
  const params = new URLSearchParams(location.search);
  const month = new Date().getMonth(); // 0 = Jan
  const inSeason = month === 11 || month <= 1;
  const forceWinter = params.get("winter") === "1";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const store = {
    get() {
      try { return localStorage.getItem("bd-snow"); } catch { return null; }
    },
    set(v) {
      try { localStorage.setItem("bd-snow", v); } catch { /* storage blocked: ignore */ }
    }
  };

  const forced = params.get("snow");
  const active = inSeason || forceWinter || forced === "1";
  if (!active) return; // off-season: do nothing at all

  document.documentElement.classList.add("bd-winter");

  const snowEnabled = () => {
    if (forced === "1") return true;
    if (forced === "0") return false;
    const saved = store.get();
    if (saved) return saved === "on";
    return !reduced;
  };

  const canvas = document.createElement("canvas");
  canvas.className = "bd-snow";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "bd-snow-toggle";
  toggle.textContent = "❄";
  toggle.title = "Toggle snow";
  toggle.setAttribute("aria-label", "Toggle snow effect");

  let w = 0;
  let h = 0;
  let flakes = [];
  let raf = 0;

  const spawn = (anywhere) => ({
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -10,
    r: 0.8 + Math.random() * 2.2,
    drift: Math.random() * Math.PI * 2,
    sway: 0.3 + Math.random() * 0.7
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // fewer flakes on small screens
    const count = Math.round(Math.min(90, Math.max(35, w / 16)));
    while (flakes.length < count) flakes.push(spawn(true));
    flakes.length = count;
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#fff";
    for (const f of flakes) {
      f.y += 0.3 + f.r * 0.45;
      f.drift += 0.01;
      f.x += Math.sin(f.drift) * f.sway * 0.6;
      if (f.y > h + 10) Object.assign(f, spawn(false));
      if (f.x < -10) f.x = w + 10;
      else if (f.x > w + 10) f.x = -10;
      ctx.globalAlpha = 0.3 + (f.r / 3) * 0.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf) return;
    canvas.style.display = "";
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    ctx.clearRect(0, 0, w, h);
    canvas.style.display = "none";
  }

  function syncToggle() {
    toggle.setAttribute("aria-pressed", String(snowEnabled()));
  }

  toggle.addEventListener("click", () => {
    store.set(snowEnabled() ? "off" : "on");
    snowEnabled() ? start() : stop();
    syncToggle();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (snowEnabled()) {
      start();
    }
  });

  window.addEventListener("resize", resize);

  // Idempotent: also re-attaches if instant navigation swaps the <body>.
  function mount() {
    if (!document.body.contains(canvas)) document.body.append(canvas);
    if (!document.body.contains(toggle)) document.body.append(toggle);
    resize();
    syncToggle();
    snowEnabled() ? start() : stop();
  }

  if (typeof document$ !== "undefined") {
    document$.subscribe(mount);
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
