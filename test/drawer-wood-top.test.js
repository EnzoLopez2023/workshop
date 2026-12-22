import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildDrawerPlan, DEFAULT_COUNTERTOP, DEFAULT_PULL, drawerDesignToFields, drawerSolids, readSavedDrawerDesign, sheetParts, toSavedDrawerDesign,
} from '../src/lib/drawerUnit.ts';
import { DEFAULT_BOOKCASE } from '../src/lib/drawerBookcase.ts';
import { drawerHardwareList } from '../src/lib/drawerEstimate.ts';
import { drawerGuideSteps } from '../src/lib/drawerGuide.ts';
import { pickPartOfSolid } from '../src/lib/partSelection.ts';

const paint = { front: '#f4f1ea', case: '#f4f1ea' };
const base = {
  frontStyle: 'overlay', thickness: 0.75, width: 73, height: 29, depth: 28, drawers: 4, gap: 0.125,
  pull: DEFAULT_PULL, boxThickness: 0.5, bottomThickness: 0.25, backThickness: 0.25,
  base: 'none', footHeight: 0.5, casterHeight: 2, finish: { ...paint, top: 'walnut' },
};
const plyTop = { ...DEFAULT_COUNTERTOP, material: 'plywood', layers: 2 };
const reopen = config => readSavedDrawerDesign(JSON.parse(JSON.stringify(toSavedDrawerDesign(config, 'in')))).config;
const topsOnSheets = plan => sheetParts(plan.parts).filter(p => /countertop|desk top|table top|return top/i.test(p.name));

test('a saved walnut countertop reads back as a solid slab, off the plywood sheets', () => {
  const before = buildDrawerPlan({ ...base, countertop: plyTop });
  const config = reopen({ ...base, countertop: plyTop });
  const plan = buildDrawerPlan(config);
  assert.deepEqual(topsOnSheets(plan), []);
  const slab = plan.parts.find(p => p.name === 'Countertop (butcher block)');
  assert.equal(slab.material, 'solid');
  assert.equal(slab.qty, 1);
  assert.equal(slab.thickness, 1.5, 'as thick as the two layers it replaces');
  assert.match(slab.note, /^American walnut; /);
  assert.equal(plan.totalHeight, before.totalHeight, 'nothing moves');
  const solid = drawerSolids(plan, config).find(s => s.name === 'Countertop');
  assert.equal(pickPartOfSolid(plan.parts, solid).part, slab, 'the part card finds the slab');
  assert.ok(drawerHardwareList(plan, config, 'in').some(i => i.key === 'butcher-block' && /^American walnut butcher-block countertop/.test(i.name)));
  assert.equal(drawerDesignToFields(readSavedDrawerDesign(toSavedDrawerDesign({ ...base, countertop: plyTop }, 'in'))).counterMaterial, 'butcher');
});

test('a painted countertop stays plywood', () => {
  const plan = buildDrawerPlan(reopen({ ...base, finish: paint, countertop: plyTop }));
  assert.equal(topsOnSheets(plan)[0].qty, 2);
});

test('metric plywood: one 18 mm layer becomes an 18 mm slab without an error', () => {
  const plan = buildDrawerPlan(reopen({ ...base, thickness: 18 / 25.4, countertop: { ...plyTop, layers: 1 } }));
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(topsOnSheets(plan), []);
});

test('wood under a bookcase, and across a wall run with no uppers, is a slab too', () => {
  const small = { ...base, width: 30, depth: 24, base: 'kick' };
  const bk = buildDrawerPlan(reopen({ ...small, bookcase: { ...DEFAULT_BOOKCASE, enabled: true, countertop: { ...DEFAULT_BOOKCASE.countertop, layers: 2 } } }));
  assert.deepEqual(topsOnSheets(bk), []);
  const run = { enabled: true, wallWidth: 90, sections: [{ kind: 'cabinet' }, { kind: 'desk', width: 30 }, { kind: 'cabinet' }] };
  const config = reopen({ ...small, run });
  const plan = buildDrawerPlan(config);
  assert.ok(plan.run);
  assert.deepEqual(topsOnSheets(plan), []);
  assert.ok(drawerHardwareList(plan, config, 'in').some(i => i.key === 'butcher-block'), 'the slab is bought even with no uppers');
});

test('a wood desk top over drawer units is one slab', () => {
  const desk = { enabled: true, layout: 'left', width: 60, height: 29, depth: 30, topLayers: 2, openEnd: 'legs' };
  const config = reopen({ ...base, width: 18, height: 27.5, desk });
  const plan = buildDrawerPlan(config);
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(topsOnSheets(plan), []);
  assert.equal(plan.parts.find(p => p.name === 'Desk top (butcher block)').qty, 1);
  assert.equal(drawerHardwareList(plan, config, 'in').filter(i => i.priceKey === 'butcherBlock').length, 1);
  const step = drawerGuideSteps(plan, config, 'in').steps.find(s => s.id === 'desk');
  assert.ok(!/two top layers/.test(step.instructions.join(' ')));
  assert.match(step.instructions.join(' '), /oversize/);
});
