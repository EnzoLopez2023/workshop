import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBoth, inchText, sizeLines, sizeText, splitBoth, withBothUnits } from '../src/lib/bothUnits.ts';
import { sheetLayoutSvg } from '../src/lib/buildGuide.ts';

test('a length reads in the design unit first, then the other', () => {
  assert.equal(formatBoth(17.5, 'in'), '17 1/2" (444.5 mm)');
  assert.equal(formatBoth(18 / 25.4, 'mm'), '18 mm (23/32")');
  assert.equal(inchText(5.2 / 25.4), '0.205"', 'a thin sheet isn’t rounded to a misleading fraction');
  assert.equal(inchText(0), '0"');
});

test('a run of sizes keeps each system together', () => {
  const f = i => formatBoth(i, 'in');
  const m = i => formatBoth(i, 'mm');
  assert.equal(sizeText(f(96), f(48)), '96" × 48" (2438.4 × 1219.2 mm)');
  assert.equal(sizeText(m(4), m(2)), '101.6 mm × 50.8 mm (4" × 2")');
  assert.equal(sizeText('4"', '2"'), '4" × 2"', 'single-unit lengths pass through');
  assert.deepEqual(sizeLines(f(4), f(2)), { main: '4" × 2"', other: '101.6 × 50.8 mm' });
  assert.deepEqual(splitBoth(`Side ${f(12)} to sit`), { main: 'Side 12" to sit', other: '304.8 mm' });
});

test('text gets whichever unit it is missing, once', () => {
  const cases = {
    '1869 mm × 101.6 mm × 18 mm': '1869 mm × 101.6 mm × 18 mm (73 19/32" × 4" × 23/32")',
    'A 1887 mm wide unit': 'A 1887 mm (74 9/32") wide unit',
    '18 mm-wide dado': '18 mm-wide (23/32") dado',
    'a 22" shelf': 'a 22" (559 mm) shelf',
    '3 3/4″ (96 mm) pulls': '3 3/4″ (96 mm) pulls',
    '1/4″-20 levelers': '1/4″-20 levelers',
    '42 × 42 × 21 mm': '42 × 42 × 21 mm',
    '40 ft': '40 ft (12.2 m)',
    'About 68 sq ft, two coats': 'About 68 sq ft (6.3 m²), two coats',
  };
  for (const [from, to] of Object.entries(cases)) {
    assert.equal(withBothUnits(from), to);
    assert.equal(withBothUnits(to), to, 'safe to apply twice');
  }
  for (const text of [formatBoth(17.5, 'in'), formatBoth(17.5, 'mm')]) assert.equal(withBothUnits(text), text);
});

test('sheet drawings label a part in both units on separate lines', () => {
  const layout = { sheetIndex: 0, sheetLength: 96, sheetWidth: 48, wastePercent: 0, placed: [{ pieceId: 'a', partName: 'Side', x: 0, y: 0, length: 29, width: 29 }] };
  const svg = sheetLayoutSvg(layout, new Map(), i => formatBoth(i, 'mm'));
  assert.match(svg, />736\.6 mm × 736\.6 mm<tspan [^>]*>29&quot; × 29&quot;<\/tspan>/);
});
