import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildDrawerPlan,
  DEFAULT_COUNTERTOP,
  DEFAULT_PULL,
  drawerDesignToFields,
  overallFromFronts,
  readSavedDrawerDesign,
  toSavedDrawerDesign,
  workSurfaceHeight,
} from '../src/lib/drawerUnit.ts';

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} ≠ ${b}`);

const base = {
  frontStyle: 'inset',
  thickness: 0.75, width: 30, height: 30, depth: 24, drawers: 4, gap: 0.125,
  pull: DEFAULT_PULL, boxThickness: 0.5, bottomThickness: 0.5, backThickness: 0.25,
  base: 'feet', footHeight: 0.5, casterHeight: 2,
};

test('the work surface is the countertop when there is one, else the top of the case', () => {
  const bare = buildDrawerPlan(base);
  close(workSurfaceHeight(bare), bare.overallHeight);

  const topped = buildDrawerPlan({ ...base, countertop: { ...DEFAULT_COUNTERTOP, material: 'butcher', thickness: 1.5 } });
  assert.deepEqual(topped.errors, []);
  close(workSurfaceHeight(topped), topped.overallHeight + 1.5, 'case plus the butcher block');
});

test('holding 30″ under a thicker top means a shorter case', () => {
  // What the builder does under a lock: size the case from the top's thickness.
  const hold = (config) => {
    const p = buildDrawerPlan(config);
    return { ...config, height: 30 - (workSurfaceHeight(p) - p.overallHeight) };
  };
  for (const thickness of [0.75, 1.5, 1.75]) {
    const plan = buildDrawerPlan(hold({ ...base, countertop: { ...DEFAULT_COUNTERTOP, material: 'butcher', thickness } }));
    assert.deepEqual(plan.errors, []);
    close(workSurfaceHeight(plan), 30, `${thickness}″ top`);
    close(plan.overallHeight, 30 - thickness);
  }
});

test('the bottom front can take up a change and keep the total', () => {
  const fronts = [5, 6, 7, 9];
  const before = overallFromFronts(fronts, base);
  const changed = [6.5, 6, 7, 9 - 1.5];
  close(overallFromFronts(changed, base), before);
});

test('the locked height saves with the design and comes back as a locked field', () => {
  const saved = toSavedDrawerDesign({ ...base, lockedHeight: 30 }, 'in', 'overall');
  assert.equal(saved.config.lockedHeight, 30);
  const read = readSavedDrawerDesign(JSON.parse(JSON.stringify(saved)));
  assert.equal(read.config.lockedHeight, 30);
  const fields = drawerDesignToFields(read);
  assert.equal(fields.heightLock, true);
  assert.equal(fields.lockedHeight, '30');

  const unlocked = drawerDesignToFields(readSavedDrawerDesign(JSON.parse(JSON.stringify(toSavedDrawerDesign(base, 'in', 'overall')))));
  assert.equal(unlocked.heightLock, false);
  assert.equal(readSavedDrawerDesign({ ...saved, config: { ...saved.config, lockedHeight: 'tall' } }).config.lockedHeight, undefined);
});
