import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeSummary, statusOf, validate, viewModel, DEFAULT_NOTE } from './breakpoints-engine.mjs';

const load = async f => JSON.parse(await readFile(new URL(`../../assets/data/${f}`, import.meta.url), 'utf8'));

test('status: {} is unreviewed, [] is baseline, entries are reviewed', () => {
  assert.equal(statusOf(undefined), 'unreviewed');
  assert.equal(statusOf({}), 'unreviewed');
  assert.equal(statusOf({ breakpoints: [] }), 'baseline');
  assert.equal(statusOf({ breakpoints: [{ dupe: 1, tier: 'key', effects: ['-1 SP'] }] }), 'reviewed');
});

test('baseline uses default note unless overridden', () => {
  assert.equal(viewModel({ breakpoints: [] }).note, DEFAULT_NOTE);
  assert.equal(viewModel({ breakpoints: [], note: 'Custom' }).note, 'Custom');
});

test('breakpoints are sorted and entities cleaned', () => {
  const vm = viewModel({ breakpoints: [
    { dupe: 3, tier: 'key', effects: ['Duration [ 6 &rarr; 8 Turns ] '] },
    { dupe: 1, tier: 'key', effects: ['-1 SP'] },
  ] });
  assert.deepEqual(vm.breakpoints.map(b => b.dupe), [1, 3]);
  assert.equal(vm.breakpoints[1].effects[0], 'Duration [ 6 ⟶ 8 Turns ]');
});

test('real data: ids match character-summary.json and entries are valid', async t => {
  const [summary, bp] = await Promise.all([load('character-summary.json'), load('costume-breakpoints.json')]);
  const ids = normalizeSummary(summary).map(c => c.id);
  const { errors, unknown, unreviewed } = validate(bp, ids);
  assert.deepEqual(unknown, [], 'ids in costume-breakpoints.json missing from character-summary.json');
  assert.deepEqual(errors, []);
  t.diagnostic(`${unreviewed.length} of ${ids.length} costumes unreviewed`);
  if (unreviewed.length <= 15) t.diagnostic(unreviewed.join(', '));
});
