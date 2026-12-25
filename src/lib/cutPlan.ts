import type { CutListItem } from '../types/project';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface StockSheet {
  id: string;
  length: number;
  width: number;
  qty: number;
  label: string;
  thickness: string;
}

export interface CutPiece {
  id: string;
  partName: string;
  length: number;
  width: number;
  material: string;
  thickness: string;
}

export interface PlacedPiece {
  pieceId: string;
  partName: string;
  length: number;
  width: number;
  x: number;
  y: number;
}

export interface SheetLayout {
  sheetIndex: number;
  stockId: string;
  sheetLength: number;
  sheetWidth: number;
  placed: PlacedPiece[];
  wastePercent: number;
}

export interface CutPlanResult {
  layouts: SheetLayout[];
  totalSheets: number;
  overallYieldPercent: number;
  totalCuts: number;
  skippedPieces: string[];
  unplacedPieces: string[];
}

// ── Dimension parser ──────────────────────────────────────────────────────────

const VULGAR: Record<string, number> = {
  '½': 0.5, '¼': 0.25, '¾': 0.75,
  '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875,
};
const VULGAR_PATTERN = '[½¼¾⅛⅜⅝⅞]';

export function parseInches(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  // Normalize smart quotes
  const s = raw.replace(/’/g, "'").replace(/‘/g, "'")
               .replace(/“/g, '"').replace(/”/g, '"')
               .replace(/''/g, '"').trim();
  if (s === '') return null;

  let m: RegExpMatchArray | null;

  // 0. Metric, converted: 762 mm  or  76.2cm. Without this the number alone would be read as inches.
  m = s.match(/^(\d*[.,]?\d+)\s*(mm|cm|m)\b/i);
  if (m) {
    const mm = Number(m[1].replace(',', '.')) * { mm: 1, cm: 10, m: 1000 }[m[2].toLowerCase() as 'mm' | 'cm' | 'm'];
    return mm > 0 ? mm / 25.4 : null;
  }

  // 1. Feet + inch + vulgar fraction: 1' 11½
  m = s.match(new RegExp(`^(\\d+)'\\s*(\\d+)\\s*(${VULGAR_PATTERN})`, 'u'));
  if (m) { const v = Number(m[1]) * 12 + Number(m[2]) + VULGAR[m[3]]; return v > 0 ? v : null; }

  // 2. Feet + inch + simple fraction: 1' 11 3/4
  m = s.match(/^(\d+)'\s*(\d+)\s+(\d+)\/(\d+)/);
  if (m) { const v = Number(m[1]) * 12 + Number(m[2]) + Number(m[3]) / Number(m[4]); return v > 0 ? v : null; }

  // 3. Feet + inches (decimal ok): 2' 8  or  2'8  or  2' 8.5
  m = s.match(/^(\d+)'\s*(\d+(?:\.\d+)?)/);
  if (m) { const v = Number(m[1]) * 12 + Number(m[2]); return v > 0 ? v : null; }

  // 4. Feet only: 2'
  m = s.match(/^(\d+)'\s*$/);
  if (m) { const v = Number(m[1]) * 12; return v > 0 ? v : null; }

  // 5. Whole + vulgar fraction: 27½  or  ½ alone
  m = s.match(new RegExp(`^(\\d+)?\\s*(${VULGAR_PATTERN})`, 'u'));
  if (m) { const v = (m[1] ? Number(m[1]) : 0) + VULGAR[m[2]]; return v > 0 ? v : null; }

  // 6. Whole + simple fraction: 27 1/2
  m = s.match(/^(\d+)\s+(\d+)\/(\d+)/);
  if (m) { const v = Number(m[1]) + Number(m[2]) / Number(m[3]); return v > 0 ? v : null; }

  // 7. Simple fraction alone: 3/4
  m = s.match(/^(\d+)\/(\d+)/);
  if (m) { const v = Number(m[1]) / Number(m[2]); return v > 0 ? v : null; }

  // 8. Decimal or integer (leading dot ok): 27.5  or  .5
  m = s.match(/^(\d*\.?\d+)/);
  if (m) { const v = Number(m[1]); return v > 0 ? v : null; }

  return null;
}

// ── Build cut pieces from project cut list ────────────────────────────────────

export function buildCutPieces(cutList: CutListItem[]): { pieces: CutPiece[]; skipped: string[] } {
  const pieces: CutPiece[] = [];
  const skipped: string[] = [];

  for (const item of cutList) {
    const l = parseInches(item.length);
    const w = parseInches(item.width);
    if (l === null || w === null) {
      skipped.push(item.part_name);
      continue;
    }
    const qty = Math.max(1, item.qty ?? 1);
    for (let i = 0; i < qty; i++) {
      pieces.push({
        id: `${item.id}-${i}`,
        partName: item.part_name,
        length: l,
        width: w,
        material: (item.material ?? '').toLowerCase(),
        thickness: (item.thickness ?? '').toLowerCase(),
      });
    }
  }

  return { pieces, skipped };
}

// ── Guillotine cut optimizer ──────────────────────────────────────────────────

interface FreeRect { x: number; y: number; w: number; h: number; }

interface OpenSheet {
  stockId: string;
  sheetLength: number;
  sheetWidth: number;
  placed: PlacedPiece[];
  freeRects: FreeRect[];
}

function normalizeMatchText(s: string): string {
  return s.toLowerCase().replace(/["”“]/g, '').replace(/\s+/g, ' ').trim();
}

function thicknessMatches(stockThickness: string, pieceThickness: string): boolean {
  if (stockThickness.trim() === '') return true;
  const stockT = parseInches(stockThickness);
  const pieceT = parseInches(pieceThickness);
  if (stockT !== null && pieceT !== null) return Math.abs(stockT - pieceT) < 0.005;
  // Fall back to normalized string contains when one side isn't numeric
  const sn = normalizeMatchText(stockThickness);
  const pn = normalizeMatchText(pieceThickness);
  return pn !== '' && pn.includes(sn);
}

function matchesMaterial(piece: CutPiece, stock: StockSheet): boolean {
  if (!thicknessMatches(stock.thickness, piece.thickness)) return false;

  const tokens = normalizeMatchText(stock.label).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeMatchText(`${piece.material} ${piece.thickness}`);
  if (haystack === '') return false;
  return tokens.every(t => haystack.includes(t));
}

// w maps to the x-axis (piece.length), h maps to the y-axis (piece.width).
// This matches the SVG viewBox: x=0..sheetLength, y=0..sheetWidth.
function bssfScore(pieceL: number, pieceW: number, rect: FreeRect): number | null {
  if (pieceL > rect.w || pieceW > rect.h) return null;
  const leftoverShort = Math.min(rect.w - pieceL, rect.h - pieceW);
  const leftoverLong  = Math.max(rect.w - pieceL, rect.h - pieceW);
  return leftoverShort * 1_000_000 + leftoverLong;
}

function guillotineSplit(rect: FreeRect, pieceL: number, pieceW: number, kerf: number): FreeRect[] {
  // rightoverW: horizontal space to the right of the piece (x-axis)
  // topoverH:   vertical space below the piece (y-axis)
  const rightoverW = rect.w - pieceL - kerf;
  const topoverH   = rect.h - pieceW - kerf;
  const result: FreeRect[] = [];

  if (rightoverW < topoverH) {
    // Narrower gap is to the right — split that side first (limited to piece height)
    if (rightoverW > 0) {
      result.push({ x: rect.x + pieceL + kerf, y: rect.y, w: rightoverW, h: pieceW });
    }
    // Full-width strip below
    if (topoverH > 0) {
      result.push({ x: rect.x, y: rect.y + pieceW + kerf, w: rect.w, h: topoverH });
    }
  } else {
    // Narrower gap is below — split that side first (limited to piece width)
    if (topoverH > 0) {
      result.push({ x: rect.x, y: rect.y + pieceW + kerf, w: pieceL, h: topoverH });
    }
    // Full-height strip to the right
    if (rightoverW > 0) {
      result.push({ x: rect.x + pieceL + kerf, y: rect.y, w: rightoverW, h: rect.h });
    }
  }

  return result;
}

export function optimizeCuts(
  stocks: StockSheet[],
  pieces: CutPiece[],
  kerf: number,
): CutPlanResult {
  // Track remaining qty per stock
  const remaining = new Map<string, number>(stocks.map(s => [s.id, s.qty]));
  const openSheets: OpenSheet[] = [];
  const unplacedPieces: string[] = [];

  // Sort pieces by area descending
  const sorted = [...pieces].sort((a, b) => b.length * b.width - a.length * a.width);

  for (const piece of sorted) {
    // Find best placement across all open sheets (try both orientations)
    let bestScore = Infinity;
    let bestSheet = -1;
    let bestRect  = -1;
    let bestRotated = false;

    for (let si = 0; si < openSheets.length; si++) {
      const sheet = openSheets[si];
      // Check material match against the stock this sheet came from
      const stock = stocks.find(s => s.id === sheet.stockId);
      if (!stock || !matchesMaterial(piece, stock)) continue;

      for (let ri = 0; ri < sheet.freeRects.length; ri++) {
        const rect = sheet.freeRects[ri];
        const score = bssfScore(piece.length, piece.width, rect);
        if (score !== null && score < bestScore) {
          bestScore = score; bestSheet = si; bestRect = ri; bestRotated = false;
        }
        if (piece.length !== piece.width) {
          const scoreR = bssfScore(piece.width, piece.length, rect);
          if (scoreR !== null && scoreR < bestScore) {
            bestScore = scoreR; bestSheet = si; bestRect = ri; bestRotated = true;
          }
        }
      }
    }

    if (bestSheet >= 0) {
      // Place in existing sheet
      placePiece(openSheets[bestSheet], bestRect, piece, kerf, bestRotated);
    } else {
      // Open a new sheet from available stock (check both orientations)
      const matchingStock = stocks.find(s => matchesMaterial(piece, s) &&
        (remaining.get(s.id) ?? 0) > 0 &&
        (
          (piece.length <= s.length && piece.width <= s.width) ||
          (piece.length !== piece.width && piece.width <= s.length && piece.length <= s.width)
        ));

      if (matchingStock) {
        remaining.set(matchingStock.id, (remaining.get(matchingStock.id) ?? 0) - 1);
        const newSheet: OpenSheet = {
          stockId: matchingStock.id,
          sheetLength: matchingStock.length,
          sheetWidth: matchingStock.width,
          placed: [],
          freeRects: [{ x: 0, y: 0, w: matchingStock.length, h: matchingStock.width }],
        };
        openSheets.push(newSheet);
        const lastIdx = openSheets.length - 1;
        const rect0 = newSheet.freeRects[0];
        const score  = bssfScore(piece.length, piece.width, rect0);
        const scoreR = piece.length !== piece.width ? bssfScore(piece.width, piece.length, rect0) : null;
        const rotated = scoreR !== null && (score === null || scoreR < score);
        if (score !== null || scoreR !== null) {
          placePiece(openSheets[lastIdx], 0, piece, kerf, rotated);
        } else {
          unplacedPieces.push(piece.partName);
        }
      } else {
        unplacedPieces.push(piece.partName);
      }
    }
  }

  // Build result layouts
  const layouts: SheetLayout[] = openSheets.map((sheet, i) => {
    const usedArea = sheet.placed.reduce((sum, p) => sum + p.length * p.width, 0);
    const totalArea = sheet.sheetLength * sheet.sheetWidth;
    const wastePercent = totalArea > 0 ? (1 - usedArea / totalArea) * 100 : 100;
    return {
      sheetIndex: i,
      stockId: sheet.stockId,
      sheetLength: sheet.sheetLength,
      sheetWidth: sheet.sheetWidth,
      placed: sheet.placed,
      wastePercent,
    };
  });

  const totalSheetArea = layouts.reduce((s, l) => s + l.sheetLength * l.sheetWidth, 0);
  const totalUsedArea  = layouts.reduce((s, l) => s + l.placed.reduce((a, p) => a + p.length * p.width, 0), 0);
  const overallYieldPercent = totalSheetArea > 0 ? (totalUsedArea / totalSheetArea) * 100 : 0;
  const totalPiecesPlaced = layouts.reduce((s, l) => s + l.placed.length, 0);

  return {
    layouts,
    totalSheets: layouts.length,
    overallYieldPercent,
    totalCuts: totalPiecesPlaced,
    skippedPieces: [],   // populated by buildCutPieces caller
    unplacedPieces: [...new Set(unplacedPieces)],
  };
}

/** Room left at the sheet's far edge when it costs no extra sheet, so a trimmed or rough edge doesn't spoil the last strip. */
const EDGE_ALLOWANCES = [0.5, 0.25, 0];

/**
 * Lays pieces out the way the cutting order cuts them: full-length strips ripped at each
 * width, then crosscut. A piece's length always runs along the sheet, which is the grain;
 * only a piece wider than the sheet is turned. One stock size, as many sheets as it takes.
 *
 * When full strips would need another sheet, narrower pieces are ripped from the leftover
 * ends of wider strips instead, still with the grain.
 */
export function optimizeCutsWithGrain(stock: Pick<StockSheet, 'id' | 'length' | 'width'>, pieces: CutPiece[], kerf: number): CutPlanResult & { endsReused: boolean } {
  const L = stock.length;
  const W = stock.width;
  const EPS = 1e-6;
  interface Cut { piece: CutPiece; l: number; w: number }
  const unplaced: string[] = [];
  const cuts: Cut[] = [];
  for (const piece of pieces) {
    const turned = piece.width > W + EPS && piece.length <= W + EPS;
    const l = turned ? piece.width : piece.length;
    const w = turned ? piece.length : piece.width;
    if (l <= L + EPS && w <= W + EPS) cuts.push({ piece, l, w });
    else unplaced.push(piece.partName);
  }
  cuts.sort((a, b) => (Math.abs(a.w - b.w) > EPS ? b.w - a.w : b.l - a.l));

  const pack = (reuseEnds: boolean, usable: number): PlacedPiece[][] => {
    interface Column { x: number; w: number; usedY: number }
    interface Strip { h: number; usedX: number; columns: Column[]; placed: PlacedPiece[] }
    const strips: Strip[] = [];
    for (const { piece, l, w } of cuts) {
      const put = (strip: Strip, x: number, y: number) => strip.placed.push({ pieceId: piece.id, partName: piece.partName, length: l, width: w, x, y });
      if (reuseEnds) {
        const spot = strips.flatMap(strip => strip.columns.map(column => ({ strip, column })))
          .filter(({ strip, column }) => l <= column.w + EPS && column.usedY + w <= strip.h + EPS)
          .sort((a, b) => a.column.w - b.column.w)[0];
        if (spot) {
          put(spot.strip, spot.column.x, spot.column.usedY);
          spot.column.usedY += w + kerf;
          continue;
        }
      }
      let strip = strips.find(s => (reuseEnds ? w <= s.h + EPS : Math.abs(s.h - w) < EPS) && s.usedX + l <= L + EPS);
      if (!strip) { strip = { h: w, usedX: 0, columns: [], placed: [] }; strips.push(strip); }
      put(strip, strip.usedX, 0);
      strip.columns.push({ x: strip.usedX, w: l, usedY: w + kerf });
      strip.usedX += l + kerf;
    }
    const sheets: { usedY: number; placed: PlacedPiece[] }[] = [];
    for (const strip of strips) {
      let sheet = sheets.find(s => s.usedY + strip.h <= usable + EPS);
      if (!sheet) { sheet = { usedY: 0, placed: [] }; sheets.push(sheet); }
      const y = sheet.usedY;
      sheet.placed.push(...strip.placed.map(p => ({ ...p, y: p.y + y })));
      sheet.usedY += strip.h + kerf;
    }
    return sheets.map(s => s.placed);
  };

  // Fewest sheets; then plain full strips over reused ends; then the most room at the edge.
  const { sheets, endsReused } = [false, true]
    .flatMap(reuse => EDGE_ALLOWANCES.map(edge => ({ sheets: pack(reuse, W - edge), endsReused: reuse })))
    .reduce((best, option) => (option.sheets.length < best.sheets.length ? option : best));

  const layouts: SheetLayout[] = sheets.map((placed, i) => {
    const used = placed.reduce((sum, p) => sum + p.length * p.width, 0);
    return { sheetIndex: i, stockId: stock.id, sheetLength: L, sheetWidth: W, placed, wastePercent: (1 - used / (L * W)) * 100 };
  });
  const usedArea = layouts.reduce((s, l) => s + l.placed.reduce((a, p) => a + p.length * p.width, 0), 0);
  return {
    layouts,
    totalSheets: layouts.length,
    overallYieldPercent: layouts.length ? (usedArea / (layouts.length * L * W)) * 100 : 0,
    totalCuts: layouts.reduce((s, l) => s + l.placed.length, 0),
    skippedPieces: [],
    unplacedPieces: [...new Set(unplaced)],
    endsReused,
  };
}

/** The pieces that can't be cut from what's left of these sheets, turned either way (for jigs, where grain doesn't matter). */
export function piecesBeyondOffcuts(layouts: SheetLayout[], pieces: CutPiece[], kerf: number): CutPiece[] {
  const EPS = 1e-6;
  // Every largest empty rectangle that remains after taking a part and its kerf out of the free ones.
  const without = (free: FreeRect[], x: number, y: number, w: number, h: number): FreeRect[] => {
    const out = free.flatMap(r => {
      if (x >= r.x + r.w - EPS || x + w <= r.x + EPS || y >= r.y + r.h - EPS || y + h <= r.y + EPS) return [r];
      return [
        { ...r, w: x - r.x },
        { ...r, x: x + w, w: r.x + r.w - x - w },
        { ...r, h: y - r.y },
        { ...r, y: y + h, h: r.y + r.h - y - h },
      ].filter(n => n.w > EPS && n.h > EPS);
    });
    return out.filter((r, i) => !out.some((o, j) => j !== i
      && o.x <= r.x + EPS && o.y <= r.y + EPS && o.x + o.w >= r.x + r.w - EPS && o.y + o.h >= r.y + r.h - EPS
      && (j < i || o.w * o.h > r.w * r.h + EPS)));
  };
  const sheets = layouts.map(l => l.placed.reduce(
    (free, p) => without(free, p.x - kerf, p.y - kerf, p.length + 2 * kerf, p.width + 2 * kerf),
    [{ x: 0, y: 0, w: l.sheetLength, h: l.sheetWidth }] as FreeRect[],
  ));
  return [...pieces].sort((a, b) => b.length * b.width - a.length * a.width).filter(piece => {
    let best: { sheet: number; rect: FreeRect; l: number; w: number; score: number } | null = null;
    sheets.forEach((free, sheet) => free.forEach(rect => {
      for (const [l, w] of [[piece.length, piece.width], [piece.width, piece.length]]) {
        const score = bssfScore(l, w, rect);
        if (score !== null && (!best || score < best.score)) best = { sheet, rect, l, w, score };
      }
    }));
    const spot = best as { sheet: number; rect: FreeRect; l: number; w: number; score: number } | null;
    if (!spot) return true;
    sheets[spot.sheet] = without(sheets[spot.sheet], spot.rect.x - kerf, spot.rect.y - kerf, spot.l + 2 * kerf, spot.w + 2 * kerf);
    return false;
  });
}

function placePiece(sheet: OpenSheet, rectIdx: number, piece: CutPiece, kerf: number, rotated = false) {
  const rect = sheet.freeRects[rectIdx];
  const pl = rotated ? piece.width : piece.length;
  const pw = rotated ? piece.length : piece.width;
  sheet.placed.push({
    pieceId: piece.id,
    partName: piece.partName,
    length: pl,
    width: pw,
    x: rect.x,
    y: rect.y,
  });
  const newRects = guillotineSplit(rect, pl, pw, kerf);
  sheet.freeRects.splice(rectIdx, 1, ...newRects);
}

// ── Why pieces were left off ──────────────────────────────────────────────────

export type UnplacedReason = 'thickness' | 'material' | 'too-large' | 'out-of-stock';

export interface UnplacedGroup {
  reason: UnplacedReason;
  /** Part names in this group, in cut-list order. */
  parts: string[];
  /** Number of individual pieces left off. */
  count: number;
  /** Distinct piece thicknesses / materials / largest sizes involved, for the message. */
  thicknesses: string[];
  materials: string[];
  largest: { length: number; width: number } | null;
}

function fitsStock(piece: CutPiece, stock: StockSheet): boolean {
  return (piece.length <= stock.length && piece.width <= stock.width)
    || (piece.width <= stock.length && piece.length <= stock.width);
}

/**
 * Groups every piece the optimizer could not place by the first rule that
 * excludes it: no sheet of that thickness, no sheet whose label matches its
 * material, bigger than every matching sheet, or simply not enough sheets.
 */
export function explainUnplaced(stocks: StockSheet[], pieces: CutPiece[], layouts: SheetLayout[]): UnplacedGroup[] {
  const placed = new Set(layouts.flatMap(l => l.placed.map(p => p.pieceId)));
  const groups = new Map<UnplacedReason, UnplacedGroup>();

  for (const piece of pieces) {
    if (placed.has(piece.id)) continue;
    const sameThickness = stocks.filter(s => thicknessMatches(s.thickness, piece.thickness));
    const sameMaterial = sameThickness.filter(s => matchesMaterial(piece, s));
    const reason: UnplacedReason = sameThickness.length === 0 ? 'thickness'
      : sameMaterial.length === 0 ? 'material'
      : !sameMaterial.some(s => fitsStock(piece, s)) ? 'too-large'
      : 'out-of-stock';

    let group = groups.get(reason);
    if (!group) {
      group = { reason, parts: [], count: 0, thicknesses: [], materials: [], largest: null };
      groups.set(reason, group);
    }
    group.count += 1;
    if (!group.parts.includes(piece.partName)) group.parts.push(piece.partName);
    if (piece.thickness && !group.thicknesses.includes(piece.thickness)) group.thicknesses.push(piece.thickness);
    if (piece.material && !group.materials.includes(piece.material)) group.materials.push(piece.material);
    if (!group.largest || piece.length * piece.width > group.largest.length * group.largest.width) {
      group.largest = { length: piece.length, width: piece.width };
    }
  }

  const order: UnplacedReason[] = ['thickness', 'material', 'too-large', 'out-of-stock'];
  return order.flatMap(r => (groups.has(r) ? [groups.get(r)!] : []));
}

// ── Display helpers (shared by the cut plan view and the build guide) ────────

/* Distinct design-system fills keep repeated parts legible across sheets. */
export const PALETTE = [
  '#D99724', '#477F97', '#668E50', '#A95F49', '#7868A2',
  '#1E7666', '#C75A50', '#3F936D', '#5B9DB8', '#9281BD',
];

export function buildColorMap(layouts: SheetLayout[]): Map<string, string> {
  const map = new Map<string, string>();
  let idx = 0;
  for (const layout of layouts) {
    for (const p of layout.placed) {
      if (!map.has(p.partName)) {
        map.set(p.partName, PALETTE[idx % PALETTE.length]);
        idx++;
      }
    }
  }
  return map;
}

export function fmtDim(inches: number): string {
  const whole = Math.floor(inches);
  const frac = inches - whole;
  if (frac < 0.01) return `${whole}"`;
  const FRACS: [number, string][] = [
    [0.125, '⅛'], [0.25, '¼'], [0.375, '⅜'], [0.5, '½'],
    [0.625, '⅝'], [0.75, '¾'], [0.875, '⅞'],
  ];
  const match = FRACS.find(([v]) => Math.abs(frac - v) < 0.04);
  if (match) return whole > 0 ? `${whole}${match[1]}"` : `${match[1]}"`;
  return `${inches.toFixed(2)}"`;
}
