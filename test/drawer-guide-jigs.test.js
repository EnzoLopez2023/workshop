import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDrawerPlan, DEFAULT_PULL, sheetParts } from '../src/lib/drawerUnit.ts';
import { drawerFeatureSummary, drawerJigs, drawerPartFaces, jigCuts } from '../src/lib/drawerExport.ts';
import { drawerGuideSteps } from '../src/lib/drawerGuide.ts';
import { drawerPacketHtml } from '../src/lib/buildPacket.ts';
import { extraSheetsFor, guidePrintHtml, planPartSheets, planSheetsByThickness, sheetLayoutSvg } from '../src/lib/buildGuide.ts';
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
  assert.match(extra, /4 sheets of 3\/4&quot; \(19 mm\), 2 sheets of 1\/2&quot; \(12\.7 mm\), 1 sheet of 1\/4&quot; \(6\.4 mm\)/);
  const html = guidePrintHtml(guide, new Map(), 'Unit', '', f, extra);
  assert.match(html, /Make the shop jigs/);
  assert.match(html, /Jigs for this step:/);
  assert.doesNotMatch(html, /undefined|NaN/);
});

/** Full-length strips on a sheet plan: one for each fence setting down the sheets' left edges. */
const strips = sheets => sheets.layouts.flatMap(l => l.placed.filter(p => p.x === 0));

test('sheet layouts are the cutting order\u2019s strips, with every part along the grain', () => {
  const parts = sheetParts(plan.parts);
  const order = cuttingOrder(parts);
  for (const { thickness, sheets } of planSheetsByThickness(parts, 'in')) {
    assert.equal(sheets.endsReused, false);
    for (const p of sheets.layouts.flatMap(l => l.placed)) {
      const part = parts.find(x => x.name === p.partName);
      // Only the back is wider than a sheet, so only the back is turned.
      const [length, width] = part.width > 48 ? [part.width, part.length] : [part.length, part.width];
      assert.ok(Math.abs(p.length - length) < 1e-6 && Math.abs(p.width - width) < 1e-6, `${p.partName} runs along the grain`);
    }
    for (const rip of order.find(g => g.thickness === thickness).rips) {
      assert.equal(strips(sheets).filter(p => Math.abs(p.width - rip.width) < 1e-6).length, rip.strips, `${rip.width} strips`);
    }
  }
  assert.deepEqual(planSheetsByThickness(parts, 'in').map(g => g.sheets.layouts.length), [4, 2, 1]);
});

test('narrow parts come from strip ends only when that saves a sheet, still along the grain', () => {
  const part = (name, qty, length, width) => ({ name, qty, length, width, thickness: 0.75 });
  const parts = [part('Panel', 2, 60, 23), part('Rail', 8, 30, 5)];
  const sheets = planPartSheets(parts, 0.75, 'in');
  assert.equal(sheets.layouts.length, 1);
  assert.equal(sheets.endsReused, true);
  const placed = sheets.layouts[0].placed;
  assert.equal(placed.length, 10);
  assert.ok(placed.every(p => p.length > p.width));
  placed.forEach((a, i) => placed.slice(i + 1).forEach(b => assert.ok(
    a.x + a.length <= b.x + 1e-6 || b.x + b.length <= a.x + 1e-6 || a.y + a.width <= b.y + 1e-6 || b.y + b.width <= a.y + 1e-6, `${a.partName} overlaps ${b.partName}`)));
});

test('extra parts use real offcuts before new sheets', () => {
  const part = (qty, length, width) => ({ name: 'P', qty, length, width, thickness: 0.75 });
  const sheets = planPartSheets([part(1, 96, 30)], 0.75, 'in'); // leaves 96 × 17 7/8
  assert.equal(extraSheetsFor(sheets, [part(5, 17, 18)], 0.75, 'in'), 0, 'turned to fit');
  assert.equal(extraSheetsFor(sheets, [part(6, 17, 18)], 0.75, 'in'), 1);
  assert.equal(extraSheetsFor(sheets, [part(1, 20, 20)], 0.75, 'in'), 1);
});

test('every part on a sheet drawing shows its name and size, in type that prints readably', () => {
  for (const { sheets } of planSheetsByThickness(sheetParts(plan.parts), 'in')) {
    for (const layout of sheets.layouts) {
      const svg = sheetLayoutSvg(layout, sheets.colors, f);
      for (const p of layout.placed) {
        assert.ok(svg.includes(p.partName), p.partName);
        assert.ok(svg.includes(`${f(p.length)} × ${f(p.width)}`.replaceAll('"', '&quot;')), `${p.partName} size`);
      }
      // A sheet prints 7.5" (540 pt) wide.
      const smallest = Math.min(...[...svg.matchAll(/font-size="([\d.]+)"/g)].map(m => Number(m[1])));
      assert.ok(smallest * 540 / 97 >= 6, `${(smallest * 540 / 97).toFixed(1)} pt`);
    }
  }
});

test('the print keeps a sheet step\u2019s heading with its first sheet, and parts under the picture', () => {
  const html = guidePrintHtml(guide, new Map(), 'Unit', '', f);
  const sheet = html.slice(html.indexOf('class="with-first"'));
  assert.ok(sheet.indexOf('Sheet 1 of 4') < sheet.indexOf('Sheet 2 of 4'));
  assert.match(sheet, /^class="with-first">[\s\S]*?<h2>[\s\S]*?Sheet 1 of 4[\s\S]*?<\/figure>\s*<\/div>\s*<figure>/);
  const box = html.slice(html.indexOf('Box joints up close'));
  assert.ok(box.includes('class="wide"'), 'joint drawings use the full width');
});

test('a step with parts and a drawing gives the drawing the large spot, with its instructions below', () => {
  const html = guidePrintHtml(guide, new Map(), 'Unit', '', f);
  const step = html.split('<section class="step').find(x => x.includes('Marking out a side'));
  assert.ok(step?.startsWith(' with-drawing"'));
  assert.ok(step.indexOf('Marking out a side') < step.indexOf('<h2>'));
  assert.ok(step.indexOf('<table>') < step.indexOf('<ol>'), 'parts beside the drawing, instructions below');
  assert.equal(step.split('<ol>').length, 2);
});
