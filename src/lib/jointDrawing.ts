// Drawing helpers shared by the build guide's dimensioned joint drawings (SVG).

import { splitBoth, withBothUnits } from './bothUnits.ts';

export const JOINT_COLORS = { ink: '#15332e', wood: '#e8cfa4', wood2: '#d7b47f', glue: '#2f7fb0', cutRed: '#c0552f', note: '#58716b' };
const { ink } = JOINT_COLORS;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Shapes, labels and dimensions, collected as SVG markup in `out`. */
export function jointPen() {
  const out: string[] = [];
  const poly = (pts: [number, number][], fill: string, extra = '') =>
    out.push(`<polygon points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="${fill}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"${extra}/>`);
  const line = (x1: number, y1: number, x2: number, y2: number, color = ink, width = 1, extra = '') =>
    out.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${width}"${extra}/>`);
  const put = (x: number, y: number, label: string, anchor: 'start' | 'middle' | 'end' = 'middle', size = 13, weight = 400, color = ink) =>
    out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${color}" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(label)}</text>`);
  const text: typeof put = (x, y, label, ...rest) => put(x, y, withBothUnits(label), ...rest);
  /** Dimension between two points on a horizontal or vertical line, label beside it. */
  const dim = (x1: number, y1: number, x2: number, y2: number, label: string, side: 'above' | 'below' | 'left' | 'right') => {
    line(x1, y1, x2, y2, ink, 1, ' marker-start="url(#arrow)" marker-end="url(#arrow)"');
    const vertical = Math.abs(x1 - x2) < 0.5;
    const tick = 5;
    if (vertical) { line(x1 - tick, y1, x1 + tick, y1); line(x2 - tick, y2, x2 + tick, y2); }
    else { line(x1, y1 - tick, x1, y1 + tick); line(x2, y2 - tick, x2, y2 + tick); }
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    // Both units on two lines, so the label stays as narrow as one.
    const { main, other } = splitBoth(withBothUnits(label));
    const [x, y, anchor] = side === 'above' ? [mx, my - (other ? 20 : 8), 'middle'] as const
      : side === 'below' ? [mx, my + 18, 'middle'] as const
        : side === 'left' ? [mx - 9, my + (other ? -2 : 4), 'end'] as const : [mx + 9, my + (other ? -2 : 4), 'start'] as const;
    put(x, y, main, anchor);
    if (other) put(x, y + 12, other, anchor, 10.5);
  };
  /** A wavy break line where a part runs on past the drawing. */
  const breakLine = (x1: number, y1: number, x2: number, y2: number) => {
    const n = 4;
    const pts: string[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const wobble = (i % 2 ? 1 : -1) * (i === 0 || i === n ? 0 : 4);
      const vertical = Math.abs(x1 - x2) < 0.5;
      pts.push(`${(x1 + (x2 - x1) * t + (vertical ? wobble : 0)).toFixed(1)},${(y1 + (y2 - y1) * t + (vertical ? 0 : wobble)).toFixed(1)}`);
    }
    out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${ink}" stroke-width="1" stroke-dasharray="3 2"/>`);
  };
  return { out, poly, line, text, dim, breakLine };
}

/** The finished drawing, with its key along the bottom. */
export function jointSvg(width: number, height: number, out: string[], key: string): string {
  const [w, h] = [Math.ceil(width), Math.ceil(height)];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="-apple-system, 'Segoe UI', system-ui, sans-serif">`
    + `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="${ink}"/></marker></defs>`
    + '<rect width="100%" height="100%" fill="#ffffff"/>'
    + out.join('')
    + `<text x="16" y="${h - 12}" font-size="11" fill="${JOINT_COLORS.note}">${esc(withBothUnits(key))}</text>`
    + '</svg>';
}
