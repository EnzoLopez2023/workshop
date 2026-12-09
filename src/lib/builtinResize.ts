// Resizing a saved cabinet design to an overall width or depth, for fitting it into a
// room in the Built-in Studio layout. The overall size is the box around everything
// (countertop overhangs included), so the design's own numbers are nudged until that box
// comes out at the size asked for. What gets nudged depends on the design:
//
//   - a plain cabinet: its width or depth;
//   - a desk: the desk top's width or depth (and, for depth, the units with it if needed);
//   - a wall run: along the wall, the desk gap (and the wall length), else the fillers, else
//     the end cabinet; a corner run's depth is its return, adjusted the same way.

import { buildDrawerPlan, deskSolids, drawerSolids, readSavedDrawerDesign, runSolids } from './drawerUnit.ts';
import { cabinetBox, type CabinetBox } from './builtinRoom.ts';

export type ResizeAxis = 'width' | 'depth';

/** Smallest overall size asked for, in inches. */
export const MIN_RESIZE = 6;

type Raw = Record<string, unknown>;
type Mutator = (design: Raw, delta: number) => void;

const TOLERANCE = 1 / 64;

/** The box a saved design builds into, or why it can't be built. */
export function designBox(raw: unknown): { box: CabinetBox } | { error: string } {
  const saved = readSavedDrawerDesign(raw);
  if (!saved) return { error: 'that size is outside what the design allows' };
  const plan = buildDrawerPlan(saved.config);
  if (plan.errors.length) return { error: plan.errors[0] };
  const solids = plan.run ? runSolids(plan, saved.config) : plan.desk ? deskSolids(plan, saved.config) : drawerSolids(plan, saved.config);
  const box = cabinetBox(solids);
  return box ? { box } : { error: 'the design has nothing to build' };
}

export const boxSize = (box: CabinetBox, axis: ResizeAxis) => (axis === 'width' ? box.maxX - box.minX : box.maxZ - box.minZ);

const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : null);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const add = (o: Raw, key: string, delta: number, fallback = 0) => { o[key] = num(o[key], fallback) + delta; };

/** The index of the widest desk gap among some run sections, or -1. */
function widestDesk(sections: Raw[]): number {
  let best = -1;
  sections.forEach((s, i) => {
    if (s.kind === 'desk' && (best < 0 || num(s.width, 0) > num(sections[best].width, 0))) best = i;
  });
  return best;
}

/** The ways to change a design's size along one axis, most natural first. */
function mutators(raw: Raw, axis: ResizeAxis): Mutator[] {
  const config = obj(raw.config);
  if (!config) return [];
  const cfg = (d: Raw) => d.config as Raw;
  const run = obj(config.run);
  const desk = obj(config.desk);

  if (run && run.enabled === true) {
    const corner = obj(run.corner);
    const sectionsOf = (d: Raw, inCorner: boolean): Raw[] => {
      const r = cfg(d).run as Raw;
      const list = inCorner ? (r.corner as Raw).sections : r.sections;
      return Array.isArray(list) ? list as Raw[] : [];
    };
    const runOf = (d: Raw) => cfg(d).run as Raw;
    if (axis === 'width' || corner) {
      const inCorner = axis === 'depth';
      // Along the main wall: a wall end means the wall length moves with it; a corner's return
      // reaches its own wall or stops short.
      const wallEnd = inCorner
        ? corner!.end === 'wall'
        : (run.leftEnd !== 'open' && corner?.side !== 'left') || (run.rightEnd !== 'open' && corner?.side !== 'right');
      const stretchWall = (d: Raw, delta: number) => {
        if (!wallEnd) return;
        if (inCorner) add(runOf(d).corner as Raw, 'wallLength', delta);
        else add(runOf(d), 'wallWidth', delta);
      };
      const sections = Array.isArray(inCorner ? corner!.sections : run.sections) ? (inCorner ? corner!.sections : run.sections) as Raw[] : [];
      const list: Mutator[] = [];
      const deskIdx = widestDesk(sections);
      if (deskIdx >= 0) list.push((d, delta) => { add(sectionsOf(d, inCorner)[deskIdx], 'width', delta); stretchWall(d, delta); });
      if (wallEnd) list.push((d, delta) => stretchWall(d, delta));
      // The cabinet at the end away from the corner: the first one when the main run turns
      // right, otherwise the last.
      const kinds = sections.map(s => s.kind);
      const cabIdx = !inCorner && corner?.side === 'right' ? kinds.indexOf('cabinet') : kinds.lastIndexOf('cabinet');
      if (cabIdx >= 0) {
        list.push((d, delta) => {
          const s = sectionsOf(d, inCorner)[cabIdx];
          const own = obj(s.cabinet) ?? {};
          own.width = num(own.width, num(cfg(d).width, 24)) + delta;
          s.cabinet = own;
          stretchWall(d, delta);
        });
      }
      return list;
    }
    return [(d, delta) => add(cfg(d), 'depth', delta)];
  }

  if (desk && desk.enabled === true) {
    // A corner top with no units reaches forward by its return's length.
    if (axis === 'depth' && obj(desk.corner)) return [(d, delta) => add((cfg(d).desk as Raw).corner as Raw, 'length', delta)];
    return axis === 'width'
      ? [(d, delta) => add(cfg(d).desk as Raw, 'width', delta)]
      : [
        (d, delta) => add(cfg(d).desk as Raw, 'depth', delta),
        (d, delta) => { add(cfg(d).desk as Raw, 'depth', delta); add(cfg(d), 'depth', delta); },
      ];
  }

  return [(d, delta) => add(cfg(d), axis, delta)];
}

/**
 * The design changed so its overall `axis` size is `target` inches, or why it can't be.
 * Each way of changing it is tried in turn; the first that builds cleanly at that size wins.
 */
export function resizeDesign(raw: unknown, axis: ResizeAxis, target: number): { design: Raw; box: CabinetBox } | { error: string } {
  const start = obj(raw);
  const current = start && designBox(start);
  if (!start || !current || 'error' in current) return { error: 'this design can’t be built as saved' };
  if (target < MIN_RESIZE) return { error: `keep it at least ${MIN_RESIZE}″` };
  if (Math.abs(boxSize(current.box, axis) - target) < TOLERANCE) return { design: start, box: current.box };

  let firstError: string | null = null;
  for (const mutate of mutators(start, axis)) {
    const design = structuredClone(start);
    let box = current.box;
    let ok = true;
    // Most changes move the box one for one; a few more passes settle any that don't.
    for (let pass = 0; pass < 4; pass++) {
      const miss = target - boxSize(box, axis);
      if (Math.abs(miss) < TOLERANCE) break;
      mutate(design, miss);
      const built = designBox(design);
      if ('error' in built) { firstError ??= built.error; ok = false; break; }
      box = built.box;
    }
    if (ok && Math.abs(target - boxSize(box, axis)) < TOLERANCE) return { design, box };
  }
  return { error: firstError ?? 'this design doesn’t stretch that way' };
}
