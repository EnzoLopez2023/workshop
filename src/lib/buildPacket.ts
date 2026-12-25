// The build packet: everything for the shop in one printable document — the
// design at a glance, cut list, cutting order, hardware and cost, shop jigs and
// 3D-print list — ahead of the illustrated build guide (see guidePrintHtml).

import { inchText, withBothUnits } from './bothUnits.ts';
import { ENDS_REUSED_NOTE, escapeHtmlText, planSheetsByThickness } from './buildGuide.ts';
import { cuttingOrder } from './cuttingOrder.ts';
import { jigCuts, type DrawerJig } from './drawerExport.ts';
import { jigVisual } from './drawerJigVisuals.ts';
import { BASE_LABELS, boxedDrawers, sheetParts, type DrawerConfig, type DrawerPlan } from './drawerUnit.ts';
import { GF_PITCH, GF_UNIT } from './gridfinity.ts';
import { partPicture } from './shelfExport.ts';
import { formatLength, type LengthUnit } from './shelving.ts';

export interface PacketCost {
  lines: { name: string; qtyLabel: string; total: number; optional: boolean }[];
  total: number;
}

export interface PacketHardware {
  name: string;
  qty: number;
  unit: string;
  note?: string;
}

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
/** Escaped text with every measurement in both units. */
const esc = (s: string) => escapeHtmlText(withBothUnits(s));
const money = (n: number) => `$${n.toFixed(2)}`;

export function drawerPacketHtml(input: {
  plan: DrawerPlan;
  config: DrawerConfig;
  units: LengthUnit;
  hardware: PacketHardware[];
  quantity: (qty: number, unit: string) => string;
  cost?: PacketCost;
  jigs: DrawerJig[];
}): string {
  const { plan, config, units, hardware, quantity, cost, jigs } = input;
  const f = (inches: number) => formatLength(inches, units);
  const metric = units === 'mm';
  const boxed = boxedDrawers(plan);
  const fact = (label: string, value: string) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;

  const summary = `
  <section class="packet">
    <h2>At a glance</h2>
    <dl class="facts">
      ${fact('Overall', `${f(plan.overallWidth)} × ${f(plan.overallHeight)} × ${f(plan.overallDepth)}`)}
      ${plan.bookcase ? fact('With the bookcase', `${f(plan.totalHeight)} tall; bookcase ${f(plan.bookcase.config.height)} × ${f(plan.bookcase.config.depth)} deep, ${plan.bookcase.shelfPlan.bays.length} bay${plan.bookcase.shelfPlan.bays.length === 1 ? '' : 's'}`) : ''}
      ${plan.countertop ? fact('With the countertop', `${f(plan.countertop.x1 - plan.countertop.x0)} × ${f(plan.countertop.y1)} × ${f(plan.countertop.z1 - plan.countertop.z0)}`) : ''}
      ${fact('Plywood to buy', planSheetsByThickness(sheetParts(plan.parts), units).map(g => `${g.sheets.layouts.length} sheet${g.sheets.layouts.length === 1 ? '' : 's'} of ${f(g.thickness)}`).join(', '))}
      ${fact('Drawers', `${boxed.length * plan.unitCount}${plan.columns.length > 1 ? ` in ${plan.columns.length} columns` : ''}`)}
      ${fact('Slides', [...new Set(boxed.map(d => d.box.depth))].map(l => `${f(l)} ${plan.slide.undermount ? 'Blum TANDEM plus' : 'LONTAN'}`).join(', ') || '—')}
      ${fact('Mounting', plan.mount === 'wall' ? 'French cleat' : plan.mount === 'under-desk' ? 'Under a desk' : BASE_LABELS[config.base])}
    </dl>
  </section>`;

  const turned = sheetParts(plan.parts).filter(p => p.width > (metric ? 1220 / 25.4 : 48) + 1e-6).map(p => p.name.toLowerCase());
  const cutList = `
  <section class="packet">
    <h2>Cut list</h2>
    <p class="summary">Length runs along the grain${turned.length ? ` (except the ${esc(turned.join(' and '))}, turned to fit the sheet)` : ''}.${plan.banding ? ` Banded parts are listed at the size to cut, ${Math.round(plan.banding.thickness * 254) / 10} mm (${inchText(plan.banding.thickness)}) short per banded edge.` : ''} ≈ means to the nearest ${metric ? '0.1 mm' : '1/32″'}: cut to the size shown.</p>
    <table><thead><tr><th>Part</th><th>Qty</th><th>Length</th><th>Width</th><th>Thick</th><th>Notes</th></tr></thead><tbody>
      ${plan.parts.map(p => `<tr><td>${esc(p.name)}</td><td>${p.qty}</td><td class="size">${esc(f(p.length))}</td><td class="size">${esc(f(p.width))}</td><td class="size">${esc(f(p.thickness))}</td><td>${esc(p.note ?? '')}</td></tr>`).join('')}
    </tbody></table>
  </section>`;

  const order = cuttingOrder(sheetParts(plan.parts), metric ? 2440 / 25.4 : 96, metric ? 3.2 / 25.4 : 1 / 8);
  const reused = planSheetsByThickness(sheetParts(plan.parts), units).filter(g => g.sheets.endsReused).map(g => g.thickness);
  const cutting = `
  <section class="packet">
    <h2>Cutting order</h2>
    <p class="summary">Set the fence once for each width, cut everything listed under it, then move on.</p>
    ${order.map(g => `
      <h3>${esc(f(g.thickness))} plywood — ${g.fenceSettings} fence and ${g.stopSettings} stop settings</h3>
      ${reused.some(t => Math.abs(t - g.thickness) < 1e-6) ? `<p class="summary">${ENDS_REUSED_NOTE}</p>` : ''}
      <ol>${g.rips.map(r => `<li><strong>Rip fence at ${esc(f(r.width))}</strong>: ${r.strips} strip${r.strips === 1 ? '' : 's'}
        <ul>${r.crosscuts.map(c => `<li>Stop at ${esc(f(c.length))}: ${c.qty} — ${esc(c.parts.join(', '))}</li>`).join('')}</ul></li>`).join('')}</ol>`).join('')}
  </section>`;

  const hw = `
  <section class="packet keep">
    <h2>Hardware${cost ? ' and cost' : ''}</h2>
    <table><thead><tr><th>Item</th><th>Buy</th><th>Notes</th></tr></thead><tbody>
      ${hardware.map(h => `<tr><td>${esc(h.name)}</td><td>${esc(quantity(h.qty, h.unit))}</td><td>${esc(h.note ?? '')}</td></tr>`).join('')}
    </tbody></table>
    ${cost ? `<table><thead><tr><th>Item</th><th>Qty</th><th>Total</th></tr></thead><tbody>
      ${cost.lines.map(l => `<tr><td>${esc(l.name)}${l.optional ? ' (optional)' : ''}</td><td>${esc(l.qtyLabel)}</td><td>${money(l.total)}</td></tr>`).join('')}
      <tr><th colspan="2">Estimated total</th><th>${money(cost.total)}</th></tr>
    </tbody></table>` : ''}
  </section>`;

  const cuts = jigCuts(jigs, plan, config);
  const jigList = `
  <section class="packet page-break">
    <h2>Shop jigs</h2>
    <p class="summary">Cut these before the step that needs them. The build guide’s “Make the shop jigs” step gives the step numbers.</p>
    ${jigs.map(j => {
      const pieces = cuts.find(c => c.jig === j)?.pieces ?? [];
      const visual = jigVisual(j);
      return `<div class="jig">
        <img src="${svgUrl(partPicture(j.face, units))}" alt="">
        <div>
          <h3>${esc(j.title ?? j.face.piece)}</h3>
          ${j.make ? `<p class="summary">${esc(j.make)}</p>` : ''}
          <table><thead><tr><th>Piece</th><th>Qty</th><th>Size</th><th>Cut on</th></tr></thead><tbody>${pieces.map(p => `<tr><td>${esc(p.name)}</td><td>${p.qty}</td><td>${esc(`${f(p.length)} × ${f(p.width)} × ${f(p.thickness)}`)}</td><td>${p.cut === 'cnc' ? 'CNC' : 'Saw'}</td></tr>`).join('')}</tbody></table>
          ${visual.notes.length ? `<ul>${visual.notes.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
        </div>
        ${visual.panels.length ? `<div class="jig-panels n${visual.panels.length}">${visual.panels.map((p, i) => `<figure><img src="${svgUrl(p.svg)}" alt=""><figcaption><b>${i + 1}.</b> ${esc(p.caption)}</figcaption></figure>`).join('')}</div>` : ''}
      </div>`;
    }).join('')}
  </section>`;

  const prints: string[] = [];
  plan.inserts.forEach((layout, i) => {
    if (!layout?.gridfinity || layout.error) return;
    const gf = layout.gridfinity;
    const binCounts = new Map<string, number>();
    for (const p of layout.binPacking?.placements ?? []) {
      const key = `${Math.max(p.w, p.d)} × ${Math.min(p.w, p.d)} bin, ${p.u}u (${Math.max(p.w, p.d) * GF_PITCH} × ${Math.min(p.w, p.d) * GF_PITCH} × ${p.u * GF_UNIT} mm)`;
      binCounts.set(key, (binCounts.get(key) ?? 0) + plan.unitCount);
    }
    prints.push(`<li><strong>${esc(plan.drawers[i].label)}</strong>: baseplate ${gf.columns} × ${gf.rows} (${gf.tiles.map(t => `${t.count * plan.unitCount} × ${t.columns}×${t.rows} tile`).join(', ')})${
      binCounts.size ? `; bins: ${[...binCounts].map(([k, n]) => `${n} × ${esc(k)}`).join('; ')}` : ''}</li>`);
  });
  const printing = prints.length ? `
  <section class="packet">
    <h2>3D prints</h2>
    <ul>${prints.join('')}</ul>
  </section>` : '';

  return summary + cutList + cutting + hw + printing + jigList;
}
