import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDrawerPlan, DEFAULT_PULL, deskSolids, drawerSolids, runSolids } from '../src/lib/drawerUnit.ts';
import { pickPartOfSolid, solidSize } from '../src/lib/partSelection.ts';

const base = {
  frontStyle: 'inset',
  thickness: 0.75, width: 24, height: 30, depth: 24, drawers: 3, gap: 0.125,
  pull: { ...DEFAULT_PULL, enabled: false }, boxThickness: 0.5, bottomThickness: 0.25, backThickness: 0.25,
  base: 'kick', footHeight: 0.5, casterHeight: 2,
};
const pick = (plan, solids, name) => pickPartOfSolid(plan.parts, solids.find(s => s.name === name));

test('a clicked piece is matched to the cut-list part it is cut as', () => {
  const plan = buildDrawerPlan(base);
  const solids = drawerSolids(plan, base);
  assert.equal(pick(plan, solids, 'Left side').part.name, 'Side');
  assert.equal(pick(plan, solids, 'Top').part.name, 'Top');
  assert.equal(pick(plan, solids, 'Drawer 1 front').part.name, 'Drawer front');
  // The model draws box joints simplified, so the name decides over the drawn size.
  const side = pick(plan, solids, 'Drawer 1 box left side');
  assert.equal(side.part.name, 'Box side');
  const cut = plan.parts.find(p => p.name === 'Box side');
  assert.deepEqual(side.size, [cut.length, cut.width, cut.thickness].sort((a, b) => b - a));
  assert.equal(pick(plan, solids, 'Drawer 1 box bottom').part.name, 'Box bottom');
});

test('hardware is not a cut part and shows the size it is drawn at', () => {
  const plan = buildDrawerPlan(base);
  const solids = drawerSolids(plan, base);
  const slide = solids.find(s => s.name === 'Drawer 1 left slide');
  const hit = pickPartOfSolid(plan.parts, slide);
  assert.equal(hit.part, null);
  assert.deepEqual(hit.size, solidSize(slide));
});

test('pieces of a wall run and a desk find their parts, and legs are not cut', () => {
  const run = { ...base, run: {
    enabled: true, wallWidth: 100, leftEnd: 'open', rightEnd: 'wall', deskUppers: false,
    sections: [{ kind: 'cabinet' }, { kind: 'cabinet', mirror: true }],
    corner: { side: 'right', wallLength: 80, end: 'open', sections: [{ kind: 'cabinet' }] },
  } };
  const rp = buildDrawerPlan(run);
  const rs = runSolids(rp, run);
  assert.equal(pick(rp, rs, 'Cabinet 1 · Right side').part.name, 'Side');
  assert.equal(pick(rp, rs, 'Return cabinet 1 · Drawer 1 box right side').part.name, 'Box side');
  assert.equal(pick(rp, rs, 'Corner ledger, back').part.name, 'Corner ledger');
  assert.equal(pick(rp, rs, 'Run countertop').part.name, 'Run countertop');

  const desk = { ...base, height: 28.5, desk: { enabled: true, layout: 'pair', width: 60, height: 30, depth: 25, topLayers: 2 } };
  const dp = buildDrawerPlan(desk);
  const ds = deskSolids(dp, desk);
  assert.equal(pick(dp, ds, 'Desk top').part.name, 'Desk top');
  assert.equal(pick(dp, ds, 'Desk leg (back)').part, null);

  const table = { ...base, desk: { enabled: true, layout: 'none', width: 72, height: 36, depth: 25, topLayers: 2, support: 'panels' } };
  const tp = buildDrawerPlan(table);
  assert.equal(pick(tp, deskSolids(tp, table), 'Left support').part.name, 'End panel');
});
