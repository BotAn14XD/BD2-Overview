// Shared loader for the tests. Reads the real data files from GEAR_DATA_DIR
// (default: ../../assets/data relative to this file, the same place the pages fetch them from).
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = process.env.GEAR_DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "../assets/data");
const load = (name) => JSON.parse(readFileSync(join(DIR, name), "utf8"));

export const presets = load("gear-presets.json");
export const characters = load("gear-characters.json");
export const summary = load("character-summary.json");
export const byId = Object.fromEntries(summary.map((c) => [c.id, c]));
