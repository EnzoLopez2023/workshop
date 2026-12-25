// Every measurement on screen and on paper reads in both systems: the design's own unit
// first, the other in parentheses, e.g. `17 1/2" (444.5 mm)` or `18 mm (23/32")`.
// Values that are typed, parsed or written to cut files stay in one unit (formatLength).

import { withMetricText } from './buildGuide.ts';
import { fmt, fmtMm, formatLength, MM_PER_INCH, type LengthUnit } from './shelving.ts';

/** Inches for a metric size: the nearest 1/32″ when that's close, otherwise a decimal (5.2 mm is 0.205″, not 7/32″). */
export function inchText(inches: number): string {
  const nearest = Math.round(inches * 32) / 32;
  if (nearest === inches || (nearest !== 0 && Math.abs(nearest - inches) / Math.abs(inches) < 0.05)) return fmt(nearest);
  return `${+inches.toFixed(3)}"`;
}

/** The length in the unit the design doesn't use. */
export const otherLength = (inches: number, units: LengthUnit) => (units === 'mm' ? inchText(inches) : fmtMm(inches));

/** One length in both units. */
export const formatBoth = (inches: number, units: LengthUnit) => `${formatLength(inches, units)} (${otherLength(inches, units)})`;

/** Splits text holding one dual length: `Side 12" (304.8 mm)` → `Side 12"` and `304.8 mm`. */
export function splitBoth(label: string): { main: string; other: string | null } {
  const m = /^(.*?) \(([^()]*(?: mm|["″]))\)(.*)$/.exec(label);
  return m ? { main: m[1] + m[3], other: m[2] } : { main: label, other: null };
}

/** A run of lengths as two parts, so a drawing can put them on two lines. */
export function sizeLines(...lengths: string[]): { main: string; other: string | null } {
  const split = lengths.map(splitBoth);
  const main = split.map(s => s.main).join(' × ');
  if (split.some(s => s.other === null)) return { main: lengths.join(' × '), other: null };
  const others = split.map(s => s.other!);
  const metric = others.every(o => o.endsWith(' mm'));
  return { main, other: metric ? `${others.map(o => o.slice(0, -3)).join(' × ')} mm` : others.join(' × ') };
}

/** A run of dual lengths with each system kept together: `96" × 48" (2438.4 × 1219.2 mm)`. */
export function sizeText(...lengths: string[]): string {
  const { main, other } = sizeLines(...lengths);
  return other === null ? main : `${main} (${other})`;
}

const MM = String.raw`\d+(?:\.\d+)? mm\b`;
// A run ("2440 mm × 1220 mm") or one measurement (with its word: "18 mm-wide"), but not the metric half of an
// inch size, not one whose inches already follow, and not the last number of a bare "42 × 42 mm" grid size.
const MM_PATTERN = new RegExp(
  String.raw`(?<!["″](?:-[a-z]+)? \([\d. ×–]*)(?<![\d.])(?<!\d [×x–] ?)(?<!\d–)(?:${MM}(?: × ${MM})+|${MM}(?:-[a-z]+)?)(?![-a-z])(?! × \d)(?! \([^()]*["″]\))`,
  'g',
);
// The inch half of a metric size. It already has its millimetres, so it's hidden from the inch pass.
const INCH_HALF = /( mm(?:-[a-z]+)?) (\([^()]*["″]\))/g;

/** Bought lengths and areas: `40 ft` → `40 ft (12.2 m)`, `68 sq ft` → `68 sq ft (6.3 m²)`. */
const FEET = /(?<![\d./])(\d+(?:\.\d+)?) (sq )?ft\b(?! \()/g;
const withMetres = (text: string) => text.replace(FEET, (match, n: string, area?: string) => (
  area ? `${match} (${+(Number(n) * 0.09290304).toFixed(1)} m²)` : `${match} (${+(Number(n) * 0.3048).toFixed(1)} m)`
));

/** Text with the missing unit added after every measurement, whichever system it's in. Safe to apply twice. */
export function withBothUnits(text: string): string {
  const kept: string[] = [];
  const hidden = text.replace(INCH_HALF, (_, mm: string, half: string) => `${mm} \u0001${kept.push(half) - 1}\u0002`);
  const metric = withMetricText(hidden).replace(/\u0001(\d+)\u0002/g, (_, i: string) => kept[Number(i)]);
  return withMetres(metric).replace(MM_PATTERN, match => {
    const inches = (match.match(/\d+(?:\.\d+)?/g) ?? []).map(n => inchText(Number(n) / MM_PER_INCH));
    return `${match} (${inches.join(' × ')})`;
  });
}
