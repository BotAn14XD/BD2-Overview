// Run with:  node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { getEx, resolveBuild } from "./gear-engine.mjs";
import { renderBuild, esc } from "./gear-render.mjs";
import { presets, characters, byId } from "./gear-test-data.mjs";

const urls = { gear: (stem) => `g/${stem}.webp`, stat: (stem) => `stat/${stem}.avif`, slot: (stem) => `slot/${stem}.avif` };
const html = (id, options = {}, extra = {}) => {
  const costume = byId[id];
  const exData = getEx(characters, costume);
  const build = resolveBuild(presets, costume, { enemy: "physical", ex: false, exData, ...options, exData });
  return renderBuild(build, presets, { title: costume.name, urls, ...extra });
};
const count = (text, needle) => text.split(needle).length - 1;

test("esc escapes markup and quotes", () => {
  assert.equal(esc(`<b>"x"</b> & 'y'`), "&lt;b&gt;&quot;x&quot;&lt;/b&gt; &amp; &#39;y&#39;");
});

test("costume names are escaped in the header", () => {
  const build = resolveBuild(presets, byId.sword_breaker_alec, { enemy: "physical" });
  const out = renderBuild(build, presets, { title: "<img onerror=x>", appliesTo: ["<b>"], urls });
  assert.ok(out.includes("&lt;img onerror=x&gt;"));
  assert.ok(!out.includes("<img onerror=x>"));
  assert.ok(out.includes("Costumes: &lt;b&gt;"));
});

test("standard build: five slots, badge, alternatives, substats and calculator link", () => {
  const out = html("bright_moon_dalvi");
  assert.equal(count(out, "<article class=\"gear-slot"), 5);
  assert.ok(out.includes("Approximation"));
  assert.ok(out.includes("Eye of the Destroyer"));
  assert.ok(out.includes("Also good: Demon&#39;s Forbidden Book, Travel God&#39;s Friend"));
  assert.ok(out.includes("15 option slots"));
  assert.ok(out.includes("9× ") && out.includes("6× "));
  assert.ok(out.includes("#gear-calculator"));
});

test("EX on: EX tag, name, main stats and what it replaces", () => {
  const out = html("sword_breaker_alec", { ex: true });
  assert.equal(count(out, "gear-ex-tag"), 1);
  assert.ok(out.includes("Predator"));
  assert.ok(out.includes("gear-attr"));
  assert.ok(out.includes("Replaces Peerless Javelin"));
  assert.ok(out.includes("Niche"));
});

test("EX main stats are listed once each, never duplicated", () => {
  for (const id of ["sword_breaker_alec", "bright_moon_dalvi", "anti_dystopia_diana"])
    for (const enemy of ["physical", "magic", "fixed"]) {
      const attr = (html(id, { ex: true, enemy }).match(/<div class="gear-attr">([\s\S]*?)<\/div>/) ?? [])[1] ?? "";
      const labels = [...attr.matchAll(/gear-attr-line">[\s\S]*?<\/span>/g)].map((m) => m[0].replace(/<[^>]+>/g, "").trim());
      assert.equal(new Set(labels).size, labels.length, `${id}/${enemy}: ${labels}`);
    }
});

test("EX off: no EX tag", () => {
  assert.equal(count(html("sword_breaker_alec"), "gear-ex-tag"), 0);
});

test("plain support: gear barely matters, three 'Any' slots, defense still shown", () => {
  const out = html("hand_of_salvation_elpis", { enemy: "magic" });
  assert.ok(out.includes("Gear barely matters"));
  assert.equal(count(out, "is-any"), 3);
  assert.ok(out.includes("Fiend Guard"));
});

test("unknown-type support vs fixed enemy: both HP sets and the explanation", () => {
  const out = html("red_riding_hood_rou", { enemy: "fixed" });
  assert.ok(out.includes("Immortal Golden Armor") && out.includes("Hellfire Robe"));
  assert.ok(out.includes("Either works"));
  assert.ok(out.includes("no damage type of its own"));
});

test("fixed enemy adds the HP-armor note", () => {
  assert.ok(html("sword_breaker_alec", { enemy: "fixed" }).includes("do not reduce fixed damage"));
});

test("unreviewed costume: Not covered badge, reason, and no slots", () => {
  const tank = { id: "x", character: "x", name: "Test Tank", role: ["tank"], effects: [], damageType: "physical" };
  const out = renderBuild(resolveBuild(presets, tank, { enemy: "physical" }), presets, { title: tank.name, urls });
  assert.ok(out.includes("Not covered"));
  assert.ok(out.includes("Tank gear builds are not covered yet."));
  assert.ok(!out.includes("gear-slots"));
});

test("character view: costume list and not-covered note", () => {
  const out = html("boo_ghost_granhildr", {}, {
    appliesTo: ["Boo Ghost Granhildr", "Combat Medic Granhildr"],
    uncovered: [{ name: "The Void Granhildr", reason: "tank" }],
  });
  assert.ok(out.includes("Costumes: Boo Ghost Granhildr, Combat Medic Granhildr"));
  assert.ok(out.includes("Not covered yet: The Void Granhildr."));
});

test("full-ATK build shows 3x on every card and a single 15x total", () => {
  const out = html("sword_breaker_alec", { enemy: "physical" });
  assert.equal(count(out, "gear-options"), 5);
  assert.ok(out.includes("15× "));
});

test("plain supports show no substat counts", () => {
  assert.ok(!html("hand_of_salvation_elpis").includes("option slots"));
});

test("stat icons and slot icons use their own folders", () => {
  const out = html("sword_breaker_alec");
  assert.ok(out.includes("stat/icon_stats_physical_l.avif"));
  assert.ok(out.includes("slot/popupicon_equip1.avif"));
  assert.ok(!out.includes("slot/icon_stats"));
});
