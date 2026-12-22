// A countertop or desk top with no cabinets under it: straight, or an L round a corner,
// standing on plywood side panels or bought steel C-frame or T-frame legs, each set in from
// the ends and from the front and back edges of the top.
//
// Model coordinates match the rest of the Built-in Studio: x runs along the wall, y up from the
// floor, z from the front of the main top (0) back to the wall (its depth). A corner's return
// runs forward from the main top, toward −z, at the left or right end.

import type { ShelfPart, Solid } from './shelving.ts';

export type TableSupport = 'panels' | 'c-frame' | 't-frame';
export const TABLE_SUPPORTS: { value: TableSupport; label: string }[] = [
  { value: 'panels', label: 'Side panels' },
  { value: 'c-frame', label: 'C-frame legs' },
  { value: 't-frame', label: 'T-frame legs' },
];

/** An L-shaped top: the return at one end, reaching this far from the back wall, this deep. */
export interface TableCorner {
  side: 'left' | 'right';
  /** From the back wall to the return's far end. */
  length: number;
  /** Front to back of the return (across it). */
  depth: number;
}

/** Steel frame legs: 2″ square tube for the post, and the foot and arm under the top. */
export const FRAME_TUBE = 2;
const FRAME_FOOT = 1;
const FRAME_ARM = 1.5;
/** A side-panel table's back rail: stops it racking. */
const RAIL_HEIGHT = 4;
/** Defaults: supports set in this far from the ends, and from the front and back edges. */
export const DEFAULT_TABLE_INSET = 3;
export const DEFAULT_TABLE_INSET_FRONT = 1;

const MIN_KNEE = 20;

export interface TableSupportPlan {
  name: string;
  /** Which way it runs (its length): front to back (z) or along the wall (x). */
  along: 'x' | 'z';
  /** Its centre line across that direction. */
  at: number;
  from: number;
  to: number;
  /** Which end is against the wall (a C-frame's post goes there). */
  back: 'from' | 'to';
  /** An end support, or one at the corner. */
  role: 'end' | 'corner';
}

export interface TablePlan {
  support: TableSupport;
  /** Floor to the underside of the top. */
  height: number;
  topThickness: number;
  /** Plywood (one or two layers) or a solid-wood butcher-block slab. */
  material: TableTopMaterial;
  insetEnds: number;
  insetFront: number;
  tops: { name: string; x0: number; x1: number; z0: number; z1: number }[];
  supports: TableSupportPlan[];
  rails: { name: string; along: 'x' | 'z'; at: number; from: number; to: number }[];
  /** Clear width to sit in under the main top, and under the return. */
  knee: number;
  returnKnee: number | null;
  corner: TableCorner | null;
  /** The footprint, for framing the view. */
  extent: { x0: number; x1: number; z0: number; z1: number };
}

export type TableTopMaterial = 'plywood' | 'butcher';
export const DEFAULT_BUTCHER_THICKNESS = 1.5;
/** The thinnest slab allowed: a nominal 3/4″, which metric stock runs a little under. */
export const MIN_SLAB = 0.7;

export interface TableInput {
  width: number;
  depth: number;
  height: number;
  topLayers: 1 | 2;
  /** Butcher block instead of plywood, and its thickness. */
  topMaterial?: TableTopMaterial;
  topThickness?: number;
  support?: TableSupport;
  insetEnds?: number;
  insetFront?: number;
  corner?: TableCorner;
}

/** The table's layout, its cut parts, and anything wrong with it. */
export function buildTable(t: TableInput, T: number, f: (inches: number) => string): { table: TablePlan; parts: ShelfPart[]; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const support = t.support ?? 'c-frame';
  const material: TableTopMaterial = t.topMaterial === 'butcher' ? 'butcher' : 'plywood';
  const topThickness = material === 'butcher' ? t.topThickness ?? DEFAULT_BUTCHER_THICKNESS : t.topLayers * T;
  const h = t.height - topThickness;
  const ie = t.insetEnds ?? DEFAULT_TABLE_INSET;
  const iF = t.insetFront ?? DEFAULT_TABLE_INSET_FRONT;
  const W = t.width;
  const D = t.depth;
  const s = support === 'panels' ? T : FRAME_TUBE;
  const corner = t.corner ?? null;

  if (material === 'butcher' && (topThickness < MIN_SLAB || topThickness > 2)) errors.push(`A ${f(topThickness)} butcher-block top is outside ${f(3 / 4)}–${f(2)}; ${f(1.5)} is common.`);
  if (ie < 0) errors.push('The supports can’t be set in less than nothing from the ends — use 0 for flush.');
  if (ie > 16) errors.push(`Supports set ${f(ie)} in from the ends leave too long an overhang to lean on — keep it to ${f(16)} or less.`);
  else if (ie > 10) warnings.push(`A ${f(ie)} overhang past the supports can tip if leaned on hard at the end; ${f(2)}–${f(6)} is typical.`);
  if (iF < 0) errors.push('The supports can’t be set in less than nothing from the front and back — use 0 for flush.');
  if (D - 2 * iF < 8) errors.push(`Set in ${f(iF)} from the front and back, the supports would be only ${f(D - 2 * iF)} deep — make the top deeper or the inset smaller.`);
  if (h < 12) errors.push(`At ${f(t.height)} high there’s no room under the top for its supports.`);

  const tops: TablePlan['tops'] = [{ name: 'Table top', x0: 0, x1: W, z0: 0, z1: D }];
  // Laid out with the return on the right, then mirrored for a left corner.
  let supports: TableSupportPlan[] = [
    { name: 'Left support', along: 'z', at: ie + s / 2, from: iF, to: D - iF, back: 'to', role: 'end' },
  ];
  const rails: TablePlan['rails'] = [];
  let knee: number;
  let returnKnee: number | null = null;
  const railZ = support === 't-frame' ? D / 2 : D - iF - (support === 'panels' ? T : FRAME_TUBE) / 2;
  if (corner) {
    const Dr = corner.depth;
    const L = corner.length;
    if (Dr < 12) errors.push(`A ${f(Dr)} deep return is too shallow to use — make it at least ${f(12)}.`);
    if (Dr > W - 24) errors.push(`The return (${f(Dr)} deep) leaves no room along the main top — make the top wider than ${f(Dr + 24)}.`);
    if (L < D + 12) errors.push(`The return must reach past the main top’s ${f(D)} depth — make it at least ${f(D + 12)} from the back wall.`);
    tops.push({ name: 'Return top', x0: W - Dr, x1: W, z0: D - L, z1: 0 });
    // Side panels leave the corner open: the back rail and the return rail run into it, meet,
    // and are screwed to the wall studs, so they carry the corner. Frames keep a leg each side.
    const openCorner = support === 'panels';
    if (!openCorner) supports.push(
      { name: 'Corner support', along: 'z', at: W - Dr - s / 2, from: iF, to: D - iF, back: 'to', role: 'corner' },
      { name: 'Corner support (return)', along: 'x', at: -s / 2, from: W - Dr + iF, to: W - iF, back: 'to', role: 'corner' },
    );
    supports.push({ name: 'Return support', along: 'x', at: D - L + ie + s / 2, from: W - Dr + iF, to: W - iF, back: 'to', role: 'end' });
    const retX = W - iF - (support === 'panels' ? T : FRAME_TUBE) / 2;
    if (openCorner) {
      // To the rails at the back of the other top: the open space reaches into the corner.
      knee = W - iF - T - ie - s;
      returnKnee = L - iF - T - ie - s;
      rails.push({ name: 'Back rail', along: 'x', at: railZ, from: ie + s, to: W - iF - T });
      rails.push({ name: 'Return rail', along: 'z', at: retX, from: D - L + ie + s, to: D - iF });
    } else {
      knee = W - Dr - ie - 2 * s;
      returnKnee = L - D - ie - 2 * s;
      rails.push({ name: 'Back rail', along: 'x', at: railZ, from: ie + s, to: W - Dr - s });
      rails.push({ name: 'Return rail', along: 'z', at: support === 't-frame' ? W - Dr / 2 : retX, from: D - L + ie + s, to: -s });
    }
  } else {
    supports.push({ name: 'Right support', along: 'z', at: W - ie - s / 2, from: iF, to: D - iF, back: 'to', role: 'end' });
    knee = W - 2 * ie - 2 * s;
    rails.push({ name: 'Back rail', along: 'x', at: railZ, from: ie + s, to: W - ie - s });
  }
  if (corner?.side === 'left') {
    const mx = (x: number) => W - x;
    for (const top of tops) [top.x0, top.x1] = [mx(top.x1), mx(top.x0)];
    supports = supports.map(sp => {
      if (sp.along === 'z') return { ...sp, at: mx(sp.at), name: sp.name === 'Left support' ? 'Right support' : sp.name };
      return { ...sp, from: mx(sp.to), to: mx(sp.from), back: sp.back === 'to' ? 'from' : 'to' };
    });
    for (const r of rails) {
      if (r.along === 'x') [r.from, r.to] = [mx(r.to), mx(r.from)];
      else r.at = mx(r.at);
    }
  }
  for (const [k, where] of [[knee, 'under the main top'], [returnKnee, 'under the return']] as const) {
    if (k === null) continue;
    if (k <= 0) errors.push(`There’s no space to sit ${where} — make it longer or set the supports out toward the ends.`);
    else if (k < MIN_KNEE) warnings.push(`Only ${f(k)} to sit ${where}; ${f(24)} or more is comfortable.`);
  }

  const parts: ShelfPart[] = [];
  const layers = t.topLayers === 2 ? 'Two layers glued and screwed together' : '';
  for (const top of tops) {
    const [a, b] = [top.x1 - top.x0, top.z1 - top.z0];
    if (material === 'butcher') {
      parts.push({ name: `${top.name} (butcher block)`, qty: 1, length: Math.max(a, b), width: Math.min(a, b), thickness: topThickness,
        note: top.name === 'Return top'
          ? 'Butts the main top’s front edge; joined underneath with countertop bolts'
          : `Bought to size or cut from a slab; screwed up through slotted holes${support === 'panels' ? ' or figure-8 clips' : ''} so it can move`,
        material: 'solid' });
      continue;
    }
    parts.push({ name: top.name, qty: t.topLayers, length: Math.max(a, b), width: Math.min(a, b), thickness: T,
      note: [layers, top.name === 'Return top' ? 'Butts the main top’s front edge; joined underneath with a plywood cleat and screws' : 'Band the edges that show'].filter(Boolean).join('; '),
      material: 'plywood' });
  }
  if (support === 'panels') {
    // Same-size panels share a line in the cut list.
    const sizes = new Map<string, ShelfPart>();
    for (const sp of supports) {
      const name = sp.role === 'end' ? 'End panel' : 'Corner panel';
      const width = sp.to - sp.from;
      const key = `${name}|${width.toFixed(4)}`;
      const had = sizes.get(key);
      if (had) had.qty++;
      else sizes.set(key, { name, qty: 1, length: h, width, thickness: T, note: 'Stands under the top; screwed up into it through cleats or pocket holes', material: 'plywood' });
    }
    parts.push(...sizes.values());
    for (const r of rails) {
      if (r.to - r.from <= 0) continue;
      parts.push({ name: r.name, qty: 1, length: r.to - r.from, width: RAIL_HEIGHT, thickness: T,
        note: corner
          ? 'Under the top at the back, from its end panel into the corner, where it meets the other rail; screwed to the wall studs, it carries the corner'
          : 'Under the top at the back, between the panels — it stops the table racking', material: 'plywood' });
    }
  }

  const xs = tops.flatMap(x => [x.x0, x.x1]);
  const zs = tops.flatMap(x => [x.z0, x.z1]);
  return {
    table: {
      support, height: h, topThickness, material, insetEnds: ie, insetFront: iF, tops, supports, rails, knee, returnKnee, corner,
      extent: { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) },
    },
    parts, errors, warnings,
  };
}

/** The table as 3D solids: tops, then the supports and rails (or the frames' crossbars). */
export function tableSolids(t: TablePlan, T: number): Solid[] {
  const out: Solid[] = [];
  const h = t.height;
  const lift = Math.max(t.extent.x1 - t.extent.x0, h) / 8;
  // A box running along x or z, centred across it.
  const box = (name: string, kind: Solid['kind'], along: 'x' | 'z', at: number, from: number, to: number, across: number, y0: number, y1: number, explode: [number, number, number]): Solid => (along === 'x'
    ? { name, kind, shape: 'box', min: [from, y0, at - across / 2], max: [to, y1, at + across / 2], explode }
    : { name, kind, shape: 'box', min: [at - across / 2, y0, from], max: [at + across / 2, y1, to], explode });
  for (const top of t.tops) {
    out.push({ name: top.name, kind: 'case', shape: 'box', min: [top.x0, h, top.z0], max: [top.x1, h + t.topThickness, top.z1], explode: [0, lift, 0], worktop: true });
  }
  const cx = (t.extent.x0 + t.extent.x1) / 2;
  const cz = (t.extent.z0 + t.extent.z1) / 2;
  for (const sp of t.supports) {
    // Exploded outward, away from the middle of the footprint.
    const out2 = lift * 0.8;
    const ex: [number, number, number] = sp.along === 'z' ? [sp.at < cx ? -out2 : out2, 0, 0] : [0, 0, sp.at < cz ? -out2 : out2];
    if (t.support === 'panels') {
      out.push(box(sp.name, 'case', sp.along, sp.at, sp.from, sp.to, T, 0, h, ex));
      continue;
    }
    // A steel frame: a foot on the floor and an arm under the top, joined by the post — at the
    // back end for a C-frame, in the middle for a T-frame.
    const k = 'pin' as const;
    out.push(box(`${sp.name} foot`, k, sp.along, sp.at, sp.from, sp.to, FRAME_TUBE, 0, FRAME_FOOT, ex));
    out.push(box(`${sp.name} arm`, k, sp.along, sp.at, sp.from, sp.to, FRAME_TUBE, h - FRAME_ARM, h, ex));
    const p0 = t.support === 't-frame'
      ? (sp.from + sp.to) / 2 - FRAME_TUBE / 2
      : sp.back === 'to' ? sp.to - FRAME_TUBE : sp.from;
    out.push(box(`${sp.name} post`, k, sp.along, sp.at, p0, p0 + FRAME_TUBE, FRAME_TUBE, FRAME_FOOT, h - FRAME_ARM, ex));
  }
  for (const r of t.rails) {
    if (r.to - r.from <= 0) continue;
    const ex: [number, number, number] = [0, 0, lift * 0.6];
    out.push(t.support === 'panels'
      ? box(r.name, 'case', r.along, r.at, r.from, r.to, T, h - RAIL_HEIGHT, h, ex)
      : box(`${r.name.replace('rail', 'crossbar')}`, 'pin', r.along, r.at, r.from, r.to, 1, h - FRAME_ARM - 2, h - FRAME_ARM, ex));
  }
  return out;
}
