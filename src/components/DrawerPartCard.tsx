// The part picked in the 3D view, the tree or the cut list: what it's cut as, how big, how
// many, and the cabinet (or whole unit) it belongs to. Kept at the top of the settings pane.

import { X } from 'lucide-react';
import { sizeText, withBothUnits } from '../lib/bothUnits';
import type { ShelfPart, SolidKind } from '../lib/shelving';
import { Button } from './ui';

export interface PartCardInfo {
  /** The 3D piece clicked ("Cabinet 2 · Left side"), or null when picked from a list. */
  piece: string | null;
  kind: SolidKind | null;
  /** The cut-list part it's cut as; null for hardware, steel legs and the like. */
  part: ShelfPart | null;
  /** Length, width and thickness, largest first. */
  size: [number, number, number];
  /** What it's part of, and that thing's width, depth and height. */
  within: { label: string; size: [number, number, number] } | null;
}

const BOUGHT: Partial<Record<SolidKind, string>> = {
  slide: 'Drawer slide — bought, not cut',
  pin: 'Bought or built separately, not cut from sheet',
  foot: 'Leveling foot — bought',
  caster: 'Caster — bought',
  groove: 'A groove cut into another part',
  pinhole: 'Shelf-pin holes drilled into another part',
};

/** The piece's own name, without the cabinet it's in. */
export const pieceName = (piece: string) => piece.replace(/^.* · /, '');

export function partTagText(info: PartCardInfo, fmt: (n: number) => string): { title: string; detail: string } {
  const [l, w, t] = info.size;
  return {
    title: info.part?.name ?? pieceName(info.piece ?? ''),
    detail: `${sizeText(fmt(l), fmt(w), fmt(t))}${info.part ? '' : ' (as drawn)'}`,
  };
}

export default function DrawerPartCard({ info, fmt, onClose, onShowCutList }: {
  info: PartCardInfo;
  fmt: (n: number) => string;
  onClose: () => void;
  onShowCutList: () => void;
}) {
  const { part, piece, within } = info;
  const [l, w, t] = info.size;
  const shown = piece ? pieceName(piece) : part?.name ?? '';
  return (
    <section className="drawer-part-card" aria-label={`Picked part: ${shown}`}>
      <header>
        <span className="drawer-part-kicker">{part ? 'Cut size' : 'Part'}</span>
        <h3>{shown}</h3>
        <Button variant="ghost" onClick={onClose} aria-label="Close the part card" title="Close">
          <X size={14} aria-hidden="true" />
        </Button>
      </header>
      <dl>
        {part && part.name !== shown && (<><dt>Cut as</dt><dd>{part.name}</dd></>)}
        <dt>{part ? 'L × W × T' : 'Drawn at'}</dt>
        <dd className="drawer-part-size">{sizeText(fmt(l), fmt(w), fmt(t))}</dd>
        {part && (<><dt>In this design</dt><dd>{part.qty} {part.qty === 1 ? 'piece' : 'pieces'}{part.material === 'solid' ? ' · solid wood' : ' · plywood'}</dd></>)}
        {within && (<><dt>{within.label}</dt><dd>{fmt(within.size[0])} W × {fmt(within.size[1])} D × {fmt(within.size[2])} H</dd></>)}
      </dl>
      {part?.note && <p>{withBothUnits(part.note)}</p>}
      {!part && <p>{(info.kind && BOUGHT[info.kind]) ?? 'Not in the cut list.'}</p>}
      {part && (
        <footer>
          <Button variant="secondary" onClick={onShowCutList}>Show in cut list</Button>
        </footer>
      )}
    </section>
  );
}
