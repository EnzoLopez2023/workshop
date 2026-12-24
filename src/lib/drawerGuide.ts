// Step-by-step build guide for a Drawer Builder unit, in the same shape as the
// Shelf Builder's guide (see buildGuide.ts) so it renders and prints the same way.

import { extraSheetsFor, planPartSheets, planSheetsByThickness, type BuildGuide, type GuidePart, type GuideStep } from './buildGuide.ts';
import {
  BOTTOM_GROOVE_DEPTH,
  BOTTOM_GROOVE_OFFSET,
  BOX_NOTCH_EXTRA,
  baseDescription,
  boxedDrawers,
  DESK_LEG_INSET,
  boxPocketsPerEnd,
  runSolids,
  styleBookcaseDoors,
  doorView,
  deskSolids,
  drawerSolids,
  FINGER_ROOM,
  ALEX_TAPER,
  FOOT_SIZE,
  HANDHOLE_TOP,
  pullWidth,
  sheetParts,
  HINGE_PLATE_SETBACK,
  PULL_HOLE,
  PIN_DEPTH,
  PIN_HOLE,
  PIN_INSET,
  PIN_SPACING,
  supportPositions, doorShelfDadoDepth,
  type DrawerConfig,
  type DrawerPlan,
} from './drawerUnit.ts';
import { formatLength, type LengthUnit, type ShelfPart } from './shelving.ts';
import type { InsertLayout } from './drawerInserts.ts';
import { drawerJigs, jigCuts, panelTop, TNUT_HOLE } from './drawerExport.ts';
import { HINGE_CUP_INSET, partPicture } from './shelfExport.ts';
import { boxDetail, boxJointDetail, bottomGrooveWidth } from './drawerBoxDetail.ts';
import { backCut, caseDetail, caseJointDetail, sideLayoutDetail } from './drawerCaseDetail.ts';
import { bookcaseName, withValance } from './drawerBookcase.ts';
import { buildGuideSteps, guideWithMetric } from './buildGuide.ts';
import type { Solid } from './shelving.ts';
import { tableSolids } from './drawerTable.ts';

export function drawerGuideSteps(plan: DrawerPlan, config: DrawerConfig, units: LengthUnit): BuildGuide {
  const f = (inches: number) => formatLength(inches, units);
  if (plan.desk?.table) return tableGuideSteps(plan, config, units);
  const unitSolids = drawerSolids(plan, config);
  // The desk step shows every unit under the top, named apart from the single unit the other steps build.
  const desk = plan.desk ? deskSolids(plan, config, true) : [];
  // One box up close, with its rabbets and grooves, for the joinery and glue-up steps.
  const detail = boxDetail(plan, config);
  // The case with its rabbets really cut, for its own joinery and assembly steps.
  const caseUp = caseDetail(plan, config);
  const rabbet = backCut(plan, config);
  // The bookcase is built on the bench first (its own Shelf Builder steps, drawn on their own), then set on the cabinet.
  const bk = plan.bookcase;
  const benchName = (name: string) => `On the bench · ${bookcaseName(name)}`;
  const bench = bk ? buildGuideSteps(bk.shelfPlan, bk.shelfConfig, units) : null;
  const benchSolids: Solid[] = bench
    ? styleBookcaseDoors(withValance(bk!.config, bench.solids), bk!.shelfPlan.doors, doorView(config)).map(s => ({ ...s, name: benchName(s.name), ...(s.shape === 'box' && s.on ? { on: benchName(s.on) } : {}) }))
    : [];
  const run = plan.run;
  const runAll = run ? runSolids(plan, config) : [];
  const solids = [...unitSolids, ...desk, ...(detail?.solids ?? []), ...(caseUp?.solids ?? []), ...benchSolids, ...runAll];
  const names = (match: (name: string) => boolean) => unitSolids.filter(s => match(s.name)).map(s => s.name);
  const T = config.thickness;
  const b = config.boxThickness;
  const boxed = boxedDrawers(plan);
  // Drawer boxes pocket-screwed (butt joints) instead of rabbeted; a countertop over top stretchers.
  const pocketBox = plan.boxJoint === 'pocket';
  const stretchers = plan.topStretchers;
  const topNames = stretchers ? ['Top stretcher, front', 'Top stretcher, back'] : ['Top'];
  const topWord = stretchers ? 'top stretchers' : 'top';
  const cubbies = plan.drawers.filter(d => d.open);
  const n = boxed.length;
  const pull = config.pull.enabled ? config.pull : null;
  const sized = (parts: ShelfPart[]): GuidePart[] =>
    parts.map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)} × ${f(p.thickness)}` }));
  const partsWhere = (prefix: string[]) => plan.parts.filter(p => prefix.some(x => p.name.startsWith(x)));

  const partitionNames = names(name => name.startsWith('Partition'));
  // An integrated toe kick's board and nailer go in with the case.
  const kickNames = names(name => name === 'Toe kick' || name === 'Kick nailer');
  const blindNames = plan.blind ? ['End side', ...(plan.blind.slideBottom !== null ? ['Slide panel'] : [])] : [];
  const caseNames = [...['Left side', 'Right side'].filter(n => !plan.blind || n !== (plan.blind.side === 'right' ? 'Right side' : 'Left side')), ...topNames, 'Bottom', ...blindNames, ...partitionNames, ...kickNames];
  const plinthNames = names(name => name.startsWith('Plinth'));
  const baseboardNames = names(name => name.startsWith('Baseboard'));
  const back = ['Back'];
  const supports = [...names(name => name.startsWith('Foot') || name.startsWith('Caster')), ...plinthNames];
  const slides = names(name => name.endsWith(' slide'));
  const boxes = names(name => / box /.test(name));
  // Drawer fronts with their Shaker panels or strips and their pulls.
  const fronts = unitSolids.filter(s => s.kind === 'drawer-front' || (s.kind === 'pin' && / front (knob|pull)/.test(s.name))).map(s => s.name);
  // Doors and what's behind them.
  const doorSlots = plan.drawers.filter(d => d.door);
  const doorLeaves = unitSolids.filter(s => s.kind === 'door' || (s.kind === 'pin' && / (knob|pull)( \d+)?$/.test(s.name) && !/ front /.test(s.name))).map(s => s.name);
  const trayNames = names(name => / tray \d+ /.test(name) || / (left|right) spacer$/.test(name));
  const everything = unitSolids.map(s => s.name);
  const insertNames = names(name => / (divider|marker rib) \d+$/.test(name) || name.endsWith('Gridfinity baseplate') || name.endsWith('tool board'));

  const steps: GuideStep[] = [];

  // 1 ── Overview
  const baseText = baseDescription(config, plan);
  steps.push({
    id: 'overview',
    title: 'What you’re building',
    summary: `A ${f(plan.overallWidth)} wide, ${f(plan.overallHeight)} tall, ${f(plan.overallDepth)} deep unit with ${n} drawer${n === 1 ? '' : 's'}, ${baseText}.`,
    instructions: [
      `The case is ${f(T)} plywood: full-height sides with the ${stretchers ? `bottom and two ${f(stretchers.width)} top stretchers (in place of a full top, under the countertop)` : 'top and bottom'} fitted between them, and a ${f(config.backThickness)} back ${plan.backJoint === 'screwed' ? 'fitted between the sides behind them, glued and screwed' : 'let into rabbets in the sides'}.`,
      `Each drawer is a ${f(b)} plywood box${pocketBox ? ' (butt joints, pocket-screwed)' : ''} riding on a pair of ${f(plan.slideLength)} ${plan.slide.undermount ? 'Blum TANDEM plus BLUMOTION under-mount' : 'LONTAN soft-close'} slides, with a ${f(T)} ${plan.frontInset > 0 ? 'inset front (flush with the case, like the ALEX)' : 'full-overlay front'} screwed on from inside.`,
      !pull ? 'The fronts have no finger pull — add knobs or pulls of your choice.'
        : pull.shape === 'handhole'
          ? `Instead of handles, each front has a ${f(pull.width)} × ${f(pull.depth)} hand hole just below its top edge, and the box front behind it is notched so your fingers can hook the front.`
          : `Instead of handles, each front has a ${pull.shape === 'arc' ? 'shallow arc' : pull.shape === 'wide' ? 'long slot' : 'rounded slot'} cut into its top edge — ${f(pullWidth(pull, boxed[0]?.front.width ?? 0))} wide and ${f(pull.depth)} deep — and the box front behind it is notched so your fingers can hook the front.`,
      plan.columns.length > 1
        ? `${plan.columns.length} columns of drawers (openings ${plan.columns.map(c => f(c.width)).join(', ')}) with ${f(T)} partitions between them; ${plan.columns.map(c => `column ${c.index + 1} has ${c.drawers.length}`).join(', ')}.`
        : `Fronts are ${boxed.map(d => f(d.front.height)).join(', ')} tall (top to bottom), with ${f(config.gap)} gaps.`,
      ...(cubbies.length ? [`${cubbies.length === 1 ? 'One position is an open cubby' : `${cubbies.length} positions are open cubbies`} (${cubbies.map(d => d.label.toLowerCase()).join(', ')}), with a fixed shelf for a floor where it isn’t at the bottom.`] : []),
      ...(plan.countertop ? [`A ${plan.countertop.material === 'butcher' ? 'butcher-block' : 'plywood'} countertop goes on top: ${f(plan.countertop.x1 - plan.countertop.x0)} × ${f(plan.countertop.z1 - plan.countertop.z0)}, its surface ${f(plan.countertop.y1)} off the floor.`] : []),
      ...(plan.desk ? [`${plan.unitCount === 2 ? 'Two units go' : 'The unit goes'} under a ${f(plan.desk.width)} × ${f(plan.desk.depth)} desk top, ${f(plan.desk.height)} off the floor.`] : []),
      ...(run ? [`A ${f(run.width)} wall run: build this cabinet ${run.cabinetCount} time${run.cabinetCount === 1 ? '' : 's'}${run.sections.some(x => x.mirror) ? ' (mirrored ones hinge their doors the other way)' : ''}${bk ? ', each with its bookcase' : ''}, then set them along the wall${run.sections.some(x => x.kind === 'desk') ? ' with desk gaps between' : ''} under one countertop. The steps below build one; repeat them for the rest.`] : []),
    ],
    parts: [],
    tips: [
      `Read every step before cutting${config.base === 'feet' ? ': the T-nuts are much easier to fit on a loose panel' : ''}.`,
      'Make the shop jigs before you need them: their own step lists every piece, and each later step names the jigs it uses.',
    ],
    cautions: [
      'Buy the plywood and slides first, then measure the sheets with calipers. If they aren’t the thickness in the design, enter the real one and print again: widths, rabbets and grooves all follow from it.',
      ...(plan.unitCount > 1 ? ['The steps show one unit; the cut list has the parts for both. Build them side by side so they match.'] : []),
    ],
    scene: { view: 'front', visible: everything, highlight: [] },
  });

  // 2 ── Sheet layouts, one step per plywood thickness
  for (const group of planSheetsByThickness(sheetParts(plan.parts), units)) {
    const count = group.sheets.layouts.length;
    steps.push({
      id: `sheets-${group.thickness}`,
      title: `Lay out the ${f(group.thickness)} sheet${count === 1 ? '' : 's'}`,
      summary: `${count} sheet${count === 1 ? '' : 's'} of ${group.sheets.sheetSize} ${f(group.thickness)} plywood, ${group.sheets.kerf} kerf, about ${group.sheets.yieldPercent.toFixed(0)}% used.`,
      instructions: [
        'The grain runs left to right in every drawing. Rip the sheet into the strips shown, full length, then crosscut each strip into its parts.',
        'Mark the strips and parts in pencil first, and check them against the cut list, so a mistake costs a line and not a part.',
      ],
      parts: [],
      tips: [],
      cautions: group.sheets.unplaced.length ? [`${group.sheets.unplaced.length} part(s) don’t fit a full sheet; check the cut list.`] : [],
      scene: null,
      sheets: group.sheets,
    });
  }

  // 3 ── Cut
  const solidParts = plan.parts.filter(p => p.material === 'solid' && p.name.startsWith('Countertop'));
  const rows = plan.columns.length > 1 && plan.columns.every(c => c.drawers.length === plan.columns[0].drawers.length);
  steps.push({
    id: 'cut',
    title: 'Cut every part to size',
    summary: `${sheetParts(plan.parts).reduce((s, p) => s + p.qty, 0)} plywood pieces${solidParts.length ? `. Leave the ${solidParts.map(p => p.name.replace(/ \(.*/, '').toLowerCase()).join(' and ')} until its own step` : ''}.`,
    instructions: [
      'Rip to width first, then crosscut to length. In every size here the first number is the length, along the grain.',
      'Cut each group of identical parts with one fence setting so they match exactly — box sides especially.',
      'Label every piece in pencil with its drawer number and which face goes inside.',
      plan.banding ? `Banded parts are already ${bandMm(plan.banding.thickness)} short on each banded edge, so they finish at size. Cut them as listed; don’t take the banding off again.` : 'All sizes are finished sizes.',
    ],
    parts: sized(plan.parts.filter(p => !solidParts.includes(p))),
    tips: [rows
      ? `For grain that runs across the whole unit, cut each row of ${plan.columns.length} fronts side by side from one strip and number them left to right. This can take an extra strip; the sheet layout packs them tighter.`
      : 'For matching grain, cut neighbouring fronts from the same strip and number them as they come off the saw.'],
    cautions: [],
    scene: { view: 'exploded', visible: everything, highlight: [] },
  });

  // 3a ── Shop jigs: every piece to cut, how, and where it's used
  const cuts = jigCuts(drawerJigs(plan, config, f), plan, config);
  if (cuts.length) {
    const pieces = cuts.flatMap(j => j.pieces);
    const stocks = [...new Set(pieces.map(p => p.thickness))].sort((a, z) => z - a);
    const stockLine = (t: number) => {
      const own = sheetParts(plan.parts).filter(p => Math.abs(p.thickness - t) < 1e-6);
      const jigParts = pieces.filter(p => Math.abs(p.thickness - t) < 1e-6).map((p): ShelfPart => ({ name: p.name, qty: p.qty, length: p.length, width: p.width, thickness: t, material: 'plywood' }));
      const area = jigParts.reduce((a, p) => a + p.length * p.width * p.qty, 0) / 144;
      if (area < 0.5) return `${f(t)}: small scraps are enough.`;
      if (!own.length) return `${f(t)}: about ${Math.ceil(area * 1.25)} sq ft of MDF or plywood. The cabinet has no parts this thick, so buy a small panel.`;
      const sheets = planPartSheets(own, t, units);
      const before = sheets.layouts.length;
      const extra = extraSheetsFor(sheets, jigParts, t, units);
      return extra > 0
        ? `${f(t)}: these don’t all fit in the offcuts. Allow ${extra} more sheet${extra === 1 ? '' : 's'}, or use scrap you have.`
        : `${f(t)}: they all fit in the offcuts of the cabinet’s ${before === 1 ? 'sheet' : `${before} sheets`}.`;
    };
    steps.push({
      id: 'jigs',
      title: 'Make the shop jigs',
      summary: `${cuts.length} jigs, sized for this design. Shaped ones are cut on the CNC; plain blocks and spacers on the saw.`,
      instructions: [
        `CNC: ${cuts.filter(j => j.pieces[0].cut === 'cnc').map(j => j.name.charAt(0).toLowerCase() + j.name.slice(1)).join(', ')}. Download each file from Shop jigs in the CNC section.`,
        `Saw: ${cuts.filter(j => j.pieces[0].cut === 'saw').map(j => j.name.charAt(0).toLowerCase() + j.name.slice(1)).join(', ')}, and the fence strips. Plain rectangles.`,
        'Glue each fence strip on along the blue line in its drawing, and let it dry before you use the jig.',
        'Measure each jig against the size below, write its name on it, and check every right angle with a square. A wrong jig repeats its error on every part.',
        ...stocks.map(stockLine),
      ],
      parts: pieces.map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)} × ${f(p.thickness)}`, note: `${p.cut === 'cnc' ? 'CNC' : 'Saw'}${p.optional ? ' · optional' : ''} · ${p.usedIn.join('|')}` })),
      tips: ['The build packet’s Shop jigs section shows how each one is set up and used.'],
      cautions: [],
      scene: null,
      details: cuts.filter(j => j.pieces[0].cut === 'cnc').flatMap(j => [j.jig.face, ...(j.jig.extraFaces ?? [])]).map(face => ({
        title: `${face.piece}: ${f(face.length)} × ${f(face.width)}`,
        svg: partPicture(face, units),
        alt: `Outline of the ${face.piece.toLowerCase()}, ${f(face.length)} by ${f(face.width)}. ${face.orientation}`,
      })),
      minutes: 15 * cuts.length,
    });
  }

  // The integrated toe kick's notch in each side; its depth is on the plywood, before banding.
  const kick = plan.base?.kind === 'kick' ? plan.base : null;
  const notchLines = kick ? [
    `Cut the toe-kick notch out of the front bottom corner of each side: ${f(kick.setback - (plan.banding?.thickness ?? 0))} back from the front edge and ${f(plan.baseHeight - plan.sideBottom)} up from the bottom end${plan.banding ? ` (it becomes ${f(kick.setback)} once the edge is banded)` : ''}. Saw to the lines with a jigsaw, stay on the waste side at the corner, and sand flush. The CNC file has it already.`,
  ] : [];

  // 4 ── The case's own cuts: the rabbet (or groove) for the back in each side
  if (rabbet && caseUp?.scenes.cut) {
    const { kind, width, depth, behind } = rabbet;
    steps.push({
      id: 'case-joinery',
      title: `Cut the case ${kind}s${kick ? ' and toe-kick notches' : ''}`,
      summary: `One ${kind} in each case side, for the ${f(width)} back: ${f(width)} wide and ${f(depth)} deep, the full height of the side.`,
      instructions: [
        `Stand the two sides together as they’ll go in the case and mark each one: left or right, inside face, front edge and top. They’re a mirror-image pair, not two the same.`,
        kind === 'rabbet'
          ? `On each inside face, mark a line ${f(width)} in from the back edge, end to end. The rabbet takes away everything between the line and the edge, ${f(depth)} deep — half the thickness of the side.`
          : `On each inside face, mark two lines, ${f(behind)} and ${f(behind + width)} in from the back edge, end to end. The groove goes between them, ${f(depth)} deep — half the thickness of the side.`,
        kind === 'rabbet'
          ? `Table saw: fit a dado stack a little wider than ${f(width)}, bury it in a sacrificial fence so ${f(width)} shows, and raise it ${f(depth)}. Run each side inside face down with its back edge against the fence.`
          : `Table saw: set a dado stack ${f(width)} wide and ${f(depth)} high, with the fence ${f(behind)} from it. Run each side inside face down with its back edge against the fence.`,
        kind === 'rabbet'
          ? `Or with a router: a rabbeting bit with the bearing for ${f(width)}, in two or three passes down to ${f(depth)}.`
          : `Or with a router: a ${f(width)} straight bit against a clamped straightedge, in two or three passes down to ${f(depth)}.`,
        'Test on scrap first: an offcut of the back should drop in and sit flush, with no gap at the shoulder.',
        `The ${topWord}, bottom${plan.partitionXs.length ? ' and partitions' : ''} get no ${kind}: they stop short of the back edge, so the back passes behind them.`,
        ...notchLines,
      ],
      parts: sized(partsWhere(['Side', 'End side'])),
      tips: [`Lay the sides back edge to back edge before you cut: the two ${kind}s should ${kick ? 'meet in the middle, with the notches at the two outside corners of the same end' : 'face each other'}.`],
      cautions: ['Plywood backs run thin. Set the width from the real sheet, not its nominal size.'],
      scene: caseUp.scenes.cut,
      highlightCaption: `Back ${kind}s: a short length of each side, inside face up, back edge toward you`,
      highlightSwatch: 'groove',
      details: [sideLayoutDetail(plan, config, f)],
    });
  }
  if (caseUp) {
    steps.push({
      id: 'case-joints',
      title: 'Case joints up close',
      summary: rabbet
        ? `The top and bottom butt against the sides; the back sits in the ${rabbet.kind}s and covers their back edges.`
        : 'Every case joint is a glued and screwed butt joint; the back fits between the sides.',
      instructions: [
        rabbet
          ? `At the back, the ends of the ${topWord} and bottom stop level with the front of the ${rabbet.kind}, so the back lies flat against them and reaches ${f(rabbet.depth)} into each side.`
          : `At the back, the ${topWord} and bottom stop ${f(config.backThickness)} short, so the back fits behind them, between the sides.`,
        plan.baseHeight - plan.sideBottom > 0.01
          ? `At the bottom, the bottom panel’s lower face is ${f(plan.baseHeight - plan.sideBottom)} up from the end of the side.`
          : 'At the bottom, the bottom panel is flush with the ends of the sides.',
        plan.pocket ? 'Pocket screws only pull the joint together: glue the end grain too.' : `Drive the screws in the middle of the panel’s edge, ${f(T / 2)} from its face, or they’ll split the plies.`,
      ],
      parts: [],
      tips: ['Make this corner in scrap first, and keep it to check the real parts against.'],
      cautions: [],
      scene: caseUp.scenes.corner,
      highlightCaption: rabbet ? `The ${rabbet.kind}, with the back pulled out of it` : undefined,
      ...(rabbet ? { highlightSwatch: 'groove' as const } : {}),
      details: [caseJointDetail(plan, config, f)],
    });
  }

  // 4c ── Edge banding, after the notches and before anything is assembled or the pulls are cut
  if (plan.banding) {
    const thick = bandMm(plan.banding.thickness);
    steps.push({
      id: 'edge-banding',
      title: 'Band the edges',
      summary: 'The front edges of the case parts and all four edges of every drawer front, while they’re loose.',
      instructions: [
        `Case: band the front edge only of ${[stretchers ? 'the sides, the bottom' : 'the sides, the top, the bottom', ...(plan.partitionXs.length ? ['the partitions'] : [])].join(' and ')}${kick ? '. On the sides, band above the toe-kick notch' : ''}.`,
        ...(stretchers ? ['Band the front edge of one top stretcher too: it shows above the top drawers. Mark it as the front one.'] : []),
        'Fronts: band the two short edges first and trim them flush, then the two long edges over them.',
        'Trim the overhang flush on both faces and sand the corners lightly. Trim especially well where parts butt together.',
        `Check one of each: a side should now measure ${f(plan.caseDepth + plan.scribe)} front to back${boxed.length ? `, a front ${f(boxed[0].front.width)} × ${f(boxed[0].front.height)}` : ''}.`,
      ],
      parts: sized(partsWhere(['Side', 'Top', 'Bottom', 'Partition', 'Drawer front', 'Door'])).filter(p => !/^(Door shelf|Bottom spacer)/.test(p.name)),
      tips: ['Leave the drawer-box parts, the back and the toe kick bare.'],
      cautions: [`The parts were cut ${thick} short for this. Skip a banded edge and that part stays short.`],
      scene: { view: 'front', visible: [...caseNames, ...back], highlight: fronts },
      highlightCaption: 'Banded on all four edges',
      minutes: 30 + 6 * n,
    });
  }

  // 4a ── The drawer boxes' rabbets and grooves
  steps.push({
    id: 'joinery',
    title: pocketBox ? 'Cut the drawer bottom grooves' : 'Cut the drawer rabbets and grooves',
    summary: pocketBox
      ? 'A groove for every drawer bottom. The box corners are butt joints — nothing to cut there.'
      : 'Rabbets for each drawer’s front and back, and a groove for every drawer bottom.',
    instructions: [
      ...(pocketBox ? [] : [`Box sides: a ${f(b)} wide, ${f(b / 2)} deep rabbet across the inside face at each end, for the box front and back.`]),
      `All four box parts: a ${f(bottomGrooveWidth(config.bottomThickness))} groove (just wider than the ${f(config.bottomThickness)} bottom — test with an offcut), ${f(BOTTOM_GROOVE_DEPTH)} deep, ${f(BOTTOM_GROOVE_OFFSET)} up from the bottom edge, on the inside face. It runs the full length${pocketBox ? '; on the sides it shows at each end, where the drawer front and the case hide it' : ', through the rabbets on the sides'}.`,
      pocketBox
        ? 'Mark the inside face of every box part before you cut: the groove goes on that face, and the pocket holes (next step) on the other face of the fronts and backs.'
        : 'Mark the inside face of every box part before you cut: the rabbets and the groove all go on that face, and the sides come out as mirror-image pairs.',
      'Set everything up on scrap first (the next step shows the finished joint), then dry-fit one box before cutting the rest.',
    ],
    parts: sized(partsWhere(['Box side', 'Box front', 'Box back'])),
    tips: [
      'Cut the grooves on the table saw with the fence set once for every box part, so the bottoms all line up.',
      `Set the fence and blade height from the setup gauge: one step for each groove${pocketBox ? '' : ' and rabbet'} size.`,
    ],
    cautions: [],
    ...(detail
      ? {
        scene: detail.scenes.cut,
        highlightCaption: pocketBox ? 'Grooves' : 'Rabbets and grooves',
        highlightSwatch: 'groove' as const,
      }
      : { scene: { view: 'exploded' as const, visible: [...caseNames, ...back], highlight: boxes }, highlightCaption: 'Parts to machine' }),
  });

  // 4b ── The box joints up close: set up on scrap and test before cutting the real parts
  if (detail && pocketBox) {
    const perEnd = [...new Set(boxed.map(d => boxPocketsPerEnd(d.box.height)))].sort();
    steps.push({
      id: 'box-joints',
      title: 'Drill the box pocket holes',
      summary: `Every box corner is a butt joint: the box front and back fit between the sides, and pocket screws run from their outside faces into the sides.${plan.boxPocket ? ` ${plan.boxPocket.count} holes in all.` : ''}`,
      instructions: [
        `Set the pocket-hole jig and the drill’s stop collar for ${f(b)} stock.`,
        `Drill ${perEnd.join(' or ')} pocket hole${perEnd.length === 1 && perEnd[0] === 1 ? '' : 's'} in each end of every box front and back (by height: one under ${f(3.5)}, two up to ${f(8)}, three above), on the outside face — the face without the groove. Keep them at least ${f(3 / 4)} from the top and bottom edges and clear of the groove.`,
        `Groove: ${f(bottomGrooveWidth(config.bottomThickness))} wide, ${f(BOTTOM_GROOVE_DEPTH)} deep, its lower edge ${f(BOTTOM_GROOVE_OFFSET)} up from the bottom edge. Same fence setting for all four parts.`,
        `Try a corner on scrap of the box plywood first: a ${f(plan.boxPocket?.screw ?? 1)} screw must pull the joint tight without its point breaking through the side’s outside face.`,
      ],
      parts: sized(partsWhere(['Box front', 'Box back', 'Tray front'])),
      tips: ['The holes on the box front end up behind the drawer front, and the ones on the back face the case back — none show once the drawer is in.'],
      cautions: [`${f(b)} stock is thin for pocket screws: use ${f(plan.boxPocket?.screw ?? 1)} screws, set the clutch low, and stop as soon as the head seats.`],
      scene: detail.scenes.corner,
      highlightCaption: 'Pocket holes and groove',
      highlightSwatch: 'groove',
      details: [boxJointDetail(config, f)],
      minutes: Math.max(10, Math.round((plan.boxPocket?.count ?? 0) * 0.5)),
    });
  } else if (detail) {
    steps.push({
      id: 'box-joints',
      title: 'Box joints up close',
      summary: `Every box corner is a rabbet: the side is cut ${f(b / 2)} into its inside face for ${f(b)} at each end, and the box front or back fills it.`,
      instructions: [
        `Rabbet: blade (or router bit) ${f(b / 2)} high, cutting ${f(b)} wide — exactly the thickness of the box stock, so the end of the front finishes flush with the outside of the side.`,
        `Groove: ${f(bottomGrooveWidth(config.bottomThickness))} wide, ${f(BOTTOM_GROOVE_DEPTH)} deep, its lower edge ${f(BOTTOM_GROOVE_OFFSET)} up from the bottom edge. Same fence setting for all four parts.`,
        'Cut both on scrap of the box plywood and fit them together: the front should press in by hand, flush on the outside and at the top, with the grooves lined up.',
        'Adjust and re-test until the scrap corner is right, then cut the real parts.',
      ],
      parts: [],
      tips: ['Keep the scrap corner: it’s a set-up gauge for the next batch of boxes.'],
      cautions: ['Cut the rabbets with the part flat on the saw and the end against the fence or a stop — never trap a short offcut between blade and fence.'],
      scene: detail.scenes.corner,
      highlightCaption: 'The cuts',
      highlightSwatch: 'groove',
      details: [boxJointDetail(config, f)],
    });
  }

  // 5 ── Finger pulls
  if (pull) {
    const across = pullWidth(pull, boxed[0]?.front.width ?? 0);
    const R = pull.shape === 'arc' ? (pull.width ** 2 / 4 + pull.depth ** 2) / (2 * pull.depth) : 0;
    const notched = plan.drawers.filter(d => d.boxNotchDepth > 0);
    steps.push({
      id: 'pulls',
      title: pull.shape === 'handhole' ? 'Cut the hand holes' : 'Cut the finger pulls',
      summary: pull.shape === 'handhole'
        ? `A ${f(across)} × ${f(pull.depth)} hand hole centred ${f(HANDHOLE_TOP)} below the top edge of every front.`
        : `A ${f(across)} × ${f(pull.depth)} ${pull.shape === 'arc' ? 'arc' : 'slot'} centred on the top edge of every front.`,
      instructions: [
        pull.shape === 'arc'
          ? `Lay out the arc: mark the centre of the top edge, ${f(pull.width / 2)} each side of it, and ${f(pull.depth)} down. That’s a circle of ${f(R)} radius.`
          : pull.shape === 'alex'
            ? `Lay out the ALEX notch: mark the centre of the top edge and ${f(pull.width / 2)} each side of it. The bottom is flat, ${f(pull.depth)} down, across the middle ${f(pull.width * (1 - ALEX_TAPER))}, then curves smoothly up to meet the top edge at each end — trace the finger-pull template rather than drawing the curves by hand.`
          : pull.shape === 'handhole'
            ? `Lay out the hole: ${f(across)} wide and ${f(pull.depth)} tall with round ends, its top ${f(HANDHOLE_TOP)} below the top edge.`
            : `Lay out the slot: ${f(across)} wide, ${f(pull.depth)} deep, with rounded inside corners.`,
        'Use the finger-pull template: hook its fence over the front’s top edge, line its ends up with the front’s, and rout with a pattern bit so every front is identical.',
        notched.length
          ? `Notch the box fronts the same way, ${f(BOX_NOTCH_EXTRA / 2)} wider each side and ${f(FINGER_ROOM)} deeper than the pull, so your fingers reach behind the front. This one has its own template, used on the inside face.`
          : 'The box fronts sit low enough that they don’t need a notch.',
        'Round over the notch edges lightly and sand them smooth — this is the part you touch every day.',
      ],
      parts: sized(partsWhere(['Drawer front', 'Box front'])),
      tips: ['A 1/8″ round-over on the outside edge of the notch makes it far nicer to grab.'],
      cautions: ['Rout the curve with the bit cutting downhill on the grain to avoid tear-out at the ends.'],
      scene: { view: 'front', visible: [...caseNames, ...back, ...slides, ...boxes], highlight: fronts },
      highlightCaption: 'Fronts with the finger pull',
    });
  }

  // 5a ── Screw holes for the drawer fronts, while the box fronts are loose: the template can't fit in a finished box
  if (n) {
    steps.push({
      id: 'front-screws',
      title: 'Drill the box fronts for the drawer-front screws',
      summary: 'Four oversize holes in each loose box front. The template doesn’t fit once a box is glued up.',
      instructions: [
        'Lay the box front inside face up on scrap, hook the screw template’s fence over its top edge and line up the ends.',
        `Clamp it and drill all four ${f(3 / 8)} holes right through. Repeat on every box front.`,
      ],
      parts: sized(partsWhere(['Box front'])),
      tips: [`The holes are bigger than the screws on purpose: they let each front shift about ${f(1 / 16)} while you even the gaps.`],
      cautions: ['Drill the box fronts only, never the drawer fronts.'],
      scene: { view: 'exploded', visible: [], highlight: names(name => / box front$/.test(name)) },
      highlightCaption: 'Box fronts to drill',
      minutes: 3 * n,
    });
  }

  // 6 ── T-nuts (feet), before the case goes together
  if (config.base === 'feet') {
    const spots = supportPositions(plan, config).map(([x, z]) => `${f(x - T + FOOT_SIZE / 2)} from the left end, ${f(z + FOOT_SIZE / 2)} from the front`);
    steps.push({
      id: 'tnuts',
      title: 'Fit the T-nuts for the leveling feet',
      summary: `${plan.supports} T-nuts in the bottom panel, before it goes into the case.`,
      instructions: [
        `Drill a ${f(TNUT_HOLE)} hole straight through the bottom at each spot: ${spots.join('; ')}.`,
        'Tap each T-nut in from the top face until its prongs bite flush, then thread a foot in from below to check.',
      ],
      parts: sized(partsWhere(['Bottom'])),
      tips: ['The T-nut drilling template (shop jigs) hooks on a corner of the bottom and flips for each corner; a drill press keeps the holes square.'],
      cautions: T < 0.6 ? [`Glue a ${f(3 / 4)} block under the bottom at each foot first — ${f(T)} is thin for a T-nut.`] : [],
      scene: { view: 'exploded', visible: [], highlight: ['Bottom'] },
    });
  }

  // 6a ── Dados for fixed shelves behind doors, while the panels lie flat
  const fixedDoors = doorSlots.filter(d => d.door!.shelfYs.length && d.door!.shelfJoint !== 'pins');
  const dadoDoors = fixedDoors.filter(d => d.door!.shelfJoint === 'dado');
  const shelfMarks = (d: typeof doorSlots[number]) => d.door!.shelfYs.map(y => f(y - plan.sideBottom)).join(', ');
  // Open cubbies and door openings whose floor shelf sits in dados.
  const dadoCubbies = plan.drawers.filter(d => d.open && d.shelfY !== null && d.shelfJoint === 'dado');
  const onPartition = plan.partitionXs.length ? ` (${f(panelTop(plan, T))} less on a partition)` : '';
  if (dadoDoors.length || dadoCubbies.length) {
    const dd = doorShelfDadoDepth(T);
    const widths = [...new Set([...dadoDoors.map(d => d.door!.shelfThickness), ...dadoCubbies.map(d => d.shelfThickness)])].map(f).join(' or ');
    const what = [dadoDoors.length ? `the fixed shelves behind ${dadoDoors.length === 1 ? 'the door' : `${dadoDoors.length} doors`}` : '', dadoCubbies.length ? `${dadoCubbies.length === 1 ? 'a floor shelf' : `${dadoCubbies.length} floor shelves`}` : ''].filter(Boolean).join(' and ');
    steps.push({
      id: 'door-shelf-dados',
      title: dadoDoors.length && !dadoCubbies.length ? 'Cut the shelf dados behind the doors' : 'Cut the shelf dados',
      summary: `${widths} wide, ${f(dd)} deep, for ${what}.`,
      instructions: [
        ...dadoDoors.map(d => `${d.label}: on both sides of its opening, the dados’ bottom edges ${shelfMarks(d)} up from the side’s bottom edge${onPartition}, from ${f(plan.frontInset)} behind the front edge to the back.`),
        ...dadoCubbies.map(d => `${d.label}: on both sides of its opening, a dado for its floor shelf, bottom edge ${f(d.shelfY! - plan.sideBottom)} up from the side’s bottom edge${onPartition}, front to back.`),
        'Clamp mirror-image panels together and mark across both so the shelves come out level; cut a test dado in scrap first.',
      ],
      parts: sized(partsWhere([...(dadoDoors.length ? ['Door shelf'] : []), ...(dadoCubbies.some(d => !d.door) ? ['Cubby shelf'] : []), ...(dadoCubbies.some(d => d.door) ? ['Fixed shelf under door'] : [])])),
      tips: ['The CNC files cut every dado; a router with a straightedge and a stop block works by hand.'],
      cautions: [],
      scene: { view: 'exploded', visible: [], highlight: ['Left side', 'Right side', ...partitionNames] },
      minutes: 15 * (dadoDoors.length + dadoCubbies.length),
    });
  }

  // 6b ── Shelf-pin holes behind doors, before the case goes together
  const pinned = doorSlots.filter(d => d.door!.pinYs.length);
  if (pinned.length) {
    steps.push({
      id: 'door-pins',
      title: 'Drill the shelf-pin holes',
      summary: `${f(PIN_HOLE)} holes, ${f(PIN_DEPTH)} deep, every ${f(PIN_SPACING)}, behind ${pinned.length === 1 ? 'the door' : `${pinned.length} doors`}.`,
      instructions: [
        ...pinned.map(d => `${d.label}: two columns (${f(plan.frontInset + PIN_INSET)} from the front edge and ${f(PIN_INSET)} from the back of the opening) on both sides of its opening, from ${f(d.door!.pinYs[0] - plan.sideBottom)} to ${f(d.door!.pinYs[d.door!.pinYs.length - 1] - plan.sideBottom)} up from the side’s bottom edge${plan.partitionXs.length ? ` (${f(panelTop(plan, T))} less on a partition)` : ''}.`),
        `Set a stop collar at ${f(PIN_DEPTH)} so no hole breaks through; on a partition drilled from both faces, shift one face’s holes half a step.`,
      ],
      parts: [],
      tips: ['A pegboard offcut or a shelf-pin jig keeps every row in line; the CNC files mark every hole.'],
      cautions: [],
      scene: { view: 'exploded', visible: [], highlight: ['Left side', 'Right side', ...partitionNames] },
      minutes: 20 * pinned.length,
    });
  }

  // 7 ── Case, standing on its front edges and built from one side to the other
  const firstSide = caseUp?.first ?? 'left side';
  const secondSide = caseUp?.second ?? 'right side';
  const atBack = rabbet ? `level with the front of the ${rabbet.kind}` : `${f(config.backThickness + plan.cleatGap + plan.scribe)} short of the back edge, to leave room for the back`;
  const endFixing = plan.pocket
    ? `glue, clamp it flush and drive ${f(plan.pocket.screw)} pocket screws`
    : `glue, clamp it flush, then drive ${stretchers ? 'four screws through the side into the bottom and two into each stretcher' : 'four screws through the side into each panel'}`;
  const upBy = plan.baseHeight - plan.sideBottom;
  steps.push({
    id: 'case-side',
    title: `Case: ${topWord} and bottom onto the ${firstSide}`,
    summary: `Fix the ${topWord} and bottom to the ${firstSide}. Build the case front edges down on a flat floor: the fronts come out flush by themselves, and the ${rabbet ? `${rabbet.kind}s face` : 'back faces'} up where you can see ${rabbet ? 'them' : 'it'}.`,
    instructions: [
      ...(rabbet && caseUp?.scenes.cut ? [] : notchLines),
      ...(stretchers ? [`There’s no full top under the countertop: two ${f(stretchers.width)} stretchers lie flat at the top end, their top faces flush with the top ends of the sides — one flush with the front edges, the other tight against ${plan.backJoint === 'rabbet' ? 'the rabbet' : 'where the back goes'}.`] : []),
      `Mark both sides together, inside faces up: the ${topWord} flush with the top end; the bottom’s lower face ${upBy > 0.01 ? `${f(upBy)} up from the bottom end${plan.base?.kind === 'kick' ? ' (just above the toe-kick notch)' : ''}` : 'flush with the bottom end'}. Square the lines across.`,
      ...(plan.pocket ? [stretchers
        ? `Drill the pocket holes: ${plan.pocket.perEnd} in each end of the bottom (on its bottom face) and ${plan.pocket.stretcherPerEnd ?? 2} in each end of each stretcher (on its top face, under the countertop).`
        : `Drill the pocket holes in the ends of the top and bottom: ${plan.pocket.perEnd} per end, on the underside of the top and the bottom face of the bottom.`]
        : [`Drill clearance holes through the sides along the middle of each marked band (${f(T / 2)} from the line) and countersink them from outside.${kick ? ' Do the same for the toe kick and nailer, two each per side.' : ''}`,
          ...(plan.partitionXs.length ? [`Mark the partitions across the ${topWord} and bottom now too, ${plan.partitionXs.map(x => `${f(x - T)} to ${f(x)}`).join(' and ')} from the ${firstSide}, and drill clearance holes down the middle of each band.`] : [])]),
      'Dry-fit the whole case with clamps before any glue. Fix whatever doesn’t close now.',
      `Cover the floor with cardboard, then stand the ${firstSide} and the bottom on their front edges, the bottom’s end on its line. Its back edge should come ${atBack}.`,
      ...(stretchers ? [`The front stretcher lies on the floor; hold the back one up, ${atBack}, on two scrap blocks ${f(plan.interiorDepth - stretchers.width)} long.`] : []),
      `One panel at a time: ${endFixing}. Do the same with the ${topWord}, checking each with a square.`,
      ...(plan.blind ? [
        `This is a blind corner cabinet: the top, bottom and toe kick run ${f(plan.blind.width)} past the opening on the ${plan.blind.side}, and the end side closes that end — there’s no side between the opening and the blind space.`,
        ...(plan.blind.slideBottom !== null ? [`Hang the slide panel where the ${plan.blind.side} side of the opening would be: screw down through the top into its top edge, square to the front, and fix its back edge to a cleat on the back once the back is on. It stops ${f(plan.blind.slideBottom - plan.sideBottom)} above the side’s bottom edge, so the door opening below runs straight into the corner.`] : []),
      ] : []),
    ],
    parts: sized(partsWhere([...(plan.blind ? ['Side', 'End side'] : ['Side']), 'Top', 'Bottom'])),
    tips: ['Clamp a clamping square inside each corner to hold it at 90° while you screw.'],
    cautions: rabbet ? [`Keep glue out of the ${rabbet.kind}: a dried bead there stops the back seating.`] : [],
    scene: caseUp?.scenes.side ?? { view: 'front', visible: [], highlight: caseNames },
    ...(rabbet ? {} : { details: [sideLayoutDetail(plan, config, f)] }),
    minutes: 40 * Math.max(1, plan.unitCount),
  });

  if (caseUp?.scenes.inside) {
    const inner = [plan.partitionXs.length ? `partition${plan.partitionXs.length > 1 ? 's' : ''}` : '',
      cubbies.some(d => d.shelfY !== null) || fixedDoors.length ? 'fixed shelves' : '',
      plan.base?.kind === 'kick' ? 'toe kick' : ''].filter(Boolean);
    steps.push({
      id: 'case-inside',
      title: `Case: fit the ${inner.length > 1 ? `${inner.slice(0, -1).join(', ')} and ${inner[inner.length - 1]}` : inner[0] ?? 'inside parts'}`,
      summary: `Everything between the sides goes in now, while the ${secondSide} is off and you can reach.`,
      instructions: [
      ...(cubbies.some(d => d.shelfY !== null && d.shelfJoint === 'butt') ? [
        `Fix the cubby shelves: ${cubbies.filter(d => d.shelfY !== null && d.shelfJoint === 'butt').map(d => `${d.label.toLowerCase()}’s, its top ${f(d.shelfY! + d.shelfThickness - plan.sideBottom)} up from the bottom edge of the side`).join('; ')}. Glue and screw through the sides into their ends.`,
      ] : []),
      ...(dadoCubbies.length ? [
        `Glue the ${dadoCubbies.every(d => d.door) ? 'fixed shel' : dadoCubbies.every(d => !d.door) ? 'cubby shel' : 'floor shel'}${dadoCubbies.length === 1 ? 'f' : 'ves'} into ${dadoCubbies.length === 1 ? 'its' : 'their'} dados as the sides go on, front edges flush.`,
      ] : []),
      ...(plan.partitionXs.length ? [
        `Stand the partition${plan.partitionXs.length > 1 ? 's' : ''} between the ${topWord} and bottom at ${plan.partitionXs.map(x => f(x - T)).join(' and ')} from the inside of the ${firstSide}, front edges flush; ${plan.pocket ? `glue, clamp and drive pocket screws from the partition’s ends into the ${topWord} and bottom.` : `glue, then drive ${stretchers ? 'four screws through the bottom and two through each stretcher' : 'four screws through the top and four through the bottom'} into each.`}`,
      ] : []),
      ...(plan.base?.kind === 'kick' ? [
        `Under the bottom, glue and screw the toe kick between the sides ${f(plan.base.setback)} back from the front edge (its face lines up with the back of the notches), and the kick nailer at the back. Drive two screws through the ${firstSide} into each, and a few down through the bottom.`,
      ] : []),
      ...fixedDoors.map(d => (d.door!.shelfJoint === 'dado'
        ? `${d.label}: glue the shelf${d.door!.shelfYs.length === 1 ? '' : 'ves'} into the dados as the sides go on, front edges flush with the opening.`
        : `${d.label}: mark the shelf line${d.door!.shelfYs.length === 1 ? '' : 's'} ${shelfMarks(d)} up from the side’s bottom edge on both sides of the opening, then glue and drive three screws through the side${plan.partitionXs.length ? ' or partition' : ''} into each shelf end (pre-drill and countersink).`)),
        `Everything that meets the ${secondSide} must end level with the ends of the ${topWord} and bottom: hold a straightedge across them to check.`,
      ],
      parts: sized(partsWhere(['Partition', 'Slide panel', 'Toe kick', 'Kick nailer', 'Cubby shelf', 'Fixed shelf under door', ...(fixedDoors.length ? ['Door shelf'] : [])])),
      tips: plan.partitionXs.length ? ['Set the partition spacers between the side and each partition (or the partition before it), one near the floor and one near the back, so every opening is its exact width.'] : [],
      cautions: [],
      scene: caseUp.scenes.inside,
      minutes: (15 * plan.partitionXs.length + 10 * cubbies.length + (plan.base?.kind === 'kick' ? 15 : 0) + 10) * Math.max(1, plan.unitCount),
    });
  }

  if (caseUp) {
    steps.push({
      id: 'case-close',
      title: `Case: close it with the ${secondSide}`,
      summary: `The ${secondSide} goes on last, inside face in${rabbet ? `, its ${rabbet.kind} at the same edge as the other one` : ''}.`,
      instructions: [
        `Glue the ends of the ${topWord} and bottom${caseUp.scenes.inside ? ', and any other end that meets this side' : ''}.`,
        `Stand the ${secondSide} on its front edge and bring it up against the ends, marked inside face in. ${rabbet ? `Check the two ${rabbet.kind}s face each other across the back.` : 'Check the back edges line up.'}`,
        `Line each part up with its mark and flush at the front, clamp, then ${plan.pocket ? `drive the ${f(plan.pocket.screw)} pocket screws` : `drive ${stretchers ? 'four screws into the bottom and two into each stretcher' : 'four screws into each panel'}${kick ? ', and two into each end of the toe kick and nailer' : ''}`}, working from the front edge to the back.`,
      ],
      parts: sized(partsWhere([plan.blind && secondSide === 'end side' ? 'End side' : 'Side'])).map(p => ({ ...p, qty: 1 })),
      tips: ['A helper makes this much easier on a wide case: one holds the side upright, the other lines up the panels.'],
      cautions: [],
      scene: caseUp.scenes.close,
      minutes: 20 * Math.max(1, plan.unitCount),
    });
  }

  const diagonal = Math.hypot(plan.blind ? plan.blind.totalWidth : plan.overallWidth, plan.overallHeight - plan.baseHeight);
  steps.push({
    id: 'case',
    title: 'Case: stand it up and square it',
    summary: 'Do this before the glue sets: an out-of-square case means drawers that never line up.',
    instructions: [
      'Stand the case up on a flat surface.',
      `Measure both diagonals across the front, from the outside top corners to the outside corners at the bottom panel. They must match: ${f(diagonal)} each.`,
      'If one is longer, squeeze the case across that diagonal with a clamp until they agree.',
      'Wipe off the squeeze-out inside the case, where the slides and the back go, and leave the clamps on until the glue sets.',
    ],
    parts: [],
    tips: ['Set the back in place dry while the glue sets: it holds the case square for you.'],
    cautions: [],
    scene: caseUp?.scenes.square ?? { view: 'front', visible: caseNames, highlight: [] },
    ...(rabbet ? { highlightCaption: `Back ${rabbet.kind}s` } : {}),
  });

  // 8 ── Back
  steps.push({
    id: 'back',
    title: 'Fit the back',
    summary: 'The back squares the case, so it goes on before the slides.',
    instructions: [
      'Lay the case face down on the cardboard again. Check the diagonals once more.',
      ...(plan.backJoint === 'rabbet'
        ? [
          `Clean any dried glue out of the ${rabbet!.kind}s and try the back dry: it should sit tight against the ${stretchers ? 'back stretcher' : 'top'} and bottom.`,
          rabbet!.kind === 'rabbet'
            ? `Glue the rabbets and the back edges of the ${stretchers ? 'back stretcher' : 'top'}, bottom${plan.partitionXs.length ? ' and partitions' : ''}, and lay the back in, flush with the back edges of the sides.`
            : `Glue the grooves and the back edges of the ${stretchers ? 'back stretcher' : 'top'}, bottom${plan.partitionXs.length ? ' and partitions' : ''}, and slide the back down the grooves from the top end.`,
          `Push the case square to the back’s corners, then brad it every 6″ into the ${stretchers ? 'back stretcher' : 'top'}, bottom${plan.partitionXs.length ? ', partitions' : ''}${rabbet!.kind === 'rabbet' ? ' and the sides — angle those slightly outward so they don’t break through inside the case' : ''}.`,
        ]
        : [
          `Glue the back edges of the ${stretchers ? 'back stretcher' : 'top'}, bottom${plan.partitionXs.length ? ' and partitions' : ''}, and drop the back in between the sides${plan.cleatGap > 0 ? `, ${f(plan.cleatGap)} in from their back edges` : ', flush with their back edges'}.`,
          `Screw through the back into the ${stretchers ? 'back stretcher' : 'top'}, bottom${plan.partitionXs.length ? ' and partitions' : ''} every 8″, and through each side into the back’s edges every 8″ — pre-drill and countersink, ${f(T / 2)} from the edge.`,
        ]),
    ],
    parts: sized(partsWhere(['Back'])),
    tips: [],
    cautions: [],
    scene: caseUp?.scenes.back ?? { view: 'back', visible: caseNames, highlight: back },
    ...(rabbet ? { highlightCaption: `The back, going into its ${rabbet.kind}s` } : {}),
  });

  // 8a ── Blind panel, once the back has squared the case
  if (plan.blind) {
    steps.push({
      id: 'blind-panel',
      title: 'Close the blind side',
      summary: `A ${f(plan.blind.panel.x1 - plan.blind.panel.x0)} blind panel across the front of the corner side.`,
      instructions: [
        plan.blind.panel.z0 >= 0
          ? 'Fit the blind panel between the top and bottom, flush with the case front, from the opening to the end side; glue and screw through the top, bottom and end side into it.'
          : 'Glue and screw the blind panel over the front of the blind side, from the opening to the end side, flush at the top and bottom.',
        `In place, butt the next cabinet against the blind panel with a filler of about ${f(3)} at the opening, so this cabinet’s door and drawers clear that cabinet’s pulls.`,
      ],
      parts: sized(partsWhere(['Blind panel'])),
      tips: ['The blind panel is hidden behind the next cabinet — use an offcut, but keep its front edge flush so the filler sits tight.'],
      cautions: [],
      scene: { view: 'front', visible: [...caseNames, ...back], highlight: ['Blind panel'] },
    });
  }

  // 8b ── Plinth: built, levelled in place, and the case set on it
  if (plan.base && plan.base.kind !== 'kick') {
    const bp = plan.base;
    const stretchers = bp.plinthXs.length - 2;
    steps.push({
      id: 'plinth',
      title: bp.kind === 'flush' ? 'Build the base and set the case on it' : 'Build the toe-kick plinth and set the case on it',
      summary: `A ${f(bp.height)} tall plywood frame${bp.setback > 0 ? `, its front ${f(bp.setback)} back from the case front` : ', flush with the case all round'}.`,
      instructions: [
        `Glue and screw the front and back rails to the ends${stretchers > 0 ? ` and ${stretchers} stretcher${stretchers === 1 ? '' : 's'} (evenly spaced)` : ''}: two screws through the rail into each.`,
        'Check the diagonals match, then let it set.',
        'Put it where the unit will stand and level it both ways with shims under the rails; snap off the shims flush.',
        `Lift the case on${bp.setback > 0 ? `, front edge ${f(bp.setback)} ahead of the plinth front` : ', flush at the front and sides'}${bp.sideSetbacks.some(x => x > 0) ? ` and ${f(bp.setback)} past the plinth on the ${bp.sideSetbacks[0] > 0 && bp.sideSetbacks[1] > 0 ? 'exposed ends' : bp.sideSetbacks[0] > 0 ? 'left' : 'right'}` : ''}. Screw down through the bottom into the rails, two per rail.`,
      ],
      parts: sized(partsWhere(['Plinth'])),
      tips: ['Level the plinth, not the cabinet: once it’s true the case sits square and the drawers run straight.'],
      cautions: ['Use screws shorter than the bottom plus the rail so they don’t come through.'],
      scene: { view: 'front', visible: [...caseNames, ...back], highlight: plinthNames },
    });
  }

  // 9 ── Casters, once the case is rigid
  if (config.base === 'casters') {
    steps.push({
      id: 'casters',
      title: 'Mount the casters',
      summary: `${plan.supports} plate casters under the bottom, ${f(1.5)} in from the edges.`,
      instructions: [
        'With the case on its back, place each caster plate square to the corner and mark the screw holes.',
        'Pre-drill and screw them on. Put the locking casters at the front.',
      ],
      parts: [],
      tips: [],
      cautions: [`Use screws shorter than ${f(T)} so they don’t come through the bottom.`],
      scene: { view: 'front', visible: [...caseNames, ...back], highlight: supports },
    });
  }

  // 10 ── Slides in the case
  steps.push({
    id: 'slides',
    title: 'Mount the slides in the case',
    summary: `${slideCounts(plan, f)}, ${plan.frontInset > 0 ? `front ends ${f(plan.frontInset)} back from the case front (room for the inset fronts)` : 'front ends flush with the front edge of the case'}.`,
    instructions: plan.slide.undermount ? [
      'Under-mount slides screw to the inside face of the case side (or partition) with their front end set back from the case front. Use the Blum slide’s own template or a spacer block so every slide is level and square.',
      ...slideMarkLines(plan, T, f),
      plan.frontInset > 0
        ? `Set each slide’s front end ${f(plan.frontInset)} back from the case front, with the cabinet member screwed through its slotted holes first so you can adjust.`
        : 'Set each slide’s front end flush with the case front, screwed through its slotted holes first so you can adjust.',
      'Clip the locking devices onto the drawer boxes in the next steps; the slides themselves stay in the case.',
    ] : [
      'Pull each slide apart: extend it fully and press the release lever to take off the drawer member.',
      'Stand the bottom pair of slide spacer blocks on the bottom panel, one near the front and one near the back, and rest the cabinet member on them.',
      plan.frontInset > 0
        ? `Push its front end against the slide setback block, ${f(plan.frontInset)} back from the case front, and screw it on.`
        : 'Bring its front end flush with the case front and screw it on.',
      'Stand the next pair of blocks on that slide and carry on up. Do one face of the opening, then the other.',
      ...slideMarkLines(plan, T, f).map(line => `To check: ${line.charAt(0).toLowerCase()}${line.slice(1)}`),
    ],
    parts: [],
    tips: [
      ...(plan.frontInset > 0 || plan.slide.undermount ? [] : ['Clamp the slide front stop across the front edge so every slide butts against it and ends up flush.']),
      'The CNC files draw the slide lines on the sides and partitions if you cut the case on a CNC.',
    ],
    cautions: [`Slides need exactly ${f(plan.slide.clearance)} each side; a box that’s too wide binds, too narrow and the slides won’t engage.`,
      ...(plan.partitionXs.length && !plan.slide.undermount ? [`On a partition the slides sit back to back. Use different screw holes on the second face, and screws no longer than ${f(Math.floor((T - 1 / 8) * 8) / 8)}, so they don’t meet or come through.`] : [])],
    scene: { view: 'front', visible: [...caseNames, ...back, ...supports], highlight: slides },
  });

  // 11 ── Boxes: the first one step by step, up close, then the rest the same way
  const total = n * plan.unitCount;
  const widths = [...new Set(boxed.map(d => f(d.box.width)))].join(' or ');
  if (detail) {
    const d = detail.drawer;
    const same = detail.sameAs.length === boxed.length ? 'every drawer is the same' : detail.sameAs.join(', ');
    const notch = d.boxNotchDepth > 0 ? ' — the notched one goes at the front' : '';
    steps.push({
      id: 'box-glue',
      title: 'First box: front and back into a side',
      summary: `Shown up close: the ${f(d.box.width)} × ${f(d.box.height)} × ${f(d.box.depth)} box (${same}). Lay the left side inside face up.`,
      instructions: pocketBox ? [
        `Glue the ends of the box front and back${notch}.`,
        'Stand the front and back on the side, flush with its ends, pocket holes facing out (away from the inside of the box), grooves facing in and lined up with the side’s groove, top edges flush.',
        `Clamp each one down so it can’t creep, then drive ${f(plan.boxPocket?.screw ?? 1)} pocket screws through it into the side (${boxPocketsPerEnd(d.box.height)} per corner).`,
      ] : [
        `Glue the rabbets and the ends of the box front and back${notch}.`,
        'Stand the front and back in the side’s rabbets, grooves facing in and lined up with the side’s groove, top edges flush.',
        `Brad through the side into each end (three per corner), ${f(b / 2)} in from the end so the nails land in the middle of the front and back.`,
      ],
      parts: [],
      tips: [pocketBox ? 'A butt joint slides as the screw bites: clamp across the joint (a right-angle clamp is ideal) before driving, and keep glue out of the grooves.' : 'Glue only the rabbets and the end grain — keep it out of the grooves or the bottom won’t slide in.'],
      cautions: [],
      scene: detail.scenes.glue,
      minutes: 8,
    });
    steps.push({
      id: 'box-bottom',
      title: 'First box: slide in the bottom',
      summary: 'The bottom slides in from the open side, riding in the grooves of the front, back and side.',
      instructions: [
        'Run a thin bead of glue in the grooves.',
        `Slide the bottom in until it bottoms out in the side’s groove. It’s ${f(1 / 32)} short of the groove floor each way, so it won’t hold the box open.`,
        'Its last edge stays standing out past the front and back: the second side’s groove takes it in the next step.',
      ],
      parts: [],
      tips: ['A square-cut bottom pulls the box square on its own; if it binds, the box is out of square, not the bottom too big.'],
      cautions: [],
      scene: detail.scenes.bottom,
      minutes: 4,
    });
    steps.push({
      id: 'box-close',
      title: 'First box: close it with the second side',
      summary: `Glue the right side on and square the box. It must measure exactly ${f(d.box.width)} across.`,
      instructions: [
        ...(pocketBox
          ? ['Glue the free ends of the front and back and press the right side on over them and the bottom, flush at both ends.', 'Clamp, then drive the pocket screws through the front and back into the side.']
          : ['Glue the right side’s rabbets and press it on over the front, back and bottom.', 'Brad the two corners, three per corner.']),
        'Measure both diagonals across the top; nudge the box until they match, then let it set.',
        `Check the width across the outside of the sides: ${f(d.box.width)} — its opening less ${f(plan.slide.clearance * 2)} for the slides.`,
      ],
      parts: [],
      tips: ['Glue it up around the box squaring frame: it can only close square and at its exact size.'],
      cautions: [],
      scene: detail.scenes.close,
      minutes: 8,
    });
  }
  steps.push({
    id: 'boxes',
    title: total > 1 ? 'Build the other drawer boxes' : 'Build the drawer box',
    summary: `${total} box${total === 1 ? '' : 'es'} in all, ${widths} wide and ${[...new Set(boxed.map(d => f(d.box.depth)))].join(' or ')} deep, every one built like the first.`,
    instructions: [
      ...(detail ? [] : pocketBox
        ? ['Glue and pocket-screw the front and back to one side, slide the bottom into its groove, then add the second side.']
        : ['Glue the front and back into the side rabbets, slide the bottom into its groove, then add the second side.', 'Brad each corner through the side (three per corner).']),
      'Check both diagonals across the top; nudge until they match, then let it set.',
      `Each box must measure ${widths} across — exactly its opening less ${f(plan.slide.clearance * 2)}.`,
      ...(plan.slide.undermount ? ['Drill each box for the Blum locking devices (front corners, underneath) and the rear hook-in holes in the back, using Blum’s drilling template or jig — positions depend on the model, so follow its instruction sheet. Check that the bottom clears the rear bracket.'] : []),
      'Label each box with its drawer number inside the back as it comes off the frame.',
    ],
    parts: sized(partsWhere(['Box'])),
    tips: [
      'Glue each box up around its squaring frame: it can only close square and at its exact size.',
      'Glue the bottom in all round: a plywood bottom doesn’t move, and it makes the box much stiffer.',
    ],
    cautions: [],
    scene: { view: 'exploded', visible: [...caseNames, ...back, ...slides], highlight: boxes },
  });

  // 12 ── Box members and drawers in
  steps.push({
    id: 'drawers',
    title: 'Attach the drawer members and fit the drawers',
    summary: 'The other half of each slide goes on the box, then the boxes go in.',
    instructions: [
      ...[...new Set(boxed.map(d => f(d.slideY - d.box.y)))].map((up, _, all) =>
        `${all.length === 1 ? 'Every box' : boxed.filter(d => f(d.slideY - d.box.y) === up).map(d => d.label).join(', ')}: slide member’s bottom edge ${up} up from the bottom of the box on both sides, front end flush with the box front.`),
      'Line the box members up with the case members and push each drawer in until it soft-closes.',
    ],
    parts: [],
    tips: [
      'Rest each member on the box slide block with the box standing on the bench: no marking needed.',
      'Use the slide’s horizontal (slotted) screw holes first, so you can adjust in and out before adding the round-hole screws.',
    ],
    cautions: [],
    scene: { view: 'front', visible: [...caseNames, ...back, ...supports, ...slides], highlight: boxes },
  });

  // 12a ── Pull-out trays behind doors
  const withTrays = doorSlots.filter(d => d.door!.trays.length);
  if (withTrays.length) {
    const count = withTrays.reduce((a, d) => a + d.door!.trays.length, 0);
    const t = withTrays[0].door!.trays[0];
    steps.push({
      id: 'trays',
      title: 'Build and fit the pull-out trays',
      summary: `${count} tray${count === 1 ? '' : 's'}, ${f(t.width)} wide and ${f(t.height)} tall, on ${f(t.depth)} slides — built like the drawer boxes.`,
      instructions: [
        `Screw a spacer panel to each side of the opening behind the door${withTrays.length === 1 ? '' : 's'}: it holds the slides ${f(T)} in from the side, so the trays clear the hinges and the open door.`,
        `Build each tray like a drawer box: ${pocketBox ? 'the front and back pocket-screwed between the sides' : 'rabbets at the ends of the sides'}, the bottom in its groove ${f(BOTTOM_GROOVE_OFFSET)} up.`,
        ...withTrays.flatMap(d => d.door!.trays.map((tr, k) => `${d.label}, tray ${k + 1}: cabinet member’s bottom edge ${f(tr.slideY - d.door!.zoneBottom)} above the floor of the space behind the door.`)),
        'Fit the drawer members to the trays, flush with the tray front, and slide them in.',
      ],
      parts: sized(partsWhere(['Tray'])),
      tips: ['Mark the slide heights on a stick held against the spacer panel — it’s quicker than measuring each one.'],
      cautions: ['Open the door fully before pulling a tray out — on concealed hinges the door edge swings into the opening a little.'],
      scene: { view: 'front', visible: [...caseNames, ...back, ...supports], highlight: trayNames },
      minutes: 30 * count,
    });
  }

  // 12b ── Inserts
  const insertParts = plan.parts.filter(p => p.name.startsWith('Lengthwise') || p.name.startsWith('Crosswise') || p.name.startsWith('Marker rib') || p.name.startsWith('Tool board'));
  const toolBoards = plan.inserts.filter(x => x?.toolBoard && !x.error).length;
  const gridfinity = plan.inserts.map((x, i) => (x?.gridfinity && !x.error ? { drawer: plan.drawers[i].label, gf: x.gridfinity } : null)).filter(Boolean) as { drawer: string; gf: NonNullable<InsertLayout['gridfinity']> }[];
  if (insertParts.length || gridfinity.length) {
    const grids = plan.inserts.some(x => x?.cells && !x.gridfinity);
    const trays = plan.inserts.filter(x => x?.capacity).reduce((n, x) => n + (x?.capacity ?? 0), 0);
    steps.push({
      id: 'inserts',
      title: 'Fit the dividers and marker trays',
      summary: [grids ? 'Egg-crate divider grids' : '', trays ? `marker trays holding ${trays} markers per unit` : '', gridfinity.length ? 'Gridfinity baseplates' : '', toolBoards ? 'tool shadow boards' : ''].filter(Boolean).join(', ') + '.',
      instructions: [
        ...(grids ? [
          'Cut the lap slots: lengthwise dividers are slotted from the top, crosswise ones from the bottom, each half the divider’s height.',
          'Slide the grid together on the bench, check it drops into its drawer, then glue it only if it rattles.',
        ] : []),
        ...(trays ? [
          'Cut the half-round notches (the CNC rib files have them), sand them smooth so the markers don’t snag.',
          'Glue the ribs to the drawer bottom in pairs, a marker’s length apart, notches lined up — lay a row of markers in while the glue sets.',
        ] : []),
        ...(toolBoards ? [
          'Shadow boards: rout each tool pocket and finger hole to depth (the CNC file has them as pockets), ease the edges, then lay each tool in to check before finishing.',
          'Flock or paint the pockets a contrasting colour so an empty one stands out.',
        ] : []),
        ...gridfinity.map(({ drawer, gf }) =>
          `${drawer}: print the ${gf.columns} × ${gf.rows} baseplate (${gf.tiles.map(t => `${t.count} × ${t.columns}×${t.rows}`).join(' + ')} tiles) and drop it in, centred — about ${Math.round(gf.marginX)} mm spare each side and ${Math.round(gf.marginY)} mm front and back. Bins up to ${gf.maxUnitsWithLip}u with a stacking lip fit under the drawer above.`),
      ],
      parts: sized(insertParts),
      tips: ['Mark a whole set of dividers at once with its slot strip (shop jigs), or use the strip as an indexing fence on a sled.'],
      cautions: [],
      // From above, without the case, so you can see into the boxes.
      scene: { view: 'above', visible: boxes, highlight: insertNames },
    });
  }

  // 12c ── Shaker fronts and pull holes
  const profile = config.frontProfile;
  const shaker = profile?.style === 'shaker';
  // Drawers' pulls, or the doors' own when only they have store-bought ones.
  const drawerHw = config.hardware && config.hardware.kind !== 'none' ? config.hardware : null;
  const doorHwRaw = doorView(config).hardware;
  const doorHw = doorHwRaw && doorHwRaw.kind !== 'none' && (doorSlots.length || plan.bookcase?.shelfPlan.doors.length) ? doorHwRaw : null;
  const hw = drawerHw ?? doorHw;
  const ownDoorHw = !!config.doorHardware && !!doorHw && (!drawerHw || drawerHw.kind !== doorHw.kind || drawerHw.spacing !== doorHw.spacing);
  if (shaker || hw) {
    const kindWord = hw?.kind === 'knob' ? 'knob' : 'pull';
    steps.push({
      id: 'front-details',
      title: shaker && hw ? 'Shape the Shaker fronts and drill the pull holes' : shaker ? 'Shape the Shaker fronts' : `Drill the ${kindWord} holes`,
      summary: [
        shaker ? (profile!.method === 'pocket'
          ? `A ${f(profile!.rail)} frame around a panel pocketed ${f(profile!.depth)} deep (narrower on small fronts).`
          : `${f(profile!.depth)} strips, ${f(profile!.rail)} wide, glued onto each slab front and door.`) : '',
        hw ? `${hw.kind === 'knob' ? 'One hole' : `Two holes ${f(hw.spacing)} apart`} per ${kindWord}, ${f(PULL_HOLE)} through.` : '',
      ].filter(Boolean).join(' '),
      instructions: [
        ...(shaker && profile!.method === 'pocket' ? [
          `Pocket the panel ${f(profile!.depth)} deep with a flat-bottomed bit, leaving the ${f(profile!.rail)} frame (the CNC files have every pocket); square the corners with a chisel if you want a crisp Shaker look.`,
        ] : []),
        ...(shaker && profile!.method === 'applied' ? [
          'Glue the stiles on first, flush with the edges, then fit the rails tight between them.',
          'Pin them with 23-gauge pins while the glue sets, then sand the outer edges flush.',
        ] : []),
        ...(drawerHw ? [
          drawerHw.kind === 'knob'
            ? 'Drawers: a knob centred across, in the middle of short fronts and 3″ from the top of tall ones (the top rail’s centre on Shaker fronts); two on fronts over 30″.'
            : `Drawers: the pull centred across at the same height; two on fronts over 30″.${ownDoorHw ? '' : ' Doors: upright, near the opening edge, its top 3″ from the door’s top.'}`,
        ] : []),
        ...(doorHw && (ownDoorHw || !drawerHw) ? [
          doorHw.kind === 'knob'
            ? 'Doors: a knob near the opening edge (away from the hinges), 3″ down from the top.'
            : `Doors: the ${doorHw.kind === 'cup' ? 'cup pull' : 'pull'} upright near the opening edge, ${f(doorHw.spacing)} hole centres, its top 3″ from the door’s top.`,
        ] : []),
        ...(hw ? [
          'Drill with the pull drilling jig so every pull lands in the same place, and back the hole with scrap so the face doesn’t splinter.',
          'Once the fronts are hung, drill on through the box fronts from inside the drawer, through the same holes.',
        ] : []),
      ],
      parts: sized(partsWhere(['Shaker'])),
      tips: shaker ? ['Prime the panel pocket or the strip joints before painting so the end grain doesn’t telegraph through.'] : [],
      cautions: [],
      scene: { view: 'front', visible: [...caseNames, ...back, ...supports, ...slides, ...boxes], highlight: [...fronts, ...doorLeaves] },
      minutes: (shaker ? 10 : 0) * (n + doorSlots.length) + (hw ? 5 : 0) * (n + doorSlots.length),
    });
  }

  // 13 ── Fronts
  steps.push({
    id: 'fronts',
    title: 'Hang the fronts',
    summary: `${f(config.gap)} gaps between fronts, ${f(config.gap / 2)} at the top, bottom and sides.`,
    instructions: [
      plan.frontInset > 0
        ? `Start at the bottom: set the front into its opening on ${f(config.gap / 2)} shims, with ${f(config.gap / 2)} at each side, its face flush with the case edges, and stick it to the box with two pieces of double-sided tape.`
        : `Start at the bottom: stand the front on ${f(config.gap / 2)} shims, centred side to side, and stick it to the box with two pieces of double-sided tape.`,
      `Pull the drawer out and drive four ${f(Math.floor((b + T * 0.6) * 8) / 8)} pan-head screws, with washers, through the oversize holes into the front. Leave them just short of tight, check the gaps, then snug them.`,
      `Work upward with ${f(config.gap)} spacers between fronts.`,
    ],
    parts: sized(partsWhere(['Drawer front'])),
    tips: [
      'Hang the front reveal gauges on the front below and set the next front on their tongues — the gap is automatic.',
    ],
    cautions: [],
    scene: { view: 'front', visible: [...caseNames, ...back, ...supports, ...slides, ...boxes], highlight: fronts },
  });

  // 13a ── Doors on concealed hinges
  if (doorSlots.length) {
    const leaves = doorSlots.reduce((a, d) => a + d.door!.leaves.length, 0);
    const types = [...new Set(doorSlots.flatMap(d => d.door!.leaves.map(l => l.hingeType)))];
    steps.push({
      id: 'doors',
      title: `Hang the door${leaves === 1 ? '' : 's'}`,
      summary: `${leaves} door${leaves === 1 ? '' : 's'} on 35 mm concealed hinges (${types.join(', ')}), with the same ${f(config.gap)} gaps as the drawer fronts.`,
      instructions: [
        `Bore the hinge cups in the back of each door with the hinge cup jig: 35 mm, ${f(1 / 2)} deep, centred ${f(HINGE_CUP_INSET)} from the hinge edge and ${f(3)} from the top and bottom (and one in the middle of doors over ${f(40)}).`,
        `Screw the mounting plates to the cabinet at the same heights, their centres ${f(plan.frontInset + HINGE_PLATE_SETBACK)} back from the front edge (the CNC files mark them).`,
        'Press the hinges into the cups, screw them down square to the edge, and clip the doors onto the plates.',
        `Use the hinges’ three adjustment screws to even the gaps to ${f(config.gap)} and bring each door flush${plan.frontInset > 0 ? ' with the case' : ''}.`,
        ...doorSlots.filter(d => d.door!.shelfYs.length && d.door!.shelfJoint === 'pins').map(d => `${d.label}: set ${d.door!.shelfYs.length} shelf${d.door!.shelfYs.length === 1 ? '' : 'ves'} on pins where you want them.`),
      ],
      parts: sized(partsWhere(['Door'])),
      tips: ['Hang the doors before the finish goes on, then take them off to paint — the holes are already right.'],
      cautions: ['Bore the cups with a Forstner bit and a depth stop: a cup that breaks through ruins the door face.'],
      scene: { view: 'front', visible: everything.filter(n => !doorLeaves.includes(n)), highlight: doorLeaves },
      minutes: 25 * leaves,
    });
  }

  // 13a ── A countertop on a single cabinet, over the top stretchers
  if (plan.countertop && config.countertop) {
    const ct = plan.countertop;
    const butcher = ct.material === 'butcher';
    const thickness = ct.y1 - ct.y0;
    steps.push({
      id: 'countertop',
      title: 'Fit the countertop',
      summary: `${f(ct.x1 - ct.x0)} × ${f(ct.z1 - ct.z0)}, overhanging the fronts by ${f(config.countertop.overhangFront)}${ct.x0 < 0 || ct.x1 > plan.overallWidth ? ` and the ends that show by ${f(config.countertop.overhangSides)}` : ''}; its back flush with the cabinet’s. The surface ends up ${f(ct.y1)} off the floor.`,
      instructions: [
        ...(kick ? ['Stand the cabinet where it will live and shim under the sides and toe kick until it’s level both ways; an unlevel case makes drawers drift open.',
          'Fix it to the wall: an anti-tip strap or steel angle brackets from the back stretcher into a stud. Several loaded drawers open at once can tip it forward.'] : []),
        ...(butcher
          ? ['Cut the butcher block to size, ease the edges, and seal both faces so it moves evenly.',
            'Screw figure-8 fasteners to the top faces of the two stretchers, about every 12″, each in a shallow recess at the edge of the stretcher so it sits flush, can swivel, and has its free end over open space.',
            'Take the top drawers out, set the top on flush at the back, and screw up through the fasteners from inside — they let the wood move.']
          : [
            ...(ct.layers === 2 ? ['Glue the two layers face to face and screw them together from the underside every 8″, then flush the edges.'] : []),
            'Band the front edge and any end that shows.',
            'Set it on the case, flush at the back, and screw up through the front and back stretchers from inside (take the top drawers out), one every 6–8″.',
          ]),
      ],
      parts: sized(partsWhere(['Countertop'])),
      tips: [butcher ? 'Seal the underside as well as the top, or the top cups.' : 'Pre-drill and countersink up through the stretchers so the screws pull the countertop down tight.'],
      cautions: [butcher ? `The screws that go up through the fasteners into the top must be shorter than ${f(thickness - 1 / 4)}: the fastener is thin, so nearly the whole screw is in the wood. Drill pilot holes with a stop collar.` : `Screws must be shorter than ${f(T)} plus the ${f(thickness)} countertop, less ${f(1 / 4)}, so they never come through.`],
      scene: { view: 'front', visible: everything.filter(name => name !== 'Countertop'), highlight: ['Countertop'] },
      minutes: 40,
    });
  }

  // 13a ── Bookcase: built on the bench, then the countertop, the bookcase on it, its trim and light
  if (bk && bench) {
    const isBookcase = (name: string) => name.startsWith('Bookcase ') || name === 'Countertop' || name.startsWith('Crown molding');
    const cabinet = everything.filter(name => !isBookcase(name));
    const placed = names(name => name.startsWith('Bookcase ') && !/ door \d+/.test(name) && !/ (top cap|crown nailer(, side)?)$/.test(name));
    const keep = new Set(['dados', 'pins', 'banding', 'case', 'dividers', 'shelves', 'back']);
    const open = bk.config.openBelow > 0;
    const benchNames = new Set(benchSolids.map(x => x.name));
    const drawn = (list: string[]) => list.map(benchName).filter(name => benchNames.has(name));
    for (const step of bench.steps.filter(x => keep.has(x.id))) {
      // With open space below, the shelf model's toe kick is only the valance (or nothing).
      const instructions = open
        ? step.instructions.flatMap(line => (!line.startsWith('Fit the toe kick') ? [line]
          : bk.config.taskLight ? [`Fit the light valance between the sides under the bottom panel, flush at the front, ${f(bk.config.valanceHeight)} tall.`] : []))
        : step.instructions;
      steps.push({
        ...step,
        id: `bookcase-${step.id}`,
        title: `Bookcase: ${step.title.charAt(0).toLowerCase()}${step.title.slice(1)}`,
        instructions: step.id === 'case' && open
          ? [...instructions, `The sides run ${f(bk.config.openBelow)} below the bottom panel to the counter — that’s the open space. Keep the case square while the glue sets: tack a temporary brace across the bottom ends.`]
          : step.id === 'back' && open
            ? [...instructions, `The back runs the full ${f(bk.config.height)}, down past the bottom panel to the bottom ends of the sides — a backsplash behind the open space. Take the temporary brace off once it’s on.`]
            : instructions,
        parts: step.parts.filter(p => !(open && p.name === 'Toe kick' && !bk.config.taskLight)).map(p => ({ ...p, name: bookcaseName(p.name) })),
        scene: step.scene && { ...step.scene, visible: drawn(step.scene.visible), highlight: drawn(step.scene.highlight) },
        ...(step.id === 'dados' ? { highlightCaption: 'Dados to cut', highlightSwatch: 'groove' as const } : {}),
        ...(step.id === 'pins' ? { highlightCaption: 'Pin holes', highlightSwatch: 'groove' as const } : {}),
      });
    }
    const ct = bk.countertop;
    if (ct && !plan.run) {
      const butcher = ct.material === 'butcher';
      steps.push({
        id: 'countertop',
        title: 'Fit the countertop',
        summary: `${f(ct.x1 - ct.x0)} × ${f(ct.z1 - ct.z0)}, overhanging the fronts by ${f(bk.config.countertop.overhangFront)}${ct.x0 < 0 || ct.x1 > plan.overallWidth ? ` and the ends that show by ${f(bk.config.countertop.overhangSides)}` : ''}; its back flush with the cabinet’s.`,
        instructions: [
          ...(butcher
            ? ['Cut the butcher block to size, ease the edges, and seal both faces so it moves evenly.',
              'Chisel shallow recesses in the top edges of the case sides and screw in figure-8 fasteners, about every 12″.',
              'Set the top on, flush at the back, and screw up through the fasteners — they let the wood move.']
            : [
              ...(ct.layers === 2 ? ['Glue the two layers face to face and screw them together from the underside every 8″, then flush the edges.'] : []),
              'Band the front edge and any end that shows.',
              'Set it on the case, flush at the back, and screw up through the case top from inside (take the top drawer out), one every 6–8″.',
            ]),
          ...(bk.grommet ? [`Bore the ${f(bk.grommet.diameter)} cord grommet hole ${f(bk.grommet.x - ct.x0)} from the left end and ${f(bk.grommet.z - ct.z0)} back from the front edge.`] : []),
        ],
        parts: sized(partsWhere(['Countertop'])),
        tips: [butcher ? 'Seal the underside as well as the top, or the top cups.' : 'Pre-drill and countersink up through the case top so the screws pull the countertop down tight.'],
        cautions: [butcher ? `The screws that go up through the fasteners into the top must be shorter than ${f(ct.y1 - ct.y0 - 1 / 4)}: the fastener is thin, so nearly the whole screw is in the wood. Drill pilot holes with a stop collar.` : `Screws must be shorter than ${f(T)} plus the countertop, less ${f(1 / 4)}, so they never come through.`],
        scene: { view: 'front', visible: cabinet, highlight: ['Countertop'] },
        minutes: 40,
      });
    }
    const doorNames = names(name => /^Bookcase door \d+( |$)/.test(name));
    if (!plan.run) steps.push({
      id: 'bookcase-set',
      title: 'Set the bookcase on',
      summary: `On the ${ct ? 'countertop' : 'case top'}, its back flush with the cabinet’s, ${f(bk.y0)} up from the floor.`,
      instructions: [
        `With a helper, stand the bookcase on the ${ct ? 'countertop' : 'case'} and slide it back until its back lines up with the cabinet’s back and its sides with the cabinet’s sides.`,
        `Screw down through the bookcase bottom into the ${ct ? 'countertop' : 'case top'}: two near each end and one per bay.`,
        'Screw an anti-tip strap from the bookcase top (or the back) into a wall stud.',
      ],
      parts: [],
      tips: ['Shim under the cabinet, not between the bookcase and the counter, if the floor makes it lean.'],
      cautions: ['A bookcase on a cabinet is top-heavy: anchor it to the wall before loading the shelves.'],
      scene: { view: 'front', visible: cabinet.concat(ct ? ['Countertop'] : []), highlight: placed },
      minutes: 30,
    });
    const benchDoors = bench.steps.find(x => x.id === 'doors');
    if (benchDoors && doorNames.length) {
      steps.push({
        ...benchDoors,
        id: 'bookcase-doors',
        title: `Bookcase: ${benchDoors.title.charAt(0).toLowerCase()}${benchDoors.title.slice(1)}`,
        parts: benchDoors.parts.map(p => ({ ...p, name: bookcaseName(p.name) })),
        scene: { view: 'front', visible: cabinet.concat(ct ? ['Countertop'] : [], placed), highlight: doorNames },
        minutes: 15 * doorNames.length,
      });
    }
    const trim = names(name => / (top cap|crown nailer|crown nailer, side)$/.test(name) || name.startsWith('Crown molding'));
    if ((bk.cap || bk.crown) && !plan.run) {
      steps.push({
        id: 'bookcase-top',
        title: bk.cap ? 'Fit the top cap' : 'Fit the crown molding',
        summary: bk.cap
          ? `A plywood cap overhanging the front${bk.cap.x0 < 0 || bk.cap.x1 > plan.overallWidth ? ' and the ends that show' : ''} by ${f(bk.config.top.capProjection)}.`
          : `${f(bk.crown!.height)} crown standing ${f(bk.crown!.projection)} out from the face, on a plywood nailer.`,
        instructions: bk.cap
          ? ['Band the front edge and any end that shows.', 'Set it on the bookcase, flush at the back, and screw up through the bookcase top from inside, every 8″.']
          : [
            'Screw the nailer strips to the bookcase top, flush with its front and the sides that show.',
            'Cut the front crown first — upside down and backwards in the mitre saw, against a stop — then mitre the returns to meet it and cut them square at the wall.',
            'Glue the mitres and nail the crown to the nailer and the case.',
          ],
        parts: sized(partsWhere(['Bookcase top cap', 'Bookcase crown nailer', 'Crown molding'])),
        tips: bk.crown ? ['Cut a short test piece and hold it in place to check the spring angle before cutting the real corners.'] : [],
        cautions: [],
        scene: { view: 'front', visible: everything.filter(name => !trim.includes(name)), highlight: trim },
        minutes: bk.cap ? 30 : 60,
      });
    }
    if (bk.config.taskLight) {
      const valance = names(name => name === 'Bookcase light valance');
      steps.push({
        id: 'light',
        title: 'Wire the task light',
        summary: 'An LED strip under the bookcase bottom, hidden by the valance, lights the counter.',
        instructions: [
          'Stick the LED strip to the underside of the bookcase bottom, just behind the valance, so it shines down and back.',
          bk.grommet ? 'Run the cord along the back corner and down through the grommet in the countertop, then fit the grommet cap.' : 'Run the cord along the back corner to the outlet.',
          'Clip the cord every 8″ so it stays out of sight.',
        ],
        parts: [],
        tips: ['A strip with a diffuser channel gives an even line of light with no dots.'],
        cautions: ['Use a plug-in, low-voltage strip; anything hard-wired needs an electrician.'],
        scene: { view: 'front', visible: everything.filter(name => !valance.includes(name)), highlight: valance },
        minutes: 30,
      });
    }
  }

  // 13b ── Desk top
  if (plan.desk) {
    const dk = plan.desk;
    const slab = config.desk?.topMaterial === 'butcher';
    const layers = slab ? 1 : config.desk?.topLayers ?? 1;
    steps.push({
      id: 'desk',
      title: 'Put the desk top on',
      summary: `${f(dk.width)} × ${f(dk.depth)}, ${f(dk.topThickness)} thick, ${f(dk.knee)} of knee space.`,
      instructions: [
        ...(slab ? ['Cut the butcher block to size, ease the edges, and seal both faces so it moves evenly.'] : []),
        ...(layers === 2 ? ['Glue the two top layers face to face and screw them together every 8″ from underneath; let it set flat.'] : []),
        `Stand the unit${plan.unitCount === 2 ? 's' : ''} in place${plan.unitCount === 2 ? ` with their outside faces at the desk ends, ${f(dk.knee)} apart` : ''}, backs in line.`,
        'Lay the top on with its back edge flush with the units’ backs, then screw up through each unit’s top panel — 8 screws per unit, short enough not to come through.',
        ...(slab ? ['Drill those holes in the units’ tops oversize and use washers, so the solid wood can move with the seasons.'] : []),
        ...(dk.openEnd?.kind === 'legs' ? [
          `With the top upside down, screw the two leg plates under the ${dk.openEnd.side} end, ${f(DESK_LEG_INSET)} in from the end and the front and back edges; thread the legs in, then turn the desk over onto the unit.`,
        ] : dk.openEnd?.kind === 'ledger' ? [
          `Screw the ledger level to the face of the cabinet the desk butts into, its top ${f(dk.openEnd.height)} up (the desk’s underside), into the cabinet’s sides or face frame — not just its door or drawer fronts.`,
          `Set the ${dk.openEnd.side} end of the top on the ledger and screw down through the top into it.`,
        ] : dk.openEnd?.kind === 'panel' ? [
          `Screw the back rail to the end panel and the unit’s side, under where the top goes, then stand the panel at the ${dk.openEnd.side} end and screw down through the top into it and the rail.`,
        ] : []),
      ],
      parts: sized(plan.parts.filter(p => p.name.startsWith('Desk '))),
      tips: [`The top overhangs the drawer fronts by ${f(dk.depth - plan.overallDepth)} — enough to keep knees off the pulls.`],
      cautions: [],
      scene: { view: 'front', visible: desk.filter(s => s.name !== 'Desk top').map(s => s.name), highlight: ['Desk top'] },
    });
  }

  // 13c ── Hanging it
  if (plan.mount === 'wall') {
    steps.push({
      id: 'install',
      title: 'Hang it on the French cleat',
      summary: `The wall cleat goes into the studs; the unit’s cleat hooks over it, ${f(plan.lift)} off the floor.`,
      instructions: [
        `Find the studs and mark a level line ${f(plan.lift + plan.overallHeight - config.thickness)} up the wall — the top edge of the cabinet cleat.`,
        `Screw the wall cleat into every stud it crosses, bevel up and facing the wall, its top edge ${f(config.cleatHeight ?? 3)} below that line.`,
        'Take the drawers out, lift the unit and lower it so its cleat drops onto the wall cleat. Then put the drawers back.',
      ],
      parts: sized(plan.parts.filter(p => /cleat|spacer/i.test(p.name))),
      tips: ['Screw the cabinet cleat to the back and up through the top before hanging — it carries everything.'],
      cautions: ['Loaded drawers are heavy: use 3″ structural screws into studs, never drywall anchors.'],
      scene: { view: 'back', visible: everything.filter(n => !/cleat|spacer/i.test(n)), highlight: names(n => /cleat|spacer/i.test(n)) },
    });
  } else if (plan.mount === 'under-desk') {
    steps.push({
      id: 'install',
      title: 'Set it under the desk',
      summary: `It stands on the floor at the side of the desk, just clear of the underside (${f(config.mountHeight ?? 28)} up).`,
      instructions: [
        'Slide it under the desk at one side, clear of where your legs go, its front lined up with the desk front or set back a little.',
        config.base === 'feet'
          ? 'Screw the leveling feet out until it’s level and the top is just below the desk — it shouldn’t carry the desk.'
          : config.base === 'casters'
            ? 'Lock the front casters; it rolls out when you need the space.'
            : 'Check it’s level; shim under the base if the floor isn’t.',
      ],
      parts: [],
      tips: ['A pedestal on casters can live under the desk and roll out beside your chair while you work.'],
      cautions: [],
      scene: { view: 'front', visible: everything.filter(n => n !== 'Desk (existing)'), highlight: names(n => n === 'Desk (existing)') },
    });
  }

  // 13c ── The wall run: cabinets along the wall, fillers, desk ledgers, countertop, uppers and trim
  if (run) {
    const all = runAll.map(x => x.name);
    const cabinetsOnly = all.filter(n => n.startsWith('Cabinet ') && !/· Bookcase /.test(n));
    const fillerNames = all.filter(n => /^(Upper )?[Ff]iller /.test(n));
    const ledgerNames = all.filter(n => /^Desk \d+ · (ledger|left cleat|right cleat)$/.test(n));
    const upperNames = all.filter(n => /· Bookcase /.test(n) || /^Corner (side )?upper · /.test(n) || (n.startsWith('Desk ') && !ledgerNames.includes(n)));
    const trimNames = all.filter(n => /^Run (top cap|crown)/.test(n));
    const lowerFillers = fillerNames.filter(n => !n.startsWith('Upper'));
    const desks = run.sections.filter(x => x.kind === 'desk');
    const place = run.sections.map(x => `${x.kind === 'cabinet' ? `cabinet ${x.number}${x.mirror ? ' (mirrored)' : ''}` : `a ${f(x.width)} desk gap`} at ${f(x.x)}`).join(', ');
    steps.push({
      id: 'run-cabinets',
      title: 'Set the cabinets along the wall',
      summary: `${run.cabinetCount} cabinet${run.cabinetCount === 1 ? '' : 's'} on a ${f(run.width)} wall, level and in line.`,
      instructions: [
        `Mark a level line on the wall at ${f(plan.overallHeight)} (the cabinet tops) and find the studs.`,
        `Mark the sections from the ${run.fillers.some(x => x.side === 'left') ? 'left wall' : 'left end'}: ${place}.`,
        'Set the first cabinet on its line, shim it level both ways under the base, and screw through the back into the studs.',
        'Bring each next one up to the line the same way; where two cabinets meet, clamp their faces flush and screw through one side into the other.',
      ],
      parts: [],
      tips: ['Work from the highest spot on the floor: shim the others up to it, never cut a cabinet down.'],
      cautions: ['Screw into studs, not drywall anchors — the drawers and the uppers hang their weight on these screws.'],
      scene: { view: 'front', visible: [], highlight: cabinetsOnly },
      minutes: 30 * run.cabinetCount,
    });
    if (run.fillers.length) {
      steps.push({
        id: 'run-fillers',
        title: 'Scribe the fillers to the walls',
        summary: `${run.fillers.length} filler${run.fillers.length === 1 ? '' : 's'}, ${f(run.fillers[0].width)} showing — cut ${f(run.fillers[0].width + 0.5)} and scribed.`,
        instructions: [
          'Glue each filler to its return at right angles, then hold it against the wall, flush with the cabinet face.',
          'Run a compass or a scribing tool down the wall to copy its wobble onto the filler, and cut or plane to the line.',
          'Screw through the cabinet side into the return; the filler closes the gap to the wall.',
        ],
        parts: sized(partsWhere(['Filler'])),
        tips: ['Back-bevel the scribed edge slightly so only its face edge touches the wall.'],
        cautions: [],
        scene: { view: 'front', visible: cabinetsOnly, highlight: lowerFillers },
        minutes: 30 * run.fillers.length,
      });
    }
    if (desks.length) {
      steps.push({
        id: 'run-desk',
        title: `Fit the desk ledger${desks.length === 1 ? '' : 's'}`,
        summary: 'A ledger into the studs at the back and a cleat on each cabinet side carry the countertop over the knee space.',
        instructions: [
          `Screw a ledger to the studs along the back of each desk gap, its top on the line at ${f(plan.overallHeight)}.`,
          'Screw a cleat to each cabinet side facing the gap, flush with the cabinet top.',
          ...desks.filter(x => x.width > 48).map(x => `Desk gap ${x.number} is ${f(x.width)} wide: glue a ${f(3 / 4)} × ${f(3)} stiffener on edge under the countertop’s front so it doesn’t sag.`),
        ],
        parts: sized(partsWhere(['Desk ledger', 'Desk side cleat'])),
        tips: [],
        cautions: [],
        scene: { view: 'front', visible: [...cabinetsOnly, ...lowerFillers], highlight: ledgerNames },
        minutes: 20 * desks.length,
      });
    }
    const ct = run.countertop;
    steps.push({
      id: 'run-countertop',
      title: 'Fit the countertop',
      summary: `${f(ct.x1 - ct.x0)} × ${f(ct.z1 - ct.z0)}${ct.pieces > 1 ? ` in ${ct.pieces} pieces` : ''}, across the whole run.`,
      instructions: [
        ...(ct.material === 'plywood'
          ? [
            ...(ct.pieces > 1 ? ['Make the joints land over a cabinet, and stagger them between the two layers.'] : []),
            ...(ct.layers === 2 ? ['Glue the layers together and screw them from underneath every 8″.'] : []),
            'Band the front edge and any open end.',
            'Screw up through the cabinet tops and down into the ledgers and cleats.',
          ]
          : [
            ...(ct.pieces > 1 ? ['Join the slabs with countertop bolts over a cabinet.'] : []),
            'Seal both faces, then fasten it down with figure-8 clips so it can move.',
          ]),
      ],
      parts: sized(partsWhere(['Run countertop'])),
      tips: ['Scribe the back edge to the wall if it isn’t flat, before banding the front.'],
      cautions: [],
      scene: { view: 'front', visible: [...cabinetsOnly, ...lowerFillers, ...ledgerNames], highlight: ['Run countertop'] },
      minutes: 45 + 15 * ct.pieces,
    });
    const cn = run.corner;
    if (cn) {
      const returnNames = all.filter(n => /^(Return |Corner )/.test(n) && !/· Bookcase /.test(n) && !/^Return (top cap|crown)/.test(n));
      const rplace = cn.sections.map(x => `${x.kind === 'cabinet' ? `cabinet ${x.number}${x.mirror ? ' (mirrored)' : ''}` : `a ${f(x.width)} desk gap`} at ${f(x.x)}`).join(', ');
      const rcab = cn.sections.filter(x => x.kind === 'cabinet').length;
      steps.push({
        id: 'run-corner',
        title: 'Turn the corner',
        summary: `A return along the ${cn.side} wall: ${rcab} cabinet${rcab === 1 ? '' : 's'}${cn.sections.some(x => x.kind === 'desk') ? ' and knee space' : ''}, ${f(cn.end - cn.start)}${cn.cornerFiller ? ` past a ${f(cn.cornerFiller.width)} corner filler` : ', with knee space running into the corner'}.`,
        instructions: [
          cn.style === 'blind'
            ? `Cabinet ${run.sections[cn.blindSection!].number} is the blind corner cabinet: its top, bottom, back and toe kick run on ${f(cn.blind?.depth ?? cn.bay.x1 - cn.bay.x0)} into the corner to an end side, with a slide panel instead of a side next to the corner and a blind panel across the front. Set it in the corner first, tight to both walls.`
            : `Screw a ledger into the studs of each wall in the corner square, tops on the ${f(plan.overallHeight)} line — they carry the countertop where there’s no cabinet.`,
          `Measure along the ${cn.side} wall from the back wall and mark the return: ${rplace}.`,
          'Set the return cabinets like the others, level with the main run, backs screwed to the studs.',
          ...(cn.cornerFiller
            ? [`Fit the ${f(cn.cornerFiller.width)} corner filler between the main run’s fronts and the first return section, flush with the return’s faces, so drawers and doors on both legs clear each other’s pulls.`]
            : ['Knee space runs into the corner, so there’s no corner filler: fix a steel angle or an apron under the countertop’s inside corner so it can’t sag.']),
          ...(cn.sections.some(x => x.kind === 'desk') ? ['Fit a ledger and side cleats in each return desk gap, like the main run’s.'] : []),
          ...(cn.filler && cn.filler.width > 0 ? ['Scribe the return’s end filler to the wall.'] : []),
          'Lay the return countertop tight to the main one’s front edge, join them from below (biscuits and connector bolts, or countertop bolts for butcher block), and screw down into the cabinets and ledgers.',
        ],
        parts: sized(partsWhere(['Corner ', 'Return countertop', 'Return desk', 'Return filler'])),
        tips: ['Join the two countertops before banding, so the joint can be sanded flush.'],
        cautions: [],
        scene: { view: 'front', visible: [...cabinetsOnly, ...lowerFillers, ...ledgerNames, 'Run countertop'], highlight: returnNames },
        minutes: 30 * rcab + 60,
      });
    }
    if (run.uppers) {
      steps.push({
        id: 'run-uppers',
        title: 'Set the uppers',
        summary: `A bookcase over each cabinet${run.sections.some(x => x.upper) ? ' and each desk gap' : ''}, butted together on the countertop, backs to the wall.`,
        instructions: [
          'Start at one end: stand the first upper on the countertop, back to the wall, and screw it into the studs through its back.',
          'Bring each next upper up against it, clamp the faces flush, and screw through one side into the other.',
          'Screw down through each upper’s bottom into the countertop.',
          ...(run.fillers.length ? ['Scribe and fit the upper fillers like the lower ones.'] : []),
        ],
        parts: sized(partsWhere(['Bookcase ', 'Corner upper ', 'Corner side upper ', 'Corner shelf strip', 'Return cabinet ', ...run.sections.filter(x => x.upper).map(x => `${x.kind === 'cabinet' ? 'Cabinet' : 'Desk'} ${x.number} upper `)])),
        tips: [],
        cautions: ['Anchor every upper to a stud before you load the shelves.'],
        scene: { view: 'front', visible: [...cabinetsOnly, ...lowerFillers, 'Run countertop'], highlight: [...upperNames, ...fillerNames.filter(n => n.startsWith('Upper'))] },
        minutes: 30 * (run.cabinetCount + run.sections.filter(x => x.upper).length),
      });
    }
    if (run.cap || run.crown) {
      steps.push({
        id: 'run-top',
        title: run.cap ? 'Fit the top cap' : 'Fit the crown across the run',
        summary: run.cap ? `One cap${run.cap.pieces > 1 ? ` in ${run.cap.pieces} pieces` : ''} across all the uppers.` : `${f(run.crown!.height)} crown across the whole wall${run.crown!.returns.length ? `, returning at the open end${run.crown!.returns.length > 1 ? 's' : ''}` : ''}.`,
        instructions: run.cap
          ? ['Join the pieces over an upper, then screw up through the uppers’ tops.']
          : [
            'Screw the nailer across the uppers’ tops, flush with their fronts.',
            'Cope or butt the crown into the walls; splice long lengths with a scarf joint over the nailer.',
            ...(run.crown!.returns.length ? ['Mitre the returns at the open ends.'] : []),
          ],
        parts: sized(partsWhere(['Run top cap', 'Run crown', 'Return top cap', 'Return crown'])),
        tips: [],
        cautions: [],
        scene: { view: 'front', visible: all.filter(n => !trimNames.includes(n)), highlight: trimNames },
        minutes: run.cap ? 40 : 90,
      });
    }
  }

  // 13d ── Baseboard, once it's in place
  if (plan.base?.baseboard) {
    const bb = plan.base.baseboard;
    const wraps = bb.faces.filter(x => x !== 'front');
    steps.push({
      id: 'baseboard',
      title: 'Wrap the base in baseboard',
      summary: `${f(bb.height)} baseboard across the front${wraps.length ? ` and around ${wraps.length === 2 ? 'both ends' : `the ${wraps[0]} end`}` : ''}, once the unit is in its final place.`,
      instructions: [
        wraps.length
          ? 'Cut the front piece first, mitring the corners at 45° so its long points line up with the outside of the case sides plus the baseboard thickness.'
          : 'Cut the front piece to fit tight between the walls.',
        ...(wraps.length ? ['Mitre the front end of each side piece to meet it, then cut the back end square, tight to the wall.'] : []),
        `Glue the mitres and nail each piece to the plinth with ${f(1.25)} brads, its bottom on the floor and its top lapping ${f(Math.max(bb.height - plan.baseHeight, 0))} over the case.`,
        'Fill the nail holes and caulk the top edge where it meets the case.',
      ],
      parts: sized(partsWhere(['Baseboard'])),
      tips: ['If the floor isn’t flat, scribe the bottom of the baseboard to it rather than tilting the top.', 'Paint the baseboard with the room’s trim, or with the case.'],
      cautions: [],
      scene: { view: 'front', visible: everything.filter(name => !baseboardNames.includes(name)), highlight: baseboardNames },
    });
  }

  // 14 ── Finish
  steps.push({
    id: 'finish',
    title: 'Finish',
    summary: 'Paint for the ALEX look, or clear-coat to show the plywood.',
    instructions: [
      'Take the fronts and drawers out and finish them separately; mask the slides.',
      'Fill and sand the plywood edges before painting so they don’t show through.',
      config.base === 'feet' ? 'Stand the unit in place and screw the feet in or out until it’s level and the gaps run even.' : 'Check that the gaps run even; loosen the front screws to nudge any that don’t.',
    ],
    parts: [],
    tips: plan.overallHeight > 30 && config.base !== 'casters' ? ['Anchor the top to a wall stud — open drawers shift the weight forward.'] : [],
    cautions: [],
    scene: { view: 'front', visible: run ? runAll.map(x => x.name) : everything, highlight: [] },
  });

  // Rough working time per step, for the build tracker (a first build, unhurried).
  const u = plan.unitCount;
  const pieces = plan.parts.reduce((a, p) => a + p.qty, 0);
  const machined = (2 + n * 4) * u;
  const withInserts = plan.inserts.filter(Boolean).length * u;
  const minutes: Record<string, number> = {
    cut: 3 * pieces,
    joinery: 2 * machined,
    'box-joints': 15,
    'bookcase-dados': 40,
    'bookcase-pins': 30,
    'bookcase-banding': 30,
    'bookcase-case': 45,
    'bookcase-dividers': 20,
    'bookcase-shelves': 20,
    'bookcase-back': 20,
    pulls: 15 * n * u,
    tnuts: 20 * u,
    'case-joinery': 25 * u,
    'case-joints': 15,
    case: 10 * u,
    back: 20 * u,
    casters: 20 * u,
    plinth: 40 * u,
    baseboard: 30 * u,
    slides: 15 * n * u,
    boxes: 20 * n * u - (detail ? 20 : 0),
    drawers: 8 * n * u,
    inserts: 30 * withInserts,
    fronts: 10 * n * u,
    desk: 45,
    install: 40,
    finish: 90 + 10 * n * u,
  };
  for (const step of steps) {
    if (step.id.startsWith('sheets-')) step.minutes = Math.round(10 * (step.sheets?.layouts.length ?? 1));
    else if (minutes[step.id]) step.minutes = minutes[step.id];
  }

  // Jigs: name them on the steps that use them, and turn step ids into the numbers the reader sees.
  const numberOf = (id: string) => steps.findIndex(x => x.id === id) + 1;
  for (const step of steps) {
    const needed = cuts.filter(j => j.usedIn.includes(step.id)).map(j => `${j.name}${j.pieces[0].optional ? ' (optional)' : ''}`);
    if (needed.length) step.jigs = needed;
    if (step.id === 'jigs') step.parts = step.parts.map(p => ({ ...p, note: p.note!.replace(/[^ ]+$/, ids => {
      const used = ids.split('|').map(numberOf).filter(x => x > 0);
      return used.length ? `for step${used.length === 1 ? '' : 's'} ${used.join(' and ')}` : 'as needed';
    }) }));
  }

  return { steps: guideWithMetric(steps), solids };
}

/** Banding is thinner than an inch fraction can say. */
const bandMm = (inches: number) => `${Math.round(inches * 254) / 10} mm`;

/** Slide heights as readable lines: columns that match share one, and partitions get their own numbers. */
function slideMarkLines(plan: DrawerPlan, T: number, f: (inches: number) => string): string[] {
  const boxed = boxedDrawers(plan);
  const groups: { marks: number[]; columns: number[] }[] = [];
  for (const c of plan.columns) {
    const marks = boxed.filter(d => d.column === c.index).map(d => d.slideMark);
    if (!marks.length) continue;
    const g = groups.find(x => x.marks.length === marks.length && x.marks.every((m, i) => Math.abs(m - marks[i]) < 1e-6));
    if (g) g.columns.push(c.index + 1); else groups.push({ marks, columns: [c.index + 1] });
  }
  return groups.flatMap(g => {
    const which = plan.columns.length === 1 ? 'Slide' : groups.length === 1 ? 'Every column: slide' : `Column${g.columns.length === 1 ? '' : 's'} ${g.columns.join(', ')}: slide`;
    return [
      `${which} bottom edges, top drawer to bottom, measured up from the bottom end of the case side: ${g.marks.map(f).join(', ')}.`,
      ...(plan.partitionXs.length ? [`The same heights measured up from the top face of the bottom panel (use these on the partitions): ${g.marks.map(m => f(m - panelTop(plan, T))).join(', ')}.`] : []),
    ];
  });
}

/** "5 pairs of 20\" slides" or "4 pairs of 20\" and 1 pair of 12\" slides". */
function slideCounts(plan: DrawerPlan, f: (inches: number) => string): string {
  const boxed = boxedDrawers(plan);
  const lengths = [...new Set(boxed.map(d => d.box.depth))].sort((a, b) => b - a);
  const parts = lengths.map(l => {
    const n = boxed.filter(d => d.box.depth === l).length;
    return `${n} pair${n === 1 ? '' : 's'} of ${f(l)}`;
  });
  return `${parts.join(' and ')} slides`;
}

/** A top with no cabinets: laminate the top, stand the supports, tie them together, put the top on. */
function tableGuideSteps(plan: DrawerPlan, config: DrawerConfig, units: LengthUnit): BuildGuide {
  const f = (inches: number) => formatLength(inches, units);
  const dk = plan.desk!;
  const t = dk.table!;
  const solids = tableSolids(t, config.thickness);
  const sized = (parts: ShelfPart[]): GuidePart[] => parts.map(p => ({ name: p.name, qty: p.qty, size: `${f(p.length)} × ${f(p.width)} × ${f(p.thickness)}` }));
  const isTop = (n: string) => /top( \(butcher block\))?$/.test(n);
  const isBar = (n: string) => /(rail|crossbar)$/.test(n);
  const topNames = solids.filter(s => isTop(s.name)).map(s => s.name);
  const barNames = solids.filter(s => isBar(s.name)).map(s => s.name);
  const legNames = solids.filter(s => !isTop(s.name) && !isBar(s.name) && !s.name.startsWith('Desk grommet')).map(s => s.name);
  const panels = t.support === 'panels';
  const frameWord = t.support === 't-frame' ? 'T-frame' : 'C-frame';
  const butcher = t.material === 'butcher';
  const layers = butcher ? 1 : config.desk?.topLayers ?? 1;
  const steps: GuideStep[] = [
    {
      id: 'table-top',
      title: t.corner ? 'Make the top and its return' : 'Make the top',
      summary: `${t.tops.map(x => `${f(Math.max(x.x1 - x.x0, x.z1 - x.z0))} × ${f(Math.min(x.x1 - x.x0, x.z1 - x.z0))}`).join(' and ')}, ${f(t.topThickness)} thick.`,
      instructions: [
        ...(butcher
          ? [`Cut the butcher block${t.corner ? ' pieces' : ''} to size and ease the edges.`,
            'Seal both faces and every edge, so it takes up and gives off moisture evenly and stays flat.']
          : [`Cut the top${t.corner ? ' pieces' : ''} to size${layers === 2 ? ', two layers of each' : ''}.`,
            ...(layers === 2 ? ['Glue the two layers face to face and screw them together every 8″ from underneath; let it set flat.'] : []),
            'Band the front edge and any end that shows.']),
        ...(dk.grommets.length ? [`Bore the ${dk.grommets.length} cord grommet hole${dk.grommets.length === 1 ? '' : 's'}, ${f(2)} from the back edge.`] : []),
      ],
      parts: sized(plan.parts.filter(p => isTop(p.name))),
      tips: [], cautions: [],
      scene: { view: 'above', visible: [], highlight: topNames },
    },
    {
      id: 'table-supports',
      title: panels ? 'Cut the side panels' : `Unpack the ${frameWord} legs`,
      summary: panels
        ? `${t.supports.length} panels, ${f(t.height)} tall, under the top.`
        : `${t.supports.length} steel ${frameWord} legs, ${f(t.height)} to the underside of the top.`,
      instructions: panels
        ? ['Cut the panels and band their front edges.', `Each panel stands ${f(t.insetFront)} in from the front and back edges of the top.`]
        : [`Check the legs are ${f(t.height)} tall (or adjust their feet to it) and ${f(Math.min(...t.supports.map(x => x.to - x.from)))} front to back, or close.`,
          t.support === 't-frame' ? 'The post goes in the middle of each leg, the foot and arm running front to back.' : 'The post goes at the back, toward the wall, so the front is clear for your feet.'],
      parts: sized(plan.parts.filter(p => /panel$/.test(p.name))),
      tips: [], cautions: [],
      scene: { view: 'front', visible: [], highlight: legNames },
    },
    {
      id: 'table-tie',
      title: panels ? 'Join the panels with the back rail' : 'Fit the crossbars',
      summary: panels ? 'A rail under the back of the top stops it racking side to side.' : 'The crossbars between the legs stop them racking.',
      instructions: [
        panels && t.corner
          ? 'Screw each rail to its end panel, flush with the panel’s top and back edge, with pocket screws or through a cleat. There are no panels at the corner: the two rails meet there.'
          : panels
            ? `Screw the rail${t.rails.length > 1 ? 's' : ''} between the panels, flush with their tops and back edges, with pocket screws or through cleats.`
            : `Bolt the crossbar${t.rails.length > 1 ? 's' : ''} between the legs, just under the arms.`,
        ...(panels && t.corner ? [
          'Stand it in the corner and screw both rails into the wall studs, then screw the rails together where they meet — they hold up the corner, so hit a stud near the corner on each wall.',
          `Set the end panels ${f(t.insetEnds)} in from the ends of the top.`,
        ] : [`Stand them so the outside faces are ${f(t.insetEnds)} in from the ends of the top${t.corner ? ', and the corner supports at the edges of the corner square' : ''}.`]),
      ],
      parts: sized(plan.parts.filter(p => /rail$/.test(p.name))),
      tips: [], cautions: [],
      scene: { view: 'front', visible: legNames, highlight: barNames },
    },
    {
      id: 'table-on',
      title: 'Put the top on',
      summary: `Set ${f(t.insetEnds)} in from the ends and ${f(t.insetFront)} from the front and back.`,
      instructions: [
        `Lay the top upside down and mark where each support lands: ${f(t.insetEnds)} in from the ends, ${f(t.insetFront)} from the front and back.`,
        butcher
          ? (panels ? 'Fasten the top with figure-8 clips let into the tops of the panels, so it can move with the seasons.' : 'Screw the legs’ arms up into the top, through holes slotted front to back so the wood can move — screws short enough not to come through.')
          : panels ? 'Screw up into the top through cleats or pocket holes on the inside faces of the panels — screws short enough not to come through.' : 'Screw the legs’ arms up into the top through their holes — screws short enough not to come through.',
        ...(t.corner ? [butcher
          ? 'Butt the return against the main top’s front edge, draw them tight with countertop bolts from below, and fasten it down the same way.'
          : 'Butt the return against the main top’s front edge and join them underneath with a plywood cleat across the seam, glued and screwed.'] : []),
        'Turn it over, stand it in place and check it’s level; adjust the feet or shim.',
      ],
      parts: [],
      tips: [`${f(t.knee)} to sit in under the top${t.returnKnee !== null ? `, ${f(t.returnKnee)} under the return` : ''}.`],
      cautions: t.insetEnds > 10 ? ['A long overhang past the supports can tip if leaned on hard at the end.'] : [],
      scene: { view: 'front', visible: [...legNames, ...barNames], highlight: topNames },
    },
  ];
  return { steps: guideWithMetric(steps), solids };
}
