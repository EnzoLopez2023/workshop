// How to use each shop jig, as pictures: one small drawing per step showing the jig
// (blue) on the workpiece (wood), where it registers, and what the tool does. The
// drawings are schematic, not to scale; the captions carry this design's measurements.

import type { DrawerJig } from './drawerExport.ts';

export interface JigPanel {
  /** A standalone SVG. */
  svg: string;
  caption: string;
}

export interface JigVisual {
  /** The steps, in order, each with its picture. */
  panels: JigPanel[];
  /** Steps that are lists of sizes rather than actions: shown as plain notes. */
  notes: string[];
}

// ── Drawing kit ───────────────────────────────────────────────────────────────

const W = 280;
const H = 170;
const INK = '#15332e';
const WOOD = '#ecd5ab';
const WOOD2 = '#d9b983';
const JIG = '#9cc9ee';
const JIG_EDGE = '#1d5f8f';
const ACT = '#c0552f';
const MUTE = '#58716b';
const STEEL = '#b9c4c9';

type Pt = [number, number];
const n = (v: number) => v.toFixed(1);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const box = (x: number, y: number, w: number, h: number, fill = WOOD, stroke = INK, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"${extra}/>`;
const jig = (x: number, y: number, w: number, h: number, opacity = 0.9, extra = '') => box(x, y, w, h, JIG, JIG_EDGE, ` fill-opacity="${opacity}"${extra}`);
const poly = (pts: Pt[], fill: string, stroke = INK, extra = '') =>
  `<polygon points="${pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"${extra}/>`;
const line = (x1: number, y1: number, x2: number, y2: number, color = INK, width = 1, dash = '') =>
  `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`;
/** An action arrow: what moves, or where to look. */
const arrow = (x1: number, y1: number, x2: number, y2: number, color = ACT) =>
  `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${color}" stroke-width="1.8" marker-end="url(#${color === ACT ? 'act' : 'ink'})" stroke-linecap="round"/>`;
const text = (x: number, y: number, label: string, anchor: 'start' | 'middle' | 'end' = 'middle', color = INK, size = 10.5, weight = 500) =>
  `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${color}" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(label)}</text>`;
const circle = (x: number, y: number, r: number, fill: string, stroke = INK, width = 1.2) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
/** A drill or router bit seen end on, with a cross. */
const bit = (x: number, y: number, r = 6) =>
  circle(x, y, r, '#fff', ACT, 1.8) + line(x - r - 3, y, x + r + 3, y, ACT, 1) + line(x, y - r - 3, x, y + r + 3, ACT, 1);
/** A clamp gripping at (x, y): a steel C opening to the given side. */
const clamp = (x: number, y: number, side: 'up' | 'down' | 'left' | 'right' = 'up') => {
  const d = side === 'up' ? `M${n(x - 7)},${n(y)} v-14 h14 v14` : side === 'down' ? `M${n(x - 7)},${n(y)} v14 h14 v-14`
    : side === 'left' ? `M${n(x)},${n(y - 7)} h-14 v14 h14` : `M${n(x)},${n(y - 7)} h14 v14 h-14`;
  return `<path d="${d}" fill="none" stroke="${STEEL}" stroke-width="4.5" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="1" stroke-linejoin="round" opacity="0.55"/>`;
};
const screw = (x: number, y: number) => circle(x, y, 2.6, '#fff', INK, 1) + line(x - 1.8, y, x + 1.8, y, INK, 0.9);
/** A pencil mark. */
const tick = (x1: number, y1: number, x2: number, y2: number) => line(x1, y1, x2, y2, ACT, 2.2);

const frame = (body: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}" font-family="-apple-system, 'Segoe UI', system-ui, sans-serif">`
  + '<defs>'
  + `<marker id="act" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="${ACT}"/></marker>`
  + `<marker id="ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="${INK}"/></marker>`
  + '</defs>'
  + `<rect width="${W}" height="${H}" fill="#fff"/>${body.join('')}</svg>`;

// ── Pull templates ────────────────────────────────────────────────────────────

/** The template on a front (or box front), seen face on: plate, fence line, notch or hole, waste. */
function pullScene(stage: 'make' | 'place' | 'rout', hole: boolean, part: string): string {
  const x0 = 30, x1 = 250, edge = 74, top = 50, bottom = 116, cx = 140;
  const out: string[] = [];
  if (stage !== 'make') {
    out.push(box(x0, edge, x1 - x0, 68));
    out.push(text(cx, 134, part, 'middle', MUTE));
    // What the bit removes.
    out.push(hole
      ? `<rect x="${cx - 40}" y="${edge + 8}" width="80" height="18" rx="9" fill="${ACT}" fill-opacity="0.45"/>`
      : poly([[cx - 36, edge], [cx - 27, edge + 22], [cx + 27, edge + 22], [cx + 36, edge]], ACT, 'none', ' fill-opacity="0.45"'));
  }
  const plate: Pt[] = hole
    ? [[x0, top], [x1, top], [x1, bottom], [x0, bottom]]
    : [[x0, top], [cx - 40, top], [cx - 28, edge + 22], [cx + 28, edge + 22], [cx + 40, top], [x1, top], [x1, bottom], [x0, bottom]];
  out.push(poly(plate, JIG, JIG_EDGE, ' fill-opacity="0.82"'));
  if (hole) out.push(`<rect x="${cx - 40}" y="${edge + 8}" width="80" height="18" rx="9" fill="${stage === 'make' ? '#fff' : 'none'}" stroke="${JIG_EDGE}" stroke-width="1.2"/>`);
  // The fence strips, under the overhang, against the part's top edge.
  const gap = hole ? 0 : 44;
  for (const [fx0, fx1] of hole ? [[x0, x1]] : [[x0, cx - gap], [cx + gap, x1]]) out.push(box(fx0, edge - 9, fx1 - fx0, 9, JIG_EDGE, JIG_EDGE, ' fill-opacity="0.55"'));
  out.push(line(x0 - 8, edge, x1 + 8, edge, JIG_EDGE, 1, '4 3'));

  if (stage === 'make') {
    out.push(text(cx, 110, 'plate: 1/2″ MDF or plywood', 'middle', INK, 10.5, 600));
    out.push(arrow(62, 136, 62, edge + 2, INK), text(30, 150, 'fence strips, glued underneath on the fence line', 'start'));
    out.push(text(cx, 18, hole ? 'the hole sits below the fence line' : 'the notch opens through this edge', 'middle', MUTE));
    if (!hole) out.push(arrow(cx, 24, cx, top + 6, INK));
  } else if (stage === 'place') {
    out.push(arrow(x0 - 22, 96, x0 - 2, 96), arrow(x1 + 22, 96, x1 + 2, 96));
    out.push(text(x0 - 22, 158, 'ends flush', 'start', ACT, 10.5, 600), text(x1 + 22, 158, 'ends flush', 'end', ACT, 10.5, 600));
    out.push(arrow(200, 24, 208, edge - 11), text(cx, 18, 'fence hooks over the top edge', 'middle', ACT, 10.5, 600));
  } else {
    out.push(clamp(x0 + 20, top + 14, 'up'), clamp(x1 - 20, top + 14, 'up'));
    out.push(bit(cx + 14, edge + 15));
    if (!hole) out.push(`<path d="M${cx - 30},${top + 8} Q${cx - 24},${edge + 14} ${cx - 2},${edge + 14}" fill="none" stroke="${ACT}" stroke-width="1.8" marker-end="url(#act)"/>`);
    out.push(text(cx, 22, 'pattern bit: its bearing rides the template', 'middle', ACT, 10.5, 600));
    out.push(text(cx, 160, 'jigsaw most of the red waste out first', 'middle', MUTE));
  }
  return frame(out);
}

// ── Case interior, from the side: story stick and spacer blocks ───────────────

/** One opening seen from the front: sides, bottom panel, and whatever stands in it. */
function opening(inner: string[], extra: string[] = []): string {
  return frame([
    box(40, 14, 14, 142), box(226, 14, 14, 142), box(54, 142, 172, 14, WOOD2),
    ...inner, ...extra,
    text(47, 166, 'side', 'middle', MUTE, 9.5), text(233, 166, 'side', 'middle', MUTE, 9.5), text(140, 166, 'bottom panel', 'middle', MUTE, 9.5),
  ]);
}

function stickScene(second: boolean): string {
  const marks = [118, 86, 54];
  const stick = (x: number) => [jig(x, 22, 12, 120), ...marks.map(y => line(x, y, x + 12, y, JIG_EDGE, 1.4))];
  const left = [...stick(54), ...marks.map(y => tick(66, y, 78, y))];
  if (!second) {
    return opening(left, [
      arrow(120, 132, 70, 142, INK), text(124, 130, 'stands on the bottom panel', 'start'),
      arrow(120, 70, 82, 86), text(124, 66, 'tick at the bottom', 'start', ACT, 10.5, 600), text(124, 79, 'of each notch', 'start', ACT, 10.5, 600),
    ]);
  }
  return opening([...left, ...stick(214), ...marks.map(y => tick(202, y, 214, y)), ...marks.map(y => line(80, y, 200, y, MUTE, 0.8, '3 3'))], [
    arrow(100, 36, 180, 36), text(140, 30, 'same stick, other side', 'middle', ACT, 10.5, 600),
    text(140, 106, 'marks line up', 'middle', MUTE),
  ]);
}

function spacerScene(second: boolean): string {
  // Against the left side: block, slide, block, slide…
  const slide = (y: number, on = false) => box(54, y, 150, 10, on ? '#fff' : STEEL, on ? ACT : INK);
  const inner = [jig(58, 114, 26, 28), slide(104, !second), text(71, 132, '1', 'middle', JIG_EDGE, 11, 700)];
  if (second) inner.push(jig(58, 70, 26, 34), slide(60, true), text(71, 91, '2', 'middle', JIG_EDGE, 11, 700));
  return opening(inner, second
    ? [arrow(150, 40, 150, 58), text(140, 30, 'next slide rests on block 2', 'middle', ACT, 10.5, 600), arrow(112, 88, 86, 88, INK), text(116, 86, 'block 2 stands on', 'start'), text(116, 98, 'the slide below', 'start')]
    : [arrow(150, 82, 150, 102), text(140, 62, 'slide rests on the block,', 'middle', ACT, 10.5, 600), text(140, 75, 'then screw it on', 'middle', ACT, 10.5, 600),
      arrow(112, 130, 86, 130, INK), text(116, 126, 'block 1 stands on', 'start'), text(116, 138, 'the bottom panel', 'start'), screw(100, 109), screw(170, 109)]);
}

// ── Slides: setback block / front stop, seen from above ───────────────────────

function slideStopScene(inset: boolean, second: boolean): string {
  const out: string[] = [
    box(30, 40, 220, 16), text(140, 34, 'case side, from above', 'middle', MUTE, 9.5),
    line(30, 30, 30, 150, MUTE, 0.9, '3 3'), text(34, 162, 'case front', 'start', MUTE, 9.5),
  ];
  const stop = inset ? 30 + 26 : 30;
  out.push(inset ? jig(30, 56, 26, 22) : jig(8, 40, 22, 46));
  out.push(inset ? clamp(43, 78, 'down') : clamp(19, 86, 'down'));
  const sx = second ? stop : stop + 34;
  out.push(box(sx, 56, 170, 10, second ? '#fff' : STEEL, second ? ACT : INK), text(sx + 100, 82, 'slide', 'middle', MUTE));
  if (!second) {
    out.push(inset
      ? text(60, 100, 'block: flush with the front edge,', 'start') + text(60, 113, 'against the inside face', 'start')
      : text(34, 104, 'stop: clamped across the front edge,', 'start') + text(34, 117, 'sticking into the opening', 'start'));
    out.push(arrow(58, 96, inset ? 46 : 22, inset ? 80 : 88, INK));
  } else {
    out.push(arrow(sx + 60, 98, sx + 6, 70), text(sx + 66, 100, 'push the slide against it,', 'start', ACT, 10.5, 600), text(sx + 66, 113, 'then screw it on', 'start', ACT, 10.5, 600));
    out.push(screw(sx + 40, 61), screw(sx + 120, 61));
    if (inset) out.push(line(30, 124, 56, 124, INK, 1), line(30, 119, 30, 129, INK, 1), line(56, 119, 56, 129, INK, 1), text(34, 142, 'front thickness', 'start', INK, 9.5));
  }
  return frame(out);
}

// ── Drawer boxes ──────────────────────────────────────────────────────────────

function boxSlideScene(second: boolean): string {
  const out = [
    line(14, 136, 266, 136, INK, 1.6), text(262, 150, 'bench', 'end', MUTE, 9.5),
    box(40, 56, 200, 80), text(140, 50, 'box side', 'middle', MUTE, 9.5), text(34, 100, 'front', 'end', MUTE, 9.5),
    jig(70, 112, 110, 24), text(125, 128, 'block', 'middle', JIG_EDGE, 10.5, 700),
  ];
  const sx = second ? 40 : 62;
  out.push(box(sx, 102, 180, 10, second ? '#fff' : STEEL, second ? ACT : INK));
  if (!second) out.push(arrow(190, 86, 190, 100), text(140, 72, 'drawer member rests on the block', 'middle', ACT, 10.5, 600));
  else out.push(arrow(96, 88, 44, 102), text(100, 72, 'slide it flush with the', 'start', ACT, 10.5, 600), text(100, 85, 'box front, then screw', 'start', ACT, 10.5, 600), screw(78, 107), screw(160, 107));
  return frame(out);
}

function squaringScene(second: boolean): string {
  const x0 = 50, y0 = 26, w = 180, h = 112, b = 9, c = 12;
  const frameShape: Pt[] = [[x0 + b + c, y0 + b], [x0 + w - b - c, y0 + b], [x0 + w - b, y0 + b + c], [x0 + w - b, y0 + h - b - c], [x0 + w - b - c, y0 + h - b], [x0 + b + c, y0 + h - b], [x0 + b, y0 + h - b - c], [x0 + b, y0 + b + c]];
  const out = [
    box(x0 + b, y0 + b, w - 2 * b, h - 2 * b, '#f6ead2', 'none'),
    poly(frameShape, JIG, JIG_EDGE, ' fill-opacity="0.9"'), box(x0 + b + 22, y0 + b + 22, w - 2 * b - 44, h - 2 * b - 44, '#f6ead2', JIG_EDGE),
    box(x0, y0, b, h), box(x0 + w - b, y0, b, h), box(x0 + b, y0, w - 2 * b, b, WOOD2), box(x0 + b, y0 + h - b, w - 2 * b, b, WOOD2),
  ];
  if (!second) {
    out.push(text(140, 86, 'frame on the box bottom', 'middle', JIG_EDGE, 10.5, 700));
    out.push(arrow(22, 82, x0 - 2, 82), arrow(258, 82, x0 + w + 2, 82), arrow(140, 6, 140, y0 - 2), arrow(140, 164, 140, y0 + h + 2));
    out.push(text(140, 156, 'clamp the box closed around it', 'middle', ACT, 10.5, 600));
  } else {
    out.push(circle(x0 + b + 5, y0 + b + 5, 12, 'none', ACT, 1.8), arrow(96, 62, x0 + b + 16, y0 + b + 14));
    out.push(text(100, 62, 'clipped corners stay', 'start', ACT, 10.5, 600), text(100, 75, 'clear of the glue', 'start', ACT, 10.5, 600));
    out.push(text(140, 108, 'lift it out once the clamps are on', 'middle'));
  }
  return frame(out);
}

// ── Setup gauge ───────────────────────────────────────────────────────────────

function gaugeScene(fence: boolean): string {
  // A stepped block against a saw blade (height) or between blade and fence (distance).
  const table = [line(14, 124, 266, 124, INK, 1.6), text(262, 138, 'saw table', 'end', MUTE, 9.5)];
  const steps: Pt[] = [[150, 124], [150, 84], [176, 84], [176, 98], [202, 98], [202, 110], [228, 110], [228, 124]];
  if (!fence) {
    return frame([
      ...table,
      `<path d="M96,124 A30,30 0 0 1 150,110 L150,124 Z" fill="${STEEL}" stroke="${INK}" stroke-width="1.2"/>`, text(108, 142, 'blade', 'middle', MUTE, 9.5),
      poly(steps, JIG, JIG_EDGE), line(128, 98, 240, 98, ACT, 1, '4 3'),
      arrow(214, 60, 190, 94), text(150, 50, 'raise the blade until a tooth just', 'middle', ACT, 10.5, 600), text(150, 63, 'touches the top of that step', 'middle', ACT, 10.5, 600),
    ]);
  }
  return frame([
    ...table, box(120, 96, 8, 28, STEEL), text(124, 142, 'blade', 'middle', MUTE, 9.5),
    box(196, 70, 22, 54, WOOD2), text(207, 142, 'fence', 'middle', MUTE, 9.5),
    jig(128, 104, 68, 20), text(162, 118, 'step', 'middle', JIG_EDGE, 10.5, 700),
    arrow(244, 96, 220, 96), text(140, 50, 'stand the step between blade and fence,', 'middle', ACT, 10.5, 600), text(140, 63, 'slide the fence up to it and lock', 'middle', ACT, 10.5, 600),
  ]);
}

// ── Fronts: gap spacers, reveal gauge, screw template, pull jig, hinge cup jig ─

function gapSpacerScene(): string {
  return frame([
    box(40, 96, 200, 44), box(40, 40, 200, 44),
    jig(62, 84, 26, 12), jig(192, 84, 26, 12), jig(62, 140, 26, 6), jig(192, 140, 26, 6),
    line(14, 146, 266, 146, INK, 1.4), text(262, 160, 'bottom of the opening', 'end', MUTE, 9.5),
    arrow(140, 70, 96, 88), arrow(140, 70, 186, 88), text(140, 64, 'spacers between fronts', 'middle', ACT, 10.5, 600),
    arrow(140, 124, 96, 142, INK), text(140, 120, 'half-thickness shims under the bottom front', 'middle', INK, 9.5),
  ]);
}

function revealScene(second: boolean): string {
  // Side section: the lower front, the gauge hanging over its top edge, and the next front set on the tongue.
  const X = 70;
  const out = [
    box(X, 92, 14, 60), text(X + 7, 165, 'front below', 'middle', MUTE, 9.5),
    poly([[X + 14, 60], [X + 24, 60], [X + 24, 124], [X + 14, 124], [X + 14, 92], [X, 92], [X, 86], [X + 14, 86]], JIG, JIG_EDGE),
    text(X + 34, 116, 'gauge hangs on the', 'start', JIG_EDGE, 10.5, 700), text(X + 34, 129, 'front below', 'start', JIG_EDGE, 10.5, 700),
    arrow(X + 32, 78, X + 10, 88, INK), text(X + 36, 78, 'tongue = the gap', 'start'),
  ];
  if (second) out.push(box(X, 22, 14, 64, '#fff', ACT), arrow(X - 14, 28, X - 14, 80), text(X + 36, 40, 'next front sits', 'start', ACT, 10.5, 600), text(X + 36, 53, 'on the tongue', 'start', ACT, 10.5, 600));
  else out.push(text(X + 36, 40, 'one gauge near each', 'start', MUTE), text(X + 36, 53, 'end of the front', 'start', MUTE));
  return frame(out);
}

function screwTemplateScene(): string {
  const holes: Pt[] = [[62, 92], [62, 122], [218, 92], [218, 122]];
  return frame([
    box(40, 62, 200, 78), text(140, 156, 'box front, from inside the drawer', 'middle', MUTE, 9.5),
    box(40, 52, 200, 10, JIG_EDGE, JIG_EDGE, ' fill-opacity="0.55"'),
    jig(40, 62, 200, 78, 0.6),
    ...holes.map(([x, y]) => bit(x, y, 4.5)),
    arrow(140, 24, 140, 50), text(140, 18, 'fence hooks over the top edge, ends flush', 'middle', ACT, 10.5, 600),
    text(140, 110, 'drill through every hole', 'middle', ACT, 10.5, 600),
  ]);
}

function pullJigScene(stage: 'mark' | 'drill' | 'door'): string {
  if (stage === 'door') {
    return frame([
      box(30, 12, 100, 146), text(80, 150, 'door', 'middle', MUTE, 9.5),
      jig(90, 36, 30, 64, 0.75), line(90, 68, 120, 68, JIG_EDGE, 1.2, '4 3'),
      bit(105, 52, 4), bit(105, 84, 4),
      arrow(160, 68, 124, 68), text(164, 64, 'upright, near the', 'start', ACT, 10.5, 600), text(164, 77, 'opening edge', 'start', ACT, 10.5, 600),
      text(36, 80, 'hinges', 'start', MUTE, 9.5),
    ]);
  }
  const out = [box(30, 70, 220, 64), text(140, 150, 'drawer front', 'middle', MUTE, 9.5), tick(140, 62, 140, 84)];
  if (stage === 'mark') out.push(arrow(140, 30, 140, 58), text(140, 24, 'mark the middle of the front', 'middle', ACT, 10.5, 600), line(30, 56, 250, 56, MUTE, 0.8), text(86, 50, 'half', 'middle', MUTE, 9.5), text(194, 50, 'half', 'middle', MUTE, 9.5));
  else {
    out.push(jig(96, 62, 88, 44, 0.75), line(140, 62, 140, 106, JIG_EDGE, 1.2, '4 3'), bit(116, 88, 4), bit(164, 88, 4), clamp(104, 62, 'up'));
    out.push(arrow(150, 30, 142, 58), text(150, 22, 'centre line on the mark', 'middle', ACT, 10.5, 600));
    out.push(text(140, 126, 'drill through, scrap behind', 'middle'));
  }
  return frame(out);
}

function hingeCupScene(stage: 'place' | 'bore' | 'flip'): string {
  // Door face down, hinge edge at the bottom of the drawing, top end at the left.
  const out = [box(24, 40, 232, 90), text(140, 62, 'door, face down', 'middle', MUTE, 9.5), text(140, 146, 'hinge edge', 'middle', MUTE, 9.5)];
  const at = stage === 'flip' ? 176 : 24;
  const mirror = stage === 'flip';
  out.push(jig(at, 84, 80, 46, 0.75));
  out.push(box(at, 130, 80, 8, JIG_EDGE, JIG_EDGE, ' fill-opacity="0.55"'), box(mirror ? at + 80 : at - 8, 84, 8, 54, JIG_EDGE, JIG_EDGE, ' fill-opacity="0.55"'));
  const hx = mirror ? at + 50 : at + 30;
  out.push(stage === 'place' ? circle(hx, 112, 9, '#fff', JIG_EDGE) : bit(hx, 112, 9));
  if (stage === 'place') {
    out.push(arrow(130, 160, 96, 140, INK), text(134, 163, 'fence over the hinge edge', 'start'));
    out.push(arrow(60, 22, 20, 80, INK), text(64, 22, 'stop against the top end', 'start'), clamp(88, 84, 'up'));
  } else if (stage === 'bore') {
    out.push(arrow(110, 28, hx + 6, 100), text(140, 20, '35 mm Forstner bit, 1/2″ deep', 'middle', ACT, 10.5, 600));
  } else {
    out.push(`<path d="M70,34 Q140,14 208,34" fill="none" stroke="${ACT}" stroke-width="1.8" marker-end="url(#act)"/>`, text(140, 14, 'flip the jig to the other end', 'middle', ACT, 10.5, 600));
    out.push(circle(54, 112, 9, '#fff', INK, 1), text(54, 100, 'done', 'middle', MUTE, 9));
  }
  return frame(out);
}

// ── Case assembly: partition spacers, clamping squares, T-nut template ────────

function partitionScene(second: boolean): string {
  const out = [
    box(26, 22, 10, 126), box(244, 22, 10, 126), box(36, 22, 208, 10, WOOD2), box(36, 138, 208, 10, WOOD2),
    box(135, 32, 10, 106, second ? WOOD : '#fff', second ? INK : ACT),
  ];
  if (!second) {
    out.push(jig(36, 60, 99, 50), text(85, 90, 'spacer', 'middle', JIG_EDGE, 10.5, 700));
    out.push(text(196, 76, 'partition tight', 'middle', ACT, 10.5, 600), text(196, 89, 'against the spacers', 'middle', ACT, 10.5, 600), arrow(160, 100, 147, 100));
    out.push(screw(140, 27), screw(140, 143), text(140, 14, 'screw through the top and bottom', 'middle'));
  } else {
    out.push(jig(145, 60, 99, 50), text(194, 90, 'spacer', 'middle', JIG_EDGE, 10.5, 700));
    out.push(`<path d="M86,54 Q140,36 190,54" fill="none" stroke="${ACT}" stroke-width="1.8" marker-end="url(#act)"/>`, text(140, 14, 'move them across for the next opening', 'middle', ACT, 10.5, 600));
  }
  out.push(text(140, 164, 'one spacer at the front, one at the back', 'middle', MUTE, 9.5));
  return frame(out);
}

function squareScene(): string {
  const sq = (x: number, y: number, fx: number, fy: number) => poly([[x, y], [x + 40 * fx, y], [x + 40 * fx, y + 12 * fy], [x + 12 * fx, y + 40 * fy], [x, y + 40 * fy]], JIG, JIG_EDGE);
  return frame([
    box(30, 20, 12, 130), box(238, 20, 12, 130), box(42, 20, 196, 12, WOOD2), box(42, 138, 196, 12, WOOD2),
    sq(42, 32, 1, 1), sq(238, 32, -1, 1), sq(42, 138, 1, -1), sq(238, 138, -1, -1),
    clamp(42, 60, 'left'), clamp(70, 32, 'up'), clamp(238, 110, 'right'), clamp(210, 138, 'down'),
    text(140, 80, 'one square in each corner,', 'middle', ACT, 10.5, 600), text(140, 93, 'clamped through its slots', 'middle', ACT, 10.5, 600),
    text(140, 112, 'holds 90° while you screw', 'middle', MUTE),
  ]);
}

function tnutScene(second: boolean): string {
  const out = [box(30, 30, 220, 110, WOOD2), text(140, 156, 'bottom panel, from above — front edge at the top', 'middle', MUTE, 9.5)];
  const plate = (x: number, y: number, fx: number, fy: number, ghost: boolean) => {
    const px = fx > 0 ? x : x - 46;
    const py = fy > 0 ? y : y - 46;
    return jig(px, py, 46, 46, ghost ? 0.35 : 0.8, ghost ? ' stroke-dasharray="4 3"' : '') + (ghost ? circle(x + 28 * fx, y + 26 * fy, 4, '#fff', JIG_EDGE) : bit(x + 28 * fx, y + 26 * fy, 4.5));
  };
  out.push(plate(30, 30, 1, 1, false));
  if (!second) {
    out.push(box(22, 22, 54, 8, JIG_EDGE, JIG_EDGE, ' fill-opacity="0.55"'), box(22, 30, 8, 46, JIG_EDGE, JIG_EDGE, ' fill-opacity="0.55"'));
    out.push(arrow(120, 60, 82, 44, INK), text(124, 58, 'fences hook on the corner', 'start'), arrow(120, 96, 66, 62), text(124, 100, 'drill through the hole', 'start', ACT, 10.5, 600));
  } else {
    out.push(plate(250, 30, -1, 1, true), plate(30, 140, 1, -1, true), plate(250, 140, -1, -1, true));
    out.push(text(140, 80, 'flip the template', 'middle', ACT, 10.5, 600), text(140, 93, 'for each corner', 'middle', ACT, 10.5, 600));
  }
  return frame(out);
}

function slotStripScene(): string {
  const xs = [86, 140, 194];
  return frame([
    ...[0, 1, 2, 3].map(i => box(40, 60 + i * 20, 200, 18, i % 2 ? WOOD2 : WOOD)),
    jig(40, 36, 200, 14), ...xs.map(x => box(x - 4, 36, 8, 8, '#fff', JIG_EDGE)),
    ...xs.flatMap(x => [tick(x - 4, 60, x - 4, 138), tick(x + 4, 60, x + 4, 138)]),
    clamp(40, 100, 'left'), clamp(240, 100, 'right'),
    text(140, 24, 'strip across the set — mark at every notch', 'middle', ACT, 10.5, 600),
    text(140, 156, 'dividers clamped edge to edge, ends flush', 'middle', MUTE, 9.5),
  ]);
}

// ── Which pictures go with which jig ──────────────────────────────────────────

/** The pictures for a jig, paired with its own step text (which carries the design's sizes). */
export function jigVisual(jig: DrawerJig): JigVisual {
  const id = jig.face.id;
  const s = jig.steps;
  const pair = (svgs: string[], from = 0): JigPanel[] => svgs.map((svg, i) => ({ svg, caption: s[from + i] ?? '' })).filter(p => p.caption);
  const rest = (count: number) => s.slice(count);

  if (id.startsWith('pull-template')) {
    const hole = /hand-hole/i.test(jig.face.piece);
    const part = 'drawer front, outside face';
    return { panels: pair([pullScene('make', hole, part), pullScene('place', hole, part), pullScene('rout', hole, part)]), notes: rest(3) };
  }
  if (id.startsWith('box-template')) return { panels: pair([pullScene('rout', false, 'box front, inside face')]), notes: rest(1) };
  if (id.startsWith('story-stick')) return { panels: pair([stickScene(false), stickScene(true)]), notes: rest(2) };
  if (id.startsWith('slide-spacer')) return { panels: pair([spacerScene(false), spacerScene(true)]), notes: rest(2) };
  if (id === 'slide-front-stop') {
    const inset = /setback/i.test(jig.face.piece);
    return { panels: pair([slideStopScene(inset, false), slideStopScene(inset, true)]), notes: rest(2) };
  }
  if (id.startsWith('box-slide-block')) return { panels: pair([boxSlideScene(false), boxSlideScene(true)]), notes: rest(2) };
  if (id.startsWith('squaring-frame')) return { panels: pair([squaringScene(false), squaringScene(true)]), notes: rest(2) };
  if (id === 'setup-gauge') {
    return {
      panels: [
        { svg: gaugeScene(false), caption: 'Heights (groove and rabbet depths): lay the gauge beside the blade or bit and raise it until it just touches the top of the step.' },
        { svg: gaugeScene(true), caption: 'Distances (how far a groove is from the edge, how wide a rabbet is): stand the step between the blade and the fence and bring the fence up to it.' },
      ],
      notes: s,
    };
  }
  if (id === 'gap-spacer') return { panels: pair([gapSpacerScene()]), notes: rest(1) };
  if (id === 'reveal-gauge') return { panels: pair([revealScene(false), revealScene(true)]), notes: rest(2) };
  if (id.startsWith('screw-template')) return { panels: pair([screwTemplateScene()]), notes: rest(1) };
  if (id === 'pull-jig') return { panels: pair([pullJigScene('mark'), pullJigScene('drill'), pullJigScene('door')]), notes: rest(3) };
  if (id === 'hinge-cup-jig') return { panels: pair([hingeCupScene('place'), hingeCupScene('bore'), hingeCupScene('flip')]), notes: rest(3) };
  if (id.startsWith('partition-spacer')) return { panels: pair([partitionScene(false), partitionScene(true)]), notes: rest(2) };
  if (id === 'clamping-square') return { panels: [{ svg: squareScene(), caption: s.join(' ') }], notes: [] };
  if (id === 'tnut-template') return { panels: pair([tnutScene(false), tnutScene(true)]), notes: rest(2) };
  if (id.startsWith('slot-strip')) return { panels: pair([slotStripScene()]), notes: rest(1) };
  return { panels: [], notes: s };
}
