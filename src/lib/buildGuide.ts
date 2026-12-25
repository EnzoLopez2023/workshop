// Step-by-step build guide generated from a Shelf Builder design. Each step
// carries its instructions plus a scene description (which parts are shown,
// which are highlighted, and from where) that the renderer turns into an image.

import { buildColorMap, optimizeCutsWithGrain, piecesBeyondOffcuts, type CutPiece, type SheetLayout } from './cutPlan.ts';
import { formatSag, hardwareList, quantityLabel, sagCheck, SHELF_LOADS } from './shelfEstimate.ts';
import { sizeLines, withBothUnits } from './bothUnits.ts';
import {
  decimalString,
  formatLength,
  MM_PER_INCH,
  shelfSolids,
  type LengthUnit,
  type ShelfConfig,
  type ShelfPart,
  type ShelfPlan,
  type Solid,
} from './shelving.ts';

/** 'panels' lays the grooved panels flat, grooved face up, as they'd sit on a bench. */
export type GuideView = 'front' | 'back' | 'exploded' | 'panels' | 'above' | 'detail' | 'corner';

export interface GuideScene {
  view: GuideView;
  /** Names of solids drawn normally (already built). */
  visible: string[];
  /** Names of solids drawn highlighted (added in this step). */
  highlight: string[];
}

export interface GuidePart {
  name: string;
  qty: number;
  size: string;
  /** The same size in the other unit. */
  metric?: string;
  /** A short remark under the name, e.g. how a jig piece is cut and which step uses it. */
  note?: string;
}

// ── Metric alongside inches ───────────────────────────────────────────────────

/** Whole millimetres; one decimal under an inch, where a millimetre is too coarse (3/4″ is 19.1 mm, not 19). */
function metricNumber(inches: number): string {
  const mm = inches * MM_PER_INCH;
  if (mm >= 25) return String(Math.round(mm));
  const tenth = Math.round(mm * 10) / 10;
  return Number.isInteger(tenth) ? String(tenth) : tenth.toFixed(1);
}

/** "33 7/8", "3/4", "22" or "0.63", as inches. */
function inchValue(token: string): number {
  const m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(token);
  return m ? Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]) : Number(token);
}

const INCH_NUMBER = String.raw`(?:\d+ \d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
const INCH_MEASURE = String.raw`≈?${INCH_NUMBER}["″]`;
// A run of sizes ("64" × 3 1/8" × 3/4""), a range ("6–8″", "0"–1/2""), or one measurement — but not a
// thread size ("1/4″-20") and not one that already has its millimetres after it. A hyphenated
// measurement keeps its word: `3/8"-wide (9.5 mm)`.
const INCH_PATTERN = new RegExp(
  String.raw`(?<![\d/.])(?:(${INCH_MEASURE}(?: × ${INCH_MEASURE})+)|(≈?${INCH_NUMBER}["″]?–${INCH_MEASURE})|(${INCH_MEASURE}(?:-[a-z]+)?))(?!-\d)(?!–)(?! × ${INCH_MEASURE})(?! \([\d.]+(?:[ ×–]+[\d.]+)* mm\))`,
  'g',
);
const inchTokens = (text: string) => (text.match(new RegExp(INCH_NUMBER, 'g')) ?? []).map(inchValue);

/** Guide text with millimetres in parentheses after every inch measurement: `22" (559 mm)`. Safe to apply twice. */
export function withMetricText(text: string): string {
  return text.replace(INCH_PATTERN, (match, run?: string, range?: string) => {
    const values = inchTokens(match).map(metricNumber);
    return `${match} (${values.join(run ? ' × ' : range ? '–' : '')} mm)`;
  });
}

/** A part's inch size ("64" × 3 1/8" × 3/4"") in millimetres ("1626 × 79 × 19.1 mm"); undefined when it isn't in inches. */
export function metricSize(size: string): string | undefined {
  if (!/["″]/.test(size) || / mm\b/.test(size)) return undefined;
  return `${inchTokens(size).map(metricNumber).join(' × ')} mm`;
}

/** A part's size in the unit it isn't written in: millimetres for an inch size, inches for a metric one. */
function otherSize(size: string): string | undefined {
  const metric = metricSize(size);
  if (metric) return metric;
  const both = withBothUnits(size);
  return both === size ? undefined : both.slice(size.length + 2, -1);
}

/** Every step's wording, drawings' titles and part sizes in both units. */
export function guideWithMetric(steps: GuideStep[]): GuideStep[] {
  return steps.map(step => ({
    ...step,
    title: withBothUnits(step.title),
    summary: withBothUnits(step.summary),
    instructions: step.instructions.map(withBothUnits),
    tips: step.tips.map(withBothUnits),
    cautions: step.cautions.map(withBothUnits),
    parts: step.parts.map(p => ({ ...p, ...(p.note ? { note: withBothUnits(p.note) } : {}), metric: p.metric ?? otherSize(p.size) })),
    ...(step.details ? { details: step.details.map(d => ({ ...d, title: withBothUnits(d.title), alt: withBothUnits(d.alt) })) } : {}),
  }));
}

export interface GuideSheets {
  layouts: SheetLayout[];
  /** Part name → fill colour, consistent across sheets. */
  colors: Map<string, string>;
  /** e.g. 96" × 48" or 2440 mm × 1220 mm. */
  sheetSize: string;
  kerf: string;
  yieldPercent: number;
  /** Parts that fit no full sheet. */
  unplaced: string[];
  /** To save a sheet, narrow parts come from the ends of wider strips: fewer full strips than the cutting order counts. */
  endsReused: boolean;
}

export interface GuideStep {
  id: string;
  title: string;
  /** One-line purpose of the step. */
  summary: string;
  instructions: string[];
  parts: GuidePart[];
  tips: string[];
  /** Safety or accuracy notes that matter more than tips. */
  cautions: string[];
  /** Shop jigs to have at hand for this step, by name. */
  jigs?: string[];
  /** 3D illustration, or null for steps illustrated another way (sheet layouts, jig drawings). */
  scene: GuideScene | null;
  sheets?: GuideSheets;
  /** Caption for the blue parts, when "Added in this step" isn't right (e.g. "Parts to machine"). */
  highlightCaption?: string;
  /** Rough working time, for the build tracker. */
  minutes?: number;
  /** 'groove' when the highlighted solids are cuts (drawn red), so the legend says so. */
  highlightSwatch?: 'groove';
  /** Dimensioned drawings (SVG markup) shown with the step, e.g. a joint close-up. */
  details?: GuideDetail[];
}

export interface GuideDetail {
  title: string;
  svg: string;
  /** Text alternative describing what the drawing shows and its dimensions. */
  alt: string;
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export interface BuildGuide {
  steps: GuideStep[];
  /** Every solid any scene refers to: the unit's parts plus dado grooves. */
  solids: Solid[];
}

/** Where each side and divider sits along x, by the names the guide uses. */
function panelXs(plan: ShelfPlan, t: number): Map<string, [number, number]> {
  const map = new Map<string, [number, number]>([
    ['Left side', [0, t]],
    ['Right side', [plan.overallWidth - t, plan.overallWidth]],
  ]);
  plan.dividerXs.forEach((x, j) => map.set(`Divider ${j + 1}`, [x, x + t]));
  return map;
}

/**
 * Visual-only boxes marking what gets cut into the sides and dividers: dado
 * grooves on the inside faces and, for a rabbeted back, the back rabbets.
 */
export function dadoGrooves(plan: ShelfPlan, config: ShelfConfig): Solid[] {
  const t = config.thickness;
  const d = plan.dadoDepth;
  const D = config.shelfDepth;
  const W = plan.overallWidth;
  const H = plan.overallHeight;
  const lift = 0.02; // proud of the face so the groove colour shows
  const grooves: Solid[] = [];
  const groove = (name: string, on: string, face: 1 | -1, x0: number, x1: number, y0: number, y1: number, z0 = -lift, z1 = D + lift): void => {
    grooves.push({ name, kind: 'groove', shape: 'box', min: [x0, y0, z0], max: [x1, y1, z1], on, face });
  };
  const n = plan.bays.length;
  const sd = plan.shelfDadoDepth;
  if (d > 0 || sd > 0) {
    // [bottom, width, depth]: shelf dados are the shelf stock wide, top and bottom dados the case stock.
    const st = plan.shelfThickness;
    const sideYs = (ys: number[]): [number, number, number][] => {
      const list: [number, number, number][] = sd > 0 ? ys.map(y => [y, st, sd]) : [];
      if (d > 0 && config.bottomPanel) list.push([plan.kick, t, d]);
      if (d > 0 && config.topPanel) list.push([H - t, t, d]);
      return list;
    };
    sideYs(plan.bays[0].shelfYs).forEach(([y, w, dd], i) => groove(`Groove left side ${i + 1}`, 'Left side', 1, t - dd, t + lift, y, y + w));
    sideYs(plan.bays[n - 1].shelfYs).forEach(([y, w, dd], i) => groove(`Groove right side ${i + 1}`, 'Right side', -1, W - t - lift, W - t + dd, y, y + w));
    if (sd > 0) {
      plan.dividerXs.forEach((x, j) => {
        const on = `Divider ${j + 1}`;
        plan.bays[j].shelfYs.forEach((y, i) => groove(`Groove divider ${j + 1} left ${i + 1}`, on, -1, x - lift, x + sd, y, y + st));
        plan.bays[j + 1].shelfYs.forEach((y, i) => groove(`Groove divider ${j + 1} right ${i + 1}`, on, 1, x + t - sd, x + t + lift, y, y + st));
      });
    }
  }
  const r = plan.backRabbet;
  if (r > 0) {
    // Full-length rabbet (or groove, with a cleat) along the back of each side's inside face.
    groove('Back rabbet left', 'Left side', 1, t - r, t + lift, 0, H, D, D + plan.backThickness);
    groove('Back rabbet right', 'Right side', -1, W - t - lift, W - t + r, 0, H, D, D + plan.backThickness);
    if (plan.backHoused) {
      // And across the inside face of the full-depth top and bottom.
      if (config.topPanel) groove('Back groove top', 'Top', -1, t - r, W - t + r, plan.interiorTop - lift, plan.interiorTop + r, D, D + plan.backThickness);
      if (config.bottomPanel) groove('Back groove bottom', 'Bottom', 1, t - r, W - t + r, plan.interiorBottom - r, plan.interiorBottom + lift, D, D + plan.backThickness);
    }
  }
  return grooves;
}

/** Small boxes for every shelf-pin hole, on the face of the panel it's drilled into. */
export function pinHoleSolids(plan: ShelfPlan, config: ShelfConfig): Solid[] {
  const xs = panelXs(plan, config.thickness);
  // Drawn larger than life: a real 1/4" hole on a 6' panel would be a speck in the picture.
  const r = Math.max(plan.pinDiameter / 2, 0.4);
  const lift = 0.02;
  const solids: Solid[] = [];
  plan.pinHoles.forEach((run, k) => {
    const span = xs.get(run.panel);
    if (!span) return;
    const face: 1 | -1 = run.face === 'right' ? 1 : -1;
    const [x0, x1] = face === 1 ? [span[1] - plan.pinDepth, span[1] + lift] : [span[0] - lift, span[0] + plan.pinDepth];
    run.ys.forEach((y, i) => {
      for (const z of [run.frontInset, run.backInset]) {
        solids.push({
          name: `Pin hole ${k + 1}.${i + 1}.${z === run.frontInset ? 'f' : 'b'}`,
          kind: 'pinhole', shape: 'box', min: [x0, y - r, z - r], max: [x1, y + r, z + r], on: run.panel, face,
        });
      }
    });
  });
  return solids;
}

/**
 * Lays the case-thickness parts out on full sheets: 4×8 (or 2440×1220 in mm) and a typical kerf.
 * With shelves or a back in other stock, planShelfSheetGroups has a plan for each thickness.
 */
export function planGuideSheets(plan: ShelfPlan, config: ShelfConfig, units: LengthUnit): GuideSheets {
  return planShelfSheetGroups(plan, config, units)[0].sheets;
}

/** One sheet plan per plywood thickness, the case's first. Solid-wood parts (the face frame) are bought as boards. */
export function planShelfSheetGroups(plan: ShelfPlan, config: ShelfConfig, units: LengthUnit): { thickness: number; sheets: GuideSheets }[] {
  const groups = planSheetsByThickness(plan.parts.filter(part => part.material !== 'solid'), units);
  const isCase = (g: { thickness: number }) => Math.abs(g.thickness - config.thickness) < 1e-6;
  const ordered = [...groups.filter(isCase), ...groups.filter(g => !isCase(g))];
  return ordered.length ? ordered : [{ thickness: config.thickness, sheets: planPartSheets([], config.thickness, units) }];
}

const sheetStock = (units: LengthUnit) => (units === 'mm'
  ? { id: 'sheet', length: 2440 / MM_PER_INCH, width: 1220 / MM_PER_INCH, kerf: 3.2 / MM_PER_INCH }
  : { id: 'sheet', length: 96, width: 48, kerf: 0.125 });

const partPieces = (parts: ShelfPart[], thicknessInches: number): CutPiece[] => parts.flatMap(part => Array.from({ length: part.qty }, (_, i) => ({
  id: `${part.name}-${i}`,
  partName: part.name,
  length: part.length,
  width: part.width,
  material: 'plywood',
  thickness: decimalString(thicknessInches),
})));

/**
 * Lays parts of one thickness out on full 4×8 (or 2440×1220) sheets with a typical kerf: the
 * cutting order's strips, with every part's length along the grain.
 */
export function planPartSheets(parts: ShelfPart[], thicknessInches: number, units: LengthUnit): GuideSheets {
  const stock = sheetStock(units);
  const result = optimizeCutsWithGrain(stock, partPieces(parts, thicknessInches), stock.kerf);
  return {
    layouts: result.layouts,
    colors: buildColorMap(result.layouts),
    sheetSize: `${formatLength(stock.length, units)} × ${formatLength(stock.width, units)}`,
    kerf: formatLength(stock.kerf, units),
    yieldPercent: result.overallYieldPercent,
    unplaced: result.unplacedPieces,
    endsReused: result.endsReused,
  };
}

/** Said beside a cutting order whose strip counts the sheet layout undercuts. */
export const ENDS_REUSED_NOTE = 'To save a sheet, the sheet layout rips some narrow parts from the leftover ends of wider strips. Rip the full strips it shows, which are fewer than listed here, and cut the rest from those ends at the same fence settings.';

/** Sheets to buy on top of `sheets` for extra parts that may be cut from the offcuts, turned either way. */
export function extraSheetsFor(sheets: GuideSheets, extra: ShelfPart[], thicknessInches: number, units: LengthUnit): number {
  const stock = sheetStock(units);
  const left = piecesBeyondOffcuts(sheets.layouts, partPieces(extra, thicknessInches), stock.kerf);
  return optimizeCutsWithGrain(stock, left, stock.kerf).totalSheets;
}

/** One sheet plan per plywood thickness, thickest first. */
export function planSheetsByThickness(parts: ShelfPart[], units: LengthUnit): { thickness: number; sheets: GuideSheets }[] {
  const thicknesses: number[] = [];
  for (const p of parts) if (!thicknesses.some(t => Math.abs(t - p.thickness) < 1e-6)) thicknesses.push(p.thickness);
  return thicknesses.sort((a, b) => b - a).map(thickness => ({
    thickness,
    sheets: planPartSheets(parts.filter(p => Math.abs(p.thickness - thickness) < 1e-6), thickness, units),
  }));
}

export const escapeHtmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One sheet as a standalone SVG: parts in their colours, labelled with name and size where they fit. */
export function sheetLayoutSvg(layout: SheetLayout, colors: Map<string, string>, formatDim: (inches: number) => string): string {
  const { sheetLength: L, sheetWidth: W } = layout;
  const font = '-apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif';
  const pieces = layout.placed.map(p => {
    const fill = colors.get(p.partName) ?? '#D99724';
    const short = Math.min(p.length, p.width);
    const portrait = p.width > p.length;
    const cx = p.x + p.length / 2;
    const cy = p.y + p.width / 2;
    const rotate = portrait ? ` transform="rotate(-90 ${cx} ${cy})"` : '';
    const run = portrait ? p.width : p.length;
    const { main: size, other } = sizeLines(formatDim(p.length), formatDim(p.width));
    // The largest type that fits: name over size where there's height for both, side by side on a narrow strip.
    const fit = (text: string, height: number, most: number) => Math.min(height, most, (run * 0.94) / (text.length * 0.6));
    // Two units need a line each: three lines on a wide part, two on a strip (its name beside the first).
    const stacked = short >= (other ? 7 : 4.5);
    const twoLine = !stacked && !!other && short >= 2;
    const oneLine = `${p.partName}  ${size}`;
    const lineSize = twoLine ? Math.min(fit(oneLine, short * 0.4, 2.6), fit(other!, short * 0.4, 2.6)) : fit(oneLine, short * 0.44, 2.6);
    const inline = !stacked && short >= 2 && lineSize >= 0.7;
    const nameSize = stacked ? fit(p.partName, short * (other ? 0.28 : 0.36), 2.6) : inline ? lineSize : Math.min(short * 0.44, 2.6);
    const dimSize = Math.min(fit(size, short * (other ? 0.22 : 0.3), 1.9), other ? fit(other, short * 0.22, 1.9) : Infinity);
    const showName = short >= 2 && run >= 5;
    const showDims = stacked && run >= 10;
    const maxChars = Math.max(3, Math.floor(run / (nameSize * 0.6)));
    const label = inline ? oneLine : p.partName.length > maxChars ? `${p.partName.slice(0, maxChars - 1)}…` : p.partName;
    const offset = showDims ? (other ? nameSize * 0.55 + dimSize * 0.6 : nameSize * 0.6) : 0;
    const nameY = inline && twoLine ? cy - lineSize * 0.52 : cy - offset;
    const dimY = other ? cy + nameSize * 0.55 : cy + offset * 1.4;
    return `<g>
      <rect x="${p.x}" y="${p.y}" width="${p.length}" height="${p.width}" fill="${fill}" fill-opacity="0.85" stroke="#15332E" stroke-width="0.15"/>
      ${showName ? `<text x="${cx}" y="${nameY}" font-size="${nameSize.toFixed(2)}" font-family="${font}" font-weight="700" fill="#15332E" text-anchor="middle" dominant-baseline="middle"${rotate}>${escapeXml(label)}${inline && twoLine ? `<tspan x="${cx}" dy="1.1em" font-weight="400">${escapeXml(other!)}</tspan>` : ''}</text>` : ''}
      ${showDims ? `<text x="${cx}" y="${dimY}" font-size="${dimSize.toFixed(2)}" font-family="${font}" fill="#15332E" text-anchor="middle" dominant-baseline="middle"${rotate}>${escapeXml(size)}${other ? `<tspan x="${cx}" dy="1.2em">${escapeXml(other)}</tspan>` : ''}</text>` : ''}
    </g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.5 -0.5 ${L + 1} ${W + 1}" width="${(L + 1) * 10}" height="${(W + 1) * 10}">
    <rect x="0" y="0" width="${L}" height="${W}" fill="#F1E4CC" stroke="#15332E" stroke-width="0.3"/>
    ${pieces}
  </svg>`;
}

/** The SVG as an <img>-ready data URL. */
export function sheetLayoutDataUrl(layout: SheetLayout, colors: Map<string, string>, formatDim: (inches: number) => string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sheetLayoutSvg(layout, colors, formatDim))}`;
}

/** The shelf openings across all bays: one height if they match, otherwise the range. */
export function describeOpenings(plan: ShelfPlan, f: (inches: number) => string): { phrase: string; min: number; max: number; uniform: boolean } {
  const heights = plan.bays.map(b => b.openingHeight);
  const min = Math.min(...heights);
  const max = Math.max(...heights);
  const uniform = max - min < 1 / 64;
  const counts = plan.bays.map(b => b.shelfYs.length + 1);
  const sameCount = counts.every(c => c === counts[0]);
  const howMany = sameCount ? `${counts[0]} shelf opening${counts[0] === 1 ? '' : 's'}` : 'shelf openings';
  return {
    phrase: uniform ? `${howMany} ${f(min)} clear` : `${howMany} from ${f(min)} to ${f(max)} clear`,
    min,
    max,
    uniform,
  };
}

function screwFor(thickness: number, units: LengthUnit): string {
  // About 2.2× the stock so it bites well into the mating edge.
  const inches = thickness < 0.6 ? 1.25 : 1.625;
  return units === 'mm' ? `${Math.round(inches * 25.4 / 5) * 5} mm` : formatLength(inches, 'in');
}

export function buildGuideSteps(plan: ShelfPlan, config: ShelfConfig, units: LengthUnit): BuildGuide {
  const f = (inches: number) => formatLength(inches, units);
  const solids = [...shelfSolids(plan, config), ...dadoGrooves(plan, config), ...pinHoleSolids(plan, config)];
  const names = (pred: (s: Solid) => boolean) => solids.filter(pred).map(s => s.name);
  const isGroove = (s: Solid) => s.kind === 'groove' || s.kind === 'pinhole';

  const sides = names(s => s.name === 'Left side' || s.name === 'Right side');
  const panels = names(s => s.name === 'Top' || s.name === 'Bottom' || s.name === 'Toe kick');
  const dividers = names(s => s.name.startsWith('Divider'));
  const shelves = names(s => s.kind === 'shelf');
  const adjustable = names(s => s.kind === 'adjustable' || s.kind === 'pin');
  const frameSolids = names(s => s.kind === 'frame');
  const doorSolids = names(s => s.kind === 'door');
  const pinholes = names(s => s.kind === 'pinhole');
  const back = names(s => s.kind === 'back');
  const cabinetCleats = names(s => s.name === 'Cabinet cleat' || s.name === 'Bottom spacer');
  const wallCleat = names(s => s.name === 'Wall cleat');
  const grooves = names(s => s.kind === 'groove');
  const everything = names(s => !isGroove(s) && s.kind !== 'wall-cleat');

  // The case (top, bottom, dividers) and the fixed shelves can each be dadoed or butt-jointed.
  const caseDado = plan.dadoDepth > 0;
  const shelfDado = plan.shelfDadoDepth > 0;
  const dado = caseDado || shelfDado;
  const dadoDepth = Math.max(plan.dadoDepth, plan.shelfDadoDepth);
  const cleat = plan.cleatGap > 0;
  const wall = config.mounting === 'wall';
  const n = plan.bays.length;
  const t = config.thickness;
  const part = (name: string) => plan.parts.find(p => p.name === name);
  const guidePart = (name: string): GuidePart[] => {
    const p = part(name);
    return p ? [{ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)}` }] : [];
  };
  const backParts = plan.parts.filter(p => p.name.startsWith('Back'));
  const sheetGroups = planShelfSheetGroups(plan, config, units);
  /** Clear height inside each bay: bottom panel's top face to the top panel's underside. */
  const bayHeight = plan.interiorTop - plan.interiorBottom;
  const widths = plan.bays.map(b => b.width);
  const sameWidth = widths.every(w => Math.abs(w - widths[0]) < 1e-6);
  const widthText = sameWidth ? f(widths[0]) : `${f(Math.min(...widths))} to ${f(Math.max(...widths))}`;
  const baySize = `${widthText} wide × ${f(bayHeight)} clear`;
  const hardware = hardwareList(plan, config, units);
  const rabbet = plan.backRabbet > 0;
  const metricPins = config.pinSystem === 'metric';
  const openings = describeOpenings(plan, f);
  const screw = screwFor(t, units);
  const st = plan.shelfThickness;
  const shelfStock = Math.abs(st - t) > 1e-6;
  const casePanels = caseDado && (config.topPanel || config.bottomPanel);
  const dadoWidths = shelfDado && casePanels && shelfStock
    ? `${f(st)} wide for the shelves and ${f(t)} for the top and bottom`
    : shelfDado ? `${f(st)} wide` : `${f(t)} wide`;
  const dadoedParts = [shelfDado ? 'shelf' : null, casePanels ? 'top and bottom' : null].filter(Boolean).join(', ');
  const plural = (count: number) => `${count} full sheet${count === 1 ? '' : 's'}`;
  // Butt-jointed shelves across several bays can't be screwed once the case is closed: a bay is
  // too narrow for a drill. The grid is stacked on its side instead, each panel laid on the
  // shelves below it and screwed down through its outside face.
  const stackGrid = n > 1 && shelves.length > 0 && !dado && !plan.pocket;
  const pilotNote = st < 0.6
    ? `The shelves are ${f(st)} plywood: drill a pilot centred on the shelf edge for every screw, or the edge will split.`
    : null;
  const squeezeOutTip = 'Let squeeze-out turn rubbery (about 20 minutes), then pare it off with a chisel or scraper. Wiping wet glue smears it into the grain, where finish won’t take.';
  const steps: GuideStep[] = [];

  // 1 ── Overview, materials and tools
  const tools = [
    'Table saw or track saw (a circular saw with a straightedge guide works)',
    dado ? `Router with a straight bit or a dado stack set to ${dadoWidths} — test it on scrap of the same plywood` : null,
    rabbet && !dado ? `Router with a rabbeting bit, or a table saw, for the ${f(plan.backRabbet)} back rabbets` : null,
    plan.pinHoles.length ? `Shelf-pin jig and a ${metricPins ? '5 mm' : '1/4″'} bit with a stop collar` : null,
    plan.frame || plan.pocket ? `Pocket-hole jig${plan.pocket ? ` set for ${f(plan.pocket.case ? config.thickness : plan.shelfThickness)} stock, with ${f(plan.pocket.screw)} coarse pocket screws` : ' for the face frame'}` : null,
    plan.doors.length && !plan.frame ? '35 mm Forstner bit (or a hinge-boring jig) for the hinge cups' : null,
    plan.banding ? (plan.banding.thickness <= 0.025 ? 'Household iron and an edge-banding trimmer' : 'Contact cement (or an edge bander) and a flush-trim router bit') : null,
    'Drill/driver, countersink bit, clamps, square, tape measure, pencil',
    wall ? 'Stud finder and a 4-foot level' : 'Level and shims',
  ].filter((x): x is string => x !== null);
  steps.push({
    id: 'overview',
    title: 'What you’re building',
    summary: `A ${n}-bay ${wall ? 'wall-mounted' : 'floor-standing'} unit, ${f(plan.overallWidth)} wide × ${f(plan.overallHeight)} tall × ${f(plan.sideDepth)} deep. Each bay is ${widthText} wide with ${openings.phrase}.`,
    instructions: [
      `Plywood: ${sheetGroups.map(g => `${plural(g.sheets.layouts.length)} of ${f(g.thickness)}`).join(', ')} — each ${sheetGroups[0].sheets.sheetSize} — laid out in step 2. Buy one extra if you want room for a miscut.`,
      ...(plan.frame ? [`Solid wood for the face frame: ${f(plan.frame.thickness)} thick, ${f(plan.frame.stileWidth)} wide and up — see the cut list.`] : []),
      `Hardware: ${hardware.filter(h => !h.optional).map(h => `${quantityLabel(h.qty, h.unit)} × ${h.name.charAt(0).toLowerCase()}${h.name.slice(1)}`).join('; ')}.`,
      `Tools: ${tools.join('; ')}.`,
    ],
    parts: [],
    tips: ['Read every step before cutting — the order matters for squareness.'],
    cautions: [],
    scene: { view: 'front', visible: everything, highlight: [] },
  });

  // 2 ── Sheet layout, one step per plywood thickness (the case's first)
  sheetGroups.forEach(({ thickness, sheets }, i) => {
  const sheetCount = sheets.layouts.length;
  const holds = sheetGroups.length === 1 ? '' : ` — ${plan.parts.filter(p => p.material !== 'solid' && Math.abs(p.thickness - thickness) < 1e-6).map(p => p.name.toLowerCase().replace(/ \(.*\)$/, '')).filter((x, k, all) => all.indexOf(x) === k).join(', ')}`;
  steps.push({
    id: i === 0 ? 'sheets' : `sheets-${thickness}`,
    title: sheetGroups.length === 1 ? 'Lay out your sheets' : `Lay out the ${f(thickness)} sheet${sheetCount === 1 ? '' : 's'}`,
    summary: `${sheetCount} sheet${sheetCount === 1 ? '' : 's'} of ${sheets.sheetSize}${sheetGroups.length === 1 ? '' : ` ${f(thickness)} plywood`}, ${sheets.yieldPercent.toFixed(0)}% of the plywood used${holds}.`,
    instructions: [
      `Mark each part on its sheet as drawn below, leaving a ${sheets.kerf} saw kerf between cuts.`,
      'Make the long rip cuts first to break each sheet into strips, then crosscut the strips into parts.',
      'Keep each sheet’s offcuts until the build is done — they make good spacer blocks and test pieces.',
    ],
    parts: [],
    tips: ['Have the yard rip the sheets into strips if you don’t have room to handle full sheets.'],
    cautions: [
      // Before the layout, not after it: the part sizes depend on the thickness.
      ...(i === 0 ? ['Plywood is often thinner than its nominal size. Measure a sheet before you mark anything, and use that thickness in the design.'] : []),
      ...(sheets.unplaced.length > 0 ? [`These parts are bigger than a full sheet and need a different plan: ${sheets.unplaced.join(', ')}.`] : []),
      'This assumes full, flat sheets. For your own offcuts or sheet sizes, use the Sheet layout tool.',
    ],
    scene: null,
    sheets,
  });
  });

  // 3 ── Cut the parts
  steps.push({
    id: 'cut',
    title: 'Cut every part to size',
    summary: `${plan.parts.reduce((s, p) => s + p.qty, 0)} pieces from the cut list.`,
    instructions: [
      'Rip sheets to width first, then crosscut to length.',
      'Cut identical parts (sides, shelves, dividers) with one fence setting so they match exactly.',
      'Label each piece in pencil with its name and which face goes inside.',
      dado && dadoedParts ? `${dadoedParts.charAt(0).toUpperCase()}${dadoedParts.slice(1)} lengths already include ${f(dadoDepth)} at each end for the dados — don’t subtract it again.${shelfDado && caseDado ? '' : shelfDado ? ' The top and bottom are butt-jointed, at finished size.' : ' The shelves are butt-jointed, at finished size.'}` : plan.pocket ? 'All lengths are finished sizes for pocket-screw joints.' : 'All lengths are finished sizes for butt joints.',
      plan.pocket ? `Drill the pocket holes now, while the parts are flat: ${plan.pocket.perEnd} in each end of ${[plan.pocket.case ? 'the top, bottom and dividers' : '', plan.pocket.shelves ? 'every fixed shelf' : ''].filter(Boolean).join(' and ')}, on the face the cut list names. Mark them with a pencil X so they point the right way.` : null,
    ].filter((x): x is string => x !== null),
    parts: plan.parts.map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)}` })),
    tips: ['Put the best-looking face of each panel on the side that will show.'],
    cautions: [],
    scene: { view: 'exploded', visible: everything, highlight: [] },
  });

  // 3 ── Dados and back rabbets
  if (dado || rabbet) {
    const markLines = plan.marks
      .filter(m => !m.part.startsWith('Top') && !m.part.startsWith('Bottom'))
      .map(m => `${m.part} (${m.reference}): ${m.positions.map(f).join(', ')}`);
    const panelLines = plan.marks
      .filter(m => m.part.startsWith('Top') || m.part.startsWith('Bottom'))
      .map(m => `${m.part} (${m.reference}): ${m.positions.map(f).join(', ')}`);
    const rabbetName = cleat ? 'groove' : 'rabbet';
    const rabbetLine = `Cut a ${f(plan.backRabbet)}-wide, ${f(plan.backThickness)}-deep ${rabbetName} along the back inside edge of each side${plan.backHoused ? ', and across the inside face of the top and bottom' : ''}, `
      + `${f(config.shelfDepth)} from the front edge${cleat ? ' (it stops short of the back edge so the case can hide the cleat)' : ''}.`
      + (plan.backHoused ? ' Same router setting for all four, so the grooves meet at the corners and the back is captured all round.' : '');
    steps.push({
      id: 'dados',
      title: dado && rabbet ? `Cut the dados and back ${rabbetName}s` : dado ? 'Lay out and cut the dados' : `Cut the back ${rabbetName}s`,
      summary: dado
        ? `Dados ${dadoWidths}, ${f(dadoDepth)} deep, measured to the bottom edge of each groove.${rabbet ? ` Plus a ${rabbetName} for the back in each side.` : ''}`
        : `A ${rabbetName} in each side holds the back.`,
      instructions: [
        ...(shelfDado ? markLines : []),
        ...(caseDado && !shelfDado ? [`Sides: ${[config.bottomPanel ? `the bottom dado ${f(plan.kick)}` : '', config.topPanel ? `the top dado ${f(plan.overallHeight - t)}` : ''].filter(Boolean).join(' and ')} up from the bottom end, to the groove’s bottom edge.`] : []),
        ...(caseDado ? panelLines : []),
        ...(rabbet ? [rabbetLine] : []),
        dado ? 'Clamp mirror-image parts together and mark across both at once so shelves come out level.' : null,
        dado ? `Cut a test dado in scrap: the ${shelfDado ? 'shelf' : 'panel'} should slide in with hand pressure, no hammering.` : null,
      ].filter((x): x is string => x !== null),
      parts: [],
      tips: ['A stop block on the router guide or saw fence makes repeated spacings exact.'],
      cautions: plan.warnings.filter(w => w.includes('dado')),
      scene: { view: 'panels', visible: [...sides, ...dividers], highlight: grooves },
    });
  }

  // 3b ── Shelf-pin holes (before assembly, while the panels lie flat)
  if (plan.pinHoles.length > 0) {
    const dividerBottom = config.bottomPanel ? plan.interiorBottom - plan.dadoDepth : 0;
    const fromEnd = (panel: string, y: number) => y - (panel.startsWith('Divider') ? dividerBottom : 0);
    const runLines = plan.pinHoles.map(run => {
      // Holes come in one group per opening; report where each group starts.
      const groups: number[][] = [];
      run.ys.forEach((y, i) => {
        if (i === 0 || y - run.ys[i - 1] > plan.pinSpacing * 1.5) groups.push([y]);
        else groups[groups.length - 1].push(y);
      });
      const starts = groups.map(g => f(fromEnd(run.panel, g[0])));
      const sizes = [...new Set(groups.map(g => g.length))];
      const perGroup = sizes.length === 1 ? `${sizes[0]} holes` : 'holes';
      return `${run.panel}, ${run.face} face (bay ${run.bay + 1}): ${groups.length === 1 ? `${perGroup} starting` : `${groups.length} groups of ${perGroup}, starting`} `
        + `${starts.join(', ')} above the bottom end${run.staggered ? ' — shifted half a step from the other face' : ''}.`;
    });
    const step = metricPins ? '32 mm' : '1″';
    steps.push({
      id: 'pins',
      title: 'Drill the shelf-pin holes',
      summary: `${metricPins ? '5 mm' : '1/4″'} holes, ${f(plan.pinDepth)} deep, every ${step}, in two columns ${f(plan.pinHoles[0].frontInset)} from the front and back of the shelf area.`,
      instructions: [
        ...runLines,
        `Set a stop collar on the bit at ${f(plan.pinDepth)} so no hole comes through the other face.`,
        'Drill every panel from the same end (bottom) with the jig against the front edge, so the holes line up across the bay.',
      ],
      parts: [],
      tips: [
        'Holes start 2″ clear of each fixed shelf, so the adjustable shelves never collide with them.',
        'The CNC & Shaper export includes a drilling jig: butt it on the shelf below each opening, edge flush with the front, and drill through. Turn it over for the opposite faces.',
      ],
      cautions: plan.pinHoles.some(r => r.staggered)
        ? ['Dividers drilled from both faces have the second face shifted half a step — otherwise the holes would meet in the middle.']
        : [],
      scene: { view: 'panels', visible: [...sides, ...dividers].filter(name => plan.pinHoles.some(r => r.panel === name)), highlight: pinholes },
    });
  }

  // 3c ── Edge banding (before assembly, while every edge is easy to reach)
  if (plan.banding && plan.banding.runs.length > 0) {
    const veneer = plan.banding.thickness <= 0.025;
    const bandedParts = new Set(plan.banding.runs.map(r => r.part));
    const highlight = names(s => {
      if (s.kind === 'door') return bandedParts.has('Door') || [...bandedParts].some(p => p.startsWith('Door'));
      if (!plan.banding!.caseFronts) return false;
      return ['case', 'shelf', 'adjustable'].includes(s.kind) && s.name !== 'Toe kick';
    });
    steps.push({
      id: 'banding',
      title: 'Band the edges',
      summary: `${Math.ceil(plan.banding.totalLength / 12)} ft of ${f(plan.banding.thickness)} ${veneer ? 'wood veneer' : 'PVC'} banding, before assembly.`,
      instructions: [
        ...plan.banding.runs.map(r => `${r.part}: ${r.edges}${r.qty > 1 ? ` on all ${r.qty}` : ''}.`),
        veneer
          ? 'Iron the banding on with a household iron on the cotton setting, then roll it down hard while it’s hot.'
          : 'Glue the banding with contact cement on both surfaces (or run it through an edge bander).',
        'Trim the overhang flush on both faces and ease the corners with fine sandpaper.',
        plan.banding.thickness > 0 ? `Every banded part was cut ${f(plan.banding.thickness)} smaller per banded edge, so it finishes at size once banded.` : null,
      ].filter((x): x is string => x !== null),
      parts: [],
      tips: ['Band the shelf fronts before installing them — it’s far easier than banding inside the case.'],
      cautions: [],
      scene: { view: 'exploded', visible: names(s => !isGroove(s) && s.kind !== 'wall-cleat' && !highlight.includes(s.name)), highlight },
    });
  }

  // 4 ── Case
  const caseParts = ['Side', 'Top', 'Bottom', 'Toe kick'].flatMap(guidePart);
  const shelfParts = plan.parts.filter(p => p.name.startsWith('Shelf')).map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)}` }));
  if (stackGrid) {
    const spacer = openings.uniform ? `${f(openings.min)} spacer blocks` : 'spacer blocks cut to that bay’s opening height';
    const bottomLine = plan.interiorBottom > 0;
    steps.push({
      id: 'grid',
      title: 'Stack the sides, dividers and shelves',
      summary: 'Built on its side, one bay at a time, so every screw goes in from outside.',
      instructions: [
        `Lay the left side on a flat bench, inside face up.${bottomLine ? ` Mark a line ${f(plan.interiorBottom)} from its bottom end — where the bottom panel’s top face will sit.` : ''}`,
        `Bay 1: glue one end of each shelf and stand the shelves on the side, front edges flush with its front edge, spaced with ${spacer}${bottomLine ? ' starting from the line' : ' starting from the bottom end'}.`,
        `Glue the shelves’ upper ends and lay Divider 1 on them, front edge flush${bottomLine ? ` and its bottom end ${f(plan.interiorBottom)} in from the side’s bottom end` : ''}. Drive two ${screw} screws down through it into each shelf (pre-drill and countersink).`,
        `Repeat for each bay: its shelves stand on the divider you just fastened, and the next divider — or, for bay ${n}, the right side, inside face down — goes on top and is screwed down into them.`,
        'When the glue has grabbed, turn the stack over and drive the same screws through the left side into bay 1’s shelves.',
      ],
      parts: [...['Side', 'Divider'].flatMap(guidePart), ...shelfParts],
      tips: [
        `Every screw goes in from outside: a ${widthText} bay has no room for a drill, which is why the grid is stacked instead of built inside the case.`,
        `The shelves are cut to the bay width, so stacking them sets every bay. Check each one with a ${widthText} spacer as you go.`,
      ],
      cautions: [
        ...(pilotNote ? [pilotNote] : []),
        back.length > 0
          ? `Shelves in bays 2–${n} are screwed at one end and glued at the other; the back, glued and bradded into every shelf, ties the other end.`
          : `Shelves in bays 2–${n} are screwed at one end and glued at the other. Leave the glue overnight before you move the stack.`,
      ],
      scene: { view: 'front', visible: [], highlight: [...sides, ...dividers, ...shelves] },
    });
  }
  if (stackGrid) {
    const ends = [config.topPanel ? 'top' : null, config.bottomPanel ? 'bottom' : null].filter(Boolean).join(' and ');
    steps.push({
      id: 'case',
      title: 'Close the case',
      summary: ends ? `The ${ends} between the sides, screwed from outside.` : 'Square the grid up.',
      instructions: [
        ends ? `Lay the grid on its back. Glue and slide the ${ends} in between the sides, tight against the divider ends, front edges flush.` : null,
        ends ? `Drive three ${screw} screws through each side into the ${ends}, and two through the ${ends} into each divider’s end (pre-drill and countersink).` : null,
        plan.kick > 0 ? `Fit the toe kick under the bottom, between the sides, ${f(plan.kick)} tall. It hides the screws under the bottom.` : null,
        `Measure both diagonals; nudge the case until they match (about ${f(Math.hypot(plan.overallWidth, plan.overallHeight))} corner to corner, within ${f(1 / 16)}), then let the glue set.`,
      ].filter((x): x is string => x !== null),
      parts: caseParts.filter(p => p.name !== 'Side'),
      tips: [`Each bay should end up ${baySize}; measure every one before the glue sets.`, squeezeOutTip],
      cautions: [],
      scene: { view: 'front', visible: [...sides, ...dividers, ...shelves], highlight: panels },
    });
  } else steps.push({
    id: 'case',
    title: 'Assemble the outer case',
    summary: `Join the two sides${config.topPanel || config.bottomPanel ? ' to the top and bottom' : ''}.`,
    instructions: [
      caseDado ? 'Glue the top and bottom dados, set the panels in, and clamp across the sides.' : plan.pocket?.case ? `Glue the joints, clamp the top and bottom flush to the sides, and drive ${f(plan.pocket.screw)} pocket screws.` : `Glue the joints and drive three ${screw} screws through each side into the top and bottom (pre-drill and countersink).`,
      plan.kick > 0 ? `Fit the toe kick under the bottom, between the sides, ${f(plan.kick)} tall.` : null,
      config.topPanel && config.bottomPanel
        ? `Check the clear height between the bottom and the top is ${f(bayHeight)} at both sides — that is the bay height every divider has to fit.`
        : null,
      `Measure both diagonals; nudge the case until they match (about ${f(Math.hypot(plan.overallWidth, plan.overallHeight))} corner to corner, within ${f(1 / 16)}), then let the glue set.`,
    ].filter((x): x is string => x !== null),
    parts: caseParts,
    tips: [
      'Assemble on a flat floor or bench, inside face up.',
      'Clamp every 8–10″ along each joint, with a scrap under each clamp jaw so it doesn’t dent the plywood. Dry-fit and clamp first to find any joint that doesn’t close.',
      plan.overallWidth > 48 ? 'A case this wide wants a helper to lift the second side into place — leave the glue open time to work.' : squeezeOutTip,
    ],
    cautions: [],
    scene: { view: 'front', visible: [], highlight: [...sides, ...panels] },
  });

  // 5 ── Dividers
  if (n > 1 && !stackGrid) {
    steps.push({
      id: 'dividers',
      title: `Install the ${n - 1} divider${n - 1 === 1 ? '' : 's'}`,
      summary: sameWidth ? `Each bay is ${f(widths[0])} clear.` : `Bays are ${widths.map(f).join(', ')} clear, left to right.`,
      instructions: [
        caseDado && (config.topPanel || config.bottomPanel)
          ? 'Glue and slide each divider into its top and bottom dados.'
          : plan.pocket?.case ? 'Set each divider on its marks, clamp it square, and drive pocket screws into the top and bottom.'
          : `Set each divider and screw through the top and bottom into its edge with ${screw} screws.`,
        sameWidth
          ? `Cut a spacer block exactly ${f(widths[0])} long and use it to set every bay to the same width.`
          : `Cut a spacer block for each bay width (${[...new Set(widths.map(f))].join(', ')}) and set the dividers left to right.`,
        `Each bay should end up ${baySize}; measure every one before the glue sets.`,
      ],
      parts: guidePart('Divider'),
      tips: ['Check each divider is square to the bottom before the glue grabs.', 'Clamp a spacer block between each pair of dividers so the bays can’t pull in while the joints cure.'],
      cautions: [],
      scene: { view: 'front', visible: [...sides, ...panels], highlight: dividers },
    });
  }

  // 6 ── Shelves
  const bayLines = plan.bays.map(b => {
    const count = b.shelfYs.length + 1;
    const shelvesText = `${b.shelfYs.length} shel${b.shelfYs.length === 1 ? 'f' : 'ves'}`;
    return `Bay ${b.index + 1}: ${count} opening${count === 1 ? '' : 's'}, ${f(b.openingHeight)} clear (${shelvesText})`;
  });
  const sagIssues = sagCheck(plan, config).filter(r => !r.ok);
  const loadName = SHELF_LOADS[config.shelfLoad ?? 'books'].label.split(' —')[0].toLowerCase();
  // A stacked grid has its fixed shelves already; only adjustable ones are left to add.
  const fixedShelves = stackGrid ? [] : shelves;
  if (fixedShelves.length > 0 || adjustable.length > 0) {
    steps.push({
      id: 'shelves',
      title: 'Install the shelves',
      summary: [
        fixedShelves.length ? `${fixedShelves.length} fixed shel${fixedShelves.length === 1 ? 'f' : 'ves'}` : null,
        adjustable.length ? `${adjustable.length} adjustable` : null,
      ].filter(Boolean).join(' and ') + ` across ${n} bay${n === 1 ? '' : 's'}.`,
      instructions: [
        ...bayLines,
        fixedShelves.length === 0 ? null : shelfDado ? 'Glue the dados and slide each shelf in from the front, flush with the front edge.'
          : plan.pocket?.shelves ? 'Mark each shelf line on both faces, clamp a spacer block under the shelf, and drive pocket screws from underneath into the side or divider.'
          : `Mark each shelf line on both faces, then glue and screw through the side or divider with ${screw} screws.`,
        fixedShelves.length && !shelfDado && n > 1 ? 'Where shelves meet a divider at the same height on both sides, offset the screws or use pocket screws from underneath.' : null,
        adjustable.length ? `Set each adjustable shelf on four ${metricPins ? '5 mm' : '1/4″'} shelf pins — they lift out, so put them in last.` : null,
      ].filter((x): x is string => x !== null),
      parts: plan.parts.filter(p => (!stackGrid && p.name.startsWith('Shelf')) || p.name.startsWith('Adjustable shelf'))
        .map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)}` })),
      tips: fixedShelves.length === 0 ? [] : [openings.uniform
        ? `Cut a spacer block exactly ${f(openings.min)} tall — the opening height — and stack each shelf on it from the bottom up.`
        : 'Cut a spacer block to each bay’s opening height and stack that bay’s shelves on it from the bottom up.'],
      cautions: [
        ...(fixedShelves.length && !shelfDado && !plan.pocket?.shelves && pilotNote ? [pilotNote] : []),
        ...sagIssues.map(r => `Bay ${r.bay + 1}: ${r.kind === 'adjustable' ? 'adjustable shelves' : 'shelves'} will sag about ${formatSag(r.sag, units)} under ${loadName}. `
        + `${r.thicknessNeeded ? `Use ${f(r.thicknessNeeded)} plywood or ` : ''}glue a 1 1/2″ solid-wood strip under the front edge.`),
      ],
      scene: { view: 'front', visible: [...sides, ...panels, ...dividers, ...(stackGrid ? shelves : [])], highlight: [...fixedShelves, ...adjustable] },
    });
  }

  // 7 ── Back
  if (back.length > 0) {
    steps.push({
      id: 'back',
      title: 'Fit the back',
      summary: cleat ? `Inset ${f(plan.cleatGap)} from the back edge of the sides to leave room for the cleat.` : 'Flush with the back edge of the sides.',
      instructions: [
        plan.backHoused
          ? `The back is housed on all four edges, so it goes in during the case glue-up: slide it into the grooves in the sides, then close the case with the top and bottom. Dry-fit first, and leave the back unglued in its grooves so it can move.`
          : rabbet
          ? `Drop the back into the ${cleat ? 'grooves' : 'rabbets'} in the sides, tight against the back of every shelf and divider.`
          : `Set the back ${f(config.shelfDepth)} from the front edge, tight against the back of every shelf and divider.`,
        backParts.length > 1 ? `The back is ${backParts.length} pieces; their seams land on the middle of a divider so each edge has something to fasten to.` : rabbet ? 'One piece spans the sides, its edges hidden in the rabbets.' : 'One piece fits between the sides.',
        plan.backScrewed
          ? `Glue, then ${rabbet ? `screw through the back into the ${cleat ? 'grooves' : 'rabbets'} every 8″` : 'screw through each side into the back’s edges every 8″'}, and through the back into each shelf, divider, top and bottom every 10″ — pre-drill and countersink. A back this thick is too heavy for brads, and it’s what makes the unit rigid and square.`
          : `Glue, then drive ${f(1.25)} brads through the back into every shelf, divider, top and bottom, about every 8″ — this is what makes the unit rigid and square.`,
      ],
      parts: backParts.map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)}` })),
      tips: ['Square the case again before the first fastener; the back will lock it that way.'],
      cautions: [],
      scene: { view: 'back', visible: [...sides, ...panels, ...dividers, ...shelves], highlight: back },
    });
  }

  // 7b ── Face frame
  if (plan.frame) {
    const fr = plan.frame;
    const frameParts = plan.parts.filter(p => p.material === 'solid');
    steps.push({
      id: 'frame',
      title: 'Build and attach the face frame',
      summary: `${f(fr.stileWidth)} stiles and ${f(Math.min(fr.topRail, fr.bottomRail))}+ rails in ${f(fr.thickness)} solid wood.`,
      instructions: [
        'Drill two pocket holes in each end of every rail and mullion, on the back face.',
        'Glue and screw the rails between the stiles, then the mullions between the rails. Check the diagonals match.',
        `The bottom rail is ${f(fr.bottomRail)} tall so it covers ${plan.kick > 0 ? 'the toe kick and ' : ''}the bottom panel's front edge.`,
        'Glue the frame to the case front with the outer stiles flush with the outside of the sides and each mullion centred on its divider; fix with brads or screws from inside.',
      ],
      parts: frameParts.map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)}` })),
      tips: ['Make the frame a hair proud of the sides and flush-trim it after the glue dries.'],
      cautions: [],
      scene: { view: 'front', visible: names(s => !isGroove(s) && s.kind !== 'wall-cleat' && s.kind !== 'frame' && s.kind !== 'door'), highlight: frameSolids },
    });
  }

  // 8 ── Mounting
  if (cleat) {
    const h = config.cleatHeight;
    const top = plan.overallHeight - (config.topPanel ? t : 0);
    const bevel = Math.min(plan.cleatGap, h / 2);
    const wallCleatTop = top - h + bevel; // highest point of the wall cleat, measured from the unit's bottom
    steps.push({
      id: 'cleat',
      title: 'Hang it on the French cleat',
      summary: 'Two 45° strips lock the unit to the wall.',
      instructions: [
        `Glue and screw the cabinet cleat behind the back, tight under ${config.topPanel ? 'the top' : 'the top edge'}, bevel facing down and toward the wall.`,
        'Fix the bottom spacer behind the back at the bottom so the unit hangs plumb.',
        `Find the studs. Mount the wall cleat level, bevel up and facing the wall, with its top point ${f(wallCleatTop)} above where the bottom of the unit should sit.`,
        'Lift the unit, hook the cleats together, and check level before loading it.',
      ],
      parts: ['Cabinet cleat', 'Wall cleat', 'Bottom spacer'].flatMap(guidePart),
      tips: ['Screw the wall cleat into at least two studs, more for a long unit.'],
      cautions: ['Fasten into studs or proper wall anchors rated for the load — never into drywall alone.'],
      scene: { view: 'back', visible: [...sides, ...panels, ...dividers, ...shelves, ...back], highlight: [...cabinetCleats, ...wallCleat] },
    });
  } else {
    steps.push({
      id: 'install',
      title: wall ? 'Mount it on the wall' : 'Set it in place',
      summary: wall ? 'Screw through the back into studs.' : 'Level it and anchor it against tipping.',
      instructions: wall
        ? ['Find the studs and mark them on the back.', 'Hold the unit level and drive screws through the back into at least two studs.']
        : ['Move the unit into position and level it with shims under the sides.', 'Fix an anti-tip strap or bracket from the top to a wall stud.'],
      parts: [],
      tips: [],
      cautions: !wall && plan.overallHeight > 30 ? ['A tall loaded shelf can tip forward. Always anchor it to the wall.'] : [],
      scene: { view: 'front', visible: everything, highlight: [] },
    });
  }

  // 8b ── Doors (once the unit is in place, so they hang true)
  if (plan.doors.length > 0) {
    const doorParts = plan.parts.filter(p => p.name.startsWith('Door'));
    const hinges = hardware.find(h => h.key === 'hinges');
    steps.push({
      id: 'doors',
      title: `Hang the door${plan.doors.length === 1 ? '' : 's'}`,
      summary: plan.frame
        ? (plan.doorStyle === 'inset' ? `${plan.doors.length} door${plan.doors.length === 1 ? '' : 's'} set inside the frame openings with a ${f(1 / 16)} reveal all round.` : `${plan.doors.length} door${plan.doors.length === 1 ? '' : 's'}, overlapping the face frame by ${f(1 / 2)} all round.`)
        : (plan.doorStyle === 'inset' ? `${plan.doors.length} door${plan.doors.length === 1 ? '' : 's'} set inside the openings with a ${f(1 / 16)} reveal all round.` : `${plan.doors.length} full-overlay door${plan.doors.length === 1 ? '' : 's'} covering the case edges, ${f(1 / 8)} apart.`),
      instructions: [
        plan.frame
          ? `Use ${hinges?.name.toLowerCase() ?? '1/2″ overlay face-frame hinges'}; screw them to the doors first, then to the frame stiles.`
          : `Drill 35 mm hinge cups ${f(3)} from the top and bottom of each door (and one in the middle of doors over ${f(40)}), with the cup edge about ${f(1 / 8)} from the door edge.`,
        plan.frame ? null : 'Screw the mounting plates to the sides and dividers at the same heights, then clip the doors on.',
        `Adjust the hinge screws until every gap is an even ${f(1 / 8)}.`,
        'Add the knobs or pulls and stick two bumpers inside each door.',
      ].filter((x): x is string => x !== null),
      parts: doorParts.map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)}` })),
      tips: ['Mark the hinge positions with a story stick so every door matches.'],
      cautions: [],
      scene: { view: 'front', visible: names(s => !isGroove(s) && s.kind !== 'wall-cleat' && s.kind !== 'door'), highlight: doorSolids },
    });
  }

  // 9 ── Finish
  steps.push({
    id: 'finish',
    title: 'Finish',
    summary: plan.banding?.caseFronts ? 'Sand, touch up the edges, and protect it.' : 'Sand, cover the edges, and protect it.',
    instructions: [
      'Fill screw holes, then sand to 180–220 grit.',
      plan.frame
        ? 'Sand the face-frame joints flush and ease the outside corners.'
        : plan.banding?.caseFronts
          ? 'Ease the banded edges with 220 grit, and re-iron any spot of banding that lifted during the glue-up.'
          : 'Cover exposed plywood edges with iron-on edge banding or solid-wood strips if you want a clean look.',
      'Apply your finish; let it cure before loading the shelves.',
    ],
    parts: [],
    tips: ['Finishing before hanging is easier, but keep finish off glue surfaces if you finish parts first.'],
    cautions: [],
    scene: { view: 'front', visible: everything, highlight: [] },
  });

  return { steps: guideWithMetric(steps), solids };
}

// ── Printable guide ───────────────────────────────────────────────────────────

function printSheetsStep(step: GuideStep, sheets: GuideSheets, index: number, formatDim: (inches: number) => string): string {
  const total = sheets.layouts.length;
  const figures = sheets.layouts.map((layout, i) => `
      <figure>
        <img src="${sheetLayoutDataUrl(layout, sheets.colors, formatDim)}" alt="Sheet ${i + 1} layout">
        <figcaption>Sheet ${i + 1} of ${total} · ${(100 - layout.wastePercent).toFixed(0)}% used</figcaption>
      </figure>`);
  return `
    <section class="step sheets">
      <div class="body sheet-grid">
        <div class="with-first">
        <h2><span class="num">${index + 1}</span>${escapeHtml(step.title)}</h2>
        <p class="summary">${escapeHtml(step.summary)}</p>
        <ol>${step.instructions.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ol>
        ${step.cautions.map(c => `<p class="note caution">⚠ ${escapeHtml(c)}</p>`).join('')}
        ${step.tips.map(t => `<p class="note">Tip: ${escapeHtml(t)}</p>`).join('')}
        ${figures[0] ?? ''}
        </div>
        ${figures.slice(1).join('')}
      </div>
    </section>`;
}

const escapeHtml = (s: string) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * A standalone page for printing or saving as PDF: one block per step with its
 * illustration (a data URL, if drawn), instructions, parts, and notes.
 */
export function guidePrintHtml(
  guide: BuildGuide,
  images: Map<string, string>,
  title: string,
  subtitle: string,
  formatDim: (inches: number) => string,
  /** Sections printed before the guide (a build packet's cut list, hardware, jigs…). */
  extraHtml = '',
): string {
  const steps = guide.steps.map((step, i) => {
    if (step.sheets) return printSheetsStep(step, step.sheets, i, formatDim);
    const img = images.get(step.id);
    const legend = step.id === 'dados' ? 'Dados to cut are marked in red.'
      : step.highlightSwatch === 'groove' ? `In red: ${escapeHtml((step.highlightCaption ?? 'the cuts').charAt(0).toLowerCase() + (step.highlightCaption ?? 'the cuts').slice(1))}.`
      : step.scene && step.scene.highlight.length > 0 && step.id !== 'cut' ? (step.highlightCaption ? `In blue: ${escapeHtml(step.highlightCaption.charAt(0).toLowerCase() + step.highlightCaption.slice(1))}.` : 'Parts added in this step are shown in blue.') : '';
    const parts = step.parts.length === 0 ? '' : `
      <table><thead><tr><th>Part</th><th>Qty</th><th>Size</th></tr></thead><tbody>
        ${step.parts.map(p => `<tr><td>${escapeHtml(p.name)}${p.note ? `<br><span class="metric">${escapeHtml(p.note)}</span>` : ''}</td><td>${p.qty}</td><td>${escapeHtml(p.size).split(' × ').map(x => `<span class="size">${x}</span>`).join(' × ')}${p.metric ? `<br><span class="metric">${escapeHtml(p.metric)}</span>` : ''}</td></tr>`).join('')}
      </tbody></table>`;
    const notes = [
      ...step.cautions.map(c => `<p class="note caution">⚠ ${escapeHtml(c)}</p>`),
      ...step.tips.map(t => `<p class="note">Tip: ${escapeHtml(t)}</p>`),
    ].join('');
    const jigs = step.jigs?.length ? `<p class="jigs-needed"><b>Jigs for this step:</b> ${escapeHtml(step.jigs.join(', '))}</p>` : '';
    if (!step.scene) {
      // No 3D picture: the full width for the table. A packet draws the jigs in its own section already.
      return `
    <section class="step sheets flows">
      <div class="body">
        <h2><span class="num">${i + 1}</span>${escapeHtml(step.title)}</h2>
        <p class="summary">${escapeHtml(step.summary)}</p>
        ${step.instructions.length ? `<ol>${step.instructions.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ol>` : ''}
        ${jigs}${parts}${notes}
        ${extraHtml ? '' : `<div class="detail-grid">${(step.details ?? []).map(d => `<figure class="detail"><img src="${svgDataUrl(d.svg)}" alt="${escapeHtml(d.alt)}"><figcaption>${escapeHtml(d.title)}</figcaption></figure>`).join('')}</div>`}
      </div>
    </section>`;
    }
    // Parts go under the picture so a long step still fits on one page. When there's a drawing too, it gets the
    // large spot, the picture and parts go beside it, and the instructions run full width below.
    const details = (step.details ?? []).map(d => `<figure class="detail"><img src="${svgDataUrl(d.svg)}" alt="${escapeHtml(d.alt)}"><figcaption>${escapeHtml(d.title)}</figcaption></figure>`).join('');
    const text = `${step.instructions.length ? `<ol>${step.instructions.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ol>` : ''}
        ${jigs}
        ${notes}`;
    const besideParts = parts !== '' && details !== '';
    const picture = `${img ? `<img src="${img}" alt="Step ${i + 1} illustration">` : '<div class="noimg">No illustration</div>'}
        ${legend ? `<p class="legend">${legend}</p>` : ''}`;
    if (besideParts) {
      return `
    <section class="step with-drawing">
      <div>${details}</div>
      <div class="body figure">
        <h2><span class="num">${i + 1}</span>${escapeHtml(step.title)}</h2>
        <p class="summary">${escapeHtml(step.summary)}</p>
        ${picture}
        ${parts}
      </div>
      <div class="wide">${text}</div>
    </section>`;
    }
    return `
    <section class="step">
      <div class="figure">
        ${picture}
        ${parts}
      </div>
      <div class="body">
        <h2><span class="num">${i + 1}</span>${escapeHtml(step.title)}</h2>
        <p class="summary">${escapeHtml(step.summary)}</p>
        ${text}
      </div>
      ${details ? `<div class="wide">${details}</div>` : ''}
    </section>`;
  }).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)} — Build guide</title>
<style>
  @page { margin: 0.5in; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #15332E; font: 10.5pt/1.45 -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; }
  header { margin-bottom: 14pt; padding-bottom: 8pt; border-bottom: 1.5pt solid #15332E; }
  header h1 { margin: 0; font-size: 18pt; }
  header p { margin: 3pt 0 0; color: #58716B; }
  .step { display: grid; grid-template-columns: 46% 1fr; gap: 14pt; padding: 12pt 0; border-bottom: 0.75pt solid #C9DAD5; break-inside: avoid; }
  .figure img, .noimg { width: 100%; aspect-ratio: 4 / 3; object-fit: contain; border: 0.75pt solid #C9DAD5; border-radius: 6pt; background: #F4F8F6; }
  .noimg { display: grid; place-items: center; color: #58716B; }
  .legend { margin: 4pt 0 0; color: #58716B; font-size: 8.5pt; }
  h2 { display: flex; align-items: center; gap: 8pt; margin: 0 0 4pt; font-size: 13pt; }
  .num { display: inline-grid; flex: none; width: 20pt; height: 20pt; place-items: center; border-radius: 50%; background: #125447; color: #fff; font-size: 10pt; }
  .summary { margin: 0 0 6pt; color: #58716B; }
  ol { margin: 0 0 6pt; padding-left: 16pt; }
  li { margin-bottom: 3pt; }
  table { width: 100%; margin: 4pt 0 6pt; border-collapse: collapse; font-size: 9pt; }
  th, td { padding: 3pt 5pt; border-bottom: 0.5pt solid #C9DAD5; text-align: left; }
  th { color: #58716B; font-size: 8pt; }
  .size { white-space: nowrap; }
  .metric { color: #58716B; font-size: 8pt; }
  tr, li, .note, .jigs-needed { break-inside: avoid; }
  h2, h3, thead { break-after: avoid; }
  .step.sheets { display: block; break-inside: auto; }
  .with-first { break-inside: avoid; }
  .wide { grid-column: 1 / -1; }
  .step.with-drawing { grid-template-columns: 62% 1fr; }
  .with-drawing .detail { margin-top: 0; }
  .step.flows { break-inside: avoid; }
  .step.flows td br { display: none; }
  .step.flows .metric { margin-left: 6pt; }
  .jigs-needed { margin: 4pt 0 6pt; padding: 4pt 6pt; border-left: 2.5pt solid #125447; background: #F4F8F6; font-size: 9pt; }
  .detail-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8pt; margin-top: 6pt; }
  .detail-grid .detail { margin: 0; }
  .detail-grid .detail img { height: 1.3in; object-fit: contain; }
  .sheet-grid figure { margin: 6pt 0 0; break-inside: avoid; }
  .sheet-grid img { display: block; width: 100%; border: 0.75pt solid #C9DAD5; border-radius: 4pt; }
  .sheet-grid figcaption { color: #58716B; font-size: 8.5pt; }
  .note { margin: 4pt 0 0; padding: 4pt 6pt; border-radius: 4pt; background: #EEF4F2; font-size: 9pt; }
  .caution { background: #FBF0DC; }
  .detail { margin: 8pt 0 0; break-inside: avoid; }
  .detail img { width: 100%; border: 0.75pt solid #C9DAD5; border-radius: 4pt; background: #fff; }
  .detail figcaption { color: #58716B; font-size: 8.5pt; }
  .packet { padding: 10pt 0; border-bottom: 0.75pt solid #C9DAD5; }
  .packet.keep { break-inside: avoid; }
  .packet h2 { margin: 0 0 6pt; }
  .packet h3 { margin: 8pt 0 4pt; font-size: 11pt; }
  .packet .jig { display: grid; grid-template-columns: 1.6in 1fr; gap: 10pt; padding: 6pt 0; break-inside: avoid; }
  .packet .jig > img { width: 100%; max-height: 1.2in; object-fit: contain; border: 0.75pt solid #C9DAD5; border-radius: 4pt; background: #fff; }
  .packet .jig-panels { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 8pt; }
  .packet .jig-panels.n3 { grid-template-columns: repeat(3, 1fr); }
  .packet .jig-panels.n1 { grid-template-columns: 1fr; }
  .packet .jig-panels.n1 figure { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; align-items: center; }
  .packet .jig-panels figure { margin: 0; break-inside: avoid; }
  .packet .jig-panels img { width: 100%; border: 0.75pt solid #C9DAD5; border-radius: 4pt; background: #fff; }
  .packet .jig-panels figcaption { font-size: 9pt; margin-top: 2pt; }
  .packet .facts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6pt; margin: 0; }
  .packet .facts div { padding: 6pt; border: 0.75pt solid #C9DAD5; border-radius: 4pt; }
  .packet .facts dt { color: #58716B; font-size: 8pt; }
  .packet .facts dd { margin: 0; font-weight: 700; }
  .page-break { break-before: page; }
  @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
</style></head><body>
<header><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></header>
${extraHtml}
${extraHtml ? '<h2 class="page-break">Build guide</h2>' : ''}
${steps}
<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 300); });<\/script>
</body></html>`;
}
