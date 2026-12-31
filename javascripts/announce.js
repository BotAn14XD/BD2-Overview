(function () {
  var CFG = {
    id: "2026-12-31-routine-update",    // change this to show a new announcement again
    from: "",                    // optional first day it may show, "YYYY-MM-DD" (local date of the visitor)
    until: "2027-01-06",                   // optional LAST day it shows, "YYYY-MM-DD". After that it never appears, whatever the visitor did
    mode: "modal",               // "modal": centered, dims the page; "toast": card in the corner that doesn't block the page
    mobileMode: "toast",         // mode used on phones (width <= 600px); "" = same as mode
    delay: 1500,                 // ms after the first page load
    title: "Routine Update & Costume Breakpoints Page!",
    text: "Costume Breakpoints Page, Rapport Update, Package Value Calculator Update, various fixes and more!",
    image: "assets/images/site-assets/routine-update.png",                   // optional banner, path relative to the site root, e.g. "assets/images/announce.png"
    link: "changelog/",          // relative to the site root
    linkLabel: "See what's new",
    rememberLabel: "Don't show this again",
    rememberByDefault: false     // true = the checkbox starts ticked
  };


  var scope = typeof __md_scope !== "undefined" ? __md_scope : new URL(".", location.href);
  var KEY = scope.pathname + "announce-popup";   // namespaced: github.io projects share one origin
  var memory = null;                             // fallback if storage is blocked (lasts until the tab is reloaded)

  // Testing: add ?announce=preview to any URL to force it on (ignores dates and saved choices, saves nothing),
  //          or ?announce=debug to see in the console why it is hidden.
  var PARAM = new URLSearchParams(location.search).get("announce");

  // Closed with the box ticked  -> never again (localStorage).
  // Closed with the box empty   -> hidden for this browser session only (sessionStorage), back on the next visit.
  function seenForever() { try { return localStorage.getItem(KEY) === CFG.id; } catch (e) { return false; } }
  function seenSession() {
    try { if (sessionStorage.getItem(KEY) === CFG.id) return true; } catch (e) {}
    return memory === CFG.id;
  }
  function remember(forever) {
    try { (forever ? localStorage : sessionStorage).setItem(KEY, CFG.id); }
    catch (e) { memory = CFG.id; }
  }

  function today() {            // visitor's local date as YYYY-MM-DD
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function ymd(s, name) {       // accepts 2026-12-9 as well as 2026-12-09; warns about anything else
    if (!s) return "";
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (!m) { console.warn("[announce] ignoring invalid '" + name + "' date: " + s); return ""; }
    return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
  }
  function hiddenReason() {     // "" = should show
    var t = today(), f = ymd(CFG.from, "from"), u = ymd(CFG.until, "until");
    if (f && t < f) return "not started yet (from " + f + ")";
    if (u && t > u) return "ended (until " + u + ")";
    if (seenForever()) return "dismissed permanently in this browser (localStorage)";
    if (seenSession()) return "dismissed earlier in this browser session (sessionStorage)";
    return "";
  }
  function currentMode() {
    var phone = window.matchMedia && window.matchMedia("(max-width: 600px)").matches;
    return (phone && CFG.mobileMode) || CFG.mode;
  }

  function onKey(e) {            // Esc: a non-modal <dialog> doesn't close itself on Esc
    if (e.key !== "Escape") return;
    var d = document.getElementById("announce-popup");
    if (d) d.close();
  }

  function build(imageUrl) {
    if (document.getElementById("announce-popup")) return;
    var mode = currentMode();
    var linkUrl = new URL(CFG.link, scope).href;
    var d = document.createElement("dialog");
    d.id = "announce-popup";
    d.className = "announce-popup announce-" + mode;
    d.setAttribute("aria-labelledby", "announce-popup-title");
    d.innerHTML =
      '<button type="button" class="announce-x" aria-label="Close">&times;</button>' +
      (imageUrl ? '<a class="announce-img"><img alt=""></a>' : '') +
      '<div class="announce-body"><h2 id="announce-popup-title"></h2><p></p>' +
      '<div class="announce-actions"><label class="announce-remember"><input type="checkbox"><span></span></label>' +
      '<a class="announce-link"></a></div></div>';
    d.querySelector("h2").textContent = CFG.title;
    d.querySelector("p").textContent = CFG.text;
    var cb = d.querySelector("input");
    cb.checked = !!CFG.rememberByDefault;
    d.querySelector(".announce-remember span").textContent = CFG.rememberLabel;
    var link = d.querySelector(".announce-link");
    link.textContent = CFG.linkLabel;
    var targets = [link].concat(imageUrl ? [d.querySelector(".announce-img")] : []);
    targets.forEach(function (a) {
      a.href = linkUrl;
      a.addEventListener("click", function () { cb.checked = true; d.close(); });  // they went to read it: don't ask again
    });
    if (imageUrl) d.querySelector("img").src = imageUrl;
    d.querySelector(".announce-x").addEventListener("click", function () { d.close(); });
    d.addEventListener("close", function () {                  // fires for ×, Esc, link click and (modal) backdrop click
      document.removeEventListener("keydown", onKey);
      if (PARAM !== "preview") remember(cb.checked);
      d.remove();
    });
    if (mode === "modal") d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    document.body.appendChild(d);
    if (mode === "modal") {
      d.showModal();
      d.querySelector(".announce-x").blur();
    } else {
      var prev = document.activeElement;                       // the toast must not steal focus from the page
      document.addEventListener("keydown", onKey);
      d.show();
      if (prev && prev !== document.body && prev.focus) prev.focus(); else if (document.activeElement) document.activeElement.blur();
    }
  }

  function start() {
    var reason = hiddenReason();
    if (PARAM === "debug") console.log("[announce] " + (reason ? "hidden: " + reason : "will show"));
    if (reason && PARAM !== "preview") return;
    if (!CFG.image) return build(null);
    var done = false;
    function go(url) { if (!done) { done = true; build(url); } }
    var url = new URL(CFG.image, scope).href;
    var im = new Image();
    im.src = url;
    // wait for the banner so the card doesn't jump; if it's missing or slow, show the card without it
    (im.decode ? im.decode() : new Promise(function (ok, no) { im.onload = ok; im.onerror = no; }))
      .then(function () { go(url); }, function () { go(null); });
    setTimeout(function () { go(null); }, 4000);
  }

  setTimeout(start, CFG.delay);
})();
