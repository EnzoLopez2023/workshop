import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDrawerPlan, DEFAULT_COUNTERTOP, DEFAULT_PULL } from '../src/lib/drawerUnit.ts';
import { backCut, caseDetail, caseJointDetail, sideLayoutDetail } from '../src/lib/drawerCaseDetail.ts';
import { drawerGuideSteps } from '../src/lib/drawerGuide.ts';
import { drawerPartFaces } from '../src/lib/drawerExport.ts';
import { splitBoth, withBothUnits } from '../src/lib/bothUnits.ts';
import { formatLength } from '../src/lib/shelving.ts';

// Three columns on a toe kick under a countertop, like a wide office unit.
const base = {
  frontStyle: 'overlay', thickness: 0.75, width: 73, height: 29, depth: 29, drawers: 15, gap: 0.125,
  columns: [{ drawers: 5 }, { drawers: 5 }, { drawers: 5 }],
  pull: DEFAULT_PULL, boxThickness: 0.75, bottomThickness: 0.5, backThickness: 0.25,
  base: 'kick', kickHeight: 3.5, kickSetback: 3, footHeight: 0.5, casterHeight: 2, countertop: { ...DEFAULT_COUNTERTOP, layers: 2 },
};
const plain = { ...base, columns: undefined, width: 20, drawers: 4, base: 'none', countertop: undefined };
const f = x => formatLength(x, 'in');
const zs = s => s.profile.map(p => p[0]);
const close = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m ?? ''} ${a} ≠ ${b}`);

test('each side has the back’s rabbet really cut, on its inside face', () => {
  const plan = buildDrawerPlan(base);
  assert.deepEqual(plan.errors, []);
  const d = caseDetail(plan, base);
  for (const [name, inner] of [['Left side', [0.375, 0.75]], ['Right side', [72.25, 72.625]]]) {
    const wood = d.solids.filter(s => s.name.startsWith(`Case close-up (upright) · ${name}`) && s.kind === 'case');
    const layer = wood.find(s => Math.abs(s.x0 - inner[0]) < 1e-6 && Math.abs(s.x1 - inner[1]) < 1e-6);
    close(Math.max(...zs(layer)), plan.interiorDepth, 'the inside half stops at the rabbet');
    close(Math.max(...zs(wood.find(s => s !== layer))), plan.caseDepth, 'the outside half runs on');
  }
  assert.ok(d.scenes.cut.highlight.length >= 4);
});

test('extra depth to scribe makes it a groove where the back sits, in the drawings and on the CNC', () => {
  const config = { ...plain, scribe: 0.5 };
  const plan = buildDrawerPlan(config);
  assert.deepEqual(backCut(plan, config), { kind: 'groove', width: 0.25, depth: 0.375, behind: 0.5 });
  const side = drawerPartFaces(plan, config).find(x => x.piece === 'Left side');
  const cut = side.features.find(x => x.label === 'Back groove');
  close(cut.v, plan.interiorDepth, 'the back lands behind the top and bottom');
  assert.match(plan.parts.find(p => p.name === 'Side').note, /groove for the back, 1\/2" in/);
  const steps = drawerGuideSteps(plan, config, 'in').steps;
  assert.equal(steps.find(s => s.id === 'case-joinery').title, 'Cut the case grooves');
  assert.match(steps.find(s => s.id === 'back').instructions.join(' '), /slide the back down the grooves/);
  const flush = drawerPartFaces(buildDrawerPlan(plain), plain).find(x => x.piece === 'Left side');
  close(flush.features.find(x => x.label === 'Back rabbet').v, buildDrawerPlan(plain).interiorDepth);
});

test('the case goes together in order, every drawn part exists', () => {
  const variants = [base, plain, { ...plain, backThickness: 0.75 }, { ...plain, scribe: 0.5 }, { ...plain, mount: 'wall', mountHeight: 40 }, { ...base, pocketCase: true },
    { ...plain, width: 24, base: 'kick', blind: { side: 'left', width: 24 } }, { ...plain, width: 24, base: 'kick', blind: { side: 'right', width: 24 } }];
  for (const config of variants) {
    const { steps, solids } = drawerGuideSteps(buildDrawerPlan(config), config, 'in');
    const ids = steps.map(s => s.id);
    const order = ['case-joints', 'case-side', 'case-inside', 'case-close', 'case', 'back'].filter(id => ids.includes(id));
    assert.deepEqual(order.map(id => ids.indexOf(id)), order.map(id => ids.indexOf(id)).sort((a, b) => a - b));
    for (const id of ['case-side', 'case-close', 'case']) assert.ok(ids.includes(id), id);
    assert.equal(new Set(ids).size, ids.length);
    const names = new Set(solids.map(s => s.name));
    assert.equal(names.size, solids.length, 'names are unique');
    for (const s of steps.filter(x => /^case/.test(x.id) || x.id === 'back')) {
      for (const n of [...s.scene.visible, ...s.scene.highlight]) assert.ok(names.has(n), `${s.id}: ${n}`);
      assert.doesNotMatch(JSON.stringify([s.title, s.summary, s.instructions, s.tips, s.details]), /undefined|NaN/);
    }
  }
});

test('a screwed-in back has no rabbet to cut', () => {
  const config = { ...plain, backThickness: 0.75 };
  const plan = buildDrawerPlan(config);
  assert.equal(caseDetail(plan, config).scenes.cut, null);
  assert.ok(!drawerGuideSteps(plan, config, 'in').steps.some(s => s.id === 'case-joinery'));
  assert.match(caseJointDetail(plan, config, f).alt, /fits between the sides/);
});

test('the drawings carry this design’s sizes', () => {
  const plan = buildDrawerPlan(base);
  assert.match(caseJointDetail(plan, base, f).alt, /rabbet 1\/4" wide and 3\/8" deep/);
  const side = sideLayoutDetail(plan, base, f);
  for (const x of [29, 3.5, 3]) assert.ok(side.svg.includes(`>${f(x)}<`) && side.svg.includes(`>${splitBoth(withBothUnits(f(x))).other}<`), f(x));
});
