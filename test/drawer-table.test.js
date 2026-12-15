import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDrawerPlan, DEFAULT_PULL, deskSolids, drawerDesignToFields, readSavedDrawerDesign, toSavedDrawerDesign } from '../src/lib/drawerUnit.ts';
import { drawerHardwareList } from '../src/lib/drawerEstimate.ts';
import { drawerJigs } from '../src/lib/drawerExport.ts';
import { drawerGuideSteps } from '../src/lib/drawerGuide.ts';
import { DRAWER_TEMPLATES } from '../src/lib/drawerTemplates.ts';
import { cabinetBox } from '../src/lib/builtinRoom.ts';
import { resizeDesign } from '../src/lib/builtinResize.ts';

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
const base = {
  frontStyle: 'inset',
  thickness: 0.75, width: 24, height: 30, depth: 24, drawers: 3, gap: 0.125,
  pull: { ...DEFAULT_PULL, enabled: false }, boxThickness: 0.5, bottomThickness: 0.25, backThickness: 0.25,
  base: 'kick', footHeight: 0.5, casterHeight: 2,
};
const table = (desk = {}) => ({ ...base, desk: { enabled: true, layout: 'none', width: 72, height: 36, depth: 25, topLayers: 2, ...desk } });
const box = (solids, re) => cabinetBox(solids.filter(s => re.test(s.name)));

test('a top with no cabinets has only its top and supports', () => {
  const c = table({ support: 'panels', insetEnds: 4, insetFront: 1 });
  const plan = buildDrawerPlan(c);
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.drawers.length, 0);
  assert.equal(plan.unitCount, 0);
  assert.deepEqual(plan.parts.map(p => `${p.qty} ${p.name}`), ['2 Table top', '2 End panel', '1 Back rail']);
  const panel = plan.parts.find(p => p.name === 'End panel');
  close(panel.length, 36 - 1.5, 'panels stand under the top');
  close(panel.width, 25 - 2, 'set in from the front and back');
  const solids = deskSolids(plan, c);
  const all = cabinetBox(solids);
  close(all.maxX - all.minX, 72, 'overall width is the top');
  close(all.maxY, 36, 'top at the height');
  // Set in 4″ from each end.
  close(box(solids, /^Left support$/).minX, 4, 'left support set in');
  close(box(solids, /^Right support$/).maxX, 72 - 4, 'right support set in');
  close(plan.desk.table.knee, 72 - 8 - 1.5, 'knee space between the panels');
  assert.deepEqual(drawerJigs(plan, c, String), []);
  assert.ok(!drawerHardwareList(plan, c, 'in').some(i => i.key === 'front-screws'));
});

test('C- and T-frame legs: a post at the back or in the middle, bought, not cut', () => {
  for (const support of ['c-frame', 't-frame']) {
    const c = table({ support, insetEnds: 3, insetFront: 1 });
    const plan = buildDrawerPlan(c);
    assert.deepEqual(plan.errors, []);
    assert.deepEqual(plan.parts.map(p => p.name), ['Table top']);
    const post = box(deskSolids(plan, c), /^Left support post$/);
    if (support === 'c-frame') close(post.maxZ, 25 - 1, 'C-frame post at the back');
    else close((post.minZ + post.maxZ) / 2, 12.5, 'T-frame post in the middle');
    const legs = drawerHardwareList(plan, c, 'in').find(i => i.key === 'table-frames');
    assert.equal(legs.qty, 2);
    assert.match(legs.name, support === 'c-frame' ? /C-frame/ : /T-frame/);
  }
});

test('a corner top: a return at one end, supports at each end and both sides of the corner', () => {
  for (const side of ['left', 'right']) {
    const c = table({ support: 'c-frame', corner: { side, length: 60, depth: 24 } });
    const plan = buildDrawerPlan(c);
    assert.deepEqual(plan.errors, []);
    assert.deepEqual(plan.parts.map(p => `${p.qty} ${p.name} ${p.length}×${p.width}`), ['2 Table top 72×25', '2 Return top 35×24']);
    const solids = deskSolids(plan, c);
    const ret = box(solids, /^Return top$/);
    close(ret.maxX - ret.minX, 24, 'return depth');
    assert.ok(side === 'right' ? ret.maxX === 72 : ret.minX === 0, `return at the ${side}`);
    const all = cabinetBox(solids);
    close(all.maxZ - all.minZ, 60, 'return reaches 60″ from the back wall');
    assert.equal(plan.desk.table.supports.length, 4);
    assert.equal(drawerHardwareList(plan, c, 'in').find(i => i.key === 'table-frames').qty, 4);
    assert.ok(plan.desk.table.returnKnee > 20);
  }
});

test('a corner top on side panels has no panels at the corner: its back rails meet there', () => {
  for (const side of ['left', 'right']) {
    const c = table({ support: 'panels', corner: { side, length: 60, depth: 25 } });
    const plan = buildDrawerPlan(c);
    assert.deepEqual(plan.errors, []);
    const t = plan.desk.table;
    assert.deepEqual(t.supports.map(s => s.role), ['end', 'end'], 'only the two end panels');
    assert.ok(!plan.parts.some(p => /Corner panel/.test(p.name)));
    assert.equal(plan.parts.find(p => p.name === 'End panel').qty, 2);
    const solids = deskSolids(plan, c);
    const back = box(solids, /^Back rail$/), ret = box(solids, /^Return rail$/);
    // The two rails meet in the back corner: their boxes touch.
    assert.ok(back.maxX >= ret.minX - 1e-6 && back.minX <= ret.maxX + 1e-6, 'back rail reaches the return rail');
    assert.ok(ret.maxZ >= back.minZ - 1e-6, 'return rail reaches the back rail');
    assert.ok(t.knee > 60 && t.returnKnee > 50, `open space reaches into the corner (${t.knee}, ${t.returnKnee})`);
    assert.match(plan.parts.find(p => p.name === 'Back rail').note, /wall studs/);
  }
});

test('supports set too far in, or a return too short, are caught', () => {
  assert.match(buildDrawerPlan(table({ insetEnds: 40 })).errors.join(' '), /overhang|space to sit/);
  assert.match(buildDrawerPlan(table({ insetFront: 10 })).errors.join(' '), /only/);
  assert.match(buildDrawerPlan(table({ corner: { side: 'right', length: 30, depth: 24 } })).errors.join(' '), /reach past/);
  assert.match(buildDrawerPlan(table({ insetEnds: 12 })).warnings.join(' '), /overhang/);
});

test('a top with no cabinets saves, reloads, resizes and has its own guide', () => {
  const c = table({ support: 't-frame', insetEnds: 5, insetFront: 2, corner: { side: 'left', length: 66, depth: 22 } });
  const saved = readSavedDrawerDesign(JSON.parse(JSON.stringify(toSavedDrawerDesign(c, 'in'))));
  assert.deepEqual(saved.config.desk, { ...c.desk, openEnd: 'legs' });
  const fields = drawerDesignToFields(saved);
  assert.equal(fields.deskLayout, 'none');
  assert.equal(fields.deskSupport, 't-frame');
  assert.equal(fields.deskInsetEnds, '5');
  assert.equal(fields.deskCorner, true);
  assert.equal(fields.deskReturnLength, '66');
  const deeper = resizeDesign(toSavedDrawerDesign(c, 'in'), 'depth', 70);
  assert.ok(!('error' in deeper), 'error' in deeper ? deeper.error : '');
  close(deeper.box.maxZ - deeper.box.minZ, 70, 'depth stretches the return');
  const guide = drawerGuideSteps(buildDrawerPlan(c), c, 'in');
  assert.deepEqual(guide.steps.map(s => s.id), ['table-top', 'table-supports', 'table-tie', 'table-on']);
});

test('the countertop templates build cleanly', () => {
  for (const id of ['countertop-legs', 'corner-countertop-legs']) {
    assert.ok(DRAWER_TEMPLATES.some(t => t.id === id), id);
  }
});

test('a table top can be a butcher-block slab instead of plywood', () => {
  const c = table({ support: 'c-frame', topMaterial: 'butcher', topThickness: 1.75, corner: { side: 'right', length: 60, depth: 25 } });
  const plan = buildDrawerPlan(c);
  assert.deepEqual(plan.errors, []);
  const t = plan.desk.table;
  assert.equal(t.material, 'butcher');
  close(t.topThickness, 1.75, 'the slab sets the top thickness');
  close(t.height, 36 - 1.75, 'the legs stand under the slab');
  const tops = plan.parts.filter(p => / top/.test(p.name) || /^Table top/.test(p.name));
  assert.deepEqual(tops.map(p => `${p.qty} ${p.name}`), ['1 Table top (butcher block)', '1 Return top (butcher block)']);
  for (const p of tops) { assert.equal(p.material, 'solid'); close(p.thickness, 1.75, p.name); }
  assert.equal(plan.banding, null, 'a solid top needs no edge banding');
  const hw = drawerHardwareList(plan, c, 'in');
  assert.equal(hw.filter(i => i.priceKey === 'butcherBlock').length, 2);
  const guide = drawerGuideSteps(plan, c, 'in').steps;
  const topStep = guide.find(s => s.id === 'table-top');
  assert.equal(topStep.parts.length, 2);
  assert.match(topStep.instructions.join(' '), /Seal both faces/);
  assert.match(guide.find(s => s.id === 'table-on').instructions.join(' '), /slotted/);
  // Saved and read back.
  const read = readSavedDrawerDesign(JSON.parse(JSON.stringify(toSavedDrawerDesign(c, 'in', 'overall'))));
  assert.equal(read.config.desk.topMaterial, 'butcher');
  close(read.config.desk.topThickness, 1.75, 'thickness round-trips');
  const fields = drawerDesignToFields(read);
  assert.equal(fields.deskTopMaterial, 'butcher');
  assert.equal(fields.deskTopThickness, '1 3/4');
});

test('a butcher-block top outside 3/4" to 2" is refused', () => {
  assert.match(buildDrawerPlan(table({ topMaterial: 'butcher', topThickness: 3 })).errors.join(' '), /butcher-block top is outside/);
});
