// Close-up of the case for the build guide: its sides with the back's rabbet (or groove)
// really cut, which the whole-unit model leaves out, as 3D scenes for cutting and for
// putting the case together in order, plus dimensioned drawings of the joints.

import type { GuideDetail, GuideScene } from './buildGuide.ts';
import { drawerSolids, type DrawerConfig, type DrawerPlan } from './drawerUnit.ts';
import { JOINT_COLORS, jointPen, jointSvg } from './jointDrawing.ts';
import type { Solid } from './shelving.ts';

export interface BackCut {
  /** A groove when the sides run on past the back (a wall cleat's gap, or extra to scribe). */
  kind: 'rabbet' | 'groove';
  width: number;
  depth: number;
  /** Wood left between the cut and the side's back edge (0 for a rabbet). */
  behind: number;
}

/** What's cut in each side for the back; null when the back is screwed in between them. */
export function backCut(plan: Pick<DrawerPlan, 'backJoint' | 'cleatGap' | 'scribe'>, config: Pick<DrawerConfig, 'thickness' | 'backThickness'>): BackCut | null {
  if (plan.backJoint !== 'rabbet') return null;
  const behind = plan.cleatGap + plan.scribe;
  return { kind: behind > 1e-6 ? 'groove' : 'rabbet', width: config.backThickness, depth: config.thickness / 2, behind };
}

type Pose = Solid['pose'];
type Pt = [number, number];

export interface CaseDetail {
  /** The side laid down first and the one that closes the case, e.g. "left side" and "right side". */
  first: string;
  second: string;
  solids: Solid[];
  scenes: {
    /** A short length of each side flat, inside faces up and back edges near, the cuts in red. Null when nothing is cut. */
    cut: GuideScene | null;
    /** A bottom back corner up close, the back drawn out of it. */
    corner: GuideScene;
    /** The first side standing on its front edge, with the top and bottom going onto it. */
    side: GuideScene;
    /** Partitions, fixed shelves and toe-kick parts going in; null when there are none. */
    inside: GuideScene | null;
    /** The second side closing the case. */
    close: GuideScene;
    /** Stood up, ready to check for square. */
    square: GuideScene;
    /** Front down again, the back on its way in. */
    back: GuideScene;
  };
}

const SKIN = 0.04;

export function caseDetail(plan: DrawerPlan, config: DrawerConfig): CaseDetail | null {
  const unit = drawerSolids(plan, config);
  // Left to right: a blind corner has an end side in place of one of them.
  const ends = unit.filter(s => /^(Left|Right|End) side$/.test(s.name))
    .map(s => ({ s, x: s.shape === 'box' ? [s.min[0], s.max[0]] : s.shape === 'prism' ? [s.x0, s.x1] : [0, 0] }))
    .sort((a, b) => a.x[0] - b.x[0]);
  const back = unit.find(s => s.name === 'Back');
  if (ends.length !== 2 || !back || back.shape !== 'box') return null;
  const cut = backCut(plan, config);
  const T = config.thickness;
  const B = plan.baseHeight;
  const H = plan.overallHeight;
  const id = plan.interiorDepth;
  const zEnd = plan.caseDepth + plan.scribe;
  const solids: Solid[] = [];

  /** One side in layers through its thickness, with the back's cut taken out of the inside one. */
  const sideParts = (i: 0 | 1): { wood: Solid[]; cuts: Solid[] } => {
    const { s, x: [x0, x1] } = ends[i];
    const profile: Pt[] = s.shape === 'prism' ? s.profile : s.shape === 'box' ? [[s.min[2], s.min[1]], [s.max[2], s.min[1]], [s.max[2], s.max[1]], [s.min[2], s.max[1]]] : [];
    const layer = (a: number, b: number, outline: Pt[]): Solid => ({ name: '', kind: 'case', shape: 'prism', x0: Math.min(a, b), x1: Math.max(a, b), profile: outline });
    if (!cut) return { wood: [layer(x0, x1, profile)], cuts: [] };
    const inner = i === 0 ? x1 : x0;
    const floor = i === 0 ? x1 - cut.depth : x0 + cut.depth;
    const outer = i === 0 ? x0 : x1;
    const y0 = Math.min(...profile.map(p => p[1]));
    const wood = [
      layer(outer, floor, profile),
      layer(floor, inner, profile.map(([z, y]): Pt => [Math.min(z, id), y])),
      ...(cut.behind > 0 ? [layer(floor, inner, [[id + cut.width, y0], [zEnd, y0], [zEnd, H], [id + cut.width, H]])] : []),
    ];
    // Thin red skins on the faces the cut leaves, so the notch itself stays open.
    const skin = (name: string, xa: number, xb: number, z0: number, z1: number): Solid =>
      ({ name, kind: 'groove', shape: 'box', min: [Math.min(xa, xb), y0, z0], max: [Math.max(xa, xb), H, z1] });
    const toward = i === 0 ? SKIN : -SKIN;
    return {
      wood,
      cuts: [
        skin('floor', floor, floor + toward, id, id + cut.width),
        skin('shoulder', floor, inner, id, id + SKIN),
        ...(cut.behind > 0 ? [skin('back wall', floor, inner, id + cut.width - SKIN, id + cut.width)] : []),
      ],
    };
  };
  const sides = [sideParts(0), sideParts(1)] as const;

  /** Copies solids into a scene under their own names; returns those names. */
  const place = (variant: string, name: string, list: Solid[], pose?: Pose): string[] => list.map((s, i) => {
    const full = `Case close-up (${variant}) · ${name}${s.name ? ` ${s.name}` : ''}${list.length > 1 && !s.name ? ` ${i + 1}` : ''}`;
    solids.push({ ...s, name: full, on: undefined, group: undefined, ...(pose ? { pose } : {}) } as Solid);
    return full;
  });
  const placeSide = (variant: string, i: 0 | 1, pose?: Pose) => ({
    wood: place(variant, ends[i].s.name, sides[i].wood, pose),
    cuts: place(variant, `${ends[i].s.name} cut`, sides[i].cuts, pose),
  });
  const placeUnit = (variant: string, list: Solid[], pose?: Pose) => list.flatMap(s => place(variant, '', [s], pose));

  const panels = unit.filter(s => s.name === 'Top' || s.name === 'Bottom' || s.name.startsWith('Top stretcher'));
  const inside = unit.filter(s => /^(Partition( \d+)?|Slide panel|Toe kick|Kick nailer)$/.test(s.name)
    || (s.kind === 'shelf' && !s.worktop && !s.name.startsWith('Bookcase ') && / shelf( \d+)?$/.test(s.name)));

  // Cutting: a short length of each side's back edge (the cut is too fine to see on a whole side),
  // turned so the back edges are nearest, then laid down inside face up, a mirror-image pair.
  const gap = 0.75;
  const sample = Math.max(4, 6 * T);
  const topEnd = (s: Solid): Solid => {
    const y = (v: number) => Math.max(v, H - sample);
    return s.shape === 'prism' ? { ...s, profile: rectOf(s.profile, zEnd - sample, y) }
      : s.shape === 'box' ? { ...s, min: [s.min[0], y(s.min[1]), s.min[2]] } : s;
  };
  const placeSample = (i: 0 | 1, pose: Pose) => ({
    wood: place('cut', ends[i].s.name, sides[i].wood.map(topEnd), pose),
    cuts: place('cut', `${ends[i].s.name} cut`, sides[i].cuts.map(topEnd), pose),
  });
  const half = Math.PI;
  const quarter = Math.PI / 2;
  const flat0: Pose = { rotate: [0, half, -quarter], offset: [gap - H + sample, ends[0].x[1] - T, 0] };
  const flat1: Pose = { rotate: [0, half, quarter], offset: [H - sample - gap, ends[1].x[1], 0] };
  const flat = cut ? [placeSample(0, flat0), placeSample(1, flat1)] : null;

  // The corner: a short length of the second side, the bottom and the back, seen from behind.
  const reach = Math.max(4, 6 * T);
  const yLow = B - Math.min(B - plan.sideBottom, 1.5);
  const clipY = (y: number) => Math.min(Math.max(y, yLow), B + reach);
  const zFrom = zEnd - reach - cutBehind(cut);
  const short = (s: Solid): Solid => (s.shape === 'prism'
    ? { ...s, profile: rectOf(s.profile, zFrom, clipY) }
    : s.shape === 'box' ? { ...s, min: [s.min[0], clipY(s.min[1]), s.min[2]], max: [s.max[0], clipY(s.max[1]), s.max[2]] } : s);
  const innerX = ends[1].x[0];
  const turn: Pose = { rotate: [0, half, 0] };
  const cornerSide = place('corner', ends[1].s.name, sides[1].wood.map(short), turn);
  const cornerCuts = place('corner', `${ends[1].s.name} cut`, sides[1].cuts.map(short), turn);
  const cornerBottom = place('corner', 'Bottom', [{ name: '', kind: 'case', shape: 'box', min: [innerX - reach, B, zFrom], max: [innerX, B + T, id] }], turn);
  // A back in a groove comes down into it from above; one in a rabbet drops in from behind.
  const cornerBack = place('corner', 'Back', [{ name: '', kind: 'back', shape: 'box', min: [innerX - reach, B, id], max: [back.max[0], B + reach, id + config.backThickness] }],
    { rotate: [0, half, 0], offset: cut?.kind === 'groove' ? [0, reach * 1.1, 0] : [reach * 1.2, 0, -reach * 0.3] });

  // Assembly: everything stands on its front edge, so the fronts come out flush and the back edges face up.
  const lying = (across = 0): Pose => ({ rotate: [quarter, 0, 0], offset: [across, 0, 0] });
  const away = Math.max(4, (ends[1].x[1] - ends[0].x[0]) * 0.18);
  const s1 = placeSide('side', 0, lying());
  const sidePanels = placeUnit('side', panels, lying(away / 2));
  let insideScene: GuideScene | null = null;
  if (inside.length) {
    const s2 = placeSide('inside', 0, lying());
    insideScene = { view: 'above', visible: [...s2.wood, ...s2.cuts, ...placeUnit('inside', panels, lying())], highlight: placeUnit('inside', inside, lying()) };
  }
  const s3 = placeSide('close', 0, lying());
  const closing = placeSide('close', 1, lying(away));
  const closeRest = placeUnit('close', [...panels, ...inside], lying());

  const up = [placeSide('upright', 0), placeSide('upright', 1)];
  const down = [placeSide('back', 0, lying()), placeSide('back', 1, lying())];
  const faceDown = [...down.flatMap(x => [...x.wood, ...x.cuts]), ...placeUnit('back', [...panels, ...inside], lying())];
  const upright = [...up.flatMap(x => [...x.wood, ...x.cuts]), ...placeUnit('upright', [...panels, ...inside])];
  const backIn = place('back', 'Back', [{ ...back, name: '' }],
    { rotate: [quarter, 0, 0], offset: cut?.kind === 'groove' ? [0, 0, -(H - B) * 0.6] : [0, plan.caseDepth * 0.8, 0] });

  return {
    first: ends[0].s.name.toLowerCase(),
    second: ends[1].s.name.toLowerCase(),
    solids,
    scenes: {
      cut: flat ? { view: 'above', visible: flat.flatMap(x => x.wood), highlight: flat.flatMap(x => x.cuts) } : null,
      corner: { view: 'corner', visible: [...cornerSide, ...cornerBottom, ...cornerBack], highlight: cornerCuts },
      side: { view: 'above', visible: [...s1.wood, ...s1.cuts], highlight: sidePanels },
      inside: insideScene,
      close: { view: 'above', visible: [...s3.wood, ...s3.cuts, ...closeRest, ...closing.cuts], highlight: closing.wood },
      square: { view: 'front', visible: upright, highlight: [] },
      back: { view: 'detail', visible: faceDown, highlight: backIn },
    },
  };
}

const cutBehind = (cut: BackCut | null) => cut?.behind ?? 0;

/** A straight-sided profile's own depth range, kept to the last stretch before the back and a short height. */
function rectOf(profile: Pt[], zFrom: number, clipY: (y: number) => number): Pt[] {
  const z1 = Math.max(...profile.map(p => p[0]));
  const z0 = Math.max(Math.min(...profile.map(p => p[0])), zFrom);
  const y0 = clipY(Math.min(...profile.map(p => p[1])));
  const y1 = clipY(Math.max(...profile.map(p => p[1])));
  return [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
}

// ── Dimensioned drawings ─────────────────────────────────────────────────────

const { ink, wood, wood2, glue, cutRed, note } = JOINT_COLORS;

/** The back corner from above (side, back and bottom), and the bottom's joint with the side from the front. */
export function caseJointDetail(plan: DrawerPlan, config: DrawerConfig, f: (inches: number) => string): GuideDetail {
  const { out, poly, line, text, dim, breakLine } = jointPen();
  const T = config.thickness;
  const bt = config.backThickness;
  const cut = backCut(plan, config);
  const behind = plan.cleatGap + plan.scribe;
  const s = Math.min(150, Math.max(60, 72 / Math.max(T, 0.1))); // px per inch
  const reach = 1.7;

  // ── Panel A: x in from the side's outside face, v forward from its back edge (drawn at the top) ──
  const top = 100;
  const L = behind + bt + 1.5;
  const ax = (x: number) => 130 + x * s;
  const av = (v: number) => top + v * s;
  const xB = cut ? T - cut.depth : T; // where the back's edge sits
  text(40, 30, 'Back corner, from above', 'start', 15, 600);
  poly(cut
    ? [[ax(0), av(0)], ...(behind > 0 ? [[ax(T), av(0)], [ax(T), av(behind)]] as Pt[] : []), [ax(xB), av(behind)], [ax(xB), av(behind + bt)], [ax(T), av(behind + bt)], [ax(T), av(L)], [ax(0), av(L)]]
    : [[ax(0), av(0)], [ax(T), av(0)], [ax(T), av(L)], [ax(0), av(L)]], wood);
  poly([[ax(T), av(behind + bt)], [ax(T + reach), av(behind + bt)], [ax(T + reach), av(L)], [ax(T), av(L)]], '#f1e2c4');
  poly([[ax(xB), av(behind)], [ax(T + reach), av(behind)], [ax(T + reach), av(behind + bt)], [ax(xB), av(behind + bt)]], wood2);
  breakLine(ax(0), av(L), ax(T + reach), av(L));
  breakLine(ax(T + reach), av(behind), ax(T + reach), av(L));
  const backGlue: Pt[] = cut
    ? [[ax(xB), av(behind)], [ax(xB), av(behind + bt)], [ax(T + reach), av(behind + bt)]]
    : [[ax(T), av(behind)], [ax(T), av(behind + bt)], [ax(T + reach), av(behind + bt)]];
  out.push(`<polyline points="${backGlue.map(p => p.join(',')).join(' ')}" fill="none" stroke="${glue}" stroke-width="4" stroke-linecap="round"/>`);
  // The brad or screw through the back into the panel's edge.
  const nail = ax(T + reach * 0.62);
  line(nail, av(behind) - 5, nail, av(behind + bt + (cut ? 0.9 : 0.85)), cutRed, cut ? 2 : 3, ' stroke-linecap="round"');
  text(nail + 8, av(behind + bt + 0.55), cut ? 'brad' : 'screw', 'start', 11, 600, cutRed);
  text(ax(T / 2), av(L) - 14, 'side', 'middle', 12, 600);
  text(ax(T + reach * 0.42), av(L) - 14, 'top / bottom', 'middle', 12, 600);
  text(ax(T + reach) + 10, av(behind + bt / 2) + 4, `back, ${f(bt)}`, 'start', 12, 600);
  dim(ax(0), av(0) - 40, ax(T), av(0) - 40, f(T), 'above');
  if (cut) {
    dim(ax(xB), av(0) - 14, ax(T), av(0) - 14, '', 'above');
    text(ax(T) + 12, av(0) - 10, `${f(cut.depth)} deep`, 'start');
    dim(ax(0) - 22, av(behind), ax(0) - 22, av(behind + bt), `${f(cut.width)} wide`, 'left');
  }
  if (behind > 0) dim(ax(0) - 22, av(0), ax(0) - 22, av(behind), f(behind), 'left');
  text(ax(0), av(L) + 28, '↓ front of the case', 'start', 11, 400, note);
  const panelA = ax(T + reach) + 110;

  // ── Panel B: the bottom against the side, from the front ──
  const up = plan.baseHeight - plan.sideBottom;
  const low = Math.min(up, 0.9); // a tall toe kick is drawn short, its height given
  const Hs = low + T + 1.2;
  const bx = (x: number) => panelA + 120 + x * s;
  const by = (y: number) => top + (Hs - y) * s;
  text(bx(0) - 90, 30, 'Bottom to side, from the front', 'start', 15, 600);
  poly([[bx(0), by(0)], [bx(T), by(0)], [bx(T), by(Hs)], [bx(0), by(Hs)]], wood);
  poly([[bx(T), by(low)], [bx(T + reach), by(low)], [bx(T + reach), by(low + T)], [bx(T), by(low + T)]], '#f1e2c4');
  breakLine(bx(0), by(Hs), bx(T), by(Hs));
  breakLine(bx(T + reach), by(low), bx(T + reach), by(low + T));
  line(bx(T), by(low), bx(T), by(low + T), glue, 4, ' stroke-linecap="round"');
  if (plan.pocket) {
    const slope = Math.tan(15 * Math.PI / 180);
    const run = Math.min((T / 2) / slope, reach - 0.2);
    line(bx(T + run), by(low + T / 2 - run * slope), bx(0.38 * T), by(low + T / 2 + 0.62 * T * slope), cutRed, 3, ' stroke-linecap="round"');
    text(bx(T + reach) + 8, by(low) + 14, 'pocket screw', 'start', 11, 600, cutRed);
  } else {
    line(bx(0) - 3, by(low + T / 2), bx(T + 0.9), by(low + T / 2), cutRed, 3, ' stroke-linecap="round"');
    line(bx(0) - 3, by(low + T / 2) - 6, bx(0) - 3, by(low + T / 2) + 6, cutRed, 3);
    text(bx(T + 0.95), by(low + T / 2) + 4, 'screw', 'start', 11, 600, cutRed);
  }
  text(bx(T / 2), by(Hs) + 20, 'side', 'middle', 12, 600);
  text(bx(T + reach * 0.55), by(low + T) - 8, 'bottom', 'middle', 12, 600);
  dim(bx(T + reach) + 24, by(low + T), bx(T + reach) + 24, by(low), f(T), 'right');
  if (up > 0.01) {
    dim(bx(0) - 22, by(0), bx(0) - 22, by(low), `${f(up)} up`, 'left');
    if (low < up) line(bx(0) - 28, by(low / 2) + 14, bx(0) - 16, by(low / 2) + 8, ink, 1.5);
  } else text(bx(0), by(0) + 20, 'flush with the end of the side', 'start', 11, 400, note);

  const svg = jointSvg(bx(T + reach) + 120, Math.max(av(L) + 64, by(0) + 60), out, 'Blue: glue faces. Red: screws and brads.');
  const backText = cut
    ? `the back sits in a ${cut.kind} ${f(cut.width)} wide and ${f(cut.depth)} deep ${behind > 0 ? `cut ${f(behind)} in from` : 'cut along'} the side’s back edge`
    : `the ${f(bt)} back fits between the sides${behind > 0 ? `, ${f(behind)} in from their back edges` : ''} and is screwed on`;
  return {
    title: cut ? `Case joints up close: ${f(cut.width)} × ${f(cut.depth)} ${cut.kind} for the back, butt joints at the top and bottom` : 'Case joints up close: glued and screwed butt joints',
    svg,
    alt: `Two drawings. Left: the back corner of the case from above — ${backText}, against the back edges of the top and bottom. `
      + `Right: the bottom from the front — a butt joint against the inside face of the side, ${up > 0.01 ? `${f(up)} up from its bottom end` : 'flush with its bottom end'}, glued and ${plan.pocket ? 'pocket-screwed' : 'screwed'}.`,
  };
}

/** The first side's inside face, marked up: where the top, bottom, toe kick and back go. */
export function sideLayoutDetail(plan: DrawerPlan, config: DrawerConfig, f: (inches: number) => string): GuideDetail {
  const { out, poly, line, text, dim } = jointPen();
  const T = config.thickness;
  const y0 = plan.sideBottom;
  const h = plan.overallHeight - y0;
  const up = plan.baseHeight - y0;
  const id = plan.interiorDepth;
  const depth = plan.caseDepth + plan.scribe;
  const cut = backCut(plan, config);
  const kick = plan.base?.kind === 'kick' ? plan.base : null;
  // Small against its lettering, so the labels still read when printed.
  const s = Math.min(250 / h, 250 / depth);
  const X = (z: number) => 150 + z * s;
  const Y = (y: number) => 70 + (h - y) * s;
  text(X(0), 30, 'Inside face, front edge at the left', 'start', 15, 600);
  poly((kick ? [[kick.setback, 0], [depth, 0], [depth, h], [0, h], [0, up], [kick.setback, up]] : [[0, 0], [depth, 0], [depth, h], [0, h]]).map(([z, y]): Pt => [X(z), Y(y)]), wood);
  const band = (z0: number, z1: number, a: number, b: number, label: string) => {
    poly([[X(z0), Y(a)], [X(z1), Y(a)], [X(z1), Y(b)], [X(z0), Y(b)]], '#cfe3ee', ' stroke-dasharray="4 3"');
    if (label) text((X(z0) + X(z1)) / 2, (Y(a) + Y(b)) / 2 + 4, label, 'middle', 12.5, 600);
  };
  if (plan.topStretchers) {
    const w = plan.topStretchers.width;
    band(0, w, h - T, h, '');
    band(id - w, id, h - T, h, '');
    text(X(id / 2), Y(h - T) + 18, 'top stretchers', 'middle', 12.5, 600);
    dim(X(0), Y(h) - 12, X(w), Y(h) - 12, f(w), 'above');
    dim(X(id - w), Y(h) - 12, X(id), Y(h) - 12, f(w), 'above');
  } else band(0, id, h - T, h, 'top');
  band(0, id, up, up + T, 'bottom');
  if (kick) {
    band(kick.setback, kick.setback + T, 0, up, '');
    band(plan.caseDepth - T, plan.caseDepth, 0, up, '');
    text((X(kick.setback + T) + X(plan.caseDepth - T)) / 2, Y(up / 2) + 4, '← toe kick · nailer →', 'middle', 12.5, 600);
    dim(X(0), Y(0), X(kick.setback), Y(0), f(kick.setback), 'below');
  }
  if (cut) {
    const w = Math.max(cut.width * s, 4);
    out.push(`<rect x="${X(id).toFixed(1)}" y="${Y(h).toFixed(1)}" width="${w.toFixed(1)}" height="${(h * s).toFixed(1)}" fill="${cutRed}"/>`);
    line(X(id) + w, Y(h * 0.6), X(depth) + 22, Y(h * 0.6), cutRed);
    text(X(depth) + 26, Y(h * 0.6) - 4, cut.kind, 'start', 13, 600, cutRed);
    text(X(depth) + 26, Y(h * 0.6) + 14, `${f(cut.width)} wide`, 'start', 13, 400, cutRed);
    text(X(depth) + 26, Y(h * 0.6) + 31, `${f(cut.depth)} deep`, 'start', 13, 400, cutRed);
    if (cut.behind > 0) text(X(depth) + 26, Y(h * 0.6) + 48, `${f(cut.behind)} from the edge`, 'start', 13, 400, cutRed);
  }
  dim(X(0) - 70, Y(0), X(0) - 70, Y(h), f(h), 'left');
  if (up > 0.01) dim(X(0) - 18, Y(0), X(0) - 18, Y(up), f(up), 'left');
  dim(X(0), Y(0) + 44, X(depth), Y(0) + 44, f(depth), 'below');
  const svg = jointSvg(X(depth) + 160, Y(0) + 104, out, `Blue: where the other parts land.${cut ? ` Red: the ${cut.kind}.` : ''} The other side is the mirror image.`);
  return {
    title: 'Marking out a side',
    svg,
    alt: `The inside face of a side, ${f(h)} tall and ${f(depth)} deep, front edge at the left. The ${plan.topStretchers ? `two ${f(plan.topStretchers.width)} top stretchers land` : 'top lands'} flush with the top end, `
      + `the bottom ${up > 0.01 ? `${f(up)} up from the bottom end` : 'flush with the bottom end'}${cut ? `, and a ${f(cut.width)} wide, ${f(cut.depth)} deep ${cut.kind} runs the full height at the back` : ''}.`,
  };
}
