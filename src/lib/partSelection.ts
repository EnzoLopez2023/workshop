// Matching cut-list part names to the 3D solids they're made of, so a click in the tree,
// the cut list or the 3D view can select the same part everywhere.

import type { Solid, SolidKind } from './shelving.ts';
import { cabinetBox } from './builtinRoom.ts';

/** "Shelf (bays 1, 3)" → [0, 2]; a name without bays → null (every bay). */
function baysOf(partName: string): number[] | null {
  const m = /\(bays? ([\d, ]+)\)/.exec(partName);
  return m ? m[1].split(',').map(x => Number(x.trim()) - 1) : null;
}

/** Whether a solid (by name) is one of the pieces of a cut-list part. */
export function solidIsPart(partName: string, solidName: string): boolean {
  const bays = baysOf(partName);
  const bay = /^Bay (\d+) /.exec(solidName);
  const inBays = !bays || !bay || bays.includes(Number(bay[1]) - 1);
  const base = partName.replace(/\s*\(.*\)$/, '');
  switch (base) {
    case 'Side': return /^(Left|Right) side$/.test(solidName);
    case 'Divider': return /^Divider \d+$/.test(solidName);
    case 'Shelf': return /^Bay \d+ shelf \d+$/.test(solidName) && inBays;
    case 'Adjustable shelf': return /^Bay \d+ adjustable shelf \d+$/.test(solidName) && inBays;
    case 'Back': return /^Back/.test(solidName);
    default: return solidName.toLowerCase() === base.toLowerCase() || solidName.toLowerCase().startsWith(`${base.toLowerCase()} `);
  }
}

/** The cut-list part a clicked solid belongs to, if any. */
export function partOfSolidName<T extends { name: string }>(parts: T[], solidName: string): T | undefined {
  return parts.find(p => solidIsPart(p.name, solidName));
}

/**
 * A looser match for designs whose solids are named per cabinet or drawer ("Cabinet 2 · Left side",
 * "Drawer 3 front"): every word of the part's name appears in the solid's, and drawer-box
 * parts only match parts that name the box.
 */
export function solidLooselyIsPart(partName: string, solidName: string): boolean {
  const words = partName.replace(/\s*\(.*\)$/, '').toLowerCase().split(/\s+/).filter(Boolean);
  const have = new Set(solidName.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  if (!words.every(w => have.has(w))) return false;
  return words.includes('box') || !have.has('box');
}

/** The three measured sizes of a drawn piece, largest first: its length, width and thickness. */
export function solidSize(solid: Solid): [number, number, number] | null {
  const box = cabinetBox([solid]);
  if (!box) return null;
  const s = [box.maxX - box.minX, box.maxY - box.minY, box.maxZ - box.minZ].sort((a, b) => b - a);
  return s[0] > 0 ? [s[0], s[1], s[2]] : null;
}

export interface PickedPart<T> {
  /** The cut-list part this piece is cut as, when one could be found. */
  part: T | null;
  /** Length, width and thickness: the cut list's when found, else the piece as drawn. */
  size: [number, number, number];
}

// Drawn pieces sit within 1/32" of their cut size.
const SIZE_TOLERANCE = 1 / 32;
const sameSize = (a: [number, number, number], b: [number, number, number]) => a.every((x, i) => Math.abs(x - b[i]) <= SIZE_TOLERANCE);
const partSize = (p: { length: number; width: number; thickness: number }): [number, number, number] =>
  [p.length, p.width, p.thickness].sort((a, b) => b - a) as [number, number, number];
// Words that only say where a piece is, not what it is.
const PLACE_WORDS = new Set(['left', 'right', 'top', 'bottom', 'front', 'back', 'upper', 'lower', 'return', 'run', 'cabinet', 'desk', 'drawer', 'bay', 'corner', 'and', 'of']);
const words = (s: string) => s.replace(/\s*\(.*\)$/, '').toLowerCase().split(/[^a-z]+/).filter(Boolean);

/**
 * The cut-list part a clicked piece is cut as, matched by name and by size: a part whose
 * size is the piece's wins, with the part sharing most words with the piece's name first.
 * A piece that isn't cut from sheet or board (hardware, steel legs, a groove) comes back
 * with no part and the size it's drawn at.
 */
export function pickPartOfSolid<T extends { name: string; length: number; width: number; thickness: number }>(parts: T[], solid: Solid): PickedPart<T> | null {
  const size = solidSize(solid);
  if (!size) return null;
  const have = new Set(words(solid.name));
  const score = (p: T) => {
    const w = words(p.name);
    if (solidIsPart(p.name, solid.name) || solidLooselyIsPart(p.name, solid.name)) return 100 + w.length;
    return w.filter(x => have.has(x) && !PLACE_WORDS.has(x)).length * 10 + w.filter(x => have.has(x)).length;
  };
  // Hardware, legs and grooves aren't cut from sheet or board.
  if (!SHEET_KINDS.has(solid.kind)) {
    const exact = parts.find(p => solidIsPart(p.name, solid.name));
    return exact ? { part: exact, size: partSize(exact) } : { part: null, size };
  }
  const best = (list: T[]) => list.map(p => ({ p, s: score(p) })).sort((a, b) => b.s - a.s)[0];
  // The name says which part it is; among parts so named, the one its size matches (the 3D
  // model draws joints simplified, so a box side can look shorter than it's cut).
  const named = parts.filter(p => score(p) >= 100);
  if (named.length) {
    const hit = best(named.filter(p => sameSize(partSize(p), size))) ?? best(named);
    return { part: hit.p, size: partSize(hit.p) };
  }
  // A part this size with a word in common, or the only part this size.
  const bySize = parts.filter(p => sameSize(partSize(p), size));
  const sized = best(bySize);
  if (sized && (sized.s > 0 || bySize.length === 1)) return { part: sized.p, size: partSize(sized.p) };
  return { part: null, size };
}

const SHEET_KINDS = new Set<SolidKind>(['case', 'shelf', 'adjustable', 'back', 'cleat', 'wall-cleat', 'frame', 'door', 'drawer-front', 'drawer-box']);
