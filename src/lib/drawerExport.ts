// CNC / Shaper Origin faces for Drawer Builder parts, in the same frame and
// file formats as the Shelf Builder export (see shelfExport.ts): u runs along
// the part's length, v across its width, looking at the face being machined.
//
// Drawer fronts and notched box fronts carry their finger-pull notch as the
// outline (a through cut). Case sides get the back rabbet as a pocket and each
// slide's bottom edge as a guide line; the bottom gets T-nut holes for the
// leveling feet or guide squares for the caster plates.

import {
  BOTTOM_GROOVE_DEPTH,
  BOTTOM_GROOVE_OFFSET,
  boxedDrawers,
  boxNotchSpec,
  doorNotch,
  doorView,
  openJointCut,
  frontNotch,
  HINGE_PLATE_SETBACK,
  PULL_HOLE,
  pullHoles,
  shakerRail,
  PIN_DEPTH,
  PIN_HOLE,
  PIN_INSET, doorShelfDadoDepth,
  PIN_SPACING,
  handHole,
  notchedOutline,
  pullProfile,
  pullWidth,
  sheetParts,
  stadiumOutline,
  type NotchShape,
  supportPositions,
  FOOT_SIZE,
  SLIDE_HEIGHT,
  type DrawerConfig,
  type DrawerPlan,
  CORD_GROMMET,
} from './drawerUnit.ts';
import { MM_PER_INCH } from './shelving.ts';
import { pieceOutline } from './drawerInserts.ts';
import { hingePositions, HINGE_CUP_DEPTH, HINGE_CUP_INSET, HINGE_CUP_RADIUS, partFaces, type Feature, type PartFace } from './shelfExport.ts';
import { bookcaseName, bookcaseSideCut } from './drawerBookcase.ts';

/**
 * A floating bookcase's sides and dividers stop above the counter: the bottom `cut` comes off
 * each one (u runs up from its bottom end), so every dado, pin hole and line moves down by it.
 */
function trimFloatingSide(face: PartFace, part: string, cut: number): PartFace {
  if (!(cut > 0) || !(part === 'Side' || part.startsWith('Divider'))) return face;
  const features = face.features.flatMap((f): Feature[] => {
    if (f.kind === 'pocket') {
      const u = f.u - cut;
      const length = u < 0 ? f.length + u : f.length;
      return length > 0.01 ? [{ ...f, u: Math.max(u, 0), length }] : [];
    }
    if (f.kind === 'hole') return f.u - cut >= 0 ? [{ ...f, u: f.u - cut }] : [];
    if (f.kind === 'guide' || f.kind === 'cutout') return [{ ...f, points: f.points.map(([u, v]) => [u - cut, v] as [number, number]) }];
    return [{ ...f, rings: f.rings.map(r => r.map(([u, v]) => [u - cut, v] as [number, number])) }];
  });
  return { ...face, length: face.length - cut, features, outline: undefined };
}

/** A 5/16" hole takes the barrel of a 1/4"-20 T-nut. */
export const TNUT_HOLE = 5 / 16;
const CASTER_PLATE = 2.5;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function drawerPartFaces(plan: DrawerPlan, config: DrawerConfig): PartFace[] {
  const T = config.thickness;
  const b = config.boxThickness;
  const bt = config.bottomThickness;
  const band = plan.banding?.thickness ?? 0;
  const pull = config.pull.enabled ? config.pull : null;
  const faces: PartFace[] = [];
  // The bookcase's dados, pin holes and hinge cups come from the Shelf Builder, renamed to match its parts.
  const bk = plan.bookcase;
  // Uppers over a wall run's desk gaps get theirs too, named for their gap.
  // And the uppers closing a corner.
  const extraUppers = [
    ...(plan.run?.sections ?? []).map(sec => ({ up: sec.upper, id: `${sec.kind}-${sec.number}`, prefix: `${sec.kind === 'cabinet' ? 'Cabinet' : 'Desk'} ${sec.number} upper ` })),
    ...(plan.run?.corner?.sections ?? []).map(sec => ({ up: sec.upper, id: `return-${sec.kind}-${sec.number}`, prefix: `Return ${sec.kind === 'cabinet' ? 'cabinet' : 'desk'} ${sec.number} upper ` })),
    { up: plan.run?.corner?.cornerUpper ?? null, id: 'corner-upper', prefix: 'Corner upper ' },
    { up: plan.run?.corner?.returnUpper?.plan ?? null, id: 'corner-side-upper', prefix: 'Corner side upper ' },
  ];
  const deskFaces: PartFace[] = extraUppers.flatMap(({ up, id, prefix }) => (up
    ? partFaces(up.shelfPlan, up.shelfConfig)
      .filter(face => !(up.config.openBelow > 0 && face.part === 'Toe kick'))
      .map(face => trimFloatingSide({
        ...face, id: `${id}-${face.id}`,
        part: bookcaseName(face.part).replace(/^Bookcase /, prefix),
        piece: bookcaseName(face.piece).replace(/^Bookcase /, prefix),
        ...(up.config.openBelow > 0 && !bookcaseSideCut(up.config) && face.part.startsWith('Back') ? { length: up.config.height } : {}),
      }, face.part, bookcaseSideCut(up.config)))
    : []));
  const bookFaces: PartFace[] = bk
    ? partFaces(bk.shelfPlan, bk.shelfConfig)
      // With open space below, the toe kick becomes a short valance, cut as a plain part.
      .filter(face => !(bk.config.openBelow > 0 && face.part === 'Toe kick'))
      .flatMap(face => bookcaseDoorFaces(face, config))
      .map(face => trimFloatingSide({
        ...face, id: `bookcase-${face.id}`, part: bookcaseName(face.part), piece: bookcaseName(face.piece),
        // The back drops through the open space as a backsplash (unless the bookcase hangs on the wall).
        ...(bk.config.openBelow > 0 && !bookcaseSideCut(bk.config) && face.part.startsWith('Back') ? { length: bk.config.height } : {}),
      }, face.part, bookcaseSideCut(bk.config)))
    : [];

  // The back's rabbet (a groove when the sides run on past the back, for a wall cleat or to scribe) along each side; a screwed-in back needs none.
  const backRabbet = (length: number, width: number): Feature[] => (plan.backJoint === 'screwed' ? []
    : [{ kind: 'pocket', label: plan.cleatGap + plan.scribe > 0 ? 'Back groove' : 'Back rabbet', u: 0, v: width - plan.scribe - plan.cleatGap - config.backThickness, length, width: config.backThickness, depth: T / 2 }]);

  for (const part of sheetParts(plan.parts)) {
    if (bookFaces.some(face => face.part === part.name) || deskFaces.some(face => face.part === part.name)) continue;
    const base = { part: part.name, length: part.length, width: part.width, thickness: part.thickness, material: 'plywood' as const };

    if (part.name === 'Side') {
      // u = up from the bottom edge, v = back from the front edge. The left side's
      // inside face points +x, which makes (up, back, +x) left-handed; the right mirrors it.
      // Each side carries the slides of the column next to it.
      const lastColumn = plan.columns.length - 1;
      // A blind corner keeps only the side away from the blind; that end gets the end side and slide panel below.
      const sides = ([['Left side', false, 0], ['Right side', true, lastColumn]] as const).filter(([piece]) => !plan.blind || piece !== (plan.blind.side === 'right' ? 'Right side' : 'Left side'));
      for (const [piece, rightHanded, column] of sides) {
        const features: Feature[] = [
          ...backRabbet(part.length, part.width),
          ...slideLines(plan, column, 0),
          ...doorLines(plan, column, rightHanded ? 'right' : 'left', 0, false, T),
        ];
        faces.push({
          ...base, id: slug(`${piece} inside`), piece, face: 'inside face', features, rightHanded, outline: plan.partOutlines.Side,
          orientation: `The bottom end is at the left and the front edge at the ${rightHanded ? 'bottom' : 'top'} of the drawing, inside face up.${plan.partOutlines.Side ? ' The toe-kick notch is part of the outline cut.' : ''} Blue lines mark each slide’s bottom edge (not cut).`,
        });
      }
      continue;
    }

    if (part.name === 'Bookcase side, short' && bk) {
      // An upper side at an open joint: the bookcase side's dados and pin holes, its bottom cut off.
      const cut = openJointCut(config);
      for (const face of bookFaces.filter(f => f.part === 'Bookcase side')) {
        faces.push({ ...trimFloatingSide(face, 'Side', cut), id: `${face.id}-short`, part: part.name, piece: face.piece.replace(/^Bookcase /, 'Short bookcase '), length: part.length });
      }
      continue;
    }

    if (part.name === 'Back' && plan.outlet) {
      // u = up from the bottom edge, v = across from the left edge (the back sits T/2 into each side's rabbet).
      const o = plan.outlet;
      const u0 = o.y0 - plan.baseHeight;
      const u1 = o.y1 - plan.baseHeight;
      // (A screwed-in back fits between the sides, so it starts a whole side thickness in.)
      const edge = plan.backJoint === 'screwed' ? config.thickness : config.thickness / 2;
      const v0 = o.x0 - edge;
      const v1 = o.x1 - edge;
      faces.push({
        ...base, id: 'back', piece: 'Back', face: 'face up', rightHanded: true,
        features: [{ kind: 'cutout', label: 'Outlet cutout', points: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] }],
        orientation: 'Either face up; the bottom edge is at the left of the drawing.',
      });
      continue;
    }

    if (part.name === 'End side' && plan.blind) {
      // The blind end: the same outline as a side, with shelf-pin holes for the long shelves behind the door.
      const rightHanded = plan.blind.side === 'right';
      faces.push({
        ...base, id: 'end-side-inside', piece: 'End side', face: 'inside face', rightHanded, outline: plan.partOutlines['End side'],
        features: [
          ...backRabbet(part.length, part.width),
          ...doorLines(plan, plan.blind.column, plan.blind.side, 0, false, T),
        ],
        orientation: `The bottom end is at the left and the front edge at the ${rightHanded ? 'bottom' : 'top'} of the drawing, inside face up.${plan.partOutlines['End side'] ? ' The toe-kick notch is part of the outline cut.' : ''}`,
      });
      continue;
    }

    if (part.name === 'Slide panel' && plan.blind?.slideBottom != null) {
      // Hangs from the top on the blind side; the slides beside it screw to its open face.
      const from = plan.blind.slideBottom - plan.sideBottom;
      const rightHanded = plan.blind.side === 'left';
      faces.push({
        ...base, id: 'slide-panel', piece: 'Slide panel', face: 'opening face', rightHanded,
        features: slideLines(plan, plan.blind.column, from),
        orientation: `The bottom end is at the left and the front edge at the ${rightHanded ? 'bottom' : 'top'} of the drawing, the face toward the drawers up. Blue lines mark each slide’s bottom edge (not cut).`,
      });
      continue;
    }

    if (part.name.startsWith('Partition')) {
      // Slides on both faces: the left face holds the column to its left, the right face the one to its right.
      // u = up from the partition's bottom end (on the bottom panel), v = back from the front edge.
      const p = part.name === 'Partition' ? 0 : Number(part.name.split(' ')[1]) - 1;
      for (const [side, column, rightHanded] of [['left', p, true], ['right', p + 1, false]] as const) {
        faces.push({
          ...base, id: slug(`${part.name} ${side}`), piece: part.name, face: `${side} face`, rightHanded,
          // The partition's right face holds the column to its right, whose left edge it is.
          features: [...slideLines(plan, column, panelTop(plan, T)), ...doorLines(plan, column, side === 'left' ? 'right' : 'left', panelTop(plan, T), side === 'right', T)],
          orientation: `The bottom end is at the left and the front edge at the ${rightHanded ? 'bottom' : 'top'} of the drawing, ${side} face up. Blue lines mark the slides (not cut).`,
        });
      }
      continue;
    }

    if (part.name === 'Bottom' && plan.supports > 0) {
      // u = from the left end, v = back from the front edge, looking at the underside.
      const features: Feature[] = supportPositions(plan, config).map(([x, z], i): Feature => {
        if (config.base === 'feet') {
          return { kind: 'hole', label: `T-nut ${i + 1}`, u: x - T + FOOT_SIZE / 2, v: z + FOOT_SIZE / 2 - band, radius: TNUT_HOLE / 2, depth: T };
        }
        const u0 = x - T;
        const v0 = z - band;
        return {
          kind: 'guide', label: `Caster ${i + 1} plate`, closed: true,
          points: [[u0, v0], [u0 + CASTER_PLATE, v0], [u0 + CASTER_PLATE, v0 + CASTER_PLATE], [u0, v0 + CASTER_PLATE]],
        };
      });
      faces.push({
        ...base, id: 'bottom-underside', piece: 'Bottom', face: 'underside', features, rightHanded: false,
        orientation: config.base === 'feet'
          ? 'Underside up, left end at the left, front edge at the top. Drill through and tap the T-nuts in from the top face.'
          : 'Underside up, left end at the left, front edge at the top. Blue squares mark the caster plates (not cut).',
      });
      continue;
    }

    if (part.name === 'Run countertop' && plan.run?.grommets.length && plan.run.countertop.pieces === 1) {
      // u = from the left end, v = back from the front edge, top face up.
      const ct = plan.run.countertop;
      faces.push({
        ...base, id: 'run-countertop', piece: 'Run countertop', face: 'top face', rightHanded: true,
        features: plan.run.grommets.map((g, i): Feature => ({ kind: 'hole', label: `Cord grommet ${i + 1}`, u: g.x - ct.x0, v: g.z - ct.z0, radius: CORD_GROMMET / 2, depth: part.thickness })),
        orientation: 'Top face up, front edge at the bottom of the drawing. Cut the grommet holes through every layer.',
      });
      continue;
    }

    if (part.name === 'Desk top' && plan.desk?.grommets.length) {
      // u = from the left end, v = back from the front edge, top face up.
      const dk = plan.desk;
      const front = plan.caseDepth - dk.depth;
      faces.push({
        ...base, id: 'desk-top', piece: 'Desk top', face: 'top face', rightHanded: true,
        features: dk.grommets.map((g, i): Feature => ({ kind: 'hole', label: `Cord grommet ${i + 1}`, u: g.x, v: g.z - front, radius: CORD_GROMMET / 2, depth: part.thickness })),
        orientation: 'Top face up, front edge at the bottom of the drawing. Cut the grommet holes through every layer.',
      });
      continue;
    }

    if (part.name === 'Countertop' && bk?.grommet && bk.countertop) {
      // u = from the left end, v = back from the front edge, top face up.
      const g = bk.grommet;
      faces.push({
        ...base, id: 'countertop', piece: 'Countertop', face: 'top face', rightHanded: true,
        features: [{ kind: 'hole', label: 'Cord grommet', u: g.x - bk.countertop.x0, v: g.z - bk.countertop.z0, radius: g.diameter / 2, depth: part.thickness }],
        orientation: 'Top face up, front edge at the bottom of the drawing. Cut the grommet hole through every layer.',
      });
      continue;
    }

    if (part.name.startsWith('Drawer front')) {
      // u = left to right, v = up from the bottom edge, outside face up. The notch is cut
      // from the finished (banded) top edge, so it's that much shallower on the plywood.
      const finished = part.length + 2 * band;
      const notch = frontNotch(pull, finished);
      const hole = handHole(pull);
      const outline = notch
        ? notchedOutline(0, 0, part.length, part.width, { ...notch, depth: Math.max(notch.depth - band, 0.01) })
        : undefined;
      const features: Feature[] = [
        ...(hole ? [{ kind: 'cutout', label: 'Hand hole', points: stadiumOutline(part.length / 2, part.width + band - hole.top, hole.width, hole.height) } as Feature] : []),
        ...frontFeatures(config, finished, part.width + 2 * band, band, null),
      ];
      faces.push({
        ...base, id: slug(part.name), piece: part.name, face: features.length || outline ? 'outside face' : '', features, outline, rightHanded: true,
        orientation: features.length || outline ? `Outside face up, top edge at the top of the drawing.${frontNote(config)}` : 'Nothing to machine — just cut the outline.',
      });
      continue;
    }

    if (part.name.startsWith('Door, hinged')) {
      // Back face up: seen from behind, a left-hinged door has its hinge edge on the right.
      // u = across the back face from its left edge, v = up from the bottom edge.
      const hinge = part.name.startsWith('Door, hinged left') ? 'left' : 'right';
      const height = part.width + 2 * band;
      const cupU = hinge === 'left' ? part.length - (HINGE_CUP_INSET - band) : HINGE_CUP_INSET - band;
      const notch = doorNotch(doorView(config).pull);
      const fits = notch && part.length > notch.width + 3;
      const centre = fits ? (hinge === 'left' ? notch.width / 2 + 1.5 - band : part.length - (notch.width / 2 + 1.5 - band)) : undefined;
      faces.push({
        ...base, id: slug(part.name), piece: part.name, face: 'back face', rightHanded: true,
        outline: fits ? notchedOutline(0, 0, part.length, part.width, { ...notch, depth: Math.max(notch.depth - band, 0.01) }, centre) : undefined,
        features: [
          ...hingePositions(height).map((h, i): Feature => ({ kind: 'hole', label: `Hinge cup ${i + 1}`, u: cupU, v: h - band, radius: HINGE_CUP_RADIUS, depth: HINGE_CUP_DEPTH })),
          // Pull holes go right through, so they're drilled from this face, mirrored.
          ...frontFeatures(config, part.length + 2 * band, height, band, { hinge }).filter(x => x.kind === 'hole')
            .map(x => (x.kind === 'hole' ? { ...x, u: part.length - x.u } : x)),
        ],
        orientation: `Back face up, bottom edge at the bottom of the drawing; the hinge edge is on the ${hinge === 'left' ? 'right' : 'left'} (it’s the door’s ${hinge} edge, seen from behind).`,
      });
      const pocket = frontFeatures(config, part.length + 2 * band, height, band, { hinge }).filter(x => x.kind === 'pocket');
      if (pocket.length) {
        faces.push({
          ...base, id: slug(`${part.name} outside`), piece: `${part.name} (outside)`, face: 'outside face', rightHanded: true, features: pocket,
          orientation: 'Flip it: outside face up, bottom edge at the bottom of the drawing. Pocket the Shaker panel after the cups are bored.',
        });
      }
      continue;
    }

    if (part.name.startsWith('Box front') || part.name.startsWith('Box back') || part.name.startsWith('Tray front and back')) {
      // u = along the piece, v = up from the bottom edge, inside face up.
      const features: Feature[] = [groove(part.length, bt)];
      let outline: [number, number][] | undefined;
      if (part.name.startsWith('Box front') && pull) {
        const drawer = plan.drawers[plan.partDrawers[part.name]?.[0] ?? -1];
        const spec = drawer ? boxNotchSpec(pull, drawer.front.width, drawer.boxNotchDepth) : null;
        if (spec) outline = notchedOutline(0, 0, part.length, part.width, spec);
      }
      faces.push({
        ...base, id: slug(part.name), piece: part.name, face: 'inside face', features, outline, rightHanded: true,
        orientation: `Inside face up, top edge at the top of the drawing; the groove takes the bottom.${plan.boxJoint === 'pocket' ? ' Drill the pocket holes on the other (outside) face, at each end.' : ''}`,
      });
      continue;
    }

    if (part.name.startsWith('Box side') || part.name.startsWith('Tray side')) {
      // Rabbets at each end for the front and back (none when the box is pocket-screwed), and
      // the bottom groove — the same for the left and right sides, since everything is symmetric end to end.
      const features: Feature[] = [
        ...(plan.boxJoint === 'pocket' ? [] : [
          { kind: 'pocket' as const, label: 'Front rabbet', u: 0, v: 0, length: b, width: part.width, depth: b / 2 },
          { kind: 'pocket' as const, label: 'Back rabbet', u: part.length - b, v: 0, length: b, width: part.width, depth: b / 2 },
        ]),
        groove(part.length, bt),
      ];
      faces.push({
        ...base, id: slug(part.name), piece: part.name, face: 'inside face', features, rightHanded: true,
        orientation: 'Inside face up, top edge at the top of the drawing. Cut two per drawer — they’re interchangeable.',
      });
      continue;
    }

    if (part.name.startsWith('Tool board')) {
      // u = across the drawer from the left, v = back from the front edge, top face up.
      const tb = plan.inserts[plan.partDrawers[part.name]?.[0] ?? -1]?.toolBoard;
      const features: Feature[] = [
        ...(tb?.placed ?? []).map((p): Feature => ({ kind: 'pocketPath', label: p.name, rings: p.rings, depth: tb!.pocketDepth })),
        ...(tb?.fingerHoles ?? []).map((h): Feature => ({ kind: 'hole', label: 'Finger hole', u: h.x, v: h.y, radius: h.r, depth: tb!.pocketDepth })),
      ];
      faces.push({
        ...base, id: slug(part.name), piece: part.name, face: 'top face', features, rightHanded: true,
        orientation: 'Top face up, front edge at the bottom of the drawing. Pockets and finger holes are cut to the same depth.',
      });
      continue;
    }

    const shaped = plan.partOutlines[part.name];
    if (shaped) {
      // Dividers and marker ribs: the slots and notches are part of the outline cut.
      faces.push({
        ...base, id: slug(part.name), piece: part.name, face: 'face up', features: [], outline: shaped, rightHanded: true,
        orientation: part.name.startsWith('Marker rib')
          ? 'Either face up; the notches are along the top edge.'
          : `Either face up; the slots open toward the ${part.name.startsWith('Lengthwise') ? 'top' : 'bottom'} edge, as drawn.`,
      });
      continue;
    }

    faces.push({ ...base, id: slug(part.name), piece: part.name, face: '', features: [], rightHanded: true, orientation: 'Nothing to machine — just cut the outline.' });
  }
  return [...faces, ...bookFaces, ...deskFaces];
}

// ── Shop jigs ───────────────────────────────────────────────────────────────

/** Jig plates are 1/2" MDF or plywood. */
export const JIG_STOCK = 1 / 2;
/** How far a pull template reaches past the top edge it hooks over. */
export const TEMPLATE_OVERHANG = 1.5;
/** Template stock below the bottom of the notch. */
const TEMPLATE_BELOW = 2.5;
/** Longest template that still registers on both ends of the front. */
const TEMPLATE_MAX_LENGTH = 36;

export type JigStage = 'layout' | 'setup' | 'case' | 'slides' | 'boxes' | 'fronts';

export interface DrawerJig {
  /** The jig, or its first piece. */
  face: PartFace;
  /** More pieces of the same jig (e.g. a spacer block for each opening). */
  extraFaces?: PartFace[];
  /** Heading for a jig of several pieces (otherwise its piece name). */
  title?: string;
  /** What to cut, e.g. "4 from 3/4\" offcuts". */
  make?: string;
  /** Which part of the build it's for, to group the list. */
  stage: JigStage;
  /** How to make and use it. */
  steps: string[];
}

export const JIG_STAGES: { stage: JigStage; title: string }[] = [
  { stage: 'setup', title: 'Machine setup' },
  { stage: 'layout', title: 'Pulls and layout' },
  { stage: 'case', title: 'Case assembly' },
  { stage: 'slides', title: 'Slides' },
  { stage: 'boxes', title: 'Drawer boxes' },
  { stage: 'fronts', title: 'Hanging the fronts' },
];

/**
 * A pattern-bit routing template for a finger pull: a plate as long as the part
 * (so its ends line up with the part's ends and centre the notch), with the
 * notch open through its top edge and a guide line where the fence goes.
 */
function pullTemplate(id: string, title: string, partLength: number, shape: NotchShape | 'handhole', width: number, depth: number, holeTop = 0): PartFace {
  const length = partLength <= TEMPLATE_MAX_LENGTH ? partLength : width + 8;
  const reach = shape === 'handhole' ? holeTop + depth : depth;
  const height = TEMPLATE_OVERHANG + reach + TEMPLATE_BELOW;
  const cx = length / 2;
  const edge = height - TEMPLATE_OVERHANG; // where the part's top edge sits
  const guides: Feature[] = [
    { kind: 'guide', label: 'Fence line — the part’s top edge', points: [[0, edge], [length, edge]] },
    { kind: 'guide', label: 'Centre line', points: [[cx, 0], [cx, edge - reach - 0.25]] },
  ];
  const face = { id, part: title, piece: title, face: 'face up', length, width: height, thickness: JIG_STOCK, material: 'plywood' as const, rightHanded: true };
  if (shape === 'handhole') {
    return {
      ...face,
      features: [{ kind: 'cutout', label: 'Hand hole', points: stadiumOutline(cx, edge - holeTop, width, depth) }, ...guides],
      orientation: 'Face up as drawn; the hole sits below the fence line.',
    };
  }
  const notch = pullProfile({ shape, width, depth }).map(([dx, dy]) => [cx + dx, edge + dy] as [number, number]).reverse();
  const outline: [number, number][] = [[0, 0], [length, 0], [length, height], [cx + width / 2, height], ...notch, [cx - width / 2, height], [0, height]];
  return {
    ...face,
    outline: outline.filter((pt, i) => i === 0 || Math.hypot(pt[0] - outline[i - 1][0], pt[1] - outline[i - 1][1]) > 1e-9),
    features: guides,
    orientation: 'Face up as drawn; the notch opens through the top edge.',
  };
}

export function drawerJigs(plan: DrawerPlan, config: DrawerConfig, f: (inches: number) => string): DrawerJig[] {
  // A top with no units has no drawers, doors or slides to make jigs for.
  if (plan.desk?.table) return [];
  const jigs: DrawerJig[] = [];
  const pull = config.pull.enabled ? config.pull : null;
  const frontPart = plan.parts.find(p => p.name.startsWith('Drawer front'));
  const fence = (length: number, width: number) => `Glue a ${f(3 / 4)} × ${f(3 / 4)} fence under the plate on the fence line, one piece each side of the notch (${f(Math.max(Math.floor(((length - width) / 2 - 0.5) * 8) / 8, 1))} long each).`;

  // One template per front width (columns can differ).
  const widths: { width: number; length: number; columns: number[] }[] = [];
  for (const d of boxedDrawers(plan)) {
    const g = widths.find(w => Math.abs(w.width - d.front.width) < 1e-6);
    if (g) { if (!g.columns.includes(d.column + 1)) g.columns.push(d.column + 1); }
    else widths.push({ width: d.front.width, length: d.front.width - 2 * (plan.banding?.thickness ?? 0), columns: [d.column + 1] });
  }
  if (pull && frontPart) for (const [wi, w] of widths.entries()) {
    const frontWidth = w.width;
    const notch = frontNotch(pull, frontWidth);
    const hole = handHole(pull);
    const across = pullWidth(pull, frontWidth);
    const forColumns = widths.length > 1 ? ` (column${w.columns.length === 1 ? '' : 's'} ${w.columns.join(', ')})` : '';
    const id = wi === 0 ? 'pull-template' : `pull-template-${wi + 1}`;
    const face = notch
      ? pullTemplate(id, `Finger-pull template${forColumns}`, w.length, notch.shape, notch.width, notch.depth)
      : pullTemplate(id, `Hand-hole template${forColumns}`, w.length, 'handhole', hole!.width, hole!.height, hole!.top);
    const flush = w.length <= TEMPLATE_MAX_LENGTH;
    jigs.push({
      face,
      stage: 'layout',
      make: `1 from ${f(JIG_STOCK)} MDF or plywood, plus two ${f(3 / 4)} × ${f(3 / 4)} fence strips`,
      steps: [
        `Cut it from ${f(JIG_STOCK)} MDF or plywood. ${fence(face.length, across)}`,
        flush
          ? 'Lay it on the front’s outside face with the fence hooked over the top edge and the ends flush with the front’s ends — that centres the notch.'
          : 'Lay it on the front’s outside face with the fence hooked over the top edge and the centre line on the front’s centre mark.',
        hole
          ? `Clamp it, drill a starter hole and jigsaw out the waste inside the line, then rout with a ${f(1 / 2)} top-bearing pattern bit riding the template.`
          : `Clamp it, jigsaw out most of the waste, then rout with a ${f(1 / 2)} top-bearing pattern bit riding the template.`,
      ],
    });
    // Box fronts get a wider, deeper notch; one template per depth.
    const depths: { depth: number; drawers: string[]; boxFront: number }[] = [];
    for (const d of plan.drawers) {
      if (d.boxNotchDepth <= 0 || Math.abs(d.front.width - w.width) > 1e-6) continue;
      const g = depths.find(x => Math.abs(x.depth - d.boxNotchDepth) < 1 / 64);
      const short = d.label.replace(/^Drawer /, '').replace(/^Column (\d+) drawer (\d+)$/, '$1.$2');
      if (g) g.drawers.push(short); else depths.push({ depth: d.boxNotchDepth, drawers: [short], boxFront: d.box.width - config.boxThickness });
    }
    depths.forEach((g, i) => {
      const which = depths.length === 1 && widths.length === 1 ? '' : ` (drawer${g.drawers.length === 1 ? '' : 's'} ${g.drawers.join(', ')})`;
      const spec = boxNotchSpec(pull, frontWidth, g.depth)!;
      const face = pullTemplate(`box-template-${wi + 1}-${i + 1}`, `Box-front notch template${which}`, g.boxFront, spec.shape, spec.width, spec.depth);
      jigs.push({
        face,
        stage: 'layout',
        make: `1 from ${f(JIG_STOCK)} MDF or plywood, plus two ${f(3 / 4)} × ${f(3 / 4)} fence strips`,
        steps: [
          `${fence(face.length, spec.width)} Use it the same way on the box front’s inside face, before the box is glued up.`,
        ],
      });
    });
  }

  // Story stick: stands on the bottom panel inside the case, notched where each slide's bottom edge goes.
  // Columns with the same slide heights share one.
  const T = config.thickness;
  const stickLength = plan.caseHeight - 2 * T;
  const stickWidth = 2;
  const sticks: { marks: number[]; columns: number[] }[] = [];
  for (const column of plan.columns) {
    const marks = boxedDrawers(plan).filter(d => d.column === column.index).map(d => d.slideMark - panelTop(plan, T));
    const g = sticks.find(x => x.marks.length === marks.length && x.marks.every((m, i) => Math.abs(m - marks[i]) < 1e-6));
    if (g) g.columns.push(column.index + 1); else sticks.push({ marks, columns: [column.index + 1] });
  }
  sticks.forEach((stick, si) => {
    const forColumns = sticks.length > 1 ? ` (column${stick.columns.length === 1 ? '' : 's'} ${stick.columns.join(', ')})` : '';
    const cuts = stick.marks.map(m => ({ kind: 'slot' as const, center: m + 1 / 16, width: 1 / 8, depth: 3 / 8, from: 'top' as const }));
    jigs.push({
      face: {
        id: si === 0 ? 'story-stick' : `story-stick-${si + 1}`, part: `Slide story stick${forColumns}`, piece: `Slide story stick${forColumns}`,
        face: 'face up', length: stickLength, width: stickWidth, thickness: JIG_STOCK, material: 'plywood', rightHanded: true,
        outline: pieceOutline(stickLength, stickWidth, cuts),
        features: stick.marks.map((m, i) => ({ kind: 'guide' as const, label: `Drawer ${i + 1} slide`, points: [[m, 0], [m, stickWidth]] as [number, number][] })),
        orientation: 'The end at the left stands on the bottom panel; each notch’s lower edge is a slide’s bottom edge.',
      },
      stage: 'slides',
      make: `1 from ${f(JIG_STOCK)} plywood. Optional: the slide spacer blocks do the same job without marking`,
      steps: [
        `Stand it on the bottom panel inside the case, against the front edge of ${plan.columns.length > 1 ? 'a side or partition' : 'a side'}, and tick it at the bottom of each notch (${stick.marks.map(m => f(m)).join(', ')} up from the bottom panel).`,
        plan.columns.length > 1 ? 'Mark both faces of every opening in that column with the same stick, so the slides match exactly.' : 'Do the other side with the same stick, so both sides match exactly.',
      ],
    });
  });

  if (config.gap >= 1 / 16) {
    jigs.push({
      face: {
        id: 'gap-spacer', part: 'Front gap spacer', piece: 'Front gap spacer', face: '', length: 3, width: 1, thickness: config.gap,
        material: 'plywood', rightHanded: true, features: [], orientation: `Cut four from ${f(config.gap)} stock (hardboard or a thin offcut).`,
      },
      stage: 'fronts',
      make: `4 from ${f(config.gap)} hardboard, plus 2 shims ${f(config.gap / 2)} thick`,
      steps: [
        `Four ${f(config.gap)} spacers set the gap between fronts; two ${f(config.gap / 2)} shims (half as thick) set the bottom reveal.`,
      ],
    });
  }
  // Pull drilling jig: the hole pattern on a plate with a centre line and a fence for the top edge
  // (for the drawers' pulls, or the doors' when only they have store-bought ones).
  const hw = config.hardware && config.hardware.kind !== 'none' ? config.hardware : doorView(config).hardware;
  if (hw && hw.kind !== 'none') {
    const plateW = (hw.kind === 'knob' ? 0 : hw.spacing) + 3;
    const cx = plateW / 2;
    const holes: Feature[] = hw.kind === 'knob'
      ? [{ kind: 'hole', label: 'Knob hole', u: cx, v: 2, radius: PULL_HOLE / 2, depth: JIG_STOCK }]
      : [-1, 1].map((sgn, i): Feature => ({ kind: 'hole', label: `Pull hole ${i + 1}`, u: cx + sgn * hw.spacing / 2, v: 2, radius: PULL_HOLE / 2, depth: JIG_STOCK }));
    jigs.push({
      title: 'Pull drilling jig',
      face: jigFace('pull-jig', 'Pull drilling jig', plateW, 4, JIG_STOCK, {
        features: [...holes, { kind: 'guide', label: 'Centre line', points: [[cx, 0], [cx, 4]] }],
        orientation: 'Score the blue centre line; line it up with a pencil mark at the middle of each front.',
      }),
      stage: 'fronts',
      make: `1 from ${f(JIG_STOCK)} MDF or hardwood (drill the holes on a drill press so they stay square)`,
      steps: [
        'Mark the middle of each front across its width (and the pull height, or set a fence to it).',
        'Clamp the jig with its centre line on the mark and drill through with a backer behind the front.',
        'For doors, turn the jig upright and line it up near the opening edge.',
      ],
    });
  }
  // Hinge-cup jig: a plate with a 35 mm hole at the cup inset from a fence edge and 3" from an end stop.
  if (plan.drawers.some(d => d.door)) {
    const fence = 3 / 4;
    jigs.push({
      title: 'Hinge cup jig',
      face: jigFace('hinge-cup-jig', 'Hinge cup jig', 8, 5, JIG_STOCK, {
        features: [{ kind: 'hole', label: '35 mm cup guide', u: 3, v: fence + HINGE_CUP_INSET, radius: HINGE_CUP_RADIUS + 1 / 32, depth: JIG_STOCK }],
        orientation: `Glue a ${f(fence)} fence strip along the bottom edge and a stop across the left end; the hole’s centre is ${f(HINGE_CUP_INSET)} from the fence’s face and ${f(3)} from the stop.`,
      }),
      stage: 'fronts',
      make: `1 from ${f(JIG_STOCK)} MDF or plywood, plus a fence and a stop`,
      steps: [
        'Lay the door face down. Hook the fence over the hinge edge and the stop on the top end; clamp it.',
        'Bore the cup through the jig’s hole with a 35 mm Forstner bit, 1/2″ deep (a depth stop or collar on the bit).',
        'Flip the jig to the bottom end for the next cup; for a middle hinge, mark the centre and line the hole up on it.',
      ],
    });
  }
  jigs.push(...buildJigs(plan, config, f));
  const order = JIG_STAGES.map(x => x.stage);
  // An all-door cabinet (an upper) has no drawer boxes or slides, so those jigs have nothing to make.
  const boxed = boxedDrawers(plan).length > 0;
  return jigs
    .filter(j => j.face && (boxed || (j.stage !== 'slides' && j.stage !== 'boxes')))
    .sort((a, b2) => order.indexOf(a.stage) - order.indexOf(b2.stage));
}

// ── What to cut for the jigs ─────────────────────────────────────────────────

/** How each jig is cut, how many of each piece, and the guide steps that use it (by the jig's id). */
const JIG_INFO: { id: string; cut: 'cnc' | 'saw'; each: number; usedIn: string[]; optional?: boolean }[] = [
  { id: 'setup-gauge', cut: 'cnc', each: 1, usedIn: ['case-joinery', 'joinery'] },
  { id: 'pull-template', cut: 'cnc', each: 1, usedIn: ['pulls'] },
  { id: 'box-template', cut: 'cnc', each: 1, usedIn: ['pulls'] },
  { id: 'screw-template', cut: 'cnc', each: 1, usedIn: ['front-screws'] },
  { id: 'tnut-template', cut: 'cnc', each: 1, usedIn: ['tnuts'] },
  { id: 'slot-strip', cut: 'cnc', each: 1, usedIn: ['inserts'] },
  { id: 'clamping-square', cut: 'cnc', each: 4, usedIn: ['case-side', 'case-close'] },
  { id: 'partition-spacer', cut: 'saw', each: 2, usedIn: ['case-inside'] },
  { id: 'slide-spacer', cut: 'saw', each: 2, usedIn: ['slides'] },
  { id: 'slide-front-stop', cut: 'saw', each: 1, usedIn: ['slides'] },
  { id: 'story-stick', cut: 'cnc', each: 1, usedIn: ['slides'], optional: true },
  { id: 'squaring-frame', cut: 'cnc', each: 1, usedIn: ['box-close', 'boxes'] },
  { id: 'box-slide-block', cut: 'saw', each: 1, usedIn: ['drawers'] },
  { id: 'pull-jig', cut: 'cnc', each: 1, usedIn: ['front-details'] },
  { id: 'gap-spacer', cut: 'saw', each: 4, usedIn: ['fronts'] },
  { id: 'reveal-gauge', cut: 'cnc', each: 2, usedIn: ['fronts'] },
  { id: 'hinge-cup-jig', cut: 'cnc', each: 1, usedIn: ['doors'] },
];

export interface JigPiece {
  name: string;
  qty: number;
  length: number;
  width: number;
  thickness: number;
  /** 'cnc' has a shape or holes to cut from its file; 'saw' is a plain rectangle. */
  cut: 'cnc' | 'saw';
  /** Guide step ids. */
  usedIn: string[];
  optional: boolean;
}

export interface JigCuts { jig: DrawerJig; name: string; usedIn: string[]; pieces: JigPiece[] }

/** Every piece to cut for the shop jigs: the jigs themselves, their fence strips and the shims. */
export function jigCuts(jigs: DrawerJig[], plan: DrawerPlan, config: DrawerConfig): JigCuts[] {
  return jigs.flatMap(jig => {
    const info = JIG_INFO.find(x => jig.face.id.startsWith(x.id));
    if (!info) return [];
    const piece = (name: string, qty: number, length: number, width: number, thickness: number, cut: 'cnc' | 'saw' = 'saw'): JigPiece =>
      ({ name, qty, length, width, thickness, cut, usedIn: info.usedIn, optional: !!info.optional });
    const each = info.id === 'slide-front-stop' && plan.frontInset > 0 ? 2 : info.each;
    const pieces: JigPiece[] = [];
    for (const face of [jig.face, ...(jig.extraFaces ?? [])]) {
      // Blocks of one size are one line: the spacer above each slide is usually the same.
      const label = info.id === 'slide-spacer' ? `${jig.title!.replace('blocks', 'block')} (${face === jig.face ? 'bottom' : 'upper'})` : face.piece;
      const found = pieces.find(p => p.name === label && Math.abs(p.length - face.length) < 1e-6 && Math.abs(p.width - face.width) < 1e-6);
      if (found) found.qty += each; else pieces.push(piece(label, each, face.length, face.width, face.thickness, info.cut));
      if (info.id === 'screw-template') pieces.push(piece(`${face.piece}: fence`, 1, face.length, 3 / 4, 3 / 4));
      if (info.id === 'pull-template' || info.id === 'box-template') {
        const xs = face.outline?.map(([u]) => u).filter(u => u > 1e-6 && u < face.length - 1e-6) ?? [];
        const clear = xs.length ? Math.min(...xs) : face.length / 2;
        pieces.push(piece(`${face.piece}: fence`, 2, Math.max(Math.floor((clear - 0.5) * 8) / 8, 1), 3 / 4, 3 / 4));
      }
    }
    if (info.id === 'gap-spacer') pieces.push(piece('Bottom reveal shim', 2, 3, 1, config.gap / 2));
    return [{ jig, name: jig.title ?? jig.face.piece, usedIn: info.usedIn, pieces }];
  });
}

// ── More shop jigs, each sized from the design ───────────────────────────────

const rect = (length: number, width: number): [number, number][] => [[0, 0], [length, 0], [length, width], [0, width]];
const jigFace = (id: string, piece: string, length: number, width: number, thickness: number, extra: Partial<PartFace> = {}): PartFace => ({
  id, part: piece, piece, face: 'face up', length, width, thickness, material: 'plywood', rightHanded: true, features: [],
  orientation: 'Either face up.', ...extra,
});
/** Round to the nearest 1/32" — jig sizes should be easy to cut and check. */
const r32 = (inches: number) => Math.round(inches * 32) / 32;

function buildJigs(plan: DrawerPlan, config: DrawerConfig, f: (inches: number) => string): DrawerJig[] {
  const jigs: DrawerJig[] = [];
  const T = config.thickness;
  const b = config.boxThickness;
  const count = boxedDrawers(plan).length;
  /** "drawer 1, drawer 2", or just "every drawer". */
  const who = (drawers: string[]) => (drawers.length === count && count > 1 ? 'every drawer' : drawers.join(', '));
  const columnName = (c: number) => (plan.columns.length > 1 ? `column ${c + 1} ` : '');

  // 1 ── Slide spacer blocks: stacked from the bottom panel, each slide rests on the block below it.
  for (const column of plan.columns) {
    const bottomUp = [...column.drawers].reverse().map(i => plan.drawers[i]);
    const faces: PartFace[] = [];
    let floor = panelTop(plan, T); // the bottom panel's top, measured like slide marks (from the side's bottom edge)
    bottomUp.forEach((d, k) => {
      // A cubby has no slide; the next block stands on its shelf (or the bottom panel).
      if (d.open) { floor = d.shelfY !== null ? d.shelfY + d.shelfThickness - plan.sideBottom : floor; return; }
      const height = r32(d.slideMark - floor);
      floor = d.slideMark + SLIDE_HEIGHT;
      if (height <= 0.05) return;
      faces.push(jigFace(`slide-spacer-${column.index + 1}-${k + 1}`, `Slide spacer ${columnName(column.index)}${k === 0 ? '(bottom)' : `#${k + 1}`}`.replace('  ', ' '),
        3, height, T, { orientation: `${f(height)} tall — write “${d.label}” on it.` }));
    });
    if (!faces.length) continue;
    jigs.push({
      title: `Slide spacer blocks${plan.columns.length > 1 ? ` — column ${column.index + 1}` : ''}`, face: faces[0], extraFaces: faces.slice(1), stage: 'slides',
      make: `${faces.length} blocks from ${f(T)} offcuts, two of each (one under each end of the slide)`,
      steps: [
        `Stand the first block on the bottom panel against the ${plan.columns.length > 1 ? 'side or partition' : 'side'}, one near the front and its twin near the back. Rest the bottom drawer’s slide on the pair and screw it on.`,
        'Then stand the next pair on top of that slide, rest the next slide on them, and so on up. Do one face of the opening, then the other — no measuring.',
        `Blocks for ${column.drawers.map(i => plan.drawers[i]).filter(d => !d.open).map(d => d.label.toLowerCase()).reverse().join(', ')}, bottom to top: ${faces.map(x => f(x.width)).join(', ')}.`,
      ],
    });
    if (plan.columns.length > 1 && plan.columns.slice(column.index + 1).every(c => c.drawers.length === column.drawers.length)) {
      // Later columns with the same blocks would only repeat this set.
      const same = plan.columns.slice(column.index + 1).every(c => c.drawers.every((i, n) => Math.abs(plan.drawers[i].slideMark - plan.drawers[column.drawers[n]].slideMark) < 1e-6));
      if (same) {
        jigs[jigs.length - 1].make += ' — the same set does every column';
        if (column.index === 0) jigs[jigs.length - 1].title = 'Slide spacer blocks';
        break;
      }
    }
  }

  // 2 ── Front stop: clamped across the case's front edge so each slide's front end butts against it.
  // With inset fronts the slides start a front's thickness back, so it's a setback block instead.
  if (plan.frontInset > 0) {
    jigs.push({
      face: jigFace('slide-front-stop', 'Slide setback block', plan.frontInset, 2.5, JIG_STOCK, {
        orientation: `Exactly ${f(plan.frontInset)} long — the thickness of the fronts.`,
      }),
      stage: 'slides', make: `2 from ${f(JIG_STOCK)} offcuts, cut exactly ${f(plan.frontInset)} long (a sliver of front plywood works)`,
      steps: [
        'Clamp one against the inside face of the side, flush with the case’s front edge.',
        `Push each slide forward against it before screwing: every slide starts ${f(plan.frontInset)} back, so the inset fronts close flush with the case.`,
      ],
    });
  } else jigs.push({
    face: jigFace('slide-front-stop', 'Slide front stop', 3, T + 1, T, {
      features: [{ kind: 'guide', label: 'Inside face of the side', points: [[0, T], [3, T]] }],
      orientation: 'The blue line lines up with the inside face of the side or partition.',
    }),
    stage: 'slides', make: `1 from a ${f(T)} offcut`,
    steps: [
      'Clamp it flat across the front edge of the side, with the blue line on the side’s inside face, so it sticks 1″ into the opening.',
      'Push each slide forward against it before screwing: every slide ends up flush with the case front.',
    ],
  });

  // 3 ── Box-side slide jig: a block the drawer member rests on, as tall as its offset above the box's bottom edge.
  const offsets: { offset: number; drawers: string[] }[] = [];
  for (const d of boxedDrawers(plan)) {
    const offset = r32(d.slideY - d.box.y);
    const g = offsets.find(x => Math.abs(x.offset - offset) < 1e-6);
    if (g) g.drawers.push(d.label.toLowerCase()); else offsets.push({ offset, drawers: [d.label.toLowerCase()] });
  }
  const offsetFaces = offsets.map((g, i) => jigFace(`box-slide-block-${i + 1}`, offsets.length === 1 ? 'Box slide block' : `Box slide block ${f(g.offset)}`, 6, g.offset, T, {
    orientation: `${f(g.offset)} tall, for ${who(g.drawers)}.`,
  }));
  jigs.push({
    title: 'Box slide blocks', face: offsetFaces[0], extraFaces: offsetFaces.slice(1), stage: 'boxes',
    make: `${offsetFaces.length === 1 ? 'One block' : `${offsetFaces.length} blocks`} from ${f(T)} offcuts`,
    steps: [
      'Stand the box on its bottom edge on a flat bench, lay the block on the bench against the box side, and rest the drawer member on the block.',
      'Slide the member forward until it’s flush with the box front, then screw it on through the horizontal slots first.',
      ...offsets.map(g => `${f(g.offset)} block: ${who(g.drawers)}.`),
    ],
  });

  // 4 ── Glue-up squaring frame: exactly the box's inside, corners clipped so squeeze-out can't glue it in.
  const insides: { w: number; d: number; drawers: string[] }[] = [];
  for (const d of boxedDrawers(plan)) {
    const w = d.box.width - 2 * b;
    const dd = d.box.depth - 2 * b;
    const g = insides.find(x => Math.abs(x.w - w) < 1e-6 && Math.abs(x.d - dd) < 1e-6);
    if (g) g.drawers.push(d.label.toLowerCase()); else insides.push({ w, d: dd, drawers: [d.label.toLowerCase()] });
  }
  const frameFaces = insides.map((g, i) => {
    const L = r32(g.w - 1 / 32);
    const Wd = r32(g.d - 1 / 32);
    const c = 3 / 8;
    const band = 1.5;
    const outline: [number, number][] = [[c, 0], [L - c, 0], [L, c], [L, Wd - c], [L - c, Wd], [c, Wd], [0, Wd - c], [0, c]];
    const hole: [number, number][] = [[band, band], [L - band, band], [L - band, Wd - band], [band, Wd - band]];
    return jigFace(`squaring-frame-${i + 1}`, insides.length === 1 ? 'Box squaring frame' : `Box squaring frame ${f(L)} × ${f(Wd)}`, L, Wd, T, {
      outline,
      features: L > 2 * band + 1 && Wd > 2 * band + 1 ? [{ kind: 'cutout', label: 'Centre (saves material and weight)', points: hole }] : [],
      orientation: `${f(L)} × ${f(Wd)} — the inside of ${who(g.drawers)}, less ${f(1 / 32)} so it lifts out.`,
    });
  });
  jigs.push({
    title: 'Box squaring frame', face: frameFaces[0], extraFaces: frameFaces.slice(1), stage: 'boxes',
    make: `${frameFaces.length === 1 ? 'One frame' : `${frameFaces.length} frames`} from ${f(T)} plywood — check the corners with a square`,
    steps: [
      'Glue up each box around the frame laid on the bottom: the box can only close square and at its exact inside size.',
      'The clipped corners keep glue squeeze-out off the frame; lift it out once the clamps are on.',
    ],
  });

  // 5 ── Setup gauge: one stepped block for setting fences and blade or bit heights by touch.
  const settings = [
    { value: BOTTOM_GROOVE_DEPTH, what: 'groove depth' },
    { value: BOTTOM_GROOVE_OFFSET, what: 'groove up from the bottom edge' },
    ...(plan.boxJoint === 'pocket' ? [] : [
      { value: b / 2, what: 'box rabbet depth' },
      { value: b, what: 'box rabbet width' },
    ]),
    ...(plan.backJoint === 'rabbet' ? [
      { value: T / 2, what: 'back rabbet depth' },
      { value: config.backThickness, what: 'back rabbet width' },
    ] : []),
  ];
  const steps: { value: number; what: string[] }[] = [];
  for (const x of settings) {
    const g = steps.find(y => Math.abs(y.value - x.value) < 1e-6);
    if (g) g.what.push(x.what); else steps.push({ value: x.value, what: [x.what] });
  }
  steps.sort((a, c) => a.value - c.value);
  const stepLength = 1.25;
  const gaugeOutline: [number, number][] = [[0, 0], [steps.length * stepLength, 0]];
  for (let i = steps.length - 1; i >= 0; i--) {
    gaugeOutline.push([(i + 1) * stepLength, steps[i].value], [i * stepLength, steps[i].value]);
  }
  jigs.push({
    face: jigFace('setup-gauge', 'Setup gauge', steps.length * stepLength, Math.max(...steps.map(x => x.value)), JIG_STOCK, {
      outline: gaugeOutline.filter((p, i) => i === 0 || p[0] !== gaugeOutline[i - 1][0] || p[1] !== gaugeOutline[i - 1][1]),
      orientation: `Steps, left to right: ${steps.map(x => f(x.value)).join(', ')}.`,
    }),
    stage: 'setup', make: `1 from a ${f(JIG_STOCK)} offcut; write each size on its step`,
    steps: steps.map(x => `${f(x.value)} step: ${x.what.join(', ')}.`),
  });

  // 6 ── Divider slot strips: one per slotted piece, notched at every slot, to mark or index a set at once.
  const slotted = plan.parts.filter(p => (p.name.startsWith('Lengthwise') || p.name.startsWith('Crosswise')) && plan.partOutlines[p.name]);
  const stripFaces = slotted.flatMap((p, i) => {
    const outline = plan.partOutlines[p.name];
    // Recover the slot centres and width from the piece's outline: its notches in the top or bottom edge.
    const slots = notchesOf(outline, p.width);
    if (!slots.length) return [];
    const cuts = slots.map(x => ({ kind: 'slot' as const, center: x.center, width: x.width, depth: 1 / 4, from: 'top' as const }));
    return [jigFace(`slot-strip-${i + 1}`, `Slot strip · ${p.name.replace(/ · .*/, '').toLowerCase()} ${p.name.split(' · ')[1] ?? ''}`.trim(), p.length, 1, JIG_STOCK, {
      outline: pieceOutline(p.length, 1, cuts),
      orientation: `As long as the ${p.name.toLowerCase()}; its notches sit over the slots.`,
    })];
  });
  if (stripFaces.length) {
    jigs.push({
      title: 'Divider slot strips', face: stripFaces[0], extraFaces: stripFaces.slice(1), stage: 'layout',
      make: `${stripFaces.length === 1 ? 'One strip' : `${stripFaces.length} strips`} from ${f(JIG_STOCK)} plywood`,
      steps: [
        'Clamp a set of dividers edge to edge, ends flush, and lay the strip across them: mark both sides of every notch on every piece at once.',
        'Or screw it to a crosscut sled as an indexing fence, with a pin in each notch, and cut the whole set slot by slot.',
      ],
    });
  }

  // 7 ── Partition spacers: hold each partition parallel while it's screwed in.
  if (plan.columns.length > 1) {
    const widths: { w: number; columns: number[] }[] = [];
    for (const c of plan.columns) {
      const g = widths.find(x => Math.abs(x.w - c.width) < 1e-6);
      if (g) g.columns.push(c.index + 1); else widths.push({ w: c.width, columns: [c.index + 1] });
    }
    const height = Math.min(12, plan.caseHeight - 2 * T);
    const spacerFaces = widths.map((g, i) => jigFace(`partition-spacer-${i + 1}`, widths.length === 1 ? 'Partition spacer' : `Partition spacer ${f(g.w)}`, r32(g.w), height, T, {
      orientation: `${f(r32(g.w))} wide — column${g.columns.length === 1 ? '' : 's'} ${g.columns.join(', ')}.`,
    }));
    jigs.push({
      title: 'Partition spacers', face: spacerFaces[0], extraFaces: spacerFaces.slice(1), stage: 'case',
      make: `Two of each from ${f(T)} plywood`,
      steps: [
        'Stand two spacers between the side (or the last partition) and the next partition, one at the front and one at the back, and screw the partition through the top and bottom.',
        'Move them across for each partition in turn: every opening comes out its exact width and the partitions stay parallel.',
      ],
    });
  }

  // 8 ── Clamping squares: right-angle brackets with the inside corner relieved and clamp slots.
  const leg = 6;
  const relief = 0.5;
  const arm = 1.75;
  jigs.push({
    face: jigFace('clamping-square', 'Clamping square', leg, leg, T, {
      outline: [[relief, 0], [leg, 0], [leg, arm], [arm, leg], [0, leg], [0, relief], [relief, relief]],
      features: [
        { kind: 'cutout', label: 'Clamp slot', points: rect(1, 0.75).map(([u, v]) => [u + 3.25, v + 0.5] as [number, number]) },
        { kind: 'cutout', label: 'Clamp slot', points: rect(0.75, 1).map(([u, v]) => [u + 0.5, v + 3.25] as [number, number]) },
      ],
      orientation: 'Either face up. The notch in the corner keeps glue off it.',
    }),
    stage: 'case', make: `4 from ${f(T)} plywood — check each with a square before you use it`,
    steps: [
      'Clamp one inside each corner where the top and bottom meet the sides, through the slots.',
      'They hold the case at 90° while you drive the screws, and keep it square until the back goes on.',
    ],
  });

  // 9 ── Bottom drilling template: a corner plate with the T-nut hole, registered on two edges.
  if (config.base === 'feet' && plan.supports > 0) {
    const [x0, z0] = supportPositions(plan, config)[0];
    const band = plan.banding?.thickness ?? 0;
    const u = x0 - T + FOOT_SIZE / 2;
    const v = z0 + FOOT_SIZE / 2 - band;
    const size = Math.ceil(Math.max(u, v) + 1.5);
    jigs.push({
      face: jigFace('tnut-template', 'T-nut drilling template', size, size, JIG_STOCK, {
        features: [
          { kind: 'hole', label: 'T-nut', u, v, radius: TNUT_HOLE / 2, depth: JIG_STOCK },
          { kind: 'guide', label: 'Fence: the bottom’s end', points: [[0, 0], [0, size]] },
          { kind: 'guide', label: 'Fence: the bottom’s front edge', points: [[0, 0], [size, 0]] },
        ],
        orientation: 'Glue fences along the two blue edges, underneath.',
      }),
      stage: 'case', make: `1 from ${f(JIG_STOCK)} plywood, with two ${f(3 / 4)} fences glued underneath along the blue edges`,
      steps: [
        `Hook the fences on a corner of the bottom panel and drill through the hole: ${f(u)} from the end and ${f(v)} from the front edge.`,
        'The positions are symmetrical, so flip the template for each of the four corners.',
        ...(plan.supports === 6 ? [`For the middle pair, mark ${f(plan.overallWidth / 2 - T)} from the end and use the template against the front and back edges only.`] : []),
      ],
    });
  }

  // 10 ── Front reveal gauge: hangs on the front below; its tongue sets the gap.
  if (config.gap > 0) {
    const plate = 1 / 2;
    const tongue = Math.min(T * 0.8, 0.5);
    const tall = 4;
    const mid = 2;
    jigs.push({
      face: jigFace('reveal-gauge', 'Front reveal gauge', plate + tongue, tall, JIG_STOCK, {
        outline: [[0, 0], [plate, 0], [plate, mid], [plate + tongue, mid], [plate + tongue, mid + config.gap], [plate, mid + config.gap], [plate, tall], [0, tall]],
        orientation: `A side view: the ${f(config.gap)} tongue sits between two fronts.`,
      }),
      stage: 'fronts', make: `2 from ${f(JIG_STOCK)} hardwood or MDF (plywood can split on the thin tongue)`,
      steps: [
        'Hang two gauges on the top edge of the front below, one near each end, the tongue resting on that front.',
        `Set the next front down onto the tongues: the gap is exactly ${f(config.gap)}. Line its ends up with the front below, tape it, and screw it from inside.`,
      ],
    });
  }

  // 11 ── Front screw template: hooks over the box front, drilling the oversize holes the screws pass through.
  const fronts: { length: number; height: number; notch: number; drawers: string[] }[] = [];
  for (const d of boxedDrawers(plan)) {
    const length = d.box.width - b;
    const g = fronts.find(x => Math.abs(x.length - length) < 1e-6 && Math.abs(x.height - d.box.height) < 1e-6 && Math.abs(x.notch - d.boxNotchDepth) < 1e-3);
    if (g) g.drawers.push(d.label.toLowerCase()); else fronts.push({ length, height: d.box.height, notch: d.boxNotchDepth, drawers: [d.label.toLowerCase()] });
  }
  const holeRadius = 3 / 16;
  const screwFaces = fronts.map((g, i) => {
    const low = BOTTOM_GROOVE_OFFSET + config.bottomThickness + 0.5;
    // Stay below the box-front notch: a wide pull's notch reaches nearly to the ends.
    const high = Math.min(g.height - 1, g.height - g.notch - 0.5);
    const rows = high - low >= 1.25 ? [low, high] : [(low + Math.max(high, low)) / 2];
    // One row leaves only two holes, so a second pair goes a third of the way in: always four screws.
    const third = Math.round(g.length / 3 * 4) / 4;
    const us = rows.length === 1 && g.length >= 9 ? [1.25, third, g.length - third, g.length - 1.25] : [1.25, g.length - 1.25];
    return jigFace(`screw-template-${i + 1}`, fronts.length === 1 ? 'Front screw template' : `Front screw template ${f(g.length)} × ${f(g.height)}`, g.length, g.height, JIG_STOCK, {
      features: [
        ...us.flatMap(u => rows.map((v, k) => ({ kind: 'hole' as const, label: `Screw hole ${k + 1}`, u, v, radius: holeRadius, depth: JIG_STOCK }))),
        { kind: 'guide', label: 'Fence: the box front’s top edge', points: [[0, g.height], [g.length, g.height]] },
      ],
      orientation: `For ${who(g.drawers)}. Glue a fence along the top (blue) edge.`,
    });
  });
  jigs.push({
    title: 'Front screw template', face: screwFaces[0], extraFaces: screwFaces.slice(1), stage: 'fronts',
    make: `${screwFaces.length === 1 ? 'One template' : `${screwFaces.length} templates`} from ${f(JIG_STOCK)} plywood, each with a fence along the top edge`,
    steps: [
      'Do this before the box is glued up: the template is as long as the loose box front. Hook its fence over the top edge on the inside face, ends flush, and drill the holes through.',
      `The ${f(holeRadius * 2)} holes are oversize, so each front can shift a little before you snug the screws. They’re below the notch, well clear of the pull.`,
    ],
  });

  return jigs;
}

/** Slot centres and widths from a slotted piece's outline (its rectangular notches in the top or bottom edge). */
function notchesOf(outline: [number, number][], height: number): { center: number; width: number }[] {
  const found: { center: number; width: number }[] = [];
  for (let i = 0; i + 3 < outline.length; i++) {
    const [a, b, c, d] = [outline[i], outline[i + 1], outline[i + 2], outline[i + 3]];
    const onEdge = (p: [number, number]) => Math.abs(p[1]) < 1e-9 || Math.abs(p[1] - height) < 1e-9;
    if (onEdge(a) && onEdge(d) && Math.abs(a[1] - d[1]) < 1e-9 && Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(c[0] - d[0]) < 1e-9 && Math.abs(b[1] - c[1]) < 1e-9 && !onEdge(b)) {
      const lo = Math.min(a[0], d[0]);
      const hi = Math.max(a[0], d[0]);
      found.push({ center: (lo + hi) / 2, width: hi - lo });
    }
  }
  return found.sort((x, y) => x.center - y.center);
}

/** A guide line at each slide's bottom edge for one column, measured from `from` above the side's bottom edge. */
/**
 * Shelf-pin holes and hinge-plate marks for the doors in one column, on the panel at
 * its `edge`. Measured like slide lines: u up from the panel's bottom (less `from`), v back
 * from the front edge. `stagger` shifts pin holes half a step so ones drilled from the
 * other face of a partition never meet.
 */
function doorLines(plan: DrawerPlan, column: number, edge: 'left' | 'right', from: number, stagger: boolean, T: number): Feature[] {
  const out: Feature[] = [];
  const u = (y: number) => y - plan.sideBottom - from;
  for (const d of plan.drawers) {
    if (d.column !== column) continue;
    // A cubby's or door opening's floor shelf in a dado.
    if (d.open && d.shelfY !== null && d.shelfJoint === 'dado') {
      out.push({ kind: 'pocket', label: `${d.label} shelf dado`, u: u(d.shelfY), v: 0, length: d.shelfThickness, width: plan.interiorDepth, depth: doorShelfDadoDepth(T) });
    }
    if (!d.door) continue;
    const door = d.door;
    const back = plan.interiorDepth - PIN_INSET;
    // Fixed shelves: a dado (case-plywood wide) or a pencil line for the screws, at each shelf's bottom face.
    door.shelfYs.forEach((y, k) => {
      if (door.shelfJoint === 'dado') {
        out.push({ kind: 'pocket', label: `${d.label} shelf dado ${k + 1}`, u: u(y), v: plan.frontInset, length: door.shelfThickness, width: plan.interiorDepth - plan.frontInset, depth: doorShelfDadoDepth(T) });
      } else if (door.shelfJoint === 'butt') {
        out.push({ kind: 'guide', label: `${d.label} shelf ${k + 1} (screw line)`, points: [[u(y), plan.frontInset], [u(y), plan.interiorDepth]] });
      }
    });
    door.pinYs.forEach((y, k) => {
      const at = u(y) + (stagger ? PIN_SPACING / 2 : 0);
      if (stagger && y + PIN_SPACING / 2 > door.zoneTop - 2 + 1e-6) return;
      out.push({ kind: 'hole', label: `Shelf pin ${k + 1} (front)`, u: at, v: plan.frontInset + PIN_INSET, radius: PIN_HOLE / 2, depth: PIN_DEPTH });
      out.push({ kind: 'hole', label: `Shelf pin ${k + 1} (back)`, u: at, v: back, radius: PIN_HOLE / 2, depth: PIN_DEPTH });
    });
    for (const leaf of door.leaves) {
      if (leaf.hinge !== edge) continue;
      const v = plan.frontInset + HINGE_PLATE_SETBACK;
      door.hinges.forEach((h, k) => {
        const at = u(d.front.y + h);
        out.push({ kind: 'guide', label: `${d.label} hinge plate ${k + 1}`, points: [[at, v - 0.75], [at, v + 1.5]] });
      });
    }
    if (door.trays.length) {
      out.push({ kind: 'guide', label: `${d.label} tray spacer panel`, closed: true,
        points: [[u(door.zoneBottom), plan.frontInset], [u(door.zoneTop), plan.frontInset], [u(door.zoneTop), plan.interiorDepth], [u(door.zoneBottom), plan.interiorDepth]] });
    }
  }
  return out;
}

/**
 * A bookcase door's face (Shelf Builder frame: u up the door from its bottom, v across from
 * the hinge edge, inside face up, hinged left) with the cabinet's pull holes added, and
 * a second, outside face for the Shaker panel pocket.
 */
function bookcaseDoorFaces(face: PartFace, unitConfig: DrawerConfig): PartFace[] {
  if (!face.part.startsWith('Door')) return [face];
  const config = doorView(unitConfig);
  const w = face.width;
  const h = face.length;
  const rail = shakerRail(config.frontProfile, w, h);
  const holes: Feature[] = pullHoles(config.hardware, w, h, { hinge: 'left' }, rail).holes
    .map(([x, y], i): Feature => ({ kind: 'hole', label: `Pull hole ${i + 1}`, u: y, v: x, radius: PULL_HOLE / 2, depth: face.thickness }));
  const out: PartFace[] = [{ ...face, face: face.face || (holes.length ? 'inside face' : ''), features: [...face.features, ...holes] }];
  if (rail && config.frontProfile!.method === 'pocket') {
    out.push({
      ...face, id: `${face.id}-outside`, piece: `${face.piece} (outside)`, face: 'outside face', rightHanded: !face.rightHanded,
      features: [{ kind: 'pocket', label: 'Shaker panel', u: rail, v: rail, length: h - 2 * rail, width: w - 2 * rail, depth: config.frontProfile!.depth }],
      orientation: 'Flip it: outside face up. Pocket the Shaker panel after the hinge cups are bored.',
    });
  }
  return out;
}

/**
 * The machining on a front's outside face: the Shaker panel pocket and the pull holes.
 * `w`/`h` are the finished (banded) size; features are measured on the plywood.
 */
function frontFeatures(unitConfig: DrawerConfig, w: number, h: number, band: number, door: { hinge: 'left' | 'right' } | null): Feature[] {
  const config = door ? doorView(unitConfig) : unitConfig;
  const out: Feature[] = [];
  const rail = shakerRail(config.frontProfile, w, h);
  if (rail && config.frontProfile!.method === 'pocket') {
    out.push({ kind: 'pocket', label: 'Shaker panel', u: rail - band, v: rail - band, length: w - 2 * rail, width: h - 2 * rail, depth: config.frontProfile!.depth });
  }
  pullHoles(config.hardware, w, h, door, rail).holes.forEach(([x, y], i) => {
    out.push({ kind: 'hole', label: `Pull hole ${i + 1}`, u: x - band, v: y - band, radius: PULL_HOLE / 2, depth: config.thickness });
  });
  return out;
}

const frontNote = (config: DrawerConfig) => [
  config.frontProfile?.style === 'shaker' && config.frontProfile.method === 'pocket' ? ' Pocket the Shaker panel with a flat-bottomed bit.' : '',
  config.hardware && config.hardware.kind !== 'none' ? ' Drill the pull holes right through.' : '',
].join('');

/** The bottom panel's top face, measured like the slide marks (up from the sides' bottom edges). */
export const panelTop = (plan: Pick<DrawerPlan, 'baseHeight' | 'sideBottom'>, T: number) => plan.baseHeight + T - plan.sideBottom;

function slideLines(plan: DrawerPlan, column: number, from: number): Feature[] {
  return boxedDrawers(plan).filter(d => d.column === column).map((d): Feature => ({
    kind: 'guide', label: `${d.label} slide, bottom edge`,
    points: [[d.slideMark - from, plan.frontInset], [d.slideMark - from, plan.frontInset + d.box.depth]],
  }));
}

/** The bottom groove, a hair wider than the bottom so it slides in. */
function groove(length: number, bottomThickness: number): Feature {
  return {
    kind: 'pocket', label: 'Bottom groove', u: 0, v: BOTTOM_GROOVE_OFFSET, length,
    width: bottomThickness + 0.5 / MM_PER_INCH, depth: BOTTOM_GROOVE_DEPTH,
  };
}

/** "2 rabbets, 1 groove", "notched outline", "4 T-nut holes"… */
export function drawerFeatureSummary(face: PartFace): string {
  const counts = new Map<string, number>();
  for (const f of face.features) {
    const word = f.label.includes('rabbet') ? 'rabbet'
      : f.label.includes('groove') ? 'groove'
        : f.label.startsWith('T-nut') ? 'T-nut hole'
          : f.label.includes('slide') ? 'slide line'
            : f.label.startsWith('Caster') ? 'caster outline'
            : f.label === 'Hand hole' ? 'hand hole'
              : f.kind === 'pocketPath' ? 'tool pocket'
                : f.label === 'Finger hole' ? 'finger hole'
              : 'feature';
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const bits = [...counts].map(([word, n]) => `${n} ${word}${n === 1 ? '' : 's'}`);
  if (face.outline && face.part.startsWith('Marker rib')) bits.unshift('notches for markers');
  else if (face.outline && /divider/.test(face.part)) bits.unshift('lap slots');
  else if (face.outline) bits.unshift(/side/i.test(face.piece) && !/^Box/.test(face.piece) ? 'toe-kick notch' : 'finger-pull notch');
  return bits.length ? bits.join(', ') : 'Outline only';
}
