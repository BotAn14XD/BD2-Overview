// Checks that every icon named in the data exists as a file, so a typo fails here instead of showing a blank card.
// Folders mirror the paths in gear-presets.mjs; override with GEAR_IMAGE_DIR (the folder that holds icons/ and gear-system/).
// A folder that does not exist (for example on a machine without the images) skips its check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SLOT_META } from "./gear-render.mjs";
import { presets, characters } from "./gear-test-data.mjs";

const IMAGES = process.env.GEAR_IMAGE_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "../../assets/images");
const dirs = {
  gear: join(IMAGES, "icons/gear"),
  slot: join(IMAGES, "gear-system/icons"),
  stat: join(IMAGES, "icons/stats"),
};
const EXT = ".avif";

function check(label, dir, stems) {
  test(`images: every ${label} icon exists`, { skip: existsSync(dir) ? false : `${dir} not found` }, () => {
    const missing = [...new Set(stems)].filter((stem) => !existsSync(join(dir, stem + EXT)));
    assert.deepEqual(missing, [], `missing in ${dir}`);
  });
}

const exIcons = Object.entries(characters)
  .filter(([key, value]) => !key.startsWith("_") && value.ex?.icon)
  .map(([, value]) => value.ex.icon);

check("gear (presets and EX)", dirs.gear, [...Object.values(presets.items).map((i) => i.icon), ...exIcons]);
check("slot", dirs.slot, Object.values(SLOT_META).map((m) => m.icon));
check("stat", dirs.stat, Object.values(presets.stats).map((s) => s.icon));
