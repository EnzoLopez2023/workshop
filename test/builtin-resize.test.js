import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_PULL, toSavedDrawerDesign } from '../src/lib/drawerUnit.ts';
import { boxSize, designBox, resizeDesign } from '../src/lib/builtinResize.ts';

const base = {
  frontStyle: 'inset',
  thickness: 0.75, width: 24, height: 30, depth: 24, drawers: 3, gap: 0.125,
  pull: { ...DEFAULT_PULL, enabled: false }, boxThickness: 0.5, bottomThickness: 0.25, backThickness: 0.25,
  base: 'kick', footHeight: 0.5, casterHeight: 2,
};
const saved = config => JSON.parse(JSON.stringify(toSavedDrawerDesign(config, 'in')));
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1 / 32, `${msg}: ${a} vs ${b}`);

test('a plain cabinet takes its new width and depth', () => {
  const r = resizeDesign(saved(base), 'width', 30.5);
  assert.ok(!('error' in r), r.error);
  close(boxSize(r.box, 'width'), 30.5, 'width');
  const d = resizeDesign(r.design, 'depth', 20);
  assert.ok(!('error' in d), d.error);
  close(boxSize(d.box, 'depth'), 20, 'depth');
});

test('an L-shaped corner desk stretches its main run and its return', () => {
  const run = {
    enabled: true, wallWidth: 100, leftEnd: 'open', rightEnd: 'wall', deskUppers: false,
    sections: [{ kind: 'cabinet' }, { kind: 'desk', width: 30 }],
    corner: { side: 'right', wallLength: 72, end: 'open', sections: [{ kind: 'desk', width: 30 }, { kind: 'cabinet', mirror: true }] },
  };
  const raw = saved({ ...base, run });
  const before = designBox(raw);
  assert.ok('box' in before);
  const wider = resizeDesign(raw, 'width', boxSize(before.box, 'width') + 7.25);
  assert.ok(!('error' in wider), wider.error);
  close(boxSize(wider.box, 'width'), boxSize(before.box, 'width') + 7.25, 'main run');
  close(wider.design.config.run.sections[1].width, 37.25, 'the desk gap took it');
  const deeper = resizeDesign(wider.design, 'depth', boxSize(before.box, 'depth') - 4);
  assert.ok(!('error' in deeper), deeper.error);
  close(boxSize(deeper.box, 'depth'), boxSize(before.box, 'depth') - 4, 'return');
  close(deeper.design.config.run.corner.sections[0].width, 26, 'the return desk gap took it');
});

test('a size the design can’t take is refused with the reason', () => {
  const r = resizeDesign(saved({ ...base, run: { enabled: true, wallWidth: 60, leftEnd: 'open', rightEnd: 'open', deskUppers: false, sections: [{ kind: 'cabinet' }, { kind: 'desk', width: 30 }, { kind: 'cabinet' }] } }), 'width', 50);
  assert.ok('error' in r);
});

test('a tight desk gap is allowed when resizing; only a gap squeezed to nothing is refused', () => {
  const run = {
    enabled: true, wallWidth: 100, leftEnd: 'open', rightEnd: 'open', deskUppers: false,
    sections: [{ kind: 'cabinet' }, { kind: 'desk', width: 30 }, { kind: 'cabinet' }],
  };
  const raw = saved({ ...base, run });
  const width = boxSize(designBox(raw).box, 'width');
  const r = resizeDesign(raw, 'width', width - 22);
  assert.ok(!('error' in r), r.error);
  close(r.design.config.run.sections[1].width, 8, 'an 8" gap');
});

test('knee space meeting an open corner leaves out the corner filler that would stand in it', async () => {
  const { buildDrawerPlan, runSolids } = await import('../src/lib/drawerUnit.ts');
  const corner = sections => ({ ...base, run: {
    enabled: true, wallWidth: 100, leftEnd: 'open', rightEnd: 'wall', deskUppers: false,
    sections: [{ kind: 'cabinet' }, { kind: 'desk', width: 30 }],
    corner: { side: 'right', wallLength: 72, end: 'open', sections },
  } });
  const knee = corner([{ kind: 'desk', width: 30 }, { kind: 'cabinet', mirror: true }]);
  const plan = buildDrawerPlan(knee);
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.run.corner.cornerFiller, null);
  assert.ok(!runSolids(plan, knee).some(s => s.name === 'Corner filler'));
  assert.ok(!plan.parts.some(p => p.name === 'Corner filler'));
  assert.match(plan.warnings.join(' '), /inside corner/);
  const cabinets = { ...knee, run: { ...knee.run, sections: [{ kind: 'cabinet' }, { kind: 'cabinet' }] } };
  const cabinetsPlan = buildDrawerPlan({ ...cabinets, run: { ...cabinets.run, corner: { ...cabinets.run.corner, sections: [{ kind: 'cabinet' }] } } });
  assert.ok(cabinetsPlan.parts.some(p => p.name === 'Corner filler'), 'cabinets on both legs still get one');
});
