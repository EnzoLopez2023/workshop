import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDrawerPlan, DEFAULT_PULL, sheetParts } from '../src/lib/drawerUnit.ts';
import { drawerFeatureSummary, drawerJigs, drawerPartFaces, jigCuts } from '../src/lib/drawerExport.ts';
import { drawerGuideSteps } from '../src/lib/drawerGuide.ts';
import { drawerPacketHtml } from '../src/lib/buildPacket.ts';
import { guidePrintHtml } from '../src/lib/buildGuide.ts';
import { cuttingOrder } from '../src/lib/cuttingOrder.ts';
import { formatLength } from '../src/lib/shelving.ts';

// Three columns of five on an integrated toe kick, banded, under a walnut slab.
const config = {
  thickness: 0.75, width: 75, height: 29, depth: 29, drawers: 15, gap: 0.125, frontStyle: 'inset', pull: DEFAULT_PULL,
  boxThickness: 0.75, bottomThickness: 0.5, backThickness: 0.25, base: 'kick', footHeight: 0.5, casterHeight: 2,
  kickHeight: 3, kickSetback: 2, edgeBanding: true, bandingThickness: 0.5 / 25.4,
  columns: [{ drawers: 5 }, { drawers: 5 }, { drawers: 5 }],
  countertop: { material: 'butcher', thickness: 1.5, layers: 1, overhangFront: 1, overhangSides: 0 },
};
const f = inches => formatLength(inches, 'in');
const plan = buildDrawerPlan(config);
const guide = drawerGuideSteps(plan, config, 'in');
const step = id => guide.steps.find(s => s.id === id);
const index = id => guide.steps.findIndex(s => s.id === id);
const jigs = drawerJigs(plan, config, f);

test('the jig step lists every piece, fences and spacer pairs included', () => {
  assert.deepEqual(plan.errors, []);
  const qty = name => step('jigs').parts.filter(p => p.name === name).reduce((n, p) => n + p.qty, 0);
  assert.equal(qty('Partition spacer'), 2);
  assert.equal(qty('Slide spacer block (bottom)') + qty('Slide spacer block (upper)'), 10, 'a pair for each of the five slides');
  assert.equal(qty('Clamping square'), 4);
  assert.equal(qty('Finger-pull template: fence'), 2);
  assert.equal(qty('Bottom reveal shim'), 2);
  assert.equal(jigCuts(jigs, plan, config).length, jigs.length, 'no jig is left out');
});

test('each jig points at the numbered step that uses it, and that step names it', () => {
  const spacer = step('jigs').parts.find(p => p.name === 'Partition spacer');
  assert.equal(spacer.note, `Saw · for step ${index('case-inside') + 1}`);
  assert.deepEqual(step('case-inside').jigs, ['Partition spacers']);
  assert.ok(step('jigs').parts.every(p => /for steps? \d/.test(p.note)), 'every piece has a step');
  for (const s of guide.steps) if (s.jigs) assert.ok(index('jigs') < index(s.id), `${s.id} comes after the jigs are made`);
});

test('notches, banding and front screw holes come before the parts are out of reach', () => {
  assert.match(step('case-joinery').instructions.join(' '), /toe-kick notch/);
  assert.ok(index('case-joinery') < index('edge-banding'));
  assert.ok(index('edge-banding') < index('pulls'));
  assert.ok(index('front-screws') < index('box-glue'), 'the template only fits a loose box front');
  const holes = jigs.find(j => j.face.id.startsWith('screw-template')).face.features.filter(x => x.kind === 'hole');
  assert.equal(holes.length, 4, 'as many holes as the guide calls for');
});

test('countertop screws stay inside the slab', () => {
  assert.match(step('countertop').cautions[0], /shorter than 1 1\/4"/);
});

test('no rip is wider than the sheet, and no piece is lost', () => {
  const order = cuttingOrder(sheetParts(plan.parts));
  for (const g of order) for (const r of g.rips) assert.ok(r.width <= 48, `${r.width}`);
  assert.equal(order.flatMap(g => g.rips).reduce((n, r) => n + r.pieces, 0), sheetParts(plan.parts).reduce((n, p) => n + p.qty, 0));
});

test('matching columns and boxes are described once', () => {
  assert.equal(step('slides').instructions.filter(x => /case side/.test(x)).length, 1);
  assert.equal(step('drawers').instructions.length, 2);
  assert.match(step('box-glue').summary, /every drawer is the same/);
});

test('the packet and a side\u2019s CNC summary say what they mean', () => {
  const side = drawerPartFaces(plan, config).find(x => x.piece === 'Left side');
  assert.match(drawerFeatureSummary(side), /^toe-kick notch/);
  const extra = drawerPacketHtml({ plan, config, units: 'in', hardware: [], quantity: (q, u) => `${q} ${u}`, jigs });
  assert.match(extra, /4 sheets of 3\/4&quot;, 2 sheets of 1\/2&quot;, 1 sheet of 1\/4&quot;/);
  const html = guidePrintHtml(guide, new Map(), 'Unit', '', f, extra);
  assert.match(html, /Make the shop jigs/);
  assert.match(html, /Jigs for this step:/);
  assert.doesNotMatch(html, /undefined|NaN/);
});
