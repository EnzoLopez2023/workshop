// The cut list, shared by the Shelf Builder and the Built-in Studio: each row selects its part
// in the 3D view, with optional grain/face hints and a rip-first order.

import { useEffect, useRef, useState } from 'react';
import { withBothUnits } from '../lib/bothUnits';
import { partHint, ripOrder } from '../lib/cutListHints';

interface CutPart {
  name: string;
  qty: number;
  length: number;
  width: number;
  thickness: number;
  note?: string;
}

export default function CutListTable({ parts, fmt, otherUnit, onPick, selected }: {
  parts: CutPart[];
  fmt: (inches: number) => string;
  /** The same size in the other unit, under it. */
  otherUnit: (inches: number) => string;
  onPick?: (name: string) => void;
  /** A part to mark and scroll to, such as the one picked in the 3D view. */
  selected?: string | null;
}) {
  const selectedRow = useRef<HTMLTableRowElement | null>(null);
  useEffect(() => { selectedRow.current?.scrollIntoView({ block: 'center' }); }, [selected]);
  const [hints, setHints] = useState(false);
  const [rip, setRip] = useState(false);
  const rows = rip ? ripOrder(parts) : parts;
  return (
    <>
      <div className="cutlist-options">
        <label><input type="checkbox" checked={hints} onChange={e => setHints(e.target.checked)} /> Grain &amp; faces</label>
        <label title="Group by thickness, widest first: one fence setting rips every part of a width."><input type="checkbox" checked={rip} onChange={e => setRip(e.target.checked)} /> Rip order</label>
      </div>
      <div className="shelf-table-scroll" tabIndex={0} aria-label="Cut list table">
        <table className="shelf-table">
          <thead>
            <tr>
              <th scope="col">Part</th>
              <th scope="col">Qty</th>
              <th scope="col">Length</th>
              <th scope="col">Width</th>
              <th scope="col">Thick</th>
              {hints && <th scope="col">Grain</th>}
              {hints && <th scope="col">Face</th>}
              <th scope="col">Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(p => {
              const hint = hints ? partHint(p.name) : null;
              return (
                <tr key={p.name} ref={p.name === selected ? selectedRow : undefined} aria-current={p.name === selected || undefined}
                  className={[onPick && 'is-clickable', p.name === selected && 'is-selected'].filter(Boolean).join(' ') || undefined} onClick={onPick ? () => onPick(p.name) : undefined} title={onPick ? 'Show this part in the 3D view' : undefined}>
                  <th scope="row">{p.name}</th>
                  <td>{p.qty}</td>
                  <td>{fmt(p.length)}<span className="shelf-guide-metric">{otherUnit(p.length)}</span></td>
                  <td>{fmt(p.width)}<span className="shelf-guide-metric">{otherUnit(p.width)}</span></td>
                  <td>{fmt(p.thickness)}<span className="shelf-guide-metric">{otherUnit(p.thickness)}</span></td>
                  {hint && <td className="is-muted">{hint.grain}</td>}
                  {hint && <td className="is-muted">{hint.face}</td>}
                  <td className="is-muted">{p.note && withBothUnits(p.note)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
