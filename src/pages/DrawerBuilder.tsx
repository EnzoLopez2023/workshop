import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, Redo2, Undo2, GitCompare, Focus, Check, ChevronDown, Clipboard, FolderOpen, FolderPlus, LayoutGrid, Library, Loader2, Lock, LockOpen, Printer, RotateCcw, Save, Trash2, X,
} from 'lucide-react';
import { formatBoth, otherLength, sizeText, withBothUnits } from '../lib/bothUnits';
import { Button, PageFrame, SegmentedControl } from '../components/ui';
import { BothUnits, DimH, DimV, InspectorLockContext, InspectorSection, IssuesPanel, LengthField, Stat, Stepper, ThicknessSelect, Toggle } from '../components/builderControls';
import { pickPartOfSolid, solidLooselyIsPart } from '../lib/partSelection';
import DrawerPartCard, { partTagText, type PartCardInfo } from '../components/DrawerPartCard';
import DrawerCountertopFields, { type CountertopValue } from '../components/DrawerCountertopFields';
import type { ViewMode } from '../components/ShelfViewer3D';
import CutListTable from '../components/CutListTable';
import { useHistoryState, useUndoShortcuts } from '../components/useHistoryState';
import { ComparePanel, WorkbenchIntro, compareRows, planStats, type PlanStats } from '../components/WorkbenchExtras';
import CutPlanOptimizer from '../components/CutPlanOptimizer';
import DrawerExport from '../components/DrawerExport';
import CuttingOrder from '../components/CuttingOrder';
import { drawerPacketHtml } from '../lib/buildPacket';
import { guidePrintHtml, planSheetsByThickness } from '../lib/buildGuide';
import { drawerGuideSteps } from '../lib/drawerGuide';
import { drawerJigs } from '../lib/drawerExport';
import { quantityLabel } from '../lib/shelfEstimate';
import GridfinityPlanner from '../components/GridfinityPlanner';
import ToolInsertEditor from '../components/ToolInsertEditor';
import { TutorialButton } from '../tour/TourLaunchers';
import { useDrawerEstimate } from '../components/DrawerEstimate';
import { CostTable, HardwareTable, money } from '../components/ShelfEstimate';
import { DRAWER_PRICE_LABELS } from '../lib/drawerEstimate';
import DrawerAddToProject from '../components/DrawerAddToProject';
import DrawerBuildGuide from '../components/DrawerBuildGuide';
import {
  createLibraryDrawerDesign, deleteLibraryDrawerDesign, getDrawerDesign, getLibraryDrawerDesign, getProject, listLibraryDrawerDesigns, updateLibraryDrawerDesign,
} from '../services/api';
import { isDemoMode } from '../demo/demoMode';
import type { LibraryDrawerDesign } from '../types/project';
import { decimalString, formatLength, lengthToField, parseLength, type LengthUnit } from '../lib/shelving';
import {
  buildDrawerPlan, openJointCut, runOpenJoints, runSectionConfig,
  DEFAULT_CASTER_HEIGHT,
  DEFAULT_FOOT_HEIGHT,
  DEFAULT_PULL,
  drawerSolids,
  equalFronts,
  overallFromFronts,
  workSurfaceHeight,
  graduatedFronts,
  notchedOutline,
  frontNotch,
  handHole,
  pullReach,
  stadiumOutline,
  slideSpec,
  type SlideType,
  drawerDesignToFields,
  readSavedDrawerDesign,
  toSavedDrawerDesign,
  deskSolids,
  runSolids,
  finishColors,
  DEFAULT_FINISH,
  DRAWER_LOADS,
  EXTRA_FIELD_DEFAULTS,
  FINISH_COLORS,
  TOP_WOODS,
  BOX_CLEARANCE,
  BASE_LABELS,
  UNDER_DESK_CLEARANCE,
  doorNotch,
  doorNotchCenter,
  doorView,
  DESK_LEG_INSET,
  DESK_LEG_SIZE,
  pullHoles,
  shakerRail,
  isKickBase,
  sheetParts,
  slabThickness,
  type TopWood,
  type DrawerBase,
  type DrawerConfig,
  type DrawerDesignFields,
  type DrawerPlan,
} from '../lib/drawerUnit';
import { DRAWER_TEMPLATES, drawerThumbnailDataUrl, type DrawerTemplate } from '../lib/drawerTemplates';
import { BOOKCASE_LENGTH_KEYS, bookcaseFromFields, bookcaseSideCut, bookcaseToFields, valanceSpan, type BookcasePlan } from '../lib/drawerBookcase';
import { runFromFields, runToFields } from '../lib/drawerRun';
import { TABLE_SUPPORTS } from '../lib/drawerTable';
import DrawerRunFields from '../components/DrawerRunFields';
import DrawerSelectionInspector, { runChips } from '../components/DrawerSelectionInspector';
import { resizeDesign } from '../lib/builtinResize';
import { SideView, TableViews, TopView } from '../components/DrawerViews';
import { cabinetBox } from '../lib/builtinRoom';
import { scrollToSetting } from '../components/scrollToSetting';
import { useWorkbenchTop } from '../components/useWorkbenchTop';
import { type BuilderStep } from '../components/BuilderStepNav';
import DrawerBookcaseFields from '../components/DrawerBookcaseFields';
import { MARKER_PRESETS } from '../lib/drawerInserts';
import { PRINTER_BEDS } from '../lib/gridfinity';
import type { CutListItem } from '../types/project';

const ShelfViewer3D = lazy(() => import('../components/ShelfViewer3D'));

const STORAGE_KEY = 'workshop-drawer-builder';
const VIEW_STORAGE_KEY = 'workshop-drawer-builder-view';
/** The user's own product links for the hardware list. */
const LINKS_STORAGE_KEY = 'workshop-drawer-links';
/** Build-tracker progress for designs that aren't on a project. */
const PROGRESS_STORAGE_KEY = 'workshop-drawer-progress';
/** Which saved design is open (and its saved state), so returning to the page keeps the link. */
const SOURCE_STORAGE_KEY = 'workshop-drawer-builder-source';
/** The design that was in the builder before another was opened over it. */
const PREVIOUS_STORAGE_KEY = 'workshop-drawer-builder-previous';
const MAX_DRAWERS = 12;
const MAX_COLUMNS = 4;

type FormState = DrawerDesignFields;

const DEFAULT_FORM: FormState = {
  units: 'in',
  thickness: '3/4',
  width: '14 1/8',
  height: '27 1/2',
  depth: '22 7/8',
  heightMode: 'overall',
  drawers: 5,
  frontHeights: ['5', '5', '5', '5', '5'],
  gap: '1/8',
  pullEnabled: true,
  pullShape: DEFAULT_PULL.shape,
  pullWidth: '6 1/2',
  pullDepth: '1 1/8',
  frontStyle: 'inset',
  hardwareKind: 'none',
  hardwareSpacing: '3 3/4',
  doorHardwareKind: 'same',
  doorHardwareSpacing: '3 3/4',
  profileStyle: 'slab',
  profileMethod: 'pocket',
  profileRail: '2 1/4',
  profileDepth: '1/4',
  boxThickness: '1/2',
  bottomThickness: '1/4',
  backThickness: '1/4',
  base: 'none',
  footHeight: lengthToField(DEFAULT_FOOT_HEIGHT, 'in'),
  casterHeight: lengthToField(DEFAULT_CASTER_HEIGHT, 'in'),
  kickHeight: '4',
  kickSetback: '3',
  baseboardHeight: '',
  baseboardThickness: '1/2',
  exposedLeft: true,
  exposedRight: true,
  slideLength: 'auto',
  slideType: 'side',
  edgeBanding: false,
  pocketCase: false,
  boxJoinery: 'rabbet',
  countertop: false,
  counterMaterial: 'plywood',
  counterThickness: '1 1/2',
  counterLayers: 1,
  counterOverhangFront: '1',
  counterOverhangSides: '1',
  scribe: '0',
  bandingThickness: '0.5 mm',
  insertKinds: ['none', 'none', 'none', 'none', 'none'],
  gridColumns: [2, 2, 2, 2, 2],
  gridRows: [2, 2, 2, 2, 2],
  gridfinityBins: [[], [], [], [], []],
  toolPockets: [[], [], [], [], []],
  toolBoardThickness: '3/4',
  toolPocketDepth: '1/2',
  toolClearance: '1/32',
  toolFingerHoles: true,
  insertThickness: EXTRA_FIELD_DEFAULTS.insertThickness,
  doorShelfThickness: '',
  cubbyShelfThickness: '',
  markerDiameter: lengthToField(MARKER_PRESETS[0].diameter, 'in'),
  markerLength: lengthToField(MARKER_PRESETS[0].length, 'in'),
  markerSpacing: EXTRA_FIELD_DEFAULTS.markerSpacing,
  desk: false,
  deskLayout: EXTRA_FIELD_DEFAULTS.deskLayout,
  deskWidth: EXTRA_FIELD_DEFAULTS.deskWidth,
  deskHeight: EXTRA_FIELD_DEFAULTS.deskHeight,
  deskDepth: EXTRA_FIELD_DEFAULTS.deskDepth,
  deskTopLayers: EXTRA_FIELD_DEFAULTS.deskTopLayers,
  deskOpenEnd: 'legs',
  deskSupport: 'c-frame',
  deskTopMaterial: 'plywood',
  deskTopThickness: '1 1/2',
  deskInsetEnds: '3',
  deskInsetFront: '1',
  deskCorner: false,
  deskCornerSide: 'right',
  deskReturnLength: '60',
  deskReturnDepth: '24',
  blind: false,
  blindSide: 'right',
  blindWidth: '27',
  deskGrommets: 0,
  outlet: false,
  outletHeight: '12',
  drawerSlides: ['', '', '', '', ''],
  doorHinges: ['auto', 'auto', 'auto', 'auto', 'auto'],
  doorInside: ['shelves', 'shelves', 'shelves', 'shelves', 'shelves'],
  doorCounts: [1, 1, 1, 1, 1],
  load: 'medium',
  finishFront: DEFAULT_FINISH.front,
  finishCase: DEFAULT_FINISH.case,
  finishTop: '',
  heightLock: false,
  lockedHeight: '',
  gridfinityBed: '256',
  columns: 1,
  columnWidthMode: 'equal',
  columnWidths: [],
  columnDrawers: [5],
  columnFronts: [['5', '5', '5', '5', '5']],
  mount: 'floor',
  mountHeight: '30',
  cleatHeight: '3',
  bookcase: bookcaseToFields(undefined, inches => lengthToField(inches, 'in')),
  run: runToFields(undefined, inches => lengthToField(inches, 'in')),
};

const LENGTH_FIELDS = [
  'thickness', 'width', 'height', 'depth', 'gap', 'pullWidth', 'pullDepth',
  'boxThickness', 'bottomThickness', 'backThickness', 'footHeight', 'casterHeight',
  'insertThickness', 'doorShelfThickness', 'cubbyShelfThickness', 'markerDiameter', 'markerLength', 'markerSpacing', 'deskWidth', 'deskHeight', 'deskDepth',
  'deskInsetEnds', 'deskInsetFront', 'deskTopThickness', 'deskReturnLength', 'deskReturnDepth',
  'mountHeight', 'cleatHeight', 'toolBoardThickness', 'toolPocketDepth', 'toolClearance',
  'scribe', 'kickHeight', 'kickSetback', 'baseboardHeight', 'baseboardThickness',
  'hardwareSpacing', 'doorHardwareSpacing', 'profileRail', 'profileDepth', 'blindWidth', 'outletHeight',
  'counterThickness', 'counterOverhangFront', 'counterOverhangSides',
] as const;
type FieldKey = typeof LENGTH_FIELDS[number] | `frontHeights.${number}` | `columnFronts.${number}.${number}` | `columnWidths.${number}`
  | `bookcase.${typeof BOOKCASE_LENGTH_KEYS[number]}` | `run.${string}` | 'lockedHeight';

const UNIT_OPTIONS = [
  { value: 'in', label: 'Inches' },
  { value: 'mm', label: 'Millimeters' },
] as const;

const HEIGHT_MODE_OPTIONS = [
  { value: 'overall', label: 'Overall height' },
  { value: 'fronts', label: 'Each front' },
] as const;

const MOUNT_OPTIONS = [
  { value: 'floor', label: 'On the floor' },
  { value: 'wall', label: 'Wall-hung' },
  { value: 'under-desk', label: 'Under a desk' },
] as const;

const BASE_HINTS: Record<DrawerBase, string> = {
  none: 'The case bottom sits right on the floor.',
  feet: 'MROCO 1/4″-20 levelers thread into T-nuts in the bottom; screw them out to level.',
  casters: 'Plate casters screw to the bottom; locking ones keep it put.',
  plinth: 'A plywood box under the case, set back at the front for your toes. Level it with shims before the case goes on.',
  kick: 'The sides run down to the floor, notched at the front, with a kick board set back between them — one piece, like a kitchen cabinet.',
  flush: 'A plinth flush with the case, wrapped in baseboard to match the room.',
};

const PULL_OPTIONS = [
  { value: 'alex', label: 'ALEX notch', hint: 'The IKEA ALEX scoop: a flat-bottomed cut-out in the top edge with smooth curves into it at each end.' },
  { value: 'arc', label: 'Round arc', hint: 'A shallow circular curve cut into the top edge.' },
  { value: 'slot', label: 'Slot notch', hint: 'A rounded-bottom slot in the top edge.' },
  { value: 'wide', label: 'Wide notch', hint: `A long slot across nearly the whole front, stopping 2″ from each end.` },
  { value: 'handhole', label: 'Hand hole', hint: 'A rounded hole cut through the front, just below the top edge.' },
] as const;

/** The settings, in the order you'd design a cabinet: how big, how it looks, what it stands on, extras, then the details. */
type WorkbenchTab = 'model' | 'cutlist' | 'estimate' | 'guide';
const WORKBENCH_TABS: { value: WorkbenchTab; label: string }[] = [
  { value: 'model', label: 'Model' },
  { value: 'cutlist', label: 'Cut list' },
  { value: 'estimate', label: 'Estimate' },
  { value: 'guide', label: 'Build guide' },
];

const DRAWER_STEPS: BuilderStep[] = [
  { id: 'drawer-step-size', label: 'Size' },
  { id: 'drawer-step-look', label: 'Fronts' },
  { id: 'drawer-step-base', label: 'Base' },
  { id: 'drawer-step-builtins', label: 'Built-ins' },
  { id: 'drawer-step-inside', label: 'Inside' },
  { id: 'drawer-step-materials', label: 'Materials' },
];

/** Which step a form field lives in (for the step bar's "to fix" badges). */
function stepOfField(key: string): string {
  if (/^(thickness|boxThickness|bottomThickness|backThickness)$/.test(key)) return 'drawer-step-materials';
  if (key === 'doorShelfThickness' || key === 'cubbyShelfThickness' || key === 'bandingThickness') return 'drawer-step-materials';
  if (/^(pull|hardware|profile)/.test(key)) return 'drawer-step-look';
  if (/^(footHeight|casterHeight|kick|baseboard|mountHeight|cleatHeight)/.test(key)) return 'drawer-step-base';
  if (/^(bookcase|run|desk|blind|outlet|counter)/.test(key)) return 'drawer-step-builtins';
  if (/^(insertThickness|marker|tool)/.test(key)) return 'drawer-step-inside';
  return 'drawer-step-size';
}

const PROFILE_OPTIONS = [
  { value: 'slab', label: 'Slab' },
  { value: 'shaker', label: 'Shaker' },
] as const;

const PROFILE_METHOD_OPTIONS = [
  { value: 'pocket', label: 'CNC pocket' },
  { value: 'applied', label: 'Applied strips' },
] as const;

const FRONT_STYLE_OPTIONS = [
  { value: 'inset', label: 'Inset (ALEX)' },
  { value: 'overlay', label: 'Full overlay' },
] as const;

const COLUMN_WIDTH_OPTIONS = [
  { value: 'equal', label: 'All the same' },
  { value: 'custom', label: 'Each column' },
] as const;

const DESK_LAYOUT_OPTIONS = [
  { value: 'both', label: 'Unit at each end' },
  { value: 'left', label: 'Left only' },
  { value: 'right', label: 'Right only' },
] as const;

/** What the design is: picked once at the top of the settings, and each shows only its own settings. */
type BuildKind = 'single' | 'run' | 'desk' | 'table' | 'blind';
const BUILD_KINDS: { value: BuildKind; label: string; hint: string }[] = [
  { value: 'single', label: 'Cabinet', hint: 'One cabinet: drawers, doors or cubbies, with a countertop or a bookcase on top if you like.' },
  { value: 'run', label: 'Wall run', hint: 'Copies of this cabinet along a wall, with desk gaps and fillers, under one countertop — uppers over them if you like.' },
  { value: 'desk', label: 'Desk on units', hint: 'A desk top on one unit at each end, or one unit and legs; the units are sized to fit under it.' },
  { value: 'table', label: 'Top on legs', hint: 'Just a top, no cabinets: on side panels or steel C- or T-frame legs, straight or round a corner.' },
  { value: 'blind', label: 'Blind corner', hint: 'A base cabinet whose case runs on into a corner, behind the next cabinet, so the corner isn’t wasted.' },
];
const buildKindOf = (form: FormState): BuildKind =>
  form.blind ? 'blind' : form.desk ? (form.deskLayout === 'none' ? 'table' : 'desk') : form.run?.enabled ? 'run' : 'single';
const BUILD_SECTION_TITLES: Record<BuildKind, string> = {
  single: 'Countertop & bookcase', run: 'Wall run', desk: 'Desk', table: 'Top & supports', blind: 'Blind corner',
};

const TABLE_SHAPE_OPTIONS = [
  { value: 'straight', label: 'Straight' },
  { value: 'corner', label: 'Corner (L)' },
] as const;

const TABLE_CORNER_SIDES = [
  { value: 'left', label: 'Left end' },
  { value: 'right', label: 'Right end' },
] as const;

const DESK_OPEN_END_OPTIONS = [
  { value: 'legs', label: 'Two legs' },
  { value: 'panel', label: 'End panel' },
  { value: 'ledger', label: 'Into a cabinet' },
] as const;

const BLIND_SIDE_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
] as const;

const BOX_JOINERY_OPTIONS = [
  { value: 'rabbet', label: 'Rabbets' },
  { value: 'pocket', label: 'Pocket screws' },
] as const;

const COUNTER_MATERIAL_OPTIONS = [
  { value: 'plywood', label: 'Plywood' },
  { value: 'butcher', label: 'Butcher block' },
] as const;


/**
 * Why a single cabinet's own countertop can't be used with these settings (undefined when it can):
 * a bookcase, a wall run and a desk bring their own top.
 */
function countertopBlocker(form: FormState): string | undefined {
  return form.run?.enabled ? 'A wall run has its own countertop across every cabinet — set it under the wall run and uppers.'
    : form.bookcase?.enabled ? 'The bookcase sits on its own countertop — choose “On a countertop” under Bookcase above.'
      : form.desk ? 'The desk top does this job. Turn the desk top off to put a countertop on the cabinet.'
        : form.blind ? 'A blind corner cabinet goes under the next run’s countertop. Turn off “Run the case on into a corner” first.'
          : form.mount === 'wall' ? 'A countertop needs a floor-standing cabinet, and this one hangs on the wall. Set the mounting to the floor.'
            : form.mount === 'under-desk' ? 'This cabinet stands under an existing desk, so it has no countertop of its own.' : undefined;
}

const TOP_LAYER_OPTIONS = [
  { value: '2', label: 'Double thickness' },
  { value: '1', label: 'Single' },
] as const;

const SHADE_OPTIONS = [
  { value: 'shaded', label: 'Shaded', hint: 'Solid plywood.' },
  { value: 'xray', label: 'X-ray', hint: 'See-through, so what’s inside and behind shows.' },
  { value: 'wireframe', label: 'Wire', hint: 'Edges only.' },
] as const;

const SLIDE_TYPE_OPTIONS = [
  { value: 'side', label: 'Side-mount', hint: 'LONTAN soft-close, full extension.' },
  { value: 'blum-tandem', label: 'Blum under-mount', hint: 'Blum TANDEM plus BLUMOTION 563H, hidden under the drawer box.' },
] as const satisfies readonly { value: SlideType; label: string; hint: string }[];

const VIEW_OPTIONS = [
  { value: '3d', label: '3D' },
  { value: 'drawing', label: 'Drawing' },
] as const;
type PreviewMode = '3d' | 'drawing';

const CUBBY_SHELF_OPTIONS = [
  { value: 'butt', label: 'Screwed' },
  { value: 'dado', label: 'Dadoed' },
] as const;

const DOOR_SHELF_OPTIONS = [
  { value: 'pins', label: 'On pins' },
  { value: 'dado', label: 'Dadoed' },
  { value: 'butt', label: 'Screwed' },
] as const;

const THICKNESS_PRESETS: Record<LengthUnit, string[]> = {
  in: ['3/4"', '23/32"', '1/2"', '18 mm'],
  mm: ['18 mm', '15 mm', '12 mm', '3/4"'],
};

/** Drawer bottoms and back panels are thinner than the case. */
const THIN_PRESETS: Record<LengthUnit, string[]> = {
  in: ['1/4"', '3/8"', '1/2"'],
  mm: ['6 mm', '9 mm', '12 mm'],
};

const BANDING_PRESETS = [
  { value: '0.5 mm', label: '0.5 mm veneer' },
  { value: '1 mm', label: '1 mm PVC' },
  { value: '2 mm', label: '2 mm PVC' },
];

/** A top in a wood species is a solid slab, as thick as the plywood it replaces so nothing else moves. */
function woodTopFields(form: FormState): FormState {
  if (!form.finishTop) return form;
  const ply = parseLength(form.thickness, form.units) ?? 0.75;
  const slab = (layers: 1 | 2) => lengthToField(slabThickness(layers, ply), form.units);
  return {
    ...form,
    ...(form.counterMaterial !== 'butcher' ? { counterMaterial: 'butcher' as const, counterThickness: slab(form.counterLayers) } : {}),
    ...(form.deskTopMaterial !== 'butcher' ? { deskTopMaterial: 'butcher' as const, deskTopThickness: slab(form.deskTopLayers) } : {}),
    ...(form.bookcase && form.bookcase.counterMaterial !== 'butcher'
      ? { bookcase: { ...form.bookcase, counterMaterial: 'butcher' as const, counterThickness: slab(form.bookcase.counterLayers) } } : {}),
  };
}

/** Pick the top's wood, or '' for a painted plywood top: its look and what it's made of go together. */
function pickTop(form: FormState, wood: TopWood | ''): FormState {
  if (wood) return woodTopFields({ ...form, finishTop: wood });
  return {
    ...form, finishTop: '', counterMaterial: 'plywood', deskTopMaterial: 'plywood',
    ...(form.bookcase ? { bookcase: { ...form.bookcase, counterMaterial: 'plywood' as const } } : {}),
  };
}

/** Keep every per-drawer list the same length as the drawer count (with columns, their total). */
function normalizeDrawers(input: FormState): FormState {
  let form = input;
  if (form.columns > 1) {
    const k = Math.min(Math.max(Math.floor(form.columns), 2), MAX_COLUMNS);
    const counts = Array.from({ length: k }, (_, c) => form.columnDrawers?.[c] ?? form.columnDrawers?.[c - 1] ?? form.drawers);
    const fronts = counts.map((count, c) => {
      const list = form.columnFronts?.[c] ?? form.columnFronts?.[c - 1] ?? form.frontHeights;
      return Array.from({ length: count }, (_, i) => list?.[i] ?? list?.[list.length - 1] ?? '5');
    });
    form = {
      ...form, columns: k, columnDrawers: counts, columnFronts: fronts,
      columnWidths: Array.from({ length: k }, (_, c) => form.columnWidths?.[c] ?? ''),
      drawers: counts.reduce((a, b) => a + b, 0),
    };
  }
  form = woodTopFields(form);
  const n = form.drawers;
  const list = Array.isArray(form.frontHeights) ? form.frontHeights : [];
  const last = list[list.length - 1] ?? DEFAULT_FORM.frontHeights[0];
  const fit = <T,>(values: T[] | undefined, fill: T) => Array.from({ length: n }, (_, i) => values?.[i] ?? fill);
  return {
    ...form,
    frontHeights: Array.from({ length: n }, (_, i) => list[i] ?? last),
    insertKinds: fit(form.insertKinds, 'none'),
    gridColumns: fit(form.gridColumns, 2),
    gridRows: fit(form.gridRows, 2),
    gridfinityBins: fit(form.gridfinityBins, []),
    toolPockets: fit(form.toolPockets, []),
    drawerSlides: fit(form.drawerSlides, ''),
    doorHinges: fit(form.doorHinges, 'auto'),
    doorInside: fit(form.doorInside, 'shelves'),
    doorCounts: fit(form.doorCounts, 1),
  };
}

function convertForm(form: FormState, units: LengthUnit): FormState {
  if (form.units === units) return form;
  const convert = (raw: string) => {
    const inches = parseLength(raw, form.units);
    return inches === null ? raw : lengthToField(inches, units);
  };
  const next: FormState = { ...form, units };
  for (const key of LENGTH_FIELDS) next[key] = convert(form[key]);
  next.frontHeights = form.frontHeights.map(convert);
  next.columnFronts = form.columnFronts.map(list => list.map(convert));
  next.columnWidths = form.columnWidths.map(w => (w.trim() ? convert(w) : w));
  if (form.run) {
    next.run = {
      ...form.run, wallWidth: convert(form.run.wallWidth), sections: form.run.sections.map(x => ({ ...x, width: convert(x.width), ...(x.cabinetWidth?.trim() ? { cabinetWidth: convert(x.cabinetWidth) } : {}) })),
      ...(form.run.corner ? { corner: { ...form.run.corner, wallLength: convert(form.run.corner.wallLength), ...(form.run.corner.blindDepth ? { blindDepth: convert(form.run.corner.blindDepth) } : {}), sections: form.run.corner.sections.map(x => ({ ...x, width: convert(x.width) })) } } : {}),
    };
  }
  if (form.bookcase) {
    next.bookcase = { ...form.bookcase };
    for (const key of BOOKCASE_LENGTH_KEYS) next.bookcase[key] = form.bookcase[key]?.trim() ? convert(form.bookcase[key]) : '';
  }
  return next;
}

/**
 * Splices a per-drawer list when one column's drawer count changes: drawers are listed
 * column by column, so the column's slice grows or shrinks in place.
 */
function resizeColumnSlice<T>(list: T[], counts: number[], column: number, count: number, fill: (last: T | undefined) => T): T[] {
  const start = counts.slice(0, column).reduce((a, b) => a + b, 0);
  const slice = list.slice(start, start + counts[column]);
  const resized = Array.from({ length: count }, (_, i) => slice[i] ?? fill(slice[slice.length - 1]));
  return [...list.slice(0, start), ...resized, ...list.slice(start + counts[column])];
}

const LOCK_STORAGE_KEY = 'workshop.drawers.lockedHeight';

/** The last height locked in this browser, so every cabinet in a room starts from it. */
function rememberedLock(): string {
  try { return localStorage.getItem(LOCK_STORAGE_KEY) ?? ''; } catch { return ''; }
}

/**
 * Under a height lock, an overall-height design's case is sized so the work surface lands
 * on the locked height whatever the top is. (Typed fronts are reconciled in the form instead;
 * a desk takes the locked height as its own.)
 */
function holdHeight(c: DrawerConfig | null): DrawerConfig | null {
  if (!c || c.lockedHeight === undefined || c.desk?.enabled || c.frontHeights || c.columns?.some(col => col.frontHeights)) return c;
  const p = buildDrawerPlan(c);
  return { ...c, height: c.lockedHeight - (workSurfaceHeight(p) - p.overallHeight) };
}

function readStoredForm(): FormState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FORM;
    const merged = { ...DEFAULT_FORM, ...(JSON.parse(raw) as Partial<FormState>) };
    if (merged.units !== 'mm') merged.units = 'in';
    return normalizeDrawers(merged);
  } catch {
    return DEFAULT_FORM;
  }
}

function readStoredView(): PreviewMode {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === 'drawing' ? 'drawing' : '3d';
  } catch {
    return '3d';
  }
}

/** Zero is allowed for the gap; everything else must be a positive length. */
function toConfig(form: FormState): { config: DrawerConfig | null; fieldErrors: Partial<Record<FieldKey, string>> } {
  const fieldErrors: Partial<Record<FieldKey, string>> = {};
  const num = (key: FieldKey, { allowZero = false } = {}) => {
    const parts = key.split('.');
    const raw = (key.startsWith('frontHeights.') ? form.frontHeights[Number(parts[1])] ?? ''
      : key.startsWith('columnFronts.') ? form.columnFronts[Number(parts[1])]?.[Number(parts[2])] ?? ''
        : key.startsWith('columnWidths.') ? form.columnWidths[Number(parts[1])] ?? ''
          : key.startsWith('bookcase.') ? form.bookcase[parts[1] as typeof BOOKCASE_LENGTH_KEYS[number]] ?? ''
            : form[key as typeof LENGTH_FIELDS[number]]).trim();
    if (allowZero && (raw === '' || Number(raw) === 0)) return 0;
    const value = parseLength(raw, form.units);
    if (value === null) {
      fieldErrors[key] = form.units === 'mm'
        ? 'Enter millimeters, e.g. 358, or inches like 14 1/8"'
        : 'Enter inches, e.g. 14 1/8 or 14.125, or millimeters like 358mm';
    }
    return value ?? 0;
  };
  const fronts = form.heightMode === 'fronts';
  const thickness = num('thickness');
  // Height lock (floor-standing only): the work surface is held at this height.
  let lockedHeight: number | undefined;
  if (form.heightLock && (form.mount ?? 'floor') === 'floor') {
    const v = parseLength((form.lockedHeight ?? '').trim(), form.units);
    if (v === null || v < 6) fieldErrors.lockedHeight = 'Enter the height to hold, e.g. 30';
    else lockedHeight = v;
  }
  const desk = form.desk
    ? {
      enabled: true, layout: form.deskLayout, width: num('deskWidth'), height: lockedHeight ?? num('deskHeight'), depth: num('deskDepth'), topLayers: form.deskTopLayers, openEnd: form.deskOpenEnd ?? 'legs', ...(form.deskGrommets ? { grommets: form.deskGrommets } : {}),
      ...(form.deskTopMaterial === 'butcher' ? { topMaterial: 'butcher' as const, topThickness: num('deskTopThickness') } : {}),
      // Just the top: its supports, how far they're set in, and an L round a corner.
      ...(form.deskLayout === 'none' ? {
        support: form.deskSupport ?? 'c-frame',
        insetEnds: num('deskInsetEnds', { allowZero: true }),
        insetFront: num('deskInsetFront', { allowZero: true }),
        ...(form.deskCorner ? { corner: { side: form.deskCornerSide ?? 'right', length: num('deskReturnLength'), depth: num('deskReturnDepth') } } : {}),
      } : {}),
    }
    : undefined;
  const blind = form.blind ? { side: form.blindSide ?? 'right', width: num('blindWidth') } : undefined;
  const outlet = form.outlet ? { height: num('outletHeight') } : undefined;
  const usesMarkers = form.insertKinds.slice(0, form.drawers).includes('markers');
  const usesTools = form.insertKinds.slice(0, form.drawers).includes('tools');
  const toolBoard = usesTools ? num('toolBoardThickness') : null;
  const toolDepth = usesTools ? num('toolPocketDepth') : null;
  if (usesTools) num('toolClearance');
  const marker = usesMarkers
    ? { kind: 'markers' as const, diameter: num('markerDiameter'), length: num('markerLength'), spacing: num('markerSpacing', { allowZero: true }) }
    : null;
  /** The countertop settings (the cabinet's, or a wall run's with no uppers). */
  const counter = () => ({
    material: form.counterMaterial,
    thickness: form.counterMaterial === 'butcher' ? num('counterThickness') : 1.5,
    layers: form.counterLayers,
    overhangFront: num('counterOverhangFront', { allowZero: true }),
    overhangSides: num('counterOverhangSides', { allowZero: true }),
  });
  const config: DrawerConfig = {
    units: form.units,
    thickness,
    ...(lockedHeight !== undefined ? { lockedHeight } : {}),
    width: num('width'),
    // Under a desk the units are as tall as the space beneath the top.
    // Under a desk top, or an existing desk, the unit is as tall as the space beneath it.
    height: fronts ? 0 : desk ? desk.height - (desk.topThickness ?? desk.topLayers * thickness)
      : form.mount === 'under-desk' ? num('mountHeight') - UNDER_DESK_CLEARANCE : num('height'),
    depth: num('depth'),
    drawers: form.drawers,
    frontHeights: fronts && form.columns <= 1 ? form.frontHeights.slice(0, form.drawers).map((_, i) => num(`frontHeights.${i}`)) : undefined,
    columns: form.columns > 1
      ? form.columnDrawers.map((count, c) => ({
        drawers: count,
        frontHeights: fronts ? Array.from({ length: count }, (_, i) => num(`columnFronts.${c}.${i}`)) : undefined,
        width: form.columnWidthMode === 'custom' && c < form.columns - 1 ? num(`columnWidths.${c}`) : undefined,
      }))
      : undefined,
    gap: num('gap', { allowZero: true }),
    frontStyle: form.frontStyle,
    pull: {
      enabled: form.pullEnabled,
      shape: form.pullShape,
      width: form.pullEnabled ? num('pullWidth') : 0,
      depth: form.pullEnabled ? num('pullDepth') : 0,
    },
    hardware: form.hardwareKind !== 'none'
      ? { kind: form.hardwareKind, spacing: form.hardwareKind === 'knob' ? 0 : num('hardwareSpacing') }
      : undefined,
    ...(form.doorHardwareKind && form.doorHardwareKind !== 'same' ? {
      doorHardware: { kind: form.doorHardwareKind, spacing: form.doorHardwareKind === 'bar' || form.doorHardwareKind === 'cup' ? num('doorHardwareSpacing') : 0 },
    } : {}),
    frontProfile: form.profileStyle === 'shaker'
      ? { style: 'shaker', method: form.profileMethod, rail: num('profileRail'), depth: num('profileDepth') }
      : undefined,
    boxThickness: num('boxThickness'),
    bottomThickness: num('bottomThickness'),
    // Blank: a back in the case plywood, screwed in between the sides.
    backThickness: form.backThickness.trim() ? num('backThickness') : num('thickness'),
    base: form.base,
    footHeight: form.base === 'feet' ? num('footHeight', { allowZero: true }) : DEFAULT_FOOT_HEIGHT,
    casterHeight: form.base === 'casters' ? num('casterHeight') : DEFAULT_CASTER_HEIGHT,
    ...(form.mount !== 'wall' && isKickBase(form.base) ? {
      kickHeight: num('kickHeight'),
      kickSetback: form.base === 'flush' ? undefined : num('kickSetback', { allowZero: true }),
      baseboardHeight: form.base === 'flush' && form.baseboardHeight.trim() ? num('baseboardHeight') : undefined,
      baseboardThickness: form.base === 'flush' ? num('baseboardThickness') : undefined,
    } : {}),
    exposedSides: { left: form.exposedLeft, right: form.exposedRight },
    slideLength: form.slideLength === 'auto' ? undefined : Number(form.slideLength),
    slideType: form.slideType,
    edgeBanding: form.edgeBanding,
    pocketCase: form.pocketCase,
    ...(form.boxJoinery === 'pocket' ? { boxJoinery: 'pocket' as const } : {}),
    ...(form.countertop && !countertopBlocker(form) ? { countertop: counter() } : {}),
    scribe: num('scribe', { allowZero: true }),
    bandingThickness: parseLength(form.bandingThickness, form.units) ?? 0.02,
    openSlots: form.insertKinds.slice(0, form.drawers).includes('cubby') ? form.insertKinds.slice(0, form.drawers).map(k => k === 'cubby') : undefined,
    doors: form.insertKinds.slice(0, form.drawers).includes('door')
      ? form.insertKinds.slice(0, form.drawers).map((k, i) => (k === 'door'
        ? { hinge: form.doorHinges[i] ?? 'auto', inside: form.doorInside[i] ?? 'shelves', count: form.doorCounts[i] ?? 1 }
        : null))
      : undefined,
    ...(form.doorShelfJoinery === 'dado' || form.doorShelfJoinery === 'butt' ? { doorShelfJoinery: form.doorShelfJoinery } : {}),
    // Blank: the case plywood.
    ...(form.cubbyShelfThickness?.trim() && form.insertKinds.slice(0, form.drawers).includes('cubby') ? { cubbyShelfThickness: num('cubbyShelfThickness') } : {}),
    ...(form.cubbyShelfJoinery === 'dado' ? { cubbyShelfJoinery: 'dado' as const } : {}),
    ...(form.doorFloorJoinery === 'dado' ? { doorFloorJoinery: 'dado' as const } : {}),
    ...(form.doorShelfThickness?.trim() && form.insertKinds.slice(0, form.drawers).includes('door') ? { doorShelfThickness: num('doorShelfThickness') } : {}),
    inserts: form.insertKinds.slice(0, form.drawers).map((kind, i) =>
      kind === 'grid' ? { kind: 'grid', columns: form.gridColumns[i] ?? 2, rows: form.gridRows[i] ?? 2 }
        : kind === 'markers' ? marker
          : kind === 'gridfinity' ? { kind: 'gridfinity', bins: form.gridfinityBins[i]?.length ? form.gridfinityBins[i] : undefined }
            : kind === 'tools' ? { kind: 'tools', tools: form.toolPockets[i] ?? [], boardThickness: toolBoard!, pocketDepth: toolDepth!, fingerHoles: form.toolFingerHoles }
            : null),
    gridfinityBed: Number(form.gridfinityBed) || 256,
    insertThickness: form.insertKinds.slice(0, form.drawers).some(k => k !== 'none') ? num('insertThickness') : 1 / 4,
    desk,
    blind,
    outlet,
    slideLengths: form.drawerSlides.slice(0, form.drawers).some(Boolean)
      ? form.drawerSlides.slice(0, form.drawers).map(v => (v ? Number(v) : null))
      : undefined,
    load: form.load,
    mount: form.mount,
    mountHeight: form.mount === 'floor' ? undefined : num('mountHeight'),
    cleatHeight: form.mount === 'wall' ? num('cleatHeight') : 3,
    finish: { front: form.finishFront, case: form.finishCase, ...(form.finishTop ? { top: form.finishTop } : {}) },
    bookcase: bookcaseFromFields(form.bookcase, (key, opts) => num(`bookcase.${key}`, opts)),
    run: (() => {
      const run = runFromFields(form.run, (raw, key) => {
        const value = parseLength(raw.trim(), form.units);
        if (value === null || value <= 0) fieldErrors[key as FieldKey] = form.units === 'mm' ? 'Enter millimeters, e.g. 1220' : 'Enter inches, e.g. 48';
        return value ?? 0;
      });
      // With no uppers the run's countertop is the cabinet's countertop settings.
      return run?.enabled && !form.bookcase?.enabled ? { ...run, countertop: counter() } : run;
    })(),
  };
  if (Object.keys(fieldErrors).length > 0) return { config: null, fieldErrors };
  return { config, fieldErrors };
}

/** Every part comes from sheets; the optimizer matches each to a sheet of its thickness. */
function toCutList(plan: DrawerPlan): CutListItem[] {
  return sheetParts(plan.parts).map((part, index) => ({
    id: index + 1,
    project_id: null,
    part_name: part.name,
    qty: part.qty,
    length: decimalString(part.length),
    width: decimalString(part.width),
    thickness: decimalString(part.thickness),
    material: 'plywood',
    sort_order: index,
  }));
}

type DesignSource = { kind: 'project' | 'library'; id: number; title: string } | { kind: 'template'; title: string };

function readStoredSource(): { source: DesignSource | null; snapshot: string | null } {
  try {
    const raw = localStorage.getItem(SOURCE_STORAGE_KEY);
    if (!raw) return { source: null, snapshot: null };
    const parsed = JSON.parse(raw) as { source?: DesignSource; snapshot?: string };
    // Only a library design is worth remembering: it's the one with "unsaved changes" to track.
    return parsed.source?.kind === 'library' && typeof parsed.snapshot === 'string'
      ? { source: parsed.source, snapshot: parsed.snapshot }
      : { source: null, snapshot: null };
  } catch {
    return { source: null, snapshot: null };
  }
}

const errorText = (err: unknown) => (err instanceof Error && err.message ? err.message : 'the request failed');

/** "12" or "12–35". */
function loadRange(pounds: number[]): string {
  const lo = Math.round(Math.min(...pounds));
  const hi = Math.round(Math.max(...pounds));
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

/** Rounds fronts to 1/16" (or 0.5 mm), letting the bottom one take up the difference so the total holds. */
function roundedFronts(heights: number[], units: LengthUnit): string[] {
  const step = units === 'mm' ? 0.5 / 25.4 : 1 / 16;
  const total = heights.reduce((a, b) => a + b, 0);
  const rounded = heights.map(h => Math.round(h / step) * step);
  rounded[rounded.length - 1] += total - rounded.reduce((a, b) => a + b, 0);
  return rounded.map(h => lengthToField(h, units));
}

export default function DrawerBuilder() {
  const navigate = useNavigate();
  const [form, setForm, history] = useHistoryState<FormState>(readStoredForm);
  // A locked design takes no edits, undo and redo included.
  const lockedRef = useRef(false);
  useUndoShortcuts(() => { if (!lockedRef.current) history.undo(); }, () => { if (!lockedRef.current) history.redo(); });
  const [view, setView] = useState<PreviewMode>(readStoredView);
  const [copyStatus, setCopyStatus] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const [storedSource] = useState(readStoredSource);
  /** Where the design on screen came from: a project, a saved library design, or a template. */
  const [source, setSource] = useState<DesignSource | null>(storedSource.source);
  /** The open library design as last saved (or opened), to tell when there are unsaved changes. */
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(storedSource.snapshot);
  const pendingSnapshot = useRef(false);
  const [naming, setNaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [designName, setDesignName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [loadNotice, setLoadNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [library, setLibrary] = useState<LibraryDrawerDesign[]>([]);
  const [addingToProject, setAddingToProject] = useState(false);
  const formRef = useRef(form);
  formRef.current = form;
  const demo = isDemoMode();
  const units = form.units;
  const fmt = (inches: number) => formatBoth(inches, units);
  const oneUnit = (inches: number) => formatLength(inches, units);
  const otherUnit = (inches: number) => otherLength(inches, units);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(form)); } catch { /* convenience only */ }
  }, [form]);
  useEffect(() => {
    try { localStorage.setItem(VIEW_STORAGE_KEY, view); } catch { /* convenience only */ }
  }, [view]);

  const { config: formConfig, fieldErrors } = useMemo(() => toConfig(form), [form]);
  const config = useMemo(() => holdHeight(formConfig), [formConfig]);
  const spec = slideSpec(form.slideType);
  const plan = useMemo(() => (config ? buildDrawerPlan(config) : null), [config]);
  const lockOn = !!form.heightLock && (form.mount ?? 'floor') === 'floor';
  const surface = plan ? workSurfaceHeight(plan) : null;
  const lastFrontEdit = useRef<{ column: number; index: number } | null>(null);
  // Typed fronts under a height lock: when anything moves the work surface off the locked
  // height, the bottom front of each column takes up the difference (or the one above it,
  // when the bottom one was just typed). Runs straight after the edit, so it undoes with it.
  useEffect(() => {
    if (!lockOn || form.heightMode !== 'fronts' || !plan || !config || config.lockedHeight === undefined || surface === null) return;
    const target = config.lockedHeight - (plan.desk ? plan.desk.topThickness : surface - plan.overallHeight);
    const multi = form.columns > 1;
    // The front just typed is spared once; after that the bottom drawer absorbs again.
    const last = lastFrontEdit.current;
    lastFrontEdit.current = null;
    const lists = multi ? form.columnFronts.slice(0, form.columns) : [form.frontHeights.slice(0, form.drawers)];
    let changed = false;
    const next = lists.map((list, c) => {
      const values = list.map(v => parseLength(v.trim(), units));
      if (values.length === 0 || values.some(v => v === null)) return list;
      const delta = target - overallFromFronts(values as number[], config);
      if (Math.abs(delta) < 1 / 64) return list;
      let k = values.length - 1;
      if (last && last.column === c && last.index === k && k > 0) k -= 1;
      const value = values[k]! + delta;
      if (value < 1) return list;
      const field = lengthToField(value, units);
      if (field === list[k]) return list;
      changed = true;
      return list.map((v, i) => (i === k ? field : v));
    });
    if (!changed) return;
    setForm(prev => (multi
      ? { ...prev, columnFronts: [...next, ...prev.columnFronts.slice(next.length)] }
      : { ...prev, frontHeights: [...next[0], ...prev.frontHeights.slice(next[0].length)] }));
    // plan stands in for everything the work surface depends on.
  }, [plan, lockOn]);
  useEffect(() => {
    if (!lockOn || config?.lockedHeight === undefined || !form.lockedHeight) return;
    try { localStorage.setItem(LOCK_STORAGE_KEY, form.lockedHeight); } catch { /* convenience only */ }
  }, [lockOn, config?.lockedHeight, form.lockedHeight]);
  const valid = plan !== null && plan.errors.length === 0;
  // Desktop workbench: the settings and preview fill the window below the page header.
  const layoutRef = useRef<HTMLDivElement>(null);
  const configRef = useRef<HTMLElement>(null);
  useWorkbenchTop(layoutRef);
  // A field that can't be read flags its step, so it's easy to find in a long column.
  const fieldErrorKeys = Object.keys(fieldErrors).join('|');
  const kindTitle = BUILD_SECTION_TITLES[buildKindOf(form)];
  const steps = useMemo(() => DRAWER_STEPS.map(step => {
    const count = fieldErrorKeys ? fieldErrorKeys.split('|').filter(k => stepOfField(k) === step.id).length : 0;
    const named = step.id === 'drawer-step-builtins' ? { ...step, label: kindTitle } : step;
    return count ? { ...named, badge: `${count} to fix` } : named;
  }), [fieldErrorKeys, kindTitle]);

  // The settings and the 3D view point at each other: hovering or editing a setting lights up
  // its part, and clicking a part jumps to its settings.
  const [hoverPart, setHoverPart] = useState<string | null>(null);
  const [focusPart, setFocusPart] = useState<string | null>(null);
  const [pickedPart, setPickedPart] = useState<string | null>(null);
  /**
   * The one cabinet, desk gap or corner of a wall run being edited on its own ("run:N",
   * "ret:N" or "corner"); null shows every setting for the whole unit.
   */
  const [focus, setFocusState] = useState<string | null>(null);
  const setFocus = (key: string | null) => {
    setFocusState(key);
    setPickedPart(key);
    if (key) configRef.current?.scrollTo({ top: 0 });
  };
  const activePart = hoverPart ?? focusPart ?? pickedPart;
  // The settings for the part last clicked in 3D stay marked until another is picked.
  useEffect(() => {
    const root = configRef.current;
    if (!root) return;
    root.querySelectorAll('.is-picked').forEach(x => x.classList.remove('is-picked'));
    if (pickedPart) root.querySelector(`[data-part="${pickedPart}"]`)?.classList.add('is-picked');
  }, [pickedPart]);

  // The template shelf folds away once you're working on a design; the choice is remembered.
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [tab, setTab] = useState<WorkbenchTab>('model');
  // Inside and Materials are shop details most designs never touch: folded until opened.
  const [closedSteps, setClosedSteps] = useState<string[]>(['drawer-step-inside', 'drawer-step-materials']);
  const [shade, setShade] = useState<ViewMode>('shaded');
  /** A cut-list part picked in the tree, the cut list or the 3D view. */
  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  /** The one 3D piece last clicked, by name: its cut size shows over it and in the pane. */
  const [pickedSolid, setPickedSolid] = useState<string | null>(null);
  // Picking a drawer in the tree lights it up in 3D and jumps to its settings, like clicking it in the view.
  const selectDrawer = (index: number) => {
    setSelectedPart(null);
    setPickedSolid(null);
    setFocusState(null);
    setPickedPart(prev => (prev === `pos:${index}` ? null : `pos:${index}`));
    setClosedSteps(prev => prev.filter(x => x !== 'drawer-step-size'));
    window.setTimeout(() => {
      const el = configRef.current?.querySelector<HTMLElement>(`[data-part="pos:${index}"]`);
      if (el) scrollToSetting(el);
    }, 0);
  };
  const toggleStep = (id: string) => setClosedSteps(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  const gotoStep = (id: string) => {
    setFocusState(null);
    setClosedSteps(prev => prev.filter(x => x !== id));
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };
  const solids = useMemo(() => (plan && config && valid ? (plan.run ? runSolids(plan, config) : plan.desk ? deskSolids(plan, config) : drawerSolids(plan, config)) : []), [plan, config, valid]);
  // A countertop or desk top can be finished in wood rather than painted with the case.
  const hasWorktop = solids.some(x => x.worktop);
  const topWood = TOP_WOODS.find(w => w.id === form.finishTop);
  // The model's real footprint, so the 3D view centres and frames it (a blind side running
  // left, a corner run's return reaching forward). Context like an existing desk is left out.
  const extent = useMemo(() => {
    const box = cabinetBox(solids.filter(x => !/\(existing\)/.test(x.name) && x.kind !== 'wall-cleat'));
    if (!box || !plan) return { width: plan?.overallWidth ?? 1, depth: plan?.caseDepth ?? 1, origin: [0, 0] as [number, number] };
    return { width: box.maxX - box.minX, depth: box.maxZ - box.minZ, origin: [box.minX, box.minZ] as [number, number] };
  }, [solids, plan]);
  const cutList = useMemo(() => (plan && valid ? toCutList(plan) : []), [plan, valid]);
  // The picked part's card: a clicked piece (with the cabinet it's in), or a part picked in a list.
  const partCard = useMemo((): PartCardInfo | null => {
    if (!plan || !valid) return null;
    const solid = pickedSolid ? solids.find(s => s.name === pickedSolid) : undefined;
    if (solid) {
      const hit = pickPartOfSolid(plan.parts, solid);
      if (!hit) return null;
      const m = RUN_PREFIX.exec(solid.name);
      // A bookcase over a cabinet is measured on its own, and the cabinet without it.
      const upper = !!m && /^Bookcase /.test(m[3]);
      const group = m ? `${m[1]} ${m[2]}${upper ? ' bookcase' : ''}` : null;
      const box = cabinetBox(m
        ? solids.filter(s => s.name.startsWith(`${m[1]} ${m[2]} · `) && /^.* · Bookcase /.test(s.name) === upper)
        : solids.filter(s => !/\(existing\)/.test(s.name) && s.kind !== 'wall-cleat'));
      // A return cabinet's width runs front to back.
      const across = box ? [box.maxX - box.minX, box.maxZ - box.minZ] : [0, 0];
      const [w, d] = group?.startsWith('Return') ? [across[1], across[0]] : across;
      return {
        piece: solid.name, kind: solid.kind, part: hit.part, size: hit.size,
        within: box ? { label: group ?? (plan.desk?.table ? 'Whole top' : plan.desk ? 'Whole desk' : 'Whole unit'), size: [w, d, box.maxY - box.minY] } : null,
      };
    }
    const part = selectedPart ? plan.parts.find(p => p.name === selectedPart) : undefined;
    return part ? { piece: null, kind: null, part, size: [part.length, part.width, part.thickness].sort((a, b) => b - a) as [number, number, number], within: null } : null;
  }, [plan, valid, solids, pickedSolid, selectedPart]);
  const closePartCard = () => { setPickedSolid(null); setSelectedPart(null); };
  const estimate = useDrawerEstimate(plan && valid ? plan : null, valid ? config : null, units);

  // Sheets the design needs, by plywood thickness, so the cost of a change shows as you make it.
  const sheetSummary = useMemo(() => {
    if (!(plan && valid)) return '';
    return planSheetsByThickness(sheetParts(plan.parts), units).map(g => `${g.sheets.layouts.length} × ${formatBoth(g.thickness, units)}`).join(', ');
  }, [plan, valid, units]);
  const [pinned, setPinned] = useState<{ form: FormState; stats: PlanStats } | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const stats: PlanStats | null = plan && valid ? planStats(plan, sheetSummary) : null;
  // The selected drawer or part, as a test on a solid's name; "Isolate" hides everything else.
  const highlightFn: ((name: string) => boolean) | undefined = plan && config
    ? (activePart ? partMatcher(activePart, plan, config) : selectedPart ? (name: string) => solidLooselyIsPart(selectedPart, name) : undefined)
    : undefined;
  const [isolate, setIsolate] = useState(false);
  // Everything in a wall run that can be picked on its own, for the chips over the view.
  const chips = useMemo(() => runChips(form.run, plan, fmt), [form.run, plan, fmt]);
  const shownFocus = focus && chips.some(c => c.key === focus) ? focus : null;

  // Click a dimension in the 3D view to type a new one. The whole unit's labels set its overall
  // size; with a cabinet or desk gap of a run picked, the labels measure just it and its width
  // can be set (depth and height are the run's, so they're set on the whole unit).
  const single = !!plan && !plan.run && !plan.desk && !plan.blind;
  const focusSection = shownFocus && /^(run|ret):\d+$/.test(shownFocus) ? shownFocus : null;
  const focusOnReturn = !!focusSection?.startsWith('ret');
  const focusField = focusSection && form.run
    ? (focusOnReturn ? form.run.corner?.sections : form.run.sections)?.[Number(focusSection.split(':')[1])] ?? null
    : null;
  const dimsOf = focusSection && plan ? (name: string) => focusOfSolid(name, plan) === focusSection : undefined;
  /** The world axis a picked section's own width runs along: a return cabinet's runs front to back. */
  const focusWidthAxis = focusOnReturn ? 'depth' : 'width';
  const resizeWhole = (axis: 'width' | 'depth', inches: number) => {
    if (!config) return;
    const out = resizeDesign(toSavedDrawerDesign(config, units, form.heightMode), axis, inches);
    const saved = 'error' in out ? null : readSavedDrawerDesign(out.design);
    if (!saved) {
      setLoadNotice({ tone: 'error', text: `Couldn’t make it ${fmt(inches)} ${axis === 'width' ? 'wide' : 'deep'}${'error' in out ? `: ${out.error}` : ''}.` });
      return;
    }
    setCopyStatus('');
    setForm(prev => normalizeDrawers({ ...prev, ...drawerDesignToFields(saved) }));
  };
  const editDimension = (axis: 'width' | 'height' | 'depth', inches: number, shown: number) => {
    if (!plan) return;
    const delta = inches - shown;
    const grow = (text: string | undefined, fallback: string, min = 0.25) => {
      const current = parseLength(text?.trim() ? text : fallback, units);
      return current === null ? null : lengthToField(Math.max(current + delta, min), units);
    };
    // The picked cabinet or desk gap: its own width.
    if (focusSection && focusField && form.run) {
      if (axis !== focusWidthAxis) return;
      const i = Number(focusSection.split(':')[1]);
      const next = focusField.kind === 'desk'
        ? { width: grow(focusField.width, '0', 1) }
        : { cabinetWidth: grow(focusField.cabinetWidth, form.width, 6) };
      if (Object.values(next)[0] === null) return;
      const patch = (list: typeof form.run.sections) => list.map((x, k) => (k === i ? { ...x, ...next } as typeof x : x));
      update({ run: focusOnReturn && form.run.corner
        ? { ...form.run, corner: { ...form.run.corner, sections: patch(form.run.corner.sections) } }
        : { ...form.run, sections: patch(form.run.sections) } });
      return;
    }
    if (axis === 'height') {
      // Under a height lock, the height label moves the lock itself.
      const key = lockOn ? 'lockedHeight' : plan.desk ? 'deskHeight' : 'height';
      const value = grow(form[key], '0', 6);
      if (value !== null) update({ [key]: value, ...(key === 'height' ? { heightMode: 'overall' as const } : {}) } as Partial<FormState>);
      return;
    }
    // A single cabinet's width and depth are its own fields; anything built from many
    // measurements (a run, a desk, a blind corner) is resized as a whole.
    if (single) {
      const value = grow(form[axis], '0');
      if (value !== null) update({ [axis]: value } as Partial<FormState>);
      return;
    }
    resizeWhole(axis, inches);
  };

  // Build packet: cut list, cutting order, hardware, jigs and prints ahead of the illustrated guide, in one printable page.
  const [packetBusy, setPacketBusy] = useState(false);
  const printPacket = async () => {
    if (!plan || !config || packetBusy) return;
    const win = window.open('', '_blank');
    if (!win) {
      setLoadNotice({ tone: 'error', text: 'Pop-up blocked — allow pop-ups for Workshop and try again.' });
      return;
    }
    win.document.write('<p style="font:16px system-ui;padding:24px;color:#15332e">Preparing the build packet — drawing the illustrations…</p>');
    setPacketBusy(true);
    try {
      const guide = drawerGuideSteps(plan, config, units);
      let images = new Map<string, string>();
      try {
        const { renderGuideScenes } = await import('../lib/shelfRender');
        const drawn = guide.steps.filter(step => step.scene !== null);
        const urls = await renderGuideScenes({
          solids: guide.solids, scenes: drawn.map(step => step.scene!), width: plan.run ? plan.run.width : plan.overallWidth, height: plan.totalHeight + plan.lift,
          depth: plan.caseDepth, wallMounted: plan.mount === 'wall', colors: finishColors(config.finish),
        });
        images = new Map(drawn.map((step, i) => [step.id, urls[i]]));
      } catch (err) {
        console.error('Packet illustrations failed', err);
      }
      const extra = drawerPacketHtml({
        plan, config, units, jigs: drawerJigs(plan, config, oneUnit), quantity: quantityLabel,
        hardware: estimate?.hardware ?? [],
        cost: estimate ? { lines: estimate.estimate.lines, total: estimate.estimate.total } : undefined,
      });
      const title = source?.title ?? 'Drawer unit';
      const subtitle = `${fmt(plan.overallWidth)} wide × ${fmt(plan.overallHeight)} tall × ${fmt(plan.overallDepth)} deep · build packet`;
      win.document.open();
      win.document.write(guidePrintHtml(guide, images, title, subtitle, fmt, extra));
      win.document.close();
    } finally {
      setPacketBusy(false);
    }
  };

  // Build tracker: finished guide steps, kept in this browser per design.
  const progressKey = `${PROGRESS_STORAGE_KEY}:${source && source.kind !== 'template' ? `${source.kind}-${source.id}` : 'current'}`;
  const [guideDone, setGuideDone] = useState<string[]>([]);
  useEffect(() => {
    try { setGuideDone(JSON.parse(localStorage.getItem(progressKey) ?? '[]') as string[]); } catch { setGuideDone([]); }
  }, [progressKey]);
  const saveGuideDone = (done: string[]) => {
    setGuideDone(done);
    try { localStorage.setItem(progressKey, JSON.stringify(done)); } catch { /* convenience only */ }
  };

  const drawerLabel = (i: number) => plan?.drawers[i]?.label ?? `Drawer ${i + 1}`;
  // The openings, column by column (each column's list runs top to bottom).
  const positionGroups = form.columns > 1
    ? form.columnDrawers.slice(0, form.columns).reduce<{ title: string | null; start: number; count: number }[]>((groups, count, c) => {
      const prev = groups[groups.length - 1];
      return [...groups, { title: `Column ${c + 1}`, start: prev ? prev.start + prev.count : 0, count }];
    }, [])
    : [{ title: null, start: 0, count: form.drawers }];

  const update = (patch: Partial<FormState>) => {
    setCopyStatus('');
    setForm(prev => ({ ...prev, ...patch }));
  };

  const templatePlans = useMemo(() => DRAWER_TEMPLATES.map(t => {
    const c = toConfig(normalizeDrawers({ ...DEFAULT_FORM, ...t.fields, units: 'in' })).config;
    return c ? { plan: buildDrawerPlan(c), pull: c.pull } : null;
  }), []);

  // Opening anything sets the current design aside first, so it can be restored.
  function applyDesign(fields: FormState, origin: DesignSource) {
    try {
      localStorage.setItem(PREVIOUS_STORAGE_KEY, JSON.stringify(formRef.current));
      setHasPrevious(true);
    } catch {
      setHasPrevious(false);
    }
    setForm(normalizeDrawers(fields));
    setSource(origin);
    // A library design's reference copy is taken from the form once it renders (see below).
    pendingSnapshot.current = origin.kind === 'library';
    setSavedSnapshot(null);
    setNaming(false);
    setSaveMessage(null);
    setLoadNotice(null);
    setAddingToProject(false);
  }

  const applyTemplate = (template: DrawerTemplate) => {
    applyDesign(convertForm(normalizeDrawers({ ...DEFAULT_FORM, ...template.fields, units: 'in' }), units), { kind: 'template', title: template.name });
  };

  const restorePrevious = () => {
    try {
      const raw = localStorage.getItem(PREVIOUS_STORAGE_KEY);
      if (raw) setForm(normalizeDrawers({ ...DEFAULT_FORM, ...(JSON.parse(raw) as Partial<FormState>) }));
      localStorage.removeItem(PREVIOUS_STORAGE_KEY);
    } catch {
      setLoadNotice({ tone: 'error', text: 'Your previous design couldn’t be restored from this browser.' });
    }
    setHasPrevious(false);
    setSource(null);
    setAddingToProject(false);
  };

  // Saved designs, for the "Start from" strip.
  useEffect(() => {
    let cancelled = false;
    listLibraryDrawerDesigns()
      .then(list => !cancelled && setLibrary(list))
      .catch(err => console.error('Saved drawer designs failed to load', err));
    return () => { cancelled = true; };
  }, [source]);

  // ?design=<id> opens a saved library design to edit (from the Projects page).
  const designParam = searchParams.get('design');
  useEffect(() => {
    if (designParam == null) return;
    const id = Number(designParam);
    let cancelled = false;
    const finish = () => setSearchParams(prev => { prev.delete('design'); return prev; }, { replace: true });
    if (!Number.isInteger(id) || id <= 0) {
      setLoadNotice({ tone: 'error', text: `“${designParam}” isn’t a design number, so nothing was opened.` });
      finish();
      return;
    }
    setLoadNotice({ tone: 'info', text: 'Opening the saved design…' });
    getLibraryDrawerDesign(id)
      .then(entry => {
        if (cancelled) return;
        const saved = readSavedDrawerDesign(entry.design);
        if (!saved) {
          setLoadNotice({ tone: 'error', text: `“${entry.name}” couldn’t be read, so your current design was kept.` });
          return;
        }
        applyDesign(drawerDesignToFields(saved), { kind: 'library', id: entry.id, title: entry.name });
      })
      .catch(err => {
        if (!cancelled) setLoadNotice({ tone: 'error', text: `That design couldn’t be opened (${errorText(err)}), so your current design was kept.` });
      })
      .finally(() => !cancelled && finish());
    return () => { cancelled = true; };
  }, [designParam, setSearchParams]);

  // ?project=<id> opens that project's saved drawer design (from its 3D preview).
  const projectParam = searchParams.get('project');
  useEffect(() => {
    if (projectParam == null) return;
    const id = Number(projectParam);
    let cancelled = false;
    const finish = () => setSearchParams(prev => { prev.delete('project'); return prev; }, { replace: true });
    if (!Number.isInteger(id) || id <= 0) {
      setLoadNotice({ tone: 'error', text: `“${projectParam}” isn’t a project number, so nothing was opened.` });
      finish();
      return;
    }
    setLoadNotice({ tone: 'info', text: 'Opening the project’s design…' });
    Promise.all([getProject(id), getDrawerDesign(id)])
      .then(([project, { design }]) => {
        if (cancelled) return;
        const saved = design == null ? null : readSavedDrawerDesign(design);
        if (!saved) {
          setLoadNotice({
            tone: 'error',
            text: design == null
              ? `“${project.title}” has no Built-in Studio design saved, so your current design was kept.`
              : `The design saved on “${project.title}” couldn’t be read, so your current design was kept.`,
          });
          return;
        }
        applyDesign(drawerDesignToFields(saved), { kind: 'project', id, title: project.title });
      })
      .catch(err => {
        if (!cancelled) setLoadNotice({ tone: 'error', text: `Project ${id}’s design couldn’t be opened (${errorText(err)}), so your current design was kept.` });
      })
      .finally(() => !cancelled && finish());
    return () => { cancelled = true; };
  }, [projectParam, setSearchParams]);

  // ── Saved design state ─────────────────────────────────────────────────────
  const currentSnapshot = useMemo(
    () => (config && valid ? JSON.stringify(toSavedDrawerDesign(config, units, form.heightMode)) : null),
    [config, valid, units, form.heightMode],
  );
  useEffect(() => {
    if (pendingSnapshot.current && currentSnapshot) {
      pendingSnapshot.current = false;
      setSavedSnapshot(currentSnapshot);
    }
  }, [currentSnapshot]);
  useEffect(() => {
    try {
      if (source?.kind === 'library' && savedSnapshot) localStorage.setItem(SOURCE_STORAGE_KEY, JSON.stringify({ source, snapshot: savedSnapshot }));
      else localStorage.removeItem(SOURCE_STORAGE_KEY);
    } catch { /* convenience only */ }
  }, [source, savedSnapshot]);
  const openDesign = source?.kind === 'library' ? source : null;
  const openDesignId = openDesign?.id;
  useEffect(() => setConfirmDelete(false), [openDesignId]);
  const dirty = Boolean(openDesign && currentSnapshot && savedSnapshot && currentSnapshot !== savedSnapshot);
  const openEntry = openDesign ? library.find(d => d.id === openDesign.id) ?? null : null;
  const locked = Boolean(openEntry?.locked);
  lockedRef.current = locked;
  const [locking, setLocking] = useState(false);
  const setOpenLocked = async (next: boolean) => {
    if (!openDesign || locking) return;
    setLocking(true);
    setSaveMessage(null);
    try {
      const entry = await updateLibraryDrawerDesign(openDesign.id, { locked: next });
      setLibrary(prev => prev.map(d => (d.id === entry.id ? entry : d)));
      setConfirmDelete(false);
    } catch (err) {
      setSaveMessage({ ok: false, text: `The design wasn’t ${next ? 'locked' : 'unlocked'}: ${errorText(err)}` });
    } finally {
      setLocking(false);
    }
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const saveDesignChanges = async () => {
    if (!openDesign || !config || saving || locked) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const snapshot = currentSnapshot;
      const entry = await updateLibraryDrawerDesign(openDesign.id, { design: toSavedDrawerDesign(config, units, form.heightMode) });
      setSavedSnapshot(snapshot);
      setSource({ kind: 'library', id: entry.id, title: entry.name });
      setSaveMessage({ ok: true, text: `Saved “${entry.name}”.` });
    } catch (err) {
      setSaveMessage({ ok: false, text: `Your changes weren’t saved: ${errorText(err)}. They’re still here — try again.` });
    } finally {
      setSaving(false);
    }
  };

  const saveDesignAsNew = async () => {
    if (!config || saving) return;
    const name = designName.trim();
    if (!name) { setSaveMessage({ ok: false, text: 'Give the design a name first.' }); return; }
    setSaving(true);
    setSaveMessage(null);
    try {
      const snapshot = currentSnapshot;
      const entry = await createLibraryDrawerDesign(name, toSavedDrawerDesign(config, units, form.heightMode));
      setSource({ kind: 'library', id: entry.id, title: entry.name });
      setSavedSnapshot(snapshot);
      setNaming(false);
      setDesignName('');
      setSaveMessage({ ok: true, text: `Saved as “${entry.name}”. Find it on the Projects page or under Start from.` });
    } catch (err) {
      setSaveMessage({ ok: false, text: `The design wasn’t saved: ${errorText(err)}` });
    } finally {
      setSaving(false);
    }
  };

  const deleteOpenDesign = async () => {
    if (!openDesign || saving || locked) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      await deleteLibraryDrawerDesign(openDesign.id);
      setConfirmDelete(false);
      setSource(null);
      setSavedSnapshot(null);
      setSaveMessage({ ok: true, text: `Deleted “${openDesign.title}”. The design on screen is now unsaved.` });
    } catch (err) {
      setSaveMessage({ ok: false, text: `The design wasn’t deleted: ${errorText(err)}` });
    } finally {
      setSaving(false);
    }
  };

  // Switching fills the newly active height from the current design, so nothing changes size.
  const setHeightMode = (heightMode: FormState['heightMode']) => {
    if (heightMode === form.heightMode) return;
    const patch: Partial<FormState> = { heightMode };
    if (plan) {
      if (heightMode === 'fronts') {
        patch.frontHeights = roundedFronts(plan.drawers.filter(d => d.column === 0).map(d => d.front.height), units);
        patch.columnFronts = plan.columns.map(c => roundedFronts(c.drawers.map(i => plan.drawers[i].front.height), units));
      } else {
        patch.height = lengthToField(plan.overallHeight, units);
      }
    }
    update(patch);
  };

  /** One column ↔ several: drawer lists are copied column by column so nothing is lost. */
  const setColumns = (count: number) => {
    const k = Math.min(Math.max(count, 1), MAX_COLUMNS);
    setForm(prev => {
      if (k === prev.columns) return prev;
      const was = prev.columns > 1 ? prev.columnDrawers : [prev.drawers];
      const wasFronts = prev.columns > 1 ? prev.columnFronts : [prev.frontHeights];
      const counts = Array.from({ length: k }, (_, c) => was[c] ?? was[was.length - 1]);
      const fronts = Array.from({ length: k }, (_, c) => wasFronts[c] ?? wasFronts[wasFronts.length - 1]);
      // Per-drawer lists: keep each existing column's slice; new columns copy the last one.
      const regroup = <T,>(list: T[]): T[] => {
        const slices: T[][] = [];
        let at = 0;
        for (const n of was) { slices.push(list.slice(at, at + n)); at += n; }
        return counts.flatMap((_, c) => slices[c] ?? slices[slices.length - 1]);
      };
      const next: FormState = {
        ...prev,
        columns: k,
        columnDrawers: counts,
        columnFronts: fronts,
        columnWidths: Array.from({ length: k }, (_, c) => prev.columnWidths[c] ?? ''),
        drawers: counts.reduce((a, b) => a + b, 0),
        insertKinds: regroup(prev.insertKinds),
        gridColumns: regroup(prev.gridColumns),
        gridRows: regroup(prev.gridRows),
        gridfinityBins: regroup(prev.gridfinityBins),
        toolPockets: regroup(prev.toolPockets),
        drawerSlides: regroup(prev.drawerSlides),
      };
      if (k === 1) { next.drawers = counts[0]; next.frontHeights = fronts[0]; }
      return normalizeDrawers(next);
    });
  };

  const setColumnDrawers = (column: number, count: number) => {
    const n = Math.min(Math.max(count, 1), MAX_DRAWERS);
    // Typing each front: re-spread the changed column over the current case height so it still fits.
    const caseHeight = plan ? (plan.desk ? plan.desk.height - plan.desk.topThickness - plan.baseHeight : plan.caseHeight) : null;
    const respread = form.heightMode === 'fronts' && caseHeight && config
      ? roundedFronts(equalFronts(n, caseHeight - n * config.gap), units)
      : null;
    setForm(prev => {
      const counts = prev.columnDrawers;
      const next: FormState = {
        ...prev,
        insertKinds: resizeColumnSlice(prev.insertKinds, counts, column, n, () => 'none' as const),
        gridColumns: resizeColumnSlice(prev.gridColumns, counts, column, n, last => last ?? 2),
        gridRows: resizeColumnSlice(prev.gridRows, counts, column, n, last => last ?? 2),
        gridfinityBins: resizeColumnSlice(prev.gridfinityBins, counts, column, n, () => []),
        toolPockets: resizeColumnSlice(prev.toolPockets, counts, column, n, () => []),
        drawerSlides: resizeColumnSlice(prev.drawerSlides, counts, column, n, () => ''),
        columnDrawers: counts.map((c, i) => (i === column ? n : c)),
        columnFronts: prev.columnFronts.map((list, i) => (i !== column ? list
          : respread ?? Array.from({ length: n }, (_, j) => list[j] ?? list[list.length - 1] ?? '5'))),
      };
      return normalizeDrawers(next);
    });
  };

  const setColumnFront = (column: number, index: number, value: string) => {
    setCopyStatus('');
    lastFrontEdit.current = { column, index };
    setForm(prev => ({ ...prev, columnFronts: prev.columnFronts.map((list, c) => (c === column ? list.map((v, i) => (i === index ? value : v)) : list)) }));
  };

  const setColumnWidth = (column: number, value: string) =>
    setForm(prev => ({ ...prev, columnWidths: prev.columnWidths.map((v, c) => (c === column ? value : v)) }));

  const setDrawers = (count: number) => {
    const drawers = Math.min(MAX_DRAWERS, Math.max(1, count));
    setForm(prev => normalizeDrawers({ ...prev, drawers }));
  };

  const setInsert = (index: number, patch: { insertKinds?: FormState['insertKinds'][number]; gridColumns?: number; gridRows?: number }) => {
    setCopyStatus('');
    setForm(prev => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as (keyof typeof patch)[]) {
        const list = [...(prev[key] as unknown[])];
        list[index] = patch[key];
        (next as Record<string, unknown>)[key] = list;
      }
      return next;
    });
  };

  const copyInsertToAll = () => setForm(prev => ({
    ...prev,
    insertKinds: prev.insertKinds.map(() => prev.insertKinds[0]),
    gridColumns: prev.gridColumns.map(() => prev.gridColumns[0]),
    gridRows: prev.gridRows.map(() => prev.gridRows[0]),
  }));

  const [perDrawerSlides, setPerDrawerSlides] = useState(() => form.drawerSlides.some(Boolean));
  const setDrawerSlide = (index: number, value: string) =>
    setForm(prev => ({ ...prev, drawerSlides: prev.drawerSlides.map((v, i) => (i === index ? value : v)) }));

  // Your own product links for the hardware, remembered in this browser.
  const [links, setLinks] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(LINKS_STORAGE_KEY) ?? '{}') as Record<string, string>; } catch { return {}; }
  });
  const setLink = (key: string, url: string | null) => setLinks(prev => {
    const next = { ...prev };
    if (url) next[key] = url; else delete next[key];
    try { localStorage.setItem(LINKS_STORAGE_KEY, JSON.stringify(next)); } catch { /* convenience only */ }
    return next;
  });

  // A shallow top drawer: the smallest front whose box still takes the slides; the rest share what's left.
  // With columns, every column gets the same shallow top drawer.
  const shallowTopDrawer = () => {
    if (!plan || !config) return;
    const caseHeight = plan.desk ? plan.desk.height - plan.desk.topThickness - plan.baseHeight : plan.caseHeight;
    const counts = form.columns > 1 ? form.columnDrawers : [form.drawers];
    if (counts.some(n => n < 2)) return;
    const forBox = spec.minBoxHeight + spec.below + BOX_CLEARANCE + config.thickness - config.gap;
    const forPull = pullReach(config.pull, Math.min(...plan.drawers.map(d => d.front.width))) + 1.25;
    // Start from the box and pull minimums, then grow in 1/8" steps until no top drawer
    // has problems of its own (a hand hole, say, needs room for its box-front notch).
    let top = Math.ceil(Math.max(forBox, forPull, 3) * 8) / 8;
    const heightsFor = (h: number, n: number) => [h, ...equalFronts(n - 1, caseHeight - n * config.gap - h)];
    const tryConfig = (h: number): DrawerConfig => (form.columns > 1
      ? { ...config, columns: config.columns!.map((c, i) => ({ ...c, frontHeights: heightsFor(h, counts[i]) })) }
      : { ...config, frontHeights: heightsFor(h, counts[0]) });
    const topOk = (h: number) => !buildDrawerPlan(tryConfig(h)).errors.some(e => /^(Column \d+ )?[Dd]rawer 1(’s|:)/.test(e));
    while (!topOk(top) && top < caseHeight / Math.max(...counts)) top += 1 / 8;
    update({
      heightMode: 'fronts',
      frontHeights: roundedFronts(heightsFor(top, counts[0]), units),
      columnFronts: counts.map(n => roundedFronts(heightsFor(top, n), units)),
    });
  };

  const setFront = (index: number, value: string) => {
    setCopyStatus('');
    lastFrontEdit.current = { column: 0, index };
    setForm(prev => ({ ...prev, frontHeights: prev.frontHeights.map((v, i) => (i === index ? value : v)) }));
  };

  // Spread the fronts over the current case height, equally or growing toward the floor.
  const spreadFronts = (kind: 'equal' | 'graduated', column?: number) => {
    if (!plan || !config) return;
    const caseHeight = plan.desk ? plan.desk.height - plan.desk.topThickness - plan.baseHeight : plan.caseHeight;
    const spread = (n: number) => {
      const available = caseHeight - n * config.gap;
      return roundedFronts(kind === 'equal' ? equalFronts(n, available) : graduatedFronts(n, available), units);
    };
    if (form.columns > 1) {
      update({ columnFronts: form.columnDrawers.map((n, c) => (column === undefined || column === c ? spread(n) : form.columnFronts[c])) });
    } else {
      update({ frontHeights: spread(form.drawers) });
    }
  };

  const copyCutList = async () => {
    if (!plan) return;
    const lines = [
      ['Part', 'Qty', 'Length', 'Width', 'Thickness', 'Notes'].join('\t'),
      ...plan.parts.map(p => [p.name, p.qty, fmt(p.length), fmt(p.width), fmt(p.thickness), withBothUnits(p.note ?? '')].join('\t')),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopyStatus('Cut list copied.');
    } catch (error) {
      console.error('Cut list copy failed', error);
      setCopyStatus('The cut list could not be copied. Select the table instead.');
    }
  };

  // Options that rule each other out: the one that can't be turned on is greyed out with the
  // reason in a tooltip, rather than turned on and then reported as an error.
  const notFloor = form.mount === 'wall' ? 'hangs on the wall' : form.mount === 'under-desk' ? 'stands under an existing desk' : null;
  // What the build-kind choice doesn't already rule out: a bookcase needs a floor-standing cabinet off casters.
  const blockers: { bookcase?: string; countertop?: string } = {
    countertop: countertopBlocker(form),
    bookcase: notFloor ? `A bookcase needs a floor-standing cabinet, and this one ${notFloor}. Set the mounting to the floor.`
      : form.base === 'casters' ? 'A bookcase on a cabinet on casters would tip. Use feet, a toe kick or a plinth.' : undefined,
  };

  /** Just a top on panels or legs: the cabinet's own settings don't apply, so only the top's show. */
  const tableOnly = form.desk && form.deskLayout === 'none';
  // Shelf joinery and plywood for open cubbies and door openings: shop details, under Materials.
  const hasCubby = form.insertKinds.slice(0, form.drawers).includes('cubby');
  const hasDoorFloor = !!plan?.drawers.some(d => d.door && d.shelfY !== null);
  const hasDoorShelves = form.insertKinds.slice(0, form.drawers).some((k, i) => k === 'door' && (form.doorInside[i] ?? 'shelves') === 'shelves');

  const buildKind = buildKindOf(form);
  /** Switches what the design is, turning off what doesn't go with it and fixing what it needs. */
  const setBuildKind = (kind: BuildKind) => {
    if (kind === buildKind) return;
    const patch: Partial<FormState> = { blind: false, desk: false, run: { ...form.run, enabled: kind === 'run' } };
    // Everything but a single cabinet stands on the floor.
    if (kind !== 'single' && form.mount !== 'floor') patch.mount = 'floor';
    if (kind === 'run' && form.base === 'casters') patch.base = 'kick';
    if (kind === 'run' && form.bookcase?.enabled && form.bookcase.seat !== 'countertop') patch.bookcase = { ...form.bookcase, seat: 'countertop' };
    if (kind === 'desk' || kind === 'table') {
      patch.desk = true;
      patch.deskLayout = kind === 'table' ? 'none' : form.deskLayout === 'none' ? 'both' : form.deskLayout;
      // Wide enough for its units and 24″ to sit in, so it doesn't open with an error.
      const unitW = parseLength(form.width, form.units);
      const deskW = parseLength(form.deskWidth, form.units);
      if (kind === 'desk' && unitW !== null && deskW !== null) {
        const n = patch.deskLayout === 'both' ? 2 : 1;
        const need = n * unitW + 24 + (n === 1 ? 3 : 0);
        if (deskW < need) patch.deskWidth = lengthToField(Math.ceil(need), form.units);
      }
    }
    if (kind === 'blind') {
      patch.blind = true;
      if (form.base !== 'kick') patch.base = 'kick';
    }
    // A bookcase goes on a single cabinet or over a run only.
    if ((kind === 'desk' || kind === 'table' || kind === 'blind') && form.bookcase?.enabled) patch.bookcase = { ...form.bookcase, enabled: false };
    setFocusState(null);
    update(patch);
  };
  // The one Countertop group: the cabinet's (or a run's with no uppers), or the one under the uppers.
  const bk = form.bookcase;
  const counterOnBookcase = !!bk?.enabled;
  const counterValue: CountertopValue = counterOnBookcase
    ? { material: bk.counterMaterial, layers: bk.counterLayers, thickness: bk.counterThickness, overhangFront: bk.overhangFront, overhangSides: bk.overhangSides }
    : { material: form.counterMaterial, layers: form.counterLayers, thickness: form.counterThickness, overhangFront: form.counterOverhangFront, overhangSides: form.counterOverhangSides };
  const counterErrors = counterOnBookcase
    ? { thickness: fieldErrors['bookcase.counterThickness' as FieldKey], overhangFront: fieldErrors['bookcase.overhangFront' as FieldKey], overhangSides: fieldErrors['bookcase.overhangSides' as FieldKey] }
    : { thickness: fieldErrors.counterThickness, overhangFront: fieldErrors.counterOverhangFront, overhangSides: fieldErrors.counterOverhangSides };
  const setTop = (wood: TopWood | '') => { setCopyStatus(''); setForm(prev => pickTop(prev, wood)); };
  const setTopMaterial = (material: 'plywood' | 'butcher') => setTop(material === 'plywood' ? '' : form.finishTop || TOP_WOODS[0].id);
  const setCounter = (c: Partial<CountertopValue>) => {
    if (c.material) { setTopMaterial(c.material); return; }
    if (counterOnBookcase) {
      update({ bookcase: { ...bk, ...(c.layers ? { counterLayers: c.layers } : {}),
        ...(c.thickness !== undefined ? { counterThickness: c.thickness } : {}), ...(c.overhangFront !== undefined ? { overhangFront: c.overhangFront } : {}),
        ...(c.overhangSides !== undefined ? { overhangSides: c.overhangSides } : {}) } });
    } else {
      update({ ...(c.layers ? { counterLayers: c.layers } : {}),
        ...(c.thickness !== undefined ? { counterThickness: c.thickness } : {}), ...(c.overhangFront !== undefined ? { counterOverhangFront: c.overhangFront } : {}),
        ...(c.overhangSides !== undefined ? { counterOverhangSides: c.overhangSides } : {}) });
    }
  };
  // A run always has a countertop; a single cabinet's is optional, and its bookcase can stand on the case instead.
  const counterToggle = buildKind === 'run' ? undefined : counterOnBookcase
    ? { label: 'Countertop under the bookcase', checked: bk.seat === 'countertop', hint: 'Off, the bookcase stands straight on the case.', onChange: (on: boolean) => update({ bookcase: { ...bk, seat: on ? 'countertop' : 'stacked' } }) }
    : { label: 'Put a countertop on the cabinet', checked: form.countertop, disabledReason: blockers.countertop,
      hint: 'A work surface on top. Under it the case gets a front and a back stretcher instead of a full top panel — less plywood, and the countertop fastens up through them.',
      onChange: (countertop: boolean) => update({ countertop }) };
  // Turning the bookcase on or off carries the countertop settings across, so they don't jump.
  const updateBookcase = (patch: Partial<NonNullable<FormState['bookcase']>>) => {
    if (patch.enabled === true && !bk.enabled) {
      Object.assign(patch, { counterMaterial: form.counterMaterial, counterLayers: form.counterLayers, counterThickness: form.counterThickness,
        overhangFront: form.counterOverhangFront, overhangSides: form.counterOverhangSides,
        ...(buildKind === 'run' || form.countertop ? { seat: 'countertop' as const } : {}) });
    }
    if (patch.enabled === false && bk.enabled) {
      update({ bookcase: { ...bk, ...patch }, counterMaterial: bk.counterMaterial, counterLayers: bk.counterLayers, counterThickness: bk.counterThickness,
        counterOverhangFront: bk.overhangFront, counterOverhangSides: bk.overhangSides, ...(buildKind === 'single' ? { countertop: bk.seat === 'countertop' } : {}) });
      return;
    }
    update({ bookcase: { ...bk, ...patch } });
  };
  // The top's finish: painted, or a clear-finished wood. Under Fronts & finish, or for a
  // top with no units, under Top & supports.
  const topFinish = hasWorktop && (
    <div className="shelf-height-mode">
      <span className="form-field-label" id="top-finish-label">{tableOnly ? 'Top' : plan?.desk ? 'Desk top' : 'Countertop'}</span>
      <div className="shelf-chips" role="group" aria-labelledby="top-finish-label">
        <button type="button" className="shelf-chip wood-chip" aria-pressed={!form.finishTop} onClick={() => setTop('')}>
          <span className="wood-chip-swatch" style={{ background: form.finishCase }} aria-hidden="true" /> Painted
        </button>
        {TOP_WOODS.map(w => (
          <button key={w.id} type="button" className="shelf-chip wood-chip" aria-pressed={form.finishTop === w.id} onClick={() => setTop(w.id)}>
            <span className="wood-chip-swatch is-wood" style={{ backgroundColor: w.hex }} aria-hidden="true" /> {w.label}
          </button>
        ))}
      </div>
      <small>
        {topWood
          ? `A solid ${topWood.noun} butcher-block slab, clear-finished. It’s bought, so it’s on the hardware list and not on the plywood sheets.`
          : tableOnly ? 'Painted plywood.' : 'Plywood, painted to match the case.'}
      </small>
    </div>
  );
  const unitsFieldset = (
          <fieldset className="shelf-group" data-tour="fs-units">
              <legend>Units</legend>
              <SegmentedControl label="Units" value={units} options={UNIT_OPTIONS} onChange={next => setForm(prev => convertForm(prev, next))} />
              <p className="shelf-group-note">
                Switching converts every size. Any box also takes the other unit: type <kbd>18mm</kbd> or <kbd>3/4"</kbd>.
              </p>
            </fieldset>
  );
  const tk = plan?.desk?.table ?? null;
  const supportWord = form.deskSupport === 'panels' ? 'side panels' : form.deskSupport === 't-frame' ? 'T-frame legs' : 'C-frame legs';
  const deskFieldset = (
    <fieldset className="shelf-group" data-tour="fs-desk" data-part="desk">
      <legend>{tableOnly ? 'Top' : 'Desk'}</legend>
      {form.desk && (
        <>
          {!tableOnly && <SegmentedControl label="Units under it" value={form.deskLayout} options={DESK_LAYOUT_OPTIONS} onChange={deskLayout => update({ deskLayout })} />}
          {(form.deskLayout === 'left' || form.deskLayout === 'right') && (
            <div className="shelf-height-mode">
              <SegmentedControl label={`${form.deskLayout === 'left' ? 'Right' : 'Left'} end`} value={form.deskOpenEnd ?? 'legs'} options={DESK_OPEN_END_OPTIONS} onChange={deskOpenEnd => update({ deskOpenEnd })} />
              <small>{(form.deskOpenEnd ?? 'legs') === 'legs'
                ? 'Two bought desk legs hold up the other end, like the IKEA desks — screwed up into the top on mounting plates.'
                : form.deskOpenEnd === 'ledger'
                  ? 'The other end butts into a cabinet, like a peninsula off a hutch: a ledger screwed to that cabinet carries the top. Match the desk height to the cabinet’s countertop.'
                  : 'A plywood end panel holds up the other end, with a rail under the back of the top so the desk can’t rack.'}</small>
            </div>
          )}
          {tableOnly && (
            <div className="shelf-height-mode">
              <SegmentedControl label="Held up by" value={form.deskSupport ?? 'c-frame'} options={TABLE_SUPPORTS} onChange={deskSupport => update({ deskSupport })} />
              <small>{form.deskSupport === 'panels'
                ? 'A plywood panel under each end, with a rail under the back of the top so it can’t rack.'
                : form.deskSupport === 't-frame'
                  ? 'Bought steel T-frame legs: the post in the middle, a foot on the floor and an arm under the top running front to back.'
                  : 'Bought steel C-frame legs: the post at the back, so nothing’s in the way of your feet at the front.'}</small>
            </div>
          )}
          {tableOnly && (
            <SegmentedControl label="Shape" value={form.deskCorner ? 'corner' : 'straight'} options={TABLE_SHAPE_OPTIONS} onChange={v => update({ deskCorner: v === 'corner' })} />
          )}
          <div className="shelf-field-grid">
            <LengthField unit={units} label={tableOnly ? 'Width' : 'Desk width'} value={form.deskWidth} error={fieldErrors.deskWidth}
              hint={tableOnly
                ? (form.deskCorner ? 'Along the back wall, corner included.' : 'End to end.')
                : plan?.desk ? `${fmt(Math.max(plan.desk.knee, 0))} to sit in ${form.deskLayout === 'both' ? 'between the units' : `beside the unit, inside the ${form.deskOpenEnd === 'panel' ? 'end panel' : form.deskOpenEnd === 'ledger' ? 'ledger' : 'legs'}`}` : undefined} onChange={deskWidth => update({ deskWidth })} />
            <LengthField unit={units} label={tableOnly ? 'Height' : 'Desk height'} value={lockOn ? form.lockedHeight ?? '' : form.deskHeight} error={lockOn ? undefined : fieldErrors.deskHeight} disabled={lockOn}
              hint={lockOn ? 'Held by the height lock (under Size).' : tableOnly ? 'Floor to the top: 29–30″ to sit at, 36″ for a counter, 38–40″ to stand at.' : plan?.desk ? `Units ${fmt(plan.desk.height - plan.desk.topThickness)} tall` : 'Floor to the top; 29–30″ is typical.'} onChange={deskHeight => update({ deskHeight })} />
            <LengthField unit={units} label={tableOnly ? 'Depth' : 'Desk depth'} value={form.deskDepth} error={fieldErrors.deskDepth} onChange={deskDepth => update({ deskDepth })} />
          </div>
          {tableOnly && form.deskCorner && (
            <>
              <SegmentedControl label="Return at the" value={form.deskCornerSide ?? 'right'} options={TABLE_CORNER_SIDES} onChange={deskCornerSide => update({ deskCornerSide })} />
              <div className="shelf-field-grid">
                <LengthField unit={units} label="Return length" value={form.deskReturnLength} error={fieldErrors.deskReturnLength}
                  hint="From the back wall to the end of the return." onChange={deskReturnLength => update({ deskReturnLength })} />
                <LengthField unit={units} label="Return depth" value={form.deskReturnDepth} error={fieldErrors.deskReturnDepth}
                  hint="Across the return." onChange={deskReturnDepth => update({ deskReturnDepth })} />
              </div>
            </>
          )}
          {tableOnly && (
            <div className="shelf-field-grid">
              <LengthField unit={units} label="Set in from the ends" value={form.deskInsetEnds} error={fieldErrors.deskInsetEnds}
                hint={`How far the ${supportWord} sit in from the ends of the top — the overhang. 0 for flush.`} onChange={deskInsetEnds => update({ deskInsetEnds })} />
              <LengthField unit={units} label="Set in from front & back" value={form.deskInsetFront} error={fieldErrors.deskInsetFront}
                hint="How far they stop short of the front and back edges." onChange={deskInsetFront => update({ deskInsetFront })} />
            </div>
          )}
          {tk && (
            <p className="shelf-group-note">
              {fmt(Math.max(tk.knee, 0))} to sit in under the top{tk.returnKnee !== null ? `, ${fmt(Math.max(tk.returnKnee, 0))} under the return` : ''}; {fmt(tk.height)} clear under it.
            </p>
          )}
          {!tableOnly && plan?.desk && plan.desk.knee < 24 && (
            <p className="shelf-group-note">
              You sit {form.deskLayout === 'both' ? 'between the units' : 'beside the unit'}, so that space needs {fmt(24)} or so (at least {fmt(20)}).{' '}
              <Button variant="ghost" onClick={() => update({ deskWidth: lengthToField(plan.desk!.width - plan.desk!.knee + 24, units) })}>
                Widen the desk to {fmt(plan.desk.width - plan.desk.knee + 24)}
              </Button>
            </p>
          )}
          <SegmentedControl label="Top" value={form.deskTopMaterial ?? 'plywood'} options={COUNTER_MATERIAL_OPTIONS} onChange={setTopMaterial} />
          {form.deskTopMaterial === 'butcher' ? (
            <LengthField unit={units} label="Top thickness" value={form.deskTopThickness ?? '1 1/2'} error={fieldErrors.deskTopThickness}
              hint="1 1/2″ is common. Pick its wood under Materials." onChange={deskTopThickness => update({ deskTopThickness })} />
          ) : (
            <SegmentedControl label="Thickness" value={String(form.deskTopLayers) as '1' | '2'} options={TOP_LAYER_OPTIONS} onChange={v => update({ deskTopLayers: v === '1' ? 1 : 2 })} />
          )}
          <div className="form-field">
            <span className="form-field-label" id="desk-grommets">Cord grommets</span>
            <Stepper labelledBy="desk-grommets" value={form.deskGrommets ?? 0} min={0} max={4} onChange={deskGrommets => update({ deskGrommets })} noun="grommet" />
            <small>{fmt(2)} holes along the back over the knee space, for monitor and charger cords.</small>
          </div>
          {!tableOnly && form.heightMode === 'fronts' && (
            <small>With “Each front”, the fronts must add up to the space under the top — use “Make equal” to fit them.</small>
          )}
        </>
      )}
    </fieldset>
  );

  return (
    <PageFrame maxWidth={2000} className="shelf-page wb-page">
      <header className="wb-topbar">
        <Button variant="ghost" onClick={() => navigate(-1)} className="wb-back">
          <ArrowLeft size={16} aria-hidden="true" />
          Back
        </Button>
        <h1 className="wb-title">Built-in Studio</h1>
        <div className="wb-tabs" role="tablist" aria-label="Workspace">
          {WORKBENCH_TABS.map(t => (
            <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} className="wb-tab" onClick={() => setTab(t.value)}>{t.label}</button>
          ))}
        </div>
      <div className="shelf-design-bar" role="region" aria-label="Saved design">
        <div className="shelf-design-bar-name">
          <Save size={16} aria-hidden="true" />
          <strong>{openDesign ? openDesign.title : 'Untitled design'}</strong>
          <span className={`shelf-design-status ${openDesign ? (dirty ? 'is-dirty' : 'is-saved') : ''}`}>
            {openDesign ? (dirty ? 'Unsaved changes' : 'Saved') : 'Not saved yet'}
          </span>
          {locked && <span className="shelf-design-status is-locked"><Lock size={12} aria-hidden="true" /> Locked</span>}
          {openEntry && <DesignUsageNote usage={openEntry.used_in} />}
        </div>
        {demo ? (
          <span className="is-muted">Demo mode is read-only — sign in to save designs.</span>
        ) : naming ? (
          <form className="shelf-design-bar-form" onSubmit={e => { e.preventDefault(); void saveDesignAsNew(); }}>
            <input value={designName} onChange={e => setDesignName(e.target.value)} placeholder="Name this design" aria-label="Design name" maxLength={120} autoFocus />
            <Button type="submit" variant="primary" disabled={saving || !config}>
              {saving ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} Save
            </Button>
            <Button variant="ghost" onClick={() => { setNaming(false); setSaveMessage(null); }}>Cancel</Button>
          </form>
        ) : (
          <span className="shelf-design-bar-actions">
            {openEntry && (
              <Button
                variant={locked ? 'secondary' : 'ghost'}
                onClick={() => void setOpenLocked(!locked)}
                disabled={locking || (!locked && dirty)}
                aria-pressed={locked}
                title={locked ? 'Unlock to change, rename or delete this design' : dirty ? 'Save or undo your changes before locking' : 'Lock so this design can’t be changed by accident'}
              >
                {locked ? <LockOpen size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />} {locked ? 'Unlock' : 'Lock'}
              </Button>
            )}
            {openDesign && !locked && (
              <Button variant="primary" onClick={() => void saveDesignChanges()} disabled={saving || !dirty || !config}>
                {saving ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} Save
              </Button>
            )}
            <Button
              variant={openDesign ? 'ghost' : 'primary'}
              onClick={() => { setNaming(true); setDesignName(openDesign ? `${openDesign.title} copy` : ''); setSaveMessage(null); }}
              disabled={!config || !valid}
            >
              <Save size={16} aria-hidden="true" /> {openDesign ? 'Save as new…' : 'Save design…'}
            </Button>
            {openDesign && hasPrevious && (
              <Button variant="ghost" onClick={restorePrevious}><RotateCcw size={16} aria-hidden="true" /> Restore previous design</Button>
            )}
            {openDesign && !locked && (confirmDelete ? (
              <>
                <span className="is-muted">Delete “{openDesign.title}”? It’s also removed from any room using it.</span>
                <Button variant="danger" onClick={() => void deleteOpenDesign()} disabled={saving}>Delete</Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)} disabled={saving}>Keep</Button>
              </>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)} disabled={saving}>
                <Trash2 size={16} aria-hidden="true" /> Delete design
              </Button>
            ))}
          </span>
        )}
      </div>
        <span className="wb-topbar-actions">
          <span className="wb-history">
            <Button variant="ghost" onClick={history.undo} disabled={locked || !history.canUndo} aria-label="Undo" title="Undo (⌘Z)"><Undo2 size={16} aria-hidden="true" /></Button>
            <Button variant="ghost" onClick={history.redo} disabled={locked || !history.canRedo} aria-label="Redo" title="Redo (⇧⌘Z)"><Redo2 size={16} aria-hidden="true" /></Button>
          </span>
          <TutorialButton tour="drawers" />
          <Button variant={showCompare ? 'secondary' : 'ghost'} onClick={() => setShowCompare(open => !open)} aria-expanded={showCompare}>
            <GitCompare size={16} aria-hidden="true" /> Compare
          </Button>
          <Button variant={templatesOpen ? 'secondary' : 'ghost'} onClick={() => { setTemplatesOpen(open => !open); setTab('model'); }} aria-expanded={templatesOpen} aria-controls="drawer-templates">
            <Library size={16} aria-hidden="true" /> Templates
          </Button>
          <Link className="btn btn-ghost" to="/built-ins/projects">
            <LayoutGrid size={16} aria-hidden="true" /> Projects &amp; rooms
          </Link>
          <Button variant="ghost" onClick={() => { setForm(convertForm(DEFAULT_FORM, units)); setSource(null); }}>
            <RotateCcw size={16} aria-hidden="true" /> Reset design
          </Button>
        </span>
      </header>


      {(loadNotice || saveMessage || (source && source.kind !== 'library')) && (
        <div className="wb-docbar">
      {loadNotice && (
        <p className={`shelf-source-banner ${loadNotice.tone === 'error' ? 'is-error' : ''}`} role={loadNotice.tone === 'error' ? 'alert' : 'status'}>
          {loadNotice.tone === 'error' && <AlertCircle size={16} aria-hidden="true" />}
          <span>{loadNotice.text}</span>
        </p>
      )}
      {source && source.kind !== 'library' && (
        <div className="shelf-source-banner" role="status">
          <FolderOpen size={16} aria-hidden="true" />
          <span>
            {source.kind === 'project' && (
              <>Editing the design from <Link to={`/projects/${source.id}`}>“{source.title}”</Link>. Changes stay here until
              you save them back with <strong>Add to project → Replace them</strong>.</>
            )}
            {source.kind === 'template' && (
              <>Started from {source.title}.{source.title.startsWith('ALEX') ? ' Sizes come from IKEA’s listing and are approximate — measure one if you’re matching it.' : ''}</>
            )}
          </span>
          <span className="shelf-source-actions">
            {source.kind === 'project' && (
              <Button variant="ghost" onClick={() => setAddingToProject(true)}>
                <FolderPlus size={16} aria-hidden="true" /> Save back to project
              </Button>
            )}
            {hasPrevious && (
              <Button variant="ghost" onClick={restorePrevious}>
                <RotateCcw size={16} aria-hidden="true" /> Restore previous design
              </Button>
            )}
          </span>
        </div>
      )}

        {saveMessage && (
          <p className={saveMessage.ok ? 'shelf-add-project-ok' : 'shelf-add-project-error'} role="status">
            {saveMessage.ok ? <Check size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}
            <span>{saveMessage.text}</span>
          </p>
        )}
        </div>
      )}

      {showCompare && (
        <ComparePanel
          pinned={pinned !== null}
          rows={pinned && stats ? compareRows(pinned.stats, stats, fmt) : null}
          onPin={() => { if (stats) setPinned({ form, stats }); }}
          onClear={() => setPinned(null)}
          onRestore={() => { if (pinned) setForm(pinned.form); }}
        />
      )}

      {tab === 'model' && (
        <div className={`wb-grid${templatesOpen ? ' has-templates' : ''}`} ref={layoutRef}>
          {templatesOpen ? (
            <aside id="drawer-templates" className="wb-tree drawer-templates is-side" aria-label="Templates and saved designs">
              <div className="drawer-templates-head">
                <h2>Start from</h2>
                <Button variant="ghost" onClick={() => setTemplatesOpen(false)} aria-label="Close templates" title="Close templates">
                  <X size={14} aria-hidden="true" />
                </Button>
              </div>
              <ul>
                {DRAWER_TEMPLATES.map((t, i) => {
                  const thumb = templatePlans[i];
                  return (
                    <li key={t.id}>
                      <button type="button" className="drawer-template" onClick={() => applyTemplate(t)} title={t.description}>
                        {thumb && <img src={drawerThumbnailDataUrl(thumb.plan, thumb.pull, 72)} alt="" />}
                        <span>
                          <strong>{t.name}</strong>
                          <small>{thumb ? `${sizeText(fmt(thumb.plan.overallWidth), fmt(thumb.plan.overallHeight))}` : ''}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {library.length > 0 && (
                <>
                  <h2>Saved designs</h2>
                  <ul>
                    {library.map(entry => {
                      const saved = readSavedDrawerDesign(entry.design);
                      const p = saved ? buildDrawerPlan(saved.config) : null;
                      return (
                        <li key={entry.id}>
                          <button
                            type="button"
                            className="drawer-template"
                            disabled={!saved}
                            onClick={() => saved && applyDesign(drawerDesignToFields(saved), { kind: 'library', id: entry.id, title: entry.name })}
                          >
                            {p && saved && p.errors.length === 0 && <img src={drawerThumbnailDataUrl(p, saved.config.pull, 72, saved.config.finish?.front)} alt="" />}
                            <span>
                              <strong>{entry.name}</strong>
                              <small>{p ? `${sizeText(formatBoth(p.overallWidth, saved!.units), formatBoth(p.overallHeight, saved!.units))}` : 'Can’t be read'}</small>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </aside>
          ) : (
          <nav className="wb-tree" aria-label="Design tree">
            <button type="button" className="wb-tree-item is-root is-active" onClick={() => configRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}>
              <ChevronDown size={14} aria-hidden="true" /> Built-in unit
            </button>
            {(tableOnly ? steps.filter(x => x.id === 'drawer-step-size' || x.id === 'drawer-step-materials') : steps).map(step => (
              <button key={step.id} type="button" className="wb-tree-item is-child" onClick={() => gotoStep(step.id)}>
                {tableOnly && step.id === 'drawer-step-size' ? 'Top & supports' : step.label}
                {step.badge && <span className="wb-tree-badge">{step.badge}</span>}
              </button>
            ))}
            {plan && valid && (
              <>
                {!tableOnly && <div className="wb-tree-label">Drawers · {plan.drawers.length}</div>}
                {plan.drawers.map(d => (
                  <button key={d.index} type="button" className={`wb-tree-part is-pickable${pickedPart === `pos:${d.index}` ? ' is-active' : ''}`} aria-pressed={pickedPart === `pos:${d.index}`}
                    onClick={() => selectDrawer(d.index)}>
                    <span>{d.label}</span><span className="wb-tree-meta">{d.open ? 'open' : <BothUnits text={fmt(d.front.height)} />}</span>
                  </button>
                ))}
                <div className="wb-tree-label">Parts · {plan.parts.reduce((sum, part) => sum + part.qty, 0)}</div>
                {plan.parts.map(part => (
                  <button key={part.name} type="button" className={`wb-tree-part is-pickable${selectedPart === part.name ? ' is-active' : ''}`} aria-pressed={selectedPart === part.name}
                    onClick={() => { setPickedPart(null); setPickedSolid(null); setSelectedPart(prev => (prev === part.name ? null : part.name)); }}>
                    <span>{part.name}</span><span className="wb-tree-meta">×{part.qty}</span>
                  </button>
                ))}
              </>
            )}
          </nav>
          )}

        <section className="shelf-preview" aria-labelledby="drawer-preview-title">
          <WorkbenchIntro storageKey="workshop-builtins-intro" name="Built-in Studio" />
          <header className="shelf-preview-head">
            <h2 id="drawer-preview-title" className="sr-only">Preview</h2>
            {plan && config && (
              <dl className="shelf-summary">
                {plan.desk?.table ? (
                  <>
                    <Stat label="Top" value={`${sizeText(fmt(plan.desk.width), fmt(plan.desk.depth))}${plan.desk.table.corner ? ` + ${fmt(plan.desk.table.corner.length - plan.desk.depth)} return` : ''}`} />
                    <Stat label="Height" value={fmt(plan.desk.height)} />
                    <Stat label="Room to sit" value={fmt(Math.max(plan.desk.knee, 0))} />
                  </>
                ) : plan.desk ? (
                  <>
                    <Stat label="Desk" value={`${sizeText(fmt(plan.desk.width), fmt(plan.desk.height))}`} />
                    <Stat label="Units" value={`${plan.unitCount} × ${fmt(plan.overallWidth)}`} />
                    <Stat label="Room to sit" value={fmt(Math.max(plan.desk.knee, 0))} />
                  </>
                ) : (
                  <>
                    <Stat label={plan.run ? 'Wall run' : 'Overall width'} value={fmt(plan.run ? plan.run.width : plan.blind ? plan.blind.totalWidth : plan.overallWidth)} />
                    {lockOn && surface !== null
                      ? <Stat label="Height · locked" value={fmt(surface)} />
                      : <Stat label={plan.bookcase ? 'Height with bookcase' : plan.countertop ? 'Height with countertop' : 'Overall height'} value={fmt(plan.bookcase || plan.run || plan.countertop ? plan.totalHeight : plan.overallHeight)} />}
                    <Stat label="Overall depth" value={fmt(plan.overallDepth)} />
                  </>
                )}
                {!plan.desk?.table && <Stat
                  label="Slides"
                  value={plan.slideLength > 0
                    ? [...new Set(plan.drawers.filter(d => !d.open).map(d => d.box.depth))].sort((a, b) => b - a)
                      .map(l => `${plan.drawers.filter(d => !d.open && d.box.depth === l).length * plan.unitCount} × ${fmt(l)}`).join(' + ') || '—'
                    : '—'}
                  accent
                />}
              </dl>
            )}
            <span className="wb-view-controls">
              {view === '3d' && <SegmentedControl label="Display style" value={shade} options={SHADE_OPTIONS} onChange={setShade} />}
              {view === '3d' && highlightFn && (
                <Button variant={isolate ? 'secondary' : 'ghost'} onClick={() => setIsolate(v => !v)} aria-pressed={isolate} title="Hide everything except the selection">
                  <Focus size={16} aria-hidden="true" /> Isolate
                </Button>
              )}
              <SegmentedControl label="Preview mode" value={view} options={VIEW_OPTIONS} onChange={setView} />
            </span>
          </header>
          {chips.length > 0 && (
            <div className="drawer-chips" role="toolbar" aria-label="Pick a part of the run to edit">
              <button type="button" className={`drawer-chip${shownFocus ? '' : ' is-active'}`} aria-pressed={!shownFocus} onClick={() => { setPickedSolid(null); setFocus(null); }}>
                Whole unit
              </button>
              {chips.map(c => (
                <button key={c.key} type="button" className={`drawer-chip${shownFocus === c.key ? ' is-active' : ''}`} aria-pressed={shownFocus === c.key}
                  onClick={() => { setPickedSolid(null); setFocus(shownFocus === c.key ? null : c.key); }}
                  onPointerEnter={() => setHoverPart(c.key)} onPointerLeave={() => setHoverPart(null)}>
                  {c.label}{c.detail && <small>{c.detail}</small>}
                </button>
              ))}
            </div>
          )}
          {plan && config ? (
            <>
              <IssuesPanel errors={plan.errors} warnings={plan.warnings} fieldErrors={fieldErrors} />
              {view === '3d' && valid ? (
                <Suspense fallback={<div className="shelf-viewer"><p className="shelf-viewer-status">Loading 3D view…</p></div>}>
                  <ShelfViewer3D
                    mode={shade}
                    onEditDimension={locked ? undefined : editDimension}
                    parseLength={text => parseLength(text, units)}
                    dimsOf={dimsOf}
                    dimsKey={focusSection ?? ''}
                    dimsTitle={focusSection ? chips.find(c => c.key === focusSection)?.label : undefined}
                    dimAxes={focusField?.kind === 'desk' ? [focusWidthAxis] : undefined}
                    dimLetters={focusOnReturn ? { width: 'D', depth: 'W' } : undefined}
                    editableAxes={focusSection ? [focusWidthAxis] : undefined}
                    highlight={highlightFn}
                    highlightKey={`${activePart ?? ''}|${selectedPart ?? ''}`}
                    tag={partCard?.piece ? { solid: partCard.piece, ...partTagText(partCard, fmt) } : null}
                    onPick={name => {
                      const solid = solids.find(s => s.name === name);
                      setPickedSolid(solid ? name : null);
                      setSelectedPart((solid && pickPartOfSolid(plan.parts, solid)?.part?.name) ?? null);
                      // A cabinet, desk gap or the corner of a wall run opens on its own.
                      const own = focusOfSolid(name, plan);
                      if (own && chips.some(c => c.key === own)) { setFocus(own); return; }
                      setFocusState(null);
                      const key = partOfSolid(name, plan, config);
                      setPickedPart(key);
                      const el = configRef.current?.querySelector<HTMLElement>(`[data-part="${key}"]`);
                      if (el) scrollToSetting(el);
                    }}
                    solids={isolate && highlightFn ? solids.filter(x => highlightFn(x.name)) : solids}
                    formatLength={fmt}
                    width={extent.width}
                    height={plan.desk ? plan.desk.height : plan.totalHeight + plan.lift}
                    depth={extent.depth}
                    origin={extent.origin}
                    wallMounted={plan.mount === 'wall'}
                    colors={finishColors(config.finish)}
                    label={plan.desk
                      ? `3D view of a ${fmt(plan.desk.width)} desk on ${plan.unitCount} drawer unit${plan.unitCount === 1 ? '' : 's'}`
                      : `3D view of a ${fmt(plan.overallWidth)} wide, ${fmt(plan.totalHeight)} tall drawer unit with ${plan.drawers.length} drawers${plan.bookcase ? ' and a bookcase on top' : ''}`}
                  />
                </Suspense>
              ) : plan.desk?.table ? (
                <TableViews plan={plan} config={config} fmt={fmt} />
              ) : (
                <div className="builder-drawings">
                  <DrawerElevation plan={plan} config={config} fmt={fmt} />
                  <div className="builder-views">
                    <SideView plan={plan} config={config} fmt={fmt} />
                    <TopView plan={plan} config={config} fmt={fmt} />
                  </div>
                  <DrawerSection plan={plan} config={config} fmt={fmt} />
                </div>
              )}
            </>
          ) : (
            <>
              <IssuesPanel errors={[]} warnings={[]} fieldErrors={fieldErrors} onJump={() => setClosedSteps([])} />
              <p className="shelf-placeholder">Fix the highlighted measurements to see the drawing.</p>
            </>
          )}
        </section>

        <section className="shelf-config wb-inspector" aria-labelledby="drawer-config-title" ref={configRef}
          onPointerOver={e => setHoverPart((e.target as HTMLElement).closest<HTMLElement>('[data-part]')?.dataset.part ?? null)}
          onPointerLeave={() => setHoverPart(null)}
          onFocus={e => setFocusPart((e.target as HTMLElement).closest<HTMLElement>('[data-part]')?.dataset.part ?? null)}
          onBlur={() => setFocusPart(null)}>
          <h2 id="drawer-config-title" className="sr-only">Properties</h2>
          <InspectorLockContext.Provider value={locked}>
          {locked && (
            <p className="wb-lock-note" role="status">
              <Lock size={14} aria-hidden="true" />
              <span>“{openDesign?.title}” is locked, so its settings are read-only.</span>
              {!demo && <Button variant="ghost" onClick={() => void setOpenLocked(false)} disabled={locking}>Unlock</Button>}
            </p>
          )}
          {partCard && tab === 'model' && (
            <DrawerPartCard info={partCard} fmt={fmt} onClose={closePartCard} onShowCutList={() => setTab('cutlist')} />
          )}
          {shownFocus && form.run && (
            <fieldset className="wb-lock-fieldset" disabled={locked}>
            <DrawerSelectionInspector
              focus={shownFocus}
              value={form.run}
              plan={plan}
              units={units}
              fmt={fmt}
              errors={Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => k.startsWith('run.')).map(([k, v]) => [k.slice(4), v]))}
              cabinetWidth={form.width}
              designPositions={form.insertKinds.slice(0, form.drawers).map(k => (k === 'door' ? 'door' : k === 'cubby' ? 'open' : 'drawer'))}
              onChange={patch => update({ run: { ...form.run, ...patch } })}
              onFocus={setFocus}
              onEditDesign={() => {
                setFocus(null);
                setClosedSteps(prev => prev.filter(x => x !== 'drawer-step-size'));
                window.setTimeout(() => {
                  const el = configRef.current?.querySelector<HTMLElement>('[data-tour="fs-drawers"]');
                  if (el) scrollToSetting(el);
                }, 0);
              }}
            />
            </fieldset>
          )}
          <div className="wb-inspector-all" hidden={!!shownFocus}>
          <fieldset className="shelf-group is-titled drawer-build-kind" data-tour="fs-kind" disabled={locked}>
            <legend>What are you building?</legend>
            <div className="shelf-chips" role="group" aria-label="What are you building?">
              {BUILD_KINDS.map(k => (
                <button key={k.value} type="button" className="shelf-chip" aria-pressed={buildKind === k.value} onClick={() => setBuildKind(k.value)}>{k.label}</button>
              ))}
            </div>
            <small>{BUILD_KINDS.find(k => k.value === buildKind)?.hint}</small>
          </fieldset>
          {chips.length > 0 && (
            <p className="drawer-pick-hint">Click a cabinet in the view, or one of the buttons over it, to edit just that cabinet.</p>
          )}

          {tableOnly && (
            <InspectorSection id="drawer-step-size" title="Top &amp; supports" open={!closedSteps.includes('drawer-step-size')} onToggle={() => toggleStep('drawer-step-size')}>
              {deskFieldset}
              <fieldset className="shelf-group" data-part="desk">
                <legend>Finish</legend>
                {topFinish}
              </fieldset>
            </InspectorSection>
          )}
          {!tableOnly && (
          <InspectorSection id="drawer-step-size" title="Size &amp; layout" open={!closedSteps.includes('drawer-step-size')} onToggle={() => toggleStep('drawer-step-size')}>
          <fieldset className="shelf-group" data-tour="fs-size" data-part="case">
            <legend>Size</legend>
            <div className="shelf-field-grid">
              <LengthField
                unit={units}
                label="Overall width"
                value={form.width}
                error={fieldErrors.width}
                hint={plan ? `Drawer boxes ${fmt(plan.interiorWidth - 1)} wide` : undefined}
                onChange={width => update({ width })}
              />
              <LengthField
                unit={units}
                label="Overall depth"
                value={form.depth}
                error={fieldErrors.depth}
                hint={plan && plan.slideLength > 0 ? `Fits ${fmt(plan.slideLength)} slides` : 'Fronts included'}
                onChange={depth => update({ depth })}
              />
              {form.heightMode === 'overall' && !form.desk && form.mount !== 'under-desk' && !lockOn && (
                <LengthField
                  unit={units}
                  label="Overall height"
                  value={form.height}
                  error={fieldErrors.height}
                  hint={plan && plan.baseHeight > 0 ? `Includes the ${fmt(plan.baseHeight)} ${form.base === 'feet' ? 'feet' : form.base === 'casters' ? 'casters' : form.base === 'flush' ? 'plinth' : 'toe kick'}` : undefined}
                  onChange={height => update({ height })}
                />
              )}
            </div>
            <div className="shelf-height-mode drawer-height-lock" data-part="height-lock">
              <Toggle
                label="Lock the height"
                checked={lockOn}
                disabledReason={form.mount === 'wall'
                  ? 'A wall-hung cabinet is placed by where it hangs. Lock the height on floor-standing cabinets.'
                  : form.mount === 'under-desk' ? 'Under a desk the height comes from the desk it fits beneath.' : undefined}
                hint="Holds the work surface — the countertop or desk top, or else the top of the case — at one height while you change the top, the base or the drawers. Lock every cabinet in a room to the same height."
                onChange={on => update(on
                  ? { heightLock: true, lockedHeight: form.lockedHeight || rememberedLock() || lengthToField(surface ?? 30, units) }
                  : { heightLock: false })}
              />
              {lockOn && (
                <>
                  <LengthField
                    unit={units}
                    label={plan?.desk ? 'Desk top at' : plan && (plan.countertop || plan.run || plan.bookcase?.countertop) ? 'Countertop at' : 'Top of the case at'}
                    value={form.lockedHeight ?? ''}
                    error={fieldErrors.lockedHeight}
                    onChange={lockedHeight => update({ lockedHeight })}
                  />
                  {plan && config?.lockedHeight !== undefined && (
                    <small className={surface !== null && Math.abs(surface - config.lockedHeight) > 1 / 64 ? 'is-warning' : undefined}>
                      {surface !== null && Math.abs(surface - config.lockedHeight) > 1 / 64
                        ? `It can’t hold ${fmt(config.lockedHeight)} right now — the drawers come to ${fmt(surface)}. Make a front smaller or use “Make equal”.`
                        : form.heightMode === 'fronts'
                          ? `Floor to the top, ${fmt(config.lockedHeight)}. Change a front and the bottom drawer in its column takes up the difference.`
                          : `Floor to the top, ${fmt(config.lockedHeight)}: a ${fmt(plan.desk ? plan.desk.height - plan.desk.topThickness : plan.overallHeight)} case${surface !== null && !plan.desk && surface - plan.overallHeight > 1 / 64 ? ` under a ${fmt(surface - plan.overallHeight)} top` : plan.desk ? ` under a ${fmt(plan.desk.topThickness)} top` : ''}. The drawers share what’s left.`}
                    </small>
                  )}
                </>
              )}
            </div>
            {!lockOn && (form.heightMode !== 'overall' || form.desk || form.mount === 'under-desk') && (
              <p className="shelf-group-note">
                Overall height{plan ? ` ${fmt(plan.overallHeight)}` : ''}: {form.heightMode !== 'overall' ? 'the fronts add up to it (under Drawers & doors)'
                  : form.desk ? 'set by the desk height (under Built-ins)' : 'sized to fit under your desk (under Base)'}.
              </p>
            )}
          </fieldset>

          <fieldset className="shelf-group" data-tour="fs-drawers">
            <legend>Drawers &amp; doors</legend>
            <div className="shelf-height-mode">
              <SegmentedControl label="Set the height by" value={form.heightMode} options={HEIGHT_MODE_OPTIONS} onChange={setHeightMode} />
              <small>
                {form.heightMode === 'overall'
                  ? 'Equal fronts share the overall height.'
                  : `Type each front’s height. The overall height adds up the fronts, a ${fmt(config?.gap ?? 0.125)} gap per drawer and the base${plan ? ` — ${fmt(plan.overallHeight)} now` : ''}.`}
              </small>
            </div>
            <div className="shelf-field-grid">
              <div className="form-field">
                <span className="form-field-label" id="column-count-label">Columns</span>
                <Stepper labelledBy="column-count-label" value={form.columns} min={1} max={MAX_COLUMNS} onChange={setColumns} noun="column" />
              </div>
              {form.columns === 1 && (
                <div className="form-field">
                  <span className="form-field-label" id="drawer-count-label">Number of drawers</span>
                  <Stepper labelledBy="drawer-count-label" value={form.drawers} min={1} max={MAX_DRAWERS} onChange={setDrawers} noun="drawer" />
                </div>
              )}
              <LengthField
                unit={units}
                label="Gap between fronts"
                value={form.gap}
                error={fieldErrors.gap}
                hint="Half of it shows at the top, bottom and sides."
                onChange={gap => update({ gap })}
              />
            </div>
            {form.columns > 1 && (
              <>
                <div className="shelf-height-mode">
                  <span className="form-field-label">Column widths</span>
                  <SegmentedControl label="Column widths" value={form.columnWidthMode} options={COLUMN_WIDTH_OPTIONS} onChange={columnWidthMode => update({ columnWidthMode })} />
                  <small>Partitions between columns are {fmt(config?.thickness ?? 0.75)} case plywood; the slides screw to both faces.</small>
                </div>
                <div className="drawer-columns">
                  {form.columnDrawers.map((count, c) => {
                    const layout = plan?.columns[c];
                    const last = c === form.columns - 1;
                    return (
                      <div className="shelf-bay-card" key={c} data-part={`col:${c}`}>
                        <div className="shelf-bay-card-head">
                          <strong id={`column-${c}-label`}>Column {c + 1}</strong>
                          {layout && <small>{fmt(layout.width)} opening</small>}
                        </div>
                        <div className="shelf-bay-card-controls">
                          <div className="form-field">
                            <span className="form-field-label" id={`column-${c}-drawers`}>Drawers</span>
                            <Stepper labelledBy={`column-${c}-drawers`} value={count} min={1} max={MAX_DRAWERS} onChange={v => setColumnDrawers(c, v)} noun="drawer" />
                          </div>
                          {form.columnWidthMode === 'custom' && !last && (
                            <LengthField unit={units} label="Opening width" value={form.columnWidths[c] ?? ''} error={fieldErrors[`columnWidths.${c}`]} onChange={v => setColumnWidth(c, v)} />
                          )}
                          {form.columnWidthMode === 'custom' && last && <small>Takes the rest{layout ? `: ${fmt(layout.width)}` : ''}.</small>}
                        </div>
                        {form.heightMode === 'fronts' && (
                          <>
                            <div className="drawer-fronts">
                              {(form.columnFronts[c] ?? []).map((value, i) => (
                                <LengthField
                                  key={i}
                                  unit={units}
                                  label={`Drawer ${i + 1}${i === 0 ? ' (top)' : i === count - 1 ? ' (bottom)' : ''}`}
                                  value={value}
                                  error={fieldErrors[`columnFronts.${c}.${i}`]}
                                  onChange={v => setColumnFront(c, i, v)}
                                />
                              ))}
                            </div>
                            <span className="shelf-source-actions">
                              <Button variant="ghost" onClick={() => spreadFronts('equal', c)} disabled={!plan}>Make equal</Button>
                            </span>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
                {form.heightMode === 'fronts' && (
                  <span className="shelf-source-actions">
                    <Button variant="ghost" onClick={() => spreadFronts('equal')} disabled={!plan}>Make all equal</Button>
                    <Button variant="ghost" onClick={() => spreadFronts('graduated')} disabled={!plan}>Graduate every column</Button>
                  </span>
                )}
              </>
            )}
            {form.heightMode === 'fronts' && form.columns === 1 && (
              <>
                <div className="drawer-fronts">
                  {form.frontHeights.map((value, i) => (
                    <LengthField
                      key={i}
                      unit={units}
                      label={`Drawer ${i + 1}${i === 0 ? ' (top)' : i === form.drawers - 1 ? ' (bottom)' : ''}`}
                      value={value}
                      error={fieldErrors[`frontHeights.${i}`]}
                      hint={plan?.drawers[i] ? (plan.drawers[i].open ? 'Open cubby' : `Box ${fmt(plan.drawers[i].box.height)} tall`) : undefined}
                      onChange={v => setFront(i, v)}
                    />
                  ))}
                </div>
                <span className="shelf-source-actions">
                  <Button variant="ghost" onClick={() => spreadFronts('equal')} disabled={!plan}>Make equal</Button>
                  <Button variant="ghost" onClick={() => spreadFronts('graduated')} disabled={!plan}>Graduate toward the floor</Button>
                </span>
              </>
            )}
            {form.heightMode === 'overall' && plan && plan.drawers.length > 0 && plan.columns.length === 1 && (
              <p className="shelf-group-note">
                Fronts {fmt(plan.drawers[0].front.height)} tall; boxes {[...new Set(plan.drawers.filter(d => !d.open).map(d => fmt(d.box.height)))].join(' and ')}.
              </p>
            )}
            <div className="drawer-positions" role="group" aria-labelledby="positions-label">
              <span className="form-field-label" id="positions-label">What goes in each opening, top to bottom</span>
              {positionGroups.map(group => (
              <div className="drawer-position-group" key={group.start}>
                {group.title && <span className="drawer-position-group-title">{group.title}</span>}
                <div className="drawer-inserts">
                {form.insertKinds.slice(group.start, group.start + group.count).map((kind, k) => {
                  const i = group.start + k;
                  const type = kind === 'door' ? 'door' : kind === 'cubby' ? 'cubby' : 'drawer';
                  return (
                    <div className="drawer-insert-row" key={i} data-part={`pos:${i}`}>
                      <span className="drawer-insert-index" id={`position-${i}`} aria-label={drawerLabel(i)} title={drawerLabel(i)}>{k + 1}</span>
                      <select aria-labelledby={`position-${i}`} value={type}
                        onChange={e => setInsert(i, { insertKinds: e.target.value === 'drawer' ? 'none' : e.target.value as FormState['insertKinds'][number] })}>
                        <option value="drawer">Drawer</option>
                        <option value="door">Door</option>
                        <option value="cubby">Open cubby</option>
                      </select>
                      {kind === 'door' && (
                        <span className="drawer-insert-grid">
                          <select aria-label={`${drawerLabel(i)} hinge`} value={form.doorHinges[i] ?? 'auto'} onChange={e => setForm(prev => ({ ...prev, doorHinges: prev.doorHinges.map((v, k) => (k === i ? e.target.value as FormState['doorHinges'][number] : v)) }))}>
                            <option value="auto">Hinges: auto</option>
                            <option value="left">Hinged left</option>
                            <option value="right">Hinged right</option>
                            <option value="pair">Pair of doors</option>
                          </select>
                          <select aria-label={`${drawerLabel(i)} inside`} value={form.doorInside[i] ?? 'shelves'} onChange={e => setForm(prev => ({ ...prev, doorInside: prev.doorInside.map((v, k) => (k === i ? e.target.value as FormState['doorInside'][number] : v)) }))}>
                            <option value="empty">Empty inside</option>
                            <option value="shelves">Shelves</option>
                            <option value="trays">Pull-out trays</option>
                          </select>
                          {(form.doorInside[i] ?? 'shelves') !== 'empty' && (
                            <Stepper labelledBy={`position-${i}`} value={form.doorCounts[i] ?? 1} min={1} max={6}
                              onChange={v => setForm(prev => ({ ...prev, doorCounts: prev.doorCounts.map((c, k) => (k === i ? Math.max(1, Math.min(6, v)) : c)) }))}
                              noun={(form.doorInside[i] ?? 'shelves') === 'trays' ? 'tray' : 'shelf'} />
                          )}
                        </span>
                      )}
                    </div>
                  );
                })}
                </div>
              </div>
              ))}
              <small>A door can go over any opening — under a drawer, kitchen-style, or a whole column. Open cubbies get a fixed shelf for a floor.</small>
            </div>
            <span className="shelf-source-actions">
              <Button variant="ghost" onClick={shallowTopDrawer} disabled={!plan || (form.columns > 1 ? form.columnDrawers.some(n => n < 2) : form.drawers < 2)}>
                Shallow top drawer{form.columns > 1 ? 's' : ''} (pencil tray)
              </Button>
            </span>
          </fieldset>
          </InspectorSection>
          )}

          {!tableOnly && (
          <InspectorSection id="drawer-step-look" title="Fronts &amp; finish" open={!closedSteps.includes('drawer-step-look')} onToggle={() => toggleStep('drawer-step-look')}>
          <fieldset className="shelf-group" data-tour="fs-finger-pull">
            <legend>Fronts &amp; pulls</legend>
            <div className="shelf-height-mode">
              <span className="form-field-label">Fronts</span>
              <SegmentedControl label="Front style" value={form.frontStyle} options={FRONT_STYLE_OPTIONS} onChange={frontStyle => update({ frontStyle })} />
              <small>
                {form.frontStyle === 'inset'
                  ? 'Inset: the fronts sit inside the case, flush with its edges, and the case shows around them — the ALEX look.'
                  : 'Full overlay: the fronts cover the case edges, with only the gaps showing.'}
              </small>
            </div>
            <SegmentedControl label="Front panels" value={form.profileStyle} options={PROFILE_OPTIONS} onChange={profileStyle => update({ profileStyle })} />
            {form.profileStyle === 'shaker' && (
              <>
                <SegmentedControl label="Shaker method" value={form.profileMethod} options={PROFILE_METHOD_OPTIONS} onChange={profileMethod => update({ profileMethod })} />
                <div className="shelf-field-grid">
                  <LengthField unit={units} label="Frame width" value={form.profileRail} error={fieldErrors.profileRail} hint="Stiles and rails; narrow fronts get narrower ones." onChange={profileRail => update({ profileRail })} />
                  <LengthField unit={units} label={form.profileMethod === 'pocket' ? 'Panel pocket depth' : 'Strip thickness'} value={form.profileDepth} error={fieldErrors.profileDepth}
                    hint={form.profileMethod === 'pocket' ? 'Pocketed on the CNC or Shaper.' : 'Strips glued onto slab fronts; cut from thin plywood or MDF.'} onChange={profileDepth => update({ profileDepth })} />
                </div>
              </>
            )}
            <label className="form-field">
              <span className="form-field-label">Pulls</span>
              <select value={form.pullEnabled && form.hardwareKind === 'none' ? 'cutout' : form.hardwareKind === 'none' ? 'none' : form.hardwareKind}
                onChange={e => {
                  const v = e.target.value;
                  update(v === 'cutout' ? { pullEnabled: true, hardwareKind: 'none' } : { pullEnabled: false, hardwareKind: v as FormState['hardwareKind'] });
                }}>
                <option value="cutout">Cut-out finger pull</option>
                <option value="knob">Knobs</option>
                <option value="bar">Bar pulls</option>
                <option value="cup">Cup pulls</option>
                <option value="none">None (push-to-open)</option>
              </select>
              <small>{form.hardwareKind !== 'none' ? 'Holes are drilled through the fronts (CNC files and a drilling jig included).' : form.pullEnabled ? 'The ALEX look: a cut-out to hook a finger behind the front.' : 'No pulls — use push-to-open latches.'}</small>
            </label>
            {(form.hardwareKind === 'bar' || form.hardwareKind === 'cup') && (
              <LengthField unit={units} label="Hole spacing" value={form.hardwareSpacing} error={fieldErrors.hardwareSpacing} hint="Centre to centre: 3″, 3 3/4″ (96 mm) and 5″ (128 mm) are common." onChange={hardwareSpacing => update({ hardwareSpacing })} />
            )}
            <label className="form-field">
              <span className="form-field-label">Door pulls</span>
              <select value={form.doorHardwareKind ?? 'same'} onChange={e => update({ doorHardwareKind: e.target.value as FormState['doorHardwareKind'] })}>
                <option value="same">Same as the drawers</option>
                <option value="knob">Knobs</option>
                <option value="bar">Bar pulls</option>
                <option value="cup">Cup pulls</option>
                <option value="none">None (push-to-open)</option>
              </select>
              <small>{(form.doorHardwareKind ?? 'same') === 'same'
                ? 'Doors (and bookcase doors) get the same pulls as the drawers.'
                : `Doors and bookcase doors get their own${form.pullEnabled ? ' — no cut-out on them; the drawers keep theirs' : ''}.`}</small>
            </label>
            {(form.doorHardwareKind === 'bar' || form.doorHardwareKind === 'cup') && (
              <LengthField unit={units} label="Door pull hole spacing" value={form.doorHardwareSpacing} error={fieldErrors.doorHardwareSpacing} hint="Centre to centre." onChange={doorHardwareSpacing => update({ doorHardwareSpacing })} />
            )}
            {form.pullEnabled && (
              <>
                <label className="form-field">
                  <span className="form-field-label">Style</span>
                  <select value={form.pullShape} onChange={e => update({ pullShape: e.target.value as FormState['pullShape'] })}>
                    {PULL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <small>{withBothUnits(PULL_OPTIONS.find(o => o.value === form.pullShape)?.hint ?? '')}</small>
                </label>
                <div className="shelf-field-grid">
                  {form.pullShape !== 'wide' && (
                    <LengthField unit={units} label={form.pullShape === 'handhole' ? 'Hole width' : 'Pull width'} value={form.pullWidth} error={fieldErrors.pullWidth} onChange={pullWidth => update({ pullWidth })} />
                  )}
                  <LengthField
                    unit={units}
                    label={form.pullShape === 'handhole' ? 'Hole height' : 'Pull depth'}
                    value={form.pullDepth}
                    error={fieldErrors.pullDepth}
                    hint={form.pullShape === 'handhole' ? `Its top is ${fmt(3 / 4)} below the top edge.` : 'Down from the top edge.'}
                    onChange={pullDepth => update({ pullDepth })}
                  />
                </div>
              </>
            )}
          </fieldset>

          <fieldset className="shelf-group" data-tour="fs-finish">
            <legend>Finish</legend>
            {([['finishFront', 'Drawer fronts'], ['finishCase', hasWorktop ? 'Case' : 'Case and top']] as const).map(([key, label]) => (
              <div className="shelf-height-mode" key={key}>
                <span className="form-field-label">{label}</span>
                <div className="drawer-swatches" role="group" aria-label={`${label} colour`}>
                  {FINISH_COLORS.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className="drawer-swatch"
                      style={{ background: c.hex }}
                      aria-pressed={form[key].toLowerCase() === c.hex}
                      aria-label={c.label}
                      title={c.label}
                      onClick={() => update({ [key]: c.hex })}
                    />
                  ))}
                  <label className="drawer-swatch is-custom" title="Any colour">
                    <input type="color" value={form[key]} onChange={e => update({ [key]: e.target.value })} aria-label={`Custom ${label.toLowerCase()} colour`} />
                  </label>
                </div>
              </div>
            ))}
            {topFinish}
            <p className="shelf-group-note">For the 3D view and build guide; the cost estimate counts paint or clear finish either way.</p>
          </fieldset>

          </InspectorSection>
          )}

          {!tableOnly && (
          <InspectorSection id="drawer-step-base" title="Base" open={!closedSteps.includes('drawer-step-base')} onToggle={() => toggleStep('drawer-step-base')}>
          <fieldset className="shelf-group" data-tour="fs-base-mounting" data-part="base">
            <legend>Base &amp; mounting</legend>
            <SegmentedControl
              label="Mounting"
              value={form.mount}
              options={MOUNT_OPTIONS}
              onChange={mount => update({ mount, mountHeight: form.mount === mount ? form.mountHeight : lengthToField(mount === 'under-desk' ? 27.5 : 30, units) })}
            />
            {form.mount === 'wall' && (
              <div className="shelf-field-grid">
                <LengthField unit={units} label="Bottom above the floor" value={form.mountHeight} error={fieldErrors.mountHeight} hint="Where it hangs, for the 3D view and the hanging step." onChange={mountHeight => update({ mountHeight })} />
                <LengthField unit={units} label="Cleat height" value={form.cleatHeight} error={fieldErrors.cleatHeight} hint="The back moves forward by the cleat’s thickness; the sides hide it." onChange={cleatHeight => update({ cleatHeight })} />
              </div>
            )}
            {form.mount === 'under-desk' && (
              <LengthField unit={units} label="Desk underside above the floor" value={form.mountHeight} error={fieldErrors.mountHeight}
                hint={`It stands on the floor beside your knees, sized to ${fmt(UNDER_DESK_CLEARANCE)} below this so it slides under.`} onChange={mountHeight => update({ mountHeight })} />
            )}
            {form.mount !== 'wall' && (
              <label className="form-field">
                <span className="form-field-label">Base</span>
                <select value={form.base} onChange={e => update({ base: e.target.value as DrawerBase })}>
                  {(Object.keys(BASE_LABELS) as DrawerBase[]).map(key => <option key={key} value={key}>{BASE_LABELS[key]}</option>)}
                </select>
                <small>{BASE_HINTS[form.base]}</small>
              </label>
            )}
            {form.mount !== 'wall' && isKickBase(form.base) && (
              <div className="shelf-field-grid">
                <LengthField unit={units} label={form.base === 'flush' ? 'Plinth height' : 'Toe-kick height'} value={form.kickHeight} error={fieldErrors.kickHeight} hint="Floor to the underside of the case; 4″ is typical." onChange={kickHeight => update({ kickHeight })} />
                {form.base !== 'flush' && (
                  <LengthField unit={units} label="Kick setback" value={form.kickSetback} error={fieldErrors.kickSetback} hint="How far the kick board sits behind the case front." onChange={kickSetback => update({ kickSetback })} />
                )}
                {form.base === 'flush' && (
                  <>
                    <LengthField unit={units} label="Baseboard height" value={form.baseboardHeight} error={fieldErrors.baseboardHeight} placeholder="Auto" hint={plan?.base?.baseboard ? `Leave blank for ${fmt(plan.base.baseboard.height)}: just over the plinth joint, clear of the fronts.` : 'Leave blank to lap just over the plinth joint.'} onChange={baseboardHeight => update({ baseboardHeight })} />
                    <LengthField unit={units} label="Baseboard thickness" value={form.baseboardThickness} error={fieldErrors.baseboardThickness} onChange={baseboardThickness => update({ baseboardThickness })} />
                  </>
                )}
              </div>
            )}
            {form.mount !== 'wall' && (form.base === 'plinth' || form.base === 'flush' || form.bookcase.enabled) && (
              <div className="shelf-field-grid">
                <Toggle label="Left end shows" checked={form.exposedLeft} hint={form.base === 'flush' ? 'The baseboard wraps around it.' : form.base === 'plinth' ? 'The plinth sets back on this side too.' : 'The countertop and top trim overhang it.'} onChange={exposedLeft => update({ exposedLeft })} />
                <Toggle label="Right end shows" checked={form.exposedRight} hint="Off when it’s against a wall or another cabinet." onChange={exposedRight => update({ exposedRight })} />
              </div>
            )}
            {form.mount !== 'wall' && form.base === 'feet' && (
              <LengthField
                unit={units}
                label="Gap under the case"
                value={form.footHeight}
                error={fieldErrors.footHeight}
                onChange={footHeight => update({ footHeight })}
              />
            )}
            {form.mount !== 'wall' && form.base === 'casters' && (
              <LengthField
                unit={units}
                label="Caster height"
                value={form.casterHeight}
                error={fieldErrors.casterHeight}
                hint="Mounted height, floor to the top of the plate."
                onChange={casterHeight => update({ casterHeight })}
              />
            )}
            {plan && plan.supports > 0 && (
              <p className="shelf-group-note">{plan.supports} {form.base === 'feet' ? 'feet' : 'casters'}{plan.supports === 6 ? ' — a middle pair, since the unit is wide' : ''}.</p>
            )}
          </fieldset>
          </InspectorSection>
          )}

          {!tableOnly && (
          <InspectorSection id="drawer-step-builtins" title={BUILD_SECTION_TITLES[buildKind]} open={!closedSteps.includes('drawer-step-builtins')} onToggle={() => toggleStep('drawer-step-builtins')}>
          {buildKind === 'run' && (
          <DrawerRunFields
            value={form.run}
            units={units}
            errors={Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => k.startsWith('run.')).map(([k, v]) => [k.slice(4), v]))}
            plan={plan}
            fmt={fmt}
            openJointsAvailable={!!form.bookcase?.enabled && !!form.bookcase.openSpace && !form.bookcase.floating}
            onChange={patch => update({ run: { ...form.run, ...patch } })}
            onEdit={key => setFocus(key)}
          />
          )}
          {buildKind === 'desk' && deskFieldset}
          {buildKind === 'blind' && (
          <fieldset className="shelf-group" data-tour="fs-blind" data-part="blind">
            <legend>Blind corner</legend>
            {form.blind && (
              <>
                <div className="shelf-field-grid">
                  <SegmentedControl label="Blind side" value={form.blindSide} options={BLIND_SIDE_OPTIONS} onChange={blindSide => update({ blindSide })} />
                  <LengthField unit={units} label="Blind width" value={form.blindWidth} error={fieldErrors.blindWidth}
                    hint={plan?.blind ? `${fmt(plan.blind.totalWidth)} overall (the “pull”, wall to opposite edge).` : 'How far it runs past the opening: usually the next cabinet’s depth plus a 3″ filler.'}
                    onChange={blindWidth => update({ blindWidth })} />
                </div>
                <small>Butt the next cabinet against the blind panel with a filler of about {fmt(3)} so this cabinet’s door and drawers clear its pulls.</small>
              </>
            )}
          </fieldset>
          )}
          {(buildKind === 'single' || buildKind === 'run') && (
            <DrawerCountertopFields
              value={counterValue}
              units={units}
              errors={counterErrors}
              onChange={setCounter}
              toggle={counterToggle}
              note={!form.bookcase?.enabled && (
                <>
                {plan?.countertop && (
                  <p className="shelf-group-note">
                    {sizeText(fmt(plan.countertop.x1 - plan.countertop.x0), fmt(plan.countertop.z1 - plan.countertop.z0), fmt(plan.countertop.y1 - plan.countertop.y0))}, on the {fmt(plan.overallHeight)} cabinet: the surface is {fmt(plan.countertop.y1)} off the floor.
                    {plan.topStretchers ? ` Two ${fmt(plan.topStretchers.width)} stretchers replace the top panel.` : ''}
                  </p>
                )}
                </>
              )}
            />
          )}
          {(buildKind === 'single' || buildKind === 'run') && (
          <DrawerBookcaseFields
            inRun={!!form.run?.enabled}
            blockedReason={form.bookcase?.enabled ? undefined : blockers.bookcase}
            value={form.bookcase}
            units={units}
            errors={Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => k.startsWith('bookcase.')).map(([k, v]) => [k.slice(9), v]))}
            plan={plan}
            fmt={fmt}
            onChange={updateBookcase}
          />
          )}
          <fieldset className="shelf-group is-titled" data-tour="fs-power">
            <legend>Power and cords</legend>
            <Toggle label="Outlet cutout in the back" checked={form.outlet}
              hint="A cutout in the cabinet back where a wall outlet lands, so you can plug in behind it (and in every copy in a wall run)."
              onChange={outlet => update({ outlet })} />
            {form.outlet && (
              <LengthField unit={units} label="Outlet height" value={form.outletHeight} error={fieldErrors.outletHeight}
                hint="Floor to the outlet’s centre; standard outlets sit about 12–16″ up." onChange={outletHeight => update({ outletHeight })} />
            )}
          </fieldset>
          </InspectorSection>
          )}

          {!tableOnly && (
          <InspectorSection id="drawer-step-inside" title="Inside" open={!closedSteps.includes('drawer-step-inside')} onToggle={() => toggleStep('drawer-step-inside')}>
          <fieldset className="shelf-group" data-tour="fs-inside-the-drawers">
            <legend>Inside the drawers</legend>
            <p className="shelf-group-note">For each drawer: an egg-crate divider grid, a tray of notched ribs that holds markers lying front to back, or a printed Gridfinity baseplate for modular bins.</p>
            <div className="drawer-inserts">
              {form.insertKinds.slice(0, form.drawers).map((kind, i) => {
                const layout = plan?.inserts[i];
                // Doors and open cubbies are chosen under Drawers & doors; only drawers take inserts.
                if (kind === 'cubby' || kind === 'door') return null;
                return (
                  <div className="drawer-insert-row" key={i} data-part={`pos:${i}`}>
                    <span className="form-field-label" id={`insert-${i}`}>{drawerLabel(i)}</span>
                    <select aria-labelledby={`insert-${i}`} value={kind} onChange={e => setInsert(i, { insertKinds: e.target.value as FormState['insertKinds'][number] })}>
                      <option value="none">Empty</option>
                      <option value="grid">Divider grid</option>
                      <option value="markers">Marker tray</option>
                      <option value="gridfinity">Gridfinity baseplate</option>
                      <option value="tools">Tool shadow board</option>
                    </select>
                    {kind === 'grid' && (
                      <span className="drawer-insert-grid">
                        <Stepper labelledBy={`insert-${i}`} value={form.gridColumns[i] ?? 2} min={1} max={12} onChange={v => setInsert(i, { gridColumns: Math.max(1, Math.min(12, v)) })} noun="column" />
                        <span aria-hidden="true">×</span>
                        <Stepper labelledBy={`insert-${i}`} value={form.gridRows[i] ?? 2} min={1} max={12} onChange={v => setInsert(i, { gridRows: Math.max(1, Math.min(12, v)) })} noun="row" />
                      </span>
                    )}
                    {kind === 'tools' && (
                      <ToolInsertEditor
                        tools={form.toolPockets[i] ?? []}
                        onChange={tools => setForm(prev => ({ ...prev, toolPockets: prev.toolPockets.map((v, k) => (k === i ? tools : v)) }))}
                        board={layout?.toolBoard}
                        clearance={parseLength(form.toolClearance, units) ?? 1 / 32}
                        units={units}
                        label={drawerLabel(i)}
                      />
                    )}
                    {kind === 'gridfinity' && layout?.gridfinity && !layout.gridfinity.error && (
                      <GridfinityPlanner
                        layout={layout.gridfinity}
                        packing={layout.binPacking}
                        bins={form.gridfinityBins[i] ?? []}
                        onChange={bins => setForm(prev => ({ ...prev, gridfinityBins: prev.gridfinityBins.map((v, k) => (k === i ? bins : v)) }))}
                        label={drawerLabel(i)}
                      />
                    )}
                    {layout && !layout.error && (
                      <small className="is-muted">
                        {kind === 'grid' ? `${layout.cells} compartment${layout.cells === 1 ? '' : 's'}`
                          : kind === 'gridfinity' && layout.gridfinity
                            ? `${layout.gridfinity.columns} × ${layout.gridfinity.rows} grid · bins up to ${layout.gridfinity.maxUnitsWithLip}u with a lip (${layout.gridfinity.maxUnits}u without)`
                            : `Holds ${layout.capacity} marker${layout.capacity === 1 ? '' : 's'}`}
                      </small>
                    )}
                  </div>
                );
              })}
            </div>
            <span className="shelf-source-actions">
              <Button variant="ghost" onClick={() => copyInsertToAll()} disabled={form.insertKinds[0] === undefined}>Use drawer 1’s for all</Button>
              <Button variant="ghost" onClick={() => update({ insertKinds: form.insertKinds.map(() => 'none') })}>Clear all</Button>
            </span>
            {form.insertKinds.slice(0, form.drawers).includes('tools') && (
              <div className="shelf-field-grid">
                <LengthField unit={units} label="Shadow board plywood" value={form.toolBoardThickness} error={fieldErrors.toolBoardThickness} onChange={toolBoardThickness => update({ toolBoardThickness })} />
                <LengthField unit={units} label="Pocket depth" value={form.toolPocketDepth} error={fieldErrors.toolPocketDepth} onChange={toolPocketDepth => update({ toolPocketDepth })} />
                <LengthField unit={units} label="Clearance around tools" value={form.toolClearance} error={fieldErrors.toolClearance} hint="Applied when you import an outline." onChange={toolClearance => update({ toolClearance })} />
                <Toggle label="Finger holes" checked={form.toolFingerHoles} hint="A round scoop beside each pocket to lift the tool out." onChange={toolFingerHoles => update({ toolFingerHoles })} />
              </div>
            )}
            {form.insertKinds.slice(0, form.drawers).includes('gridfinity') && (
              <label className="form-field">
                <span className="form-field-label">Printer for the baseplates</span>
                <select value={form.gridfinityBed} onChange={e => update({ gridfinityBed: e.target.value })}>
                  {PRINTER_BEDS.map(b => <option key={b.mm} value={String(b.mm)}>{b.label}</option>)}
                </select>
                <small>Baseplates are split into tiles that fit the bed; download the STLs in the CNC section. Bins are standard 42 mm Gridfinity, heights in 7 mm units.</small>
              </label>
            )}
            {form.insertKinds.slice(0, form.drawers).some(k => k === 'grid' || k === 'markers') && (
              <LengthField unit={units} label="Divider and rib plywood" value={form.insertThickness} error={fieldErrors.insertThickness} onChange={insertThickness => update({ insertThickness })} />
            )}
            {form.insertKinds.slice(0, form.drawers).includes('markers') && (
              <>
                <label className="form-field">
                  <span className="form-field-label">Marker size</span>
                  <select
                    value=""
                    onChange={e => {
                      const preset = MARKER_PRESETS.find(p => p.id === e.target.value);
                      if (preset) update({ markerDiameter: lengthToField(preset.diameter, units), markerLength: lengthToField(preset.length, units) });
                    }}
                  >
                    <option value="">Fill from a typical size…</option>
                    {MARKER_PRESETS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                  <small>Brands vary — measure one of yours, at its widest (usually the cap).</small>
                </label>
                <div className="shelf-field-grid">
                  <LengthField unit={units} label="Marker diameter" value={form.markerDiameter} error={fieldErrors.markerDiameter} onChange={markerDiameter => update({ markerDiameter })} />
                  <LengthField unit={units} label="Marker length" value={form.markerLength} error={fieldErrors.markerLength} onChange={markerLength => update({ markerLength })} />
                  <LengthField unit={units} label="Space between" value={form.markerSpacing} error={fieldErrors.markerSpacing} onChange={markerSpacing => update({ markerSpacing })} />
                </div>
              </>
            )}
          </fieldset>

          <fieldset className="shelf-group" data-tour="fs-slides">
            <legend>Slides</legend>
            <div className="shelf-height-mode">
              <span className="form-field-label">Type</span>
              <SegmentedControl
                label="Drawer slide type"
                value={form.slideType}
                options={SLIDE_TYPE_OPTIONS}
                onChange={slideType => update({ slideType, slideLength: 'auto', drawerSlides: form.drawerSlides.map(() => '') })}
              />
              <small>
                {form.slideType === 'blum-tandem'
                  ? `Blum TANDEM plus BLUMOTION: soft-close, full extension, hidden under the box. The box is ${fmt(21 / 25.4 * 2)} narrower than the opening (21 mm each side). Verify against Blum’s installation sheet for the slide you buy.`
                  : 'LONTAN: soft-close, full extension, screwed to the side of the box.'}
              </small>
            </div>
            <label className="form-field">
              <span className="form-field-label">{spec.brand} slide length</span>
              <select value={form.slideLength} onChange={e => update({ slideLength: e.target.value })}>
                <option value="auto">Longest that fits{plan && plan.slideLength > 0 && form.slideLength === 'auto' ? `: ${fmt(plan.slideLength)}` : ''}</option>
                {spec.lengths.map(l => <option key={l} value={String(l)}>{fmt(l)}</option>)}
              </select>
              <small>Soft-close, full extension, {spec.undermount ? 'under-mount' : 'side mount'}: {fmt(spec.clearance)} each side, {spec.capacityLb} lb a pair. The drawer box is as deep as the slide.</small>
            </label>
            <Toggle
              label="Different lengths per drawer"
              checked={perDrawerSlides}
              hint="A shorter slide makes a shallower box — handy for a pencil drawer, or one that clears something at the back."
              onChange={on => { setPerDrawerSlides(on); if (!on) update({ drawerSlides: form.drawerSlides.map(() => '') }); }}
            />
            {perDrawerSlides && plan && (
              <div className="drawer-inserts">
                {form.drawerSlides.slice(0, form.drawers).map((value, i) => (
                  <div className="drawer-insert-row" key={i} data-part={`pos:${i}`}>
                    <span className="form-field-label" id={`slide-${i}`}>{drawerLabel(i)}</span>
                    <select aria-labelledby={`slide-${i}`} value={value} onChange={e => setDrawerSlide(i, e.target.value)}>
                      <option value="">Same as the rest: {fmt(plan.slideLength)}</option>
                      {spec.lengths.filter(l => l < plan.slideLength).map(l => <option key={l} value={String(l)}>{fmt(l)}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            )}
            <label className="form-field">
              <span className="form-field-label">What goes in them (for the load check)</span>
              <select value={form.load} onChange={e => update({ load: e.target.value as FormState['load'] })}>
                {(Object.keys(DRAWER_LOADS) as (keyof typeof DRAWER_LOADS)[]).map(key => (
                  <option key={key} value={key}>{DRAWER_LOADS[key].label}</option>
                ))}
              </select>
              {plan && plan.loads.length > 0 && (
                <small>
                  Full, a drawer holds about {loadRange(plan.loads.map(l => l.pounds))} lb — slides are rated {spec.capacityLb} lb a pair.
                  {' '}Bottoms sag {plan.loads.every(l => !l.sags) ? `at most ${Math.max(...plan.loads.map(l => l.sag)).toFixed(3)}″ — fine` : 'too much in some drawers (see below)'}.
                </small>
              )}
            </label>
          </fieldset>
          </InspectorSection>
          )}

          <InspectorSection id="drawer-step-materials" title="Materials" open={!closedSteps.includes('drawer-step-materials')} onToggle={() => toggleStep('drawer-step-materials')}>
          {unitsFieldset}

          <fieldset className="shelf-group" data-tour="fs-material">
            <legend>Material</legend>
            <ThicknessSelect
              units={units}
              presets={THICKNESS_PRESETS[units]}
              label="Case and front plywood"
              value={form.thickness}
              error={fieldErrors.thickness}
              hint="Sides, top, bottom and the drawer fronts."
              onChange={thickness => update({ thickness })}
            />
            <ThicknessSelect units={units} presets={THICKNESS_PRESETS[units]} label="Drawer box plywood" value={form.boxThickness} error={fieldErrors.boxThickness} onChange={boxThickness => update({ boxThickness })} />
            <ThicknessSelect units={units} presets={THIN_PRESETS[units]} label="Drawer bottoms" value={form.bottomThickness} error={fieldErrors.bottomThickness} onChange={bottomThickness => update({ bottomThickness })} />
            <ThicknessSelect
              units={units}
              presets={THIN_PRESETS[units]}
              sameAsCase
              label="Back panel plywood"
              value={form.backThickness}
              error={fieldErrors.backThickness}
              placeholder={`Same as the case${config ? `: ${fmt(config.thickness)}` : ''}`}
              hint={plan?.backJoint === 'screwed'
                ? 'As thick as the case: it fits between the sides behind the top and bottom, glued and screwed — no rabbet to cut. Stiffest, and it takes wall screws anywhere.'
                : `Thinner than the case, it’s let into a rabbet in each side. 1/4″ (6 mm) is light and cheap; 1/2″ (12 mm) is stiffer. Blank (or the case thickness) screws it in between the sides instead.`}
              onChange={backThickness => update({ backThickness })}
            />
          </fieldset>

          <fieldset className="shelf-group" data-tour="fs-joinery">
            <legend>Joinery &amp; fit</legend>
            <Toggle
              label="Pocket-screw the case"
              checked={form.pocketCase}
              hint="Joins the top, bottom and partitions to the sides with pocket screws: no visible screw heads on the outside, and no clamps needed while the glue sets."
              onChange={pocketCase => update({ pocketCase })}
            />
            {plan?.pocket && <p className="shelf-group-note">{plan.pocket.count} pocket holes, {plan.pocket.perEnd} per joint end{plan.pocket.stretcherPerEnd ? ` (${plan.pocket.stretcherPerEnd} in each top stretcher end)` : ''}, with {fmt(plan.pocket.screw)} coarse screws.</p>}
            <div className="form-field">
              <span className="form-field-label" id="drawer-box-joint">Drawer boxes</span>
              <SegmentedControl label="Drawer box joinery" value={form.boxJoinery ?? 'rabbet'} options={BOX_JOINERY_OPTIONS} onChange={boxJoinery => update({ boxJoinery })} />
              <small>{form.boxJoinery === 'pocket'
                ? 'Butt joints: the box front and back fit between the sides and are pocket-screwed into them — no rabbets to cut. The bottom still rides in a groove.'
                : 'The box front and back sit in rabbets across the ends of the sides, glued and bradded. The bottom rides in a groove.'}</small>
            </div>
            {plan?.boxPocket && <p className="shelf-group-note">{plan.boxPocket.count} pocket holes in the drawer boxes, with {fmt(plan.boxPocket.screw)} screws.</p>}
            <LengthField
              unit={units}
              label="Scribe allowance"
              value={form.scribe}
              error={fieldErrors.scribe}
              hint="Extra depth left on the sides past the back, to scribe and trim against a wall that isn't straight. 0 for none; 3/4 is typical."
              onChange={scribe => update({ scribe })}
            />
          </fieldset>

          {!tableOnly && (hasCubby || hasDoorFloor || hasDoorShelves) && (
          <fieldset className="shelf-group is-titled" data-tour="fs-shelves">
            <legend>Shelves</legend>
            {hasCubby && (
              <div className="shelf-height-mode">
                <span className="form-field-label">Cubby shelves</span>
                <SegmentedControl label="Cubby shelves" value={form.cubbyShelfJoinery ?? 'butt'} options={CUBBY_SHELF_OPTIONS}
                  onChange={cubbyShelfJoinery => update({ cubbyShelfJoinery })} />
                <small>{form.cubbyShelfJoinery === 'dado'
                  ? 'The floor under each open cubby sits in dados in the sides and partitions — stronger, and it sets itself level.'
                  : 'The floor under each open cubby is glued and screwed through the sides and partitions — no dados to cut.'} (None at the bottom, where the case bottom is the floor.)</small>
                <LengthField unit={units} label="Cubby shelf plywood" value={form.cubbyShelfThickness ?? ''} error={fieldErrors.cubbyShelfThickness}
                  placeholder={`Same as the case${config ? `: ${fmt(config.thickness)}` : ''}`}
                  hint={`Blank matches the case${form.cubbyShelfJoinery === 'dado' ? '; the dados are cut to this width' : ''}.`}
                  onChange={cubbyShelfThickness => update({ cubbyShelfThickness })} />
              </div>
            )}
            {hasDoorFloor && (
              <div className="shelf-height-mode">
                <span className="form-field-label">Fixed shelf under doors</span>
                <SegmentedControl label="Fixed shelf under doors" value={form.doorFloorJoinery ?? 'butt'} options={CUBBY_SHELF_OPTIONS}
                  onChange={doorFloorJoinery => update({ doorFloorJoinery })} />
                <small>{form.doorFloorJoinery === 'dado'
                  ? 'The floor of each door opening above another position sits in dados in the sides and partitions.'
                  : 'The floor of each door opening above another position is glued and screwed through the sides and partitions.'}</small>
              </div>
            )}
            {hasDoorShelves && (
              <div className="shelf-height-mode">
                <span className="form-field-label">Shelves behind doors</span>
                <SegmentedControl label="Shelves behind doors" value={form.doorShelfJoinery ?? 'pins'} options={DOOR_SHELF_OPTIONS}
                  onChange={doorShelfJoinery => update({ doorShelfJoinery })} />
                <small>{(form.doorShelfJoinery ?? 'pins') === 'pins'
                  ? 'Loose on shelf pins, so you can move them; the CNC files drill the holes.'
                  : form.doorShelfJoinery === 'dado'
                    ? 'Fixed in dados in the sides and partitions — they stiffen the case and set themselves level.'
                    : 'Fixed, glued and screwed through the sides and partitions — no dados or pin holes to cut.'}</small>
                <LengthField unit={units} label="Door shelf plywood" value={form.doorShelfThickness ?? ''} error={fieldErrors.doorShelfThickness}
                  placeholder={`Same as the case${config ? `: ${fmt(config.thickness)}` : ''}`}
                  hint={`Thicker shelves sag less under heavy things${(form.doorShelfJoinery ?? 'pins') === 'dado' ? '; the dados are cut to this width' : ''}. Blank matches the case.`}
                  onChange={doorShelfThickness => update({ doorShelfThickness })} />
              </div>
            )}
          </fieldset>
          )}

          {!tableOnly && (
          <fieldset className="shelf-group" data-tour="fs-edges">
            <legend>Edges</legend>
            <Toggle
              label="Edge banding"
              checked={form.edgeBanding}
              hint="Bands the case front edges and the straight edges of each drawer front; parts are cut smaller so they finish at size. Sand and finish the pull notch instead."
              onChange={edgeBanding => update({ edgeBanding })}
            />
            {form.edgeBanding && (
              <div className="shelf-chips" role="group" aria-label="Edge banding thickness">
                {BANDING_PRESETS.map(p => (
                  <button key={p.value} type="button" className="shelf-chip" aria-pressed={form.bandingThickness === p.value} onClick={() => update({ bandingThickness: p.value })}>
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
          )}
          </InspectorSection>
          </div>
          </InspectorLockContext.Provider>
        </section>

          <footer className="wb-status">
            <button type="button" className="wb-status-units" disabled={locked} onClick={() => setForm(prev => convertForm(prev, units === 'mm' ? 'in' : 'mm'))}
              title={`Switch to ${units === 'mm' ? 'inches' : 'millimetres'}`}>Units: {units === 'mm' ? 'mm' : 'in'}</button>
            {plan && valid ? <span>{plan.parts.reduce((sum, part) => sum + part.qty, 0)} parts · {plan.drawers.length} drawers{sheetSummary ? ` · sheets: ${sheetSummary}` : ''}</span> : <span>Measurements need attention</span>}
            <span className="wb-status-end">{plan && plan.errors.length > 0 ? `${plan.errors.length} to fix` : 'No errors'}</span>
          </footer>
        </div>
      )}

      {tab !== 'model' && !(plan && config && valid) && (
        <p className="shelf-placeholder">Fix the highlighted measurements on the Model tab first.</p>
      )}

      {tab !== 'model' && plan && config && valid && (
        <div className="wb-sheet">
          {tab === 'cutlist' && (
            <>
          <section className="shelf-section" aria-labelledby="drawer-cutlist-title">
            <header className="shelf-section-head">
              <div>
                <h2 id="drawer-cutlist-title">Cut list</h2>
                <p>
                  {fmt(config.thickness)} case and fronts · {fmt(config.boxThickness)} boxes · {fmt(config.bottomThickness)} bottoms · {fmt(config.backThickness)} back
                  {plan.banding ? ` · banded parts cut ${fmt(plan.banding.thickness)} short per edge` : ''}
                </p>
              </div>
              <div className="shelf-section-actions">
                <Button
                  variant={addingToProject ? 'secondary' : 'ghost'}
                  onClick={() => setAddingToProject(open => !open)}
                  aria-expanded={addingToProject}
                  aria-controls="drawer-add-project"
                >
                  <FolderPlus size={16} aria-hidden="true" /> Add to project
                </Button>
                <Button variant="ghost" onClick={() => void copyCutList()}>
                  {copyStatus === 'Cut list copied.' ? <Check size={16} aria-hidden="true" /> : <Clipboard size={16} aria-hidden="true" />}
                  Copy
                </Button>
                <Button variant="ghost" onClick={() => window.print()}>
                  <Printer size={16} aria-hidden="true" /> Print
                </Button>
                <span className="sr-only" role="status">{copyStatus}</span>
              </div>
            </header>
            <CutListTable parts={plan.parts} fmt={oneUnit} otherUnit={otherUnit} selected={selectedPart} onPick={name => { setPickedPart(null); setPickedSolid(null); setSelectedPart(name); setTab('model'); }} />
            {addingToProject && (
              <div id="drawer-add-project">
                <DrawerAddToProject
                  plan={plan}
                  config={config}
                  units={units}
                  heightMode={form.heightMode}
                  initialProjectId={source?.kind === 'project' ? source.id : undefined}
                  costLines={estimate?.estimate.lines}
                  onClose={() => setAddingToProject(false)}
                />
              </div>
            )}
          </section>
          <section className="shelf-section" aria-labelledby="drawer-order-title">
            <header className="shelf-section-head">
              <div>
                <h2 id="drawer-order-title">Cutting order</h2>
                <p>The cut list as saw setups — every cut at one fence or stop setting before you move it.</p>
              </div>
            </header>
            <CuttingOrder parts={sheetParts(plan.parts)} units={units} />
          </section>
          <section className="shelf-section" aria-labelledby="drawer-export-title">
            <header className="shelf-section-head">
              <div>
                <h2 id="drawer-export-title">CNC &amp; Shaper export</h2>
                <p>Cut files for every part: fronts with the finger-pull notch, {plan?.boxJoint === 'pocket' ? 'bottom grooves' : 'box rabbets and bottom grooves'}, the back rabbet, and slide lines.</p>
              </div>
            </header>
            <DrawerExport plan={plan} config={config} units={units} />
          </section>
          <section className="shelf-section" aria-labelledby="drawer-marks-title">
            <header className="shelf-section-head">
              <div>
                <h2 id="drawer-marks-title">Slide positions</h2>
                <p>
                  Bottom edge of each slide, measured up from the bottom edge of the case sides. Mark both sides from one story stick,
                  with each slide flush to the front edge.
                </p>
              </div>
            </header>
            <ul className="shelf-marks">
              {plan.drawers.filter(d => !d.open).map(d => (
                <li key={d.index}>
                  <strong>Drawer {d.index + 1}</strong>
                  <span className="is-muted">front {fmt(d.front.height)} · box {fmt(d.box.height)}</span>
                  <span className="shelf-mark-values">{fmt(d.slideMark)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="shelf-section shelf-optimizer" aria-labelledby="drawer-optimizer-title">
            <header className="shelf-section-head">
              <div>
                <h2 id="drawer-optimizer-title">Sheet layout</h2>
                <p>There’s a sheet row for each plywood thickness — fill in the sizes and generate a plan. Regenerate after changing the design.</p>
              </div>
            </header>
            <CutPlanOptimizer
              cutList={cutList}
              units={units}
              defaultThickness={config.thickness}
              extraThicknesses={[...new Set([config.boxThickness, config.bottomThickness, config.backThickness])].filter(t => Math.abs(t - config.thickness) > 1e-4)}
            />
          </section>
            </>
          )}
          {tab === 'estimate' && estimate && (
            <>
              <section className="shelf-section" aria-labelledby="drawer-hardware-title">
                <header className="shelf-section-head">
                  <div>
                    <h2 id="drawer-hardware-title">Hardware</h2>
                    <p>Slides, feet or casters, and everything else besides plywood, counted from this design.</p>
                  </div>
                </header>
                <HardwareTable items={estimate.hardware} links={links} onLink={setLink} />
              </section>

              <section className="shelf-section" aria-labelledby="drawer-cost-title">
                <header className="shelf-section-head">
                  <div>
                    <h2 id="drawer-cost-title">Cost estimate</h2>
                    <p>About {money(estimate.estimate.total)} with the optional items; {money(estimate.estimate.required)} without.</p>
                  </div>
                </header>
                <CostTable
                  estimate={estimate.estimate}
                  prices={estimate.prices}
                  overridden={estimate.overridden}
                  onPrice={estimate.setPrice}
                  onReset={estimate.resetPrices}
                  labels={DRAWER_PRICE_LABELS}
                />
              </section>
            </>
          )}
          {tab === 'guide' && (
            <>
          <section className="shelf-section" aria-labelledby="drawer-guide-title">
            <header className="shelf-section-head">
              <div>
                <h2 id="drawer-guide-title">Build guide</h2>
                <p>Step-by-step instructions with an illustration of every stage, using this design’s measurements.</p>
              </div>
              <div className="shelf-section-actions">
                <Button variant="ghost" onClick={() => void printPacket()} disabled={packetBusy}>
                  {packetBusy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Printer size={16} aria-hidden="true" />} Print build packet
                </Button>
              </div>
            </header>
            <div id="drawer-guide">
              <DrawerBuildGuide
                plan={plan}
                config={config}
                units={units}
                title={source?.title}
                progress={{ done: guideDone, onChange: saveGuideDone, status: source?.kind === 'project' ? 'saved in this browser — open the project to track it there' : 'saved in this browser' }}
              />
            </div>
          </section>
            </>
          )}
        </div>
      )}
    </PageFrame>
  );
}

// ── Drawings ──────────────────────────────────────────────────────────────────

function DrawerElevation({ plan, config, fmt }: { plan: DrawerPlan; config: DrawerConfig; fmt: (inches: number) => string }) {
  const run = plan.run;
  const desk = plan.desk;
  const blind = plan.blind;
  const W = run ? run.width : desk ? desk.width : blind ? blind.totalWidth : plan.overallWidth;
  const H = plan.overallHeight;
  const bk = plan.bookcase;
  const Ht = plan.totalHeight;
  const pad = Math.max(W, Ht) * 0.12;
  const fs = Math.max(W, Ht) * 0.03;
  const y = (v: number) => Ht - v;
  const detail = elevationDetail(plan, config);
  // Room on the left for the heights-from-the-floor dimensions.
  const left = detail.heights.length ? pad * (0.6 + 0.75 * detail.heights.length) : pad * 0.4;
  return (
    <figure className="shelf-drawing">
      <svg
        viewBox={`${-left} ${-pad * 0.6} ${W + left + pad * (Ht > H + 1e-6 ? 2.95 : 2.2)} ${Ht + pad * 2}`}
        role="img"
        aria-label={run
          ? `Front elevation of a ${fmt(W)} wall run: ${run.cabinetCount} cabinets${run.sections.some(x => x.kind === 'desk') ? ' with desk gaps' : ''}, ${fmt(Ht)} tall`
          : desk ? `Front elevation of a ${fmt(W)} desk, ${fmt(desk.height)} high, on ${plan.unitCount} drawer unit${plan.unitCount === 1 ? '' : 's'}`
          : `Front elevation, ${fmt(W)} wide by ${fmt(Ht)} tall with ${plan.drawers.length} drawers${bk ? ' and a bookcase above' : ''}${blind ? `, blind ${fmt(blind.width)} on the ${blind.side}` : ''}`}
      >
        {run ? <RunFront plan={plan} config={config} y={y} /> : desk ? <DeskFront plan={plan} config={config} y={y} fmt={fmt} fs={fs} /> : blind ? <BlindFront plan={plan} config={config} y={y} fmt={fmt} fs={fs} /> : (
          <>
            {bk && <BookcaseElevation plan={plan} bk={bk} width={plan.overallWidth} y={y} />}
            {plan.countertop && <rect className="shelf-ply" x={plan.countertop.x0} y={y(plan.countertop.y1)} width={plan.countertop.x1 - plan.countertop.x0} height={plan.countertop.y1 - plan.countertop.y0} />}
            <CabinetFront plan={plan} config={config} y={y} />
          </>
        )}
        {/* Detail: each front and the toe kick, each shelf opening, each section along a run, and key heights from the floor. */}
        {[...detail.fronts, ...detail.shelves].map((d, i) => (
          <DimV key={`v${i}`} y1={y(d.to)} y2={y(d.from)} x={W + pad * 0.3} fs={fs * 0.78} label={fmt(d.to - d.from)} />
        ))}
        {detail.sections.map((d, i) => (
          <DimH key={`h${i}`} x1={d.from} x2={d.to} y={Ht + pad * 0.32} fs={fs * 0.78} label={fmt(d.to - d.from)} />
        ))}
        {detail.heights.map((h, i) => (
          <g key={`f${i}`}>
            <DimV y1={y(h.at)} y2={y(0)} x={-pad * (0.4 + 0.75 * i)} fs={fs * 0.8} label={fmt(h.at)} />
            <text className="shelf-dim-text" x={-pad * (0.4 + 0.75 * i)} y={y(h.at) - fs * 0.5} fontSize={fs * 0.68} textAnchor="middle">{h.label}</text>
          </g>
        ))}
        <DimH x1={0} x2={W} y={Ht + pad * (detail.sections.length ? 0.92 : 0.45)} fs={fs} label={fmt(W)} />
        <DimV y1={y(H)} y2={y(0)} x={W + pad * 1.75} fs={fs} label={fmt(H)} />
        {plan.mount === 'under-desk' && (
          <line className="drawer-door-swing" x1={-pad * 0.3} x2={W + pad * 0.3} y1={y((config.mountHeight ?? 28))} y2={y((config.mountHeight ?? 28))} />
        )}
        {Ht > H + 1e-6 && <DimV y1={y(Ht)} y2={y(0)} x={W + pad * 2.5} fs={fs} label={fmt(Ht)} />}
      </svg>
    </figure>
  );
}

// ── Settings ↔ parts ────────────────────────────────────────────────────────
// Every 3D part belongs to one group of settings, named by a key on that group's element
// (data-part): a drawer position "pos:N", a column "col:N", a run cabinet "run:N" or a
// return cabinet "ret:N", or a section: case, base, uppers, desk, blind, run, corner.

const RUN_PREFIX = /^(Return cabinet|Cabinet|Return desk|Desk) (\d+) · (.*)$/;
const UPPERS = /^(Bookcase|Corner (side )?upper|Corner shelf|Run (top cap|crown)|Return (top cap|crown)|Pegboard|Backsplash outlet)|(lip|light rail)$/;

/**
 * The part of a wall run a 3D part belongs to, for editing it on its own: its cabinet or desk
 * gap ("run:N", "ret:N"), or the corner. Null for anything shared (countertop, uppers, base).
 */
function focusOfSolid(name: string, plan: DrawerPlan): string | null {
  const run = plan.run;
  if (!run) return null;
  const m = RUN_PREFIX.exec(name);
  if (m) {
    const [, kind, num, tail] = m;
    const ret = kind.startsWith('Return');
    const list = ret ? run.corner?.sections ?? [] : run.sections;
    const isDesk = kind.endsWith('desk') || kind === 'Desk';
    const i = list.findIndex(x => x.kind === (isDesk ? 'desk' : 'cabinet') && x.number === Number(num));
    // A shared upper over the cabinet belongs to the bookcase, not this cabinet.
    if (i < 0 || (/^Bookcase /.test(tail) && !list[i]?.upper)) return null;
    return `${ret ? 'ret' : 'run'}:${i}`;
  }
  if (/^(Corner (ledger|filler)|Return filler)/.test(name)) return 'corner';
  return null;
}

/** The settings key for a part, by its 3D name. */
function partOfSolid(name: string, plan: DrawerPlan, config: DrawerConfig): string {
  const run = plan.run;
  const m = RUN_PREFIX.exec(name);
  let rest = name;
  if (m && run) {
    const [, kind, num, tail] = m;
    const n = Number(num);
    const ret = kind.startsWith('Return');
    const list = ret ? run.corner?.sections ?? [] : run.sections;
    const isDesk = kind.endsWith('desk') || kind === 'Desk';
    const i = list.findIndex(x => x.kind === (isDesk ? 'desk' : 'cabinet') && x.number === n);
    if (/^Bookcase /.test(tail) && !list[i]?.upper) return 'uppers';
    // A cabinet with its own fronts (or the blind corner) is edited on its card; a plain copy through the design.
    const own = !isDesk && i >= 0 && (ret ? config.run?.corner?.sections[i]?.cabinet : config.run?.sections[i]?.cabinet
      || (!ret && run.corner?.style === 'blind' && run.corner.blindSection === i));
    if (isDesk || own || list[i]?.upper) return `${ret ? 'ret' : 'run'}:${i}`;
    rest = tail;
  }
  if (UPPERS.test(rest)) return 'uppers';
  if (plan.countertop && /^Countertop/.test(rest)) return 'countertop';
  if (/^(Run countertop|Countertop|Return countertop|Filler|Upper filler|Run grommet)/.test(rest)) return plan.bookcase ? 'uppers' : 'run';
  if (/^(Corner (ledger|filler)|Return (filler|grommet|countertop))/.test(rest)) return 'corner';
  if (/^Desk (top|leg|end|back rail|grommet)/.test(rest)) return 'desk';
  if (/^(End side|Slide panel|Blind panel)$/.test(rest)) return 'blind';
  if (/^(Toe kick|Kick nailer|Plinth|Baseboard)/.test(rest) || /\b(foot|caster)\b/i.test(rest)) return 'base';
  const d = plan.drawers.find(x => rest === x.label || rest.startsWith(`${x.label} `));
  if (d) return `pos:${d.index}`;
  return 'case';
}

/** Which parts light up for a settings key. */
function partMatcher(key: string, plan: DrawerPlan, config: DrawerConfig): (name: string) => boolean {
  const [kind, num] = key.split(':');
  if (kind === 'run' && num !== undefined || kind === 'ret') {
    const ret = kind === 'ret';
    const sec = (ret ? plan.run?.corner?.sections : plan.run?.sections)?.[Number(num)];
    if (!sec) return () => false;
    const prefix = `${ret ? 'Return ' : ''}${sec.kind === 'desk' ? (ret ? 'desk' : 'Desk') : (ret ? 'cabinet' : 'Cabinet')} ${sec.number} · `;
    return name => name.startsWith(prefix);
  }
  if (kind === 'col') {
    const column = Number(num);
    return name => {
      const k = partOfSolid(name, plan, config);
      return k.startsWith('pos:') && plan.drawers[Number(k.slice(4))]?.column === column;
    };
  }
  return name => partOfSolid(name, plan, config) === key;
}

/**
 * The detail dimensions for the front elevation, in model inches: the toe kick and each
 * front (the cabinet's right-hand column, or the run's design), each shelf opening in the
 * bookcase or uppers, each cabinet / desk gap / filler along a run, and the heights from the
 * floor that matter when fitting it (counter, the bottom of the uppers).
 */
function elevationDetail(plan: DrawerPlan, config: DrawerConfig) {
  type Span = { from: number; to: number };
  const fronts: Span[] = [];
  const shelves: Span[] = [];
  const sections: Span[] = [];
  const heights: { at: number; label: string }[] = [];
  const T = config.thickness;
  const H = plan.overallHeight;
  const B = plan.baseHeight;
  const half = config.gap / 2;
  if (!plan.desk) {
    // Fronts down the last column (where the dimensions sit), from the floor up.
    if (B > 0 && plan.mount === 'floor') fronts.push({ from: 0, to: B });
    const column = plan.columns.length - 1;
    plan.drawers.filter(d => d.column === column).sort((a, b) => a.front.y - b.front.y)
      .forEach(d => fronts.push({ from: d.front.y - half, to: d.front.y + d.front.height + half }));
  } else {
    plan.drawers.forEach(d => fronts.push({ from: d.front.y, to: d.front.y + d.front.height }));
  }
  const bk = plan.bookcase;
  if (bk) {
    const sp = bk.shelfPlan;
    const bay = sp.bays[0];
    const open = bk.config.openBelow;
    if (open > 0) shelves.push({ from: bk.y0, to: bk.y0 + open });
    if (bay) {
      let prev = bk.y0 + sp.interiorBottom;
      for (const sy of [...bay.shelfYs, ...bay.adjustableYs].sort((a, b) => a - b)) {
        shelves.push({ from: prev, to: bk.y0 + sy });
        prev = bk.y0 + sy + T;
      }
      shelves.push({ from: prev, to: bk.y0 + sp.interiorTop });
    }
  }
  const run = plan.run;
  if (run) {
    for (const f of run.fillers) sections.push({ from: f.x, to: f.x + f.width });
    for (const sec of run.sections) sections.push({ from: sec.x, to: sec.x + sec.width });
    if (run.corner) sections.push({ from: run.corner.bay.x0, to: run.corner.bay.x1 });
    sections.sort((a, b) => a.from - b.from);
  }
  const counter = run ? run.countertop.y1 : bk?.countertop ? bk.countertop.y1 : plan.countertop ? plan.countertop.y1 : plan.desk ? plan.desk.height : null;
  if (counter && counter > H - 1e-6) heights.push({ at: counter, label: plan.desk ? 'desk' : 'counter' });
  if (bk && bk.config.openBelow > 0) heights.push({ at: bk.y0 + bk.config.openBelow, label: 'shelves' });
  return { fronts: fronts.filter(x => x.to - x.from > 0.05), shelves: shelves.filter(x => x.to - x.from > 0.05), sections: sections.filter(x => x.to - x.from > 0.05), heights };
}

/** A desk: every unit under the top, the legs or end panel, and the room to sit. */
function DeskFront({ plan, config, y, fmt, fs }: { plan: DrawerPlan; config: DrawerConfig; y: (v: number) => number; fmt: (inches: number) => string; fs: number }) {
  const dk = plan.desk!;
  const H = plan.overallHeight;
  const W = plan.overallWidth;
  const T = config.thickness;
  const end = dk.openEnd;
  const legX = end?.side === 'right' ? dk.width - DESK_LEG_INSET - DESK_LEG_SIZE : DESK_LEG_INSET;
  // The room to sit: between the units, or between the unit and the legs or panel.
  const kneeX0 = dk.unitXs.length === 2 ? dk.unitXs[0] + W
    : end?.side === 'right' ? dk.unitXs[0] + W : end?.kind === 'legs' ? legX + DESK_LEG_SIZE : T;
  return (
    <>
      {dk.unitXs.map(x => (
        <g key={x} transform={`translate(${x} 0)`}>
          <CabinetFront plan={plan} config={config} y={y} />
        </g>
      ))}
      <rect className="shelf-ply" x={0} y={y(H + dk.topThickness)} width={dk.width} height={dk.topThickness} />
      {end?.kind === 'legs' && <rect className="drawer-foot" x={legX} y={y(end.height)} width={DESK_LEG_SIZE} height={end.height} rx={DESK_LEG_SIZE / 2} />}
      {end?.kind === 'panel' && <rect className="shelf-ply" x={end.side === 'right' ? dk.width - T : 0} y={y(end.height)} width={T} height={end.height} />}
      <DimH x1={kneeX0} x2={kneeX0 + Math.max(dk.knee, 0)} y={y(H * 0.45)} fs={fs * 0.8} label={`${fmt(Math.max(dk.knee, 0))} to sit`} />
    </>
  );
}

/** A blind corner cabinet: the opening's case and fronts, and the blind side beside it. */
function BlindFront({ plan, config, y, fmt, fs }: { plan: DrawerPlan; config: DrawerConfig; y: (v: number) => number; fmt: (inches: number) => string; fs: number }) {
  const bl = plan.blind!;
  const W = plan.overallWidth;
  const H = plan.overallHeight;
  const B = plan.baseHeight;
  const T = config.thickness;
  // Left blind: the opening sits right of the blind side.
  const ox = bl.side === 'left' ? bl.width : 0;
  const [bx0, bx1] = bl.side === 'left' ? [0, bl.width] : [W, W + bl.width];
  const p = bl.panel;
  return (
    <>
      <rect className="shelf-ply" x={bx0} y={y(H)} width={bx1 - bx0} height={H - B} />
      {B > 0 && <rect className="drawer-foot" x={bl.side === 'left' ? T : bx0} y={y(B)} width={bx1 - bx0 - T} height={B} />}
      {B > 0 && <rect className="shelf-ply" x={bl.side === 'left' ? 0 : bx1 - T} y={y(B)} width={T} height={B} />}
      <g transform={`translate(${ox} 0)`}>
        <CabinetFront plan={plan} config={config} y={y} />
      </g>
      <rect className="shelf-ply drawer-blind-panel" x={p.x0 + ox} y={y(p.y1)} width={p.x1 - p.x0} height={p.y1 - p.y0} />
      <text className="shelf-dim-text" x={(p.x0 + p.x1) / 2 + ox} y={y((p.y0 + p.y1) / 2)} fontSize={fs * 0.8} textAnchor="middle" dominantBaseline="central">blind</text>
      <DimH x1={bx0} x2={bx1} y={y(H) - fs * 1.4} fs={fs * 0.8} label={`${fmt(bl.width)} blind`} />
    </>
  );
}

/** One cabinet's case, base and fronts, in the front elevation. */
function CabinetFront({ plan, config, y }: { plan: DrawerPlan; config: DrawerConfig; y: (v: number) => number }) {
  const W = plan.overallWidth;
  const H = plan.overallHeight;
  const B = plan.baseHeight;
  const T = config.thickness;
  const bp = plan.base;
  const pull = config.pull.enabled ? config.pull : null;
  return (
    <>
        <rect className="shelf-ply" x={0} y={y(H)} width={W} height={H - B} />
        {B > 0 && !bp && (config.base === 'feet'
          ? [config.thickness + 1.5, W - config.thickness - 2.75].map(x => <rect key={x} className="drawer-foot" x={x} y={y(B)} width={1.25} height={B} />)
          : [config.thickness + 1.5, W - config.thickness - 4].map(x => <circle key={x} className="drawer-foot" cx={x + 1.25} cy={y(B / 2)} r={B / 2 * 0.9} />))}
        {bp?.kind === 'kick' && (
          <>
            <rect className="drawer-foot" x={T} y={y(B)} width={W - 2 * T} height={B} />
            <rect className="shelf-ply" x={0} y={y(B)} width={T} height={B} />
            <rect className="shelf-ply" x={W - T} y={y(B)} width={T} height={B} />
          </>
        )}
        {bp && bp.kind !== 'kick' && (
          <rect className="drawer-foot" x={bp.sideSetbacks[0]} y={y(B)} width={W - bp.sideSetbacks[0] - bp.sideSetbacks[1]} height={B} />
        )}
        {bp?.baseboard && (() => {
          const bb = bp.baseboard;
          const l = bb.faces.includes('left') ? bb.thickness : 0;
          const r = bb.faces.includes('right') ? bb.thickness : 0;
          return <rect className="shelf-ply drawer-baseboard" x={-l} y={y(bb.height)} width={W + l + r} height={bb.height} />;
        })()}
        {plan.drawers.map(d => {
          const hole = handHole(pull);
          if (d.door) {
            const notch = doorNotch(doorView(config).pull);
            return (
              <g key={d.index}>
                {d.door.leaves.map(l => {
                  const hingeX = l.hinge === 'left' ? l.x : l.x + l.width;
                  const freeX = l.hinge === 'left' ? l.x + l.width : l.x;
                  return (
                    <g key={l.x}>
                      <polygon className="drawer-front-shape" style={{ fill: config.finish?.front }}
                        points={notchedOutline(l.x, d.front.y, l.width, d.front.height, notch, doorNotchCenter(l, notch)).map(([px, py]) => `${px},${y(py)}`).join(' ')} />
                      <FrontDecor config={doorView(config)} x={l.x} y0={d.front.y} w={l.width} h={d.front.height} door={{ hinge: l.hinge }} y={y} />
                      {/* Swing lines: from the free edge's corners to the middle of the hinge edge. */}
                      <polyline className="drawer-door-swing" points={`${freeX},${y(d.front.y + d.front.height)} ${hingeX},${y(d.front.y + d.front.height / 2)} ${freeX},${y(d.front.y)}`} />
                    </g>
                  );
                })}
              </g>
            );
          }
          if (d.open) {
            const c = plan.columns[d.column];
            return (
              <g key={d.index}>
                <rect className="drawer-notch" x={c.x} y={y(d.front.y + d.front.height + config.gap / 2)} width={c.width} height={d.front.height + config.gap} />
                {d.shelfY !== null && <rect className="shelf-ply" x={c.x} y={y(d.shelfY + d.shelfThickness)} width={c.width} height={d.shelfThickness} />}
              </g>
            );
          }
          return (
            <g key={d.index}>
              <polygon
                className="drawer-front-shape"
                style={{ fill: config.finish?.front }}
                points={notchedOutline(d.front.x, d.front.y, d.front.width, d.front.height, frontNotch(pull, d.front.width)).map(([px, py]) => `${px},${y(py)}`).join(' ')}
              />
              <FrontDecor config={config} x={d.front.x} y0={d.front.y} w={d.front.width} h={d.front.height} door={null} y={y} />
              {hole && (
                <polygon
                  className="drawer-notch"
                  points={stadiumOutline(d.front.x + d.front.width / 2, d.front.y + d.front.height - hole.top, hole.width, hole.height).map(([px, py]) => `${px},${y(py)}`).join(' ')}
                />
              )}
            </g>
          );
        })}
    </>
  );
}

/** A wall run: each cabinet (mirrored where asked) and the uppers, fillers, countertop and trim. */
function RunFront({ plan, config, y }: { plan: DrawerPlan; config: DrawerConfig; y: (v: number) => number }) {
  const run = plan.run!;
  const W = plan.overallWidth;
  const rect = (x: number, y0: number, w: number, h: number, className = 'shelf-ply') => <rect className={className} x={x} y={y(y0 + h)} width={w} height={h} />;
  const jointCut = openJointCut(config);
  const joints = jointCut > 0 ? runOpenJoints(config, run) : [];
  // Cabinets that aren't plain copies (their own width or fronts, or the blind corner) are drawn as built.
  const own = run.sections.map((_, i) => {
    const c = runSectionConfig(config, run, i, { H: plan.overallHeight, caseHeight: plan.caseHeight });
    const p = c ? buildDrawerPlan(c) : null;
    return c && p && !p.errors.length ? { config: c, plan: p } : null;
  });
  return (
    <>
      {run.sections.map((sec, i) => {
        const o = own[i];
        const w = o ? o.plan.overallWidth : W;
        const mirror = sec.mirror && !o?.plan.blind;
        // Open joints: the upper sides there stop at the bottom shelf (swapped when drawn mirrored).
        const atLeft = joints.includes(i - 1) ? jointCut : 0;
        const atRight = joints.includes(i) ? jointCut : 0;
        const [cutLeft, cutRight] = mirror ? [atRight, atLeft] : [atLeft, atRight];
        return (
          <g key={i} transform={mirror ? `translate(${sec.x + w} 0) scale(-1 1)` : `translate(${sec.x} 0)`}>
            {sec.kind === 'cabinet'
              ? <>
                {sec.upper ? <BookcaseElevation plan={plan} bk={sec.upper} width={sec.width} y={y} noCounter cutLeft={cutLeft} cutRight={cutRight} /> : plan.bookcase && <BookcaseElevation plan={plan} bk={plan.bookcase} width={W} y={y} noCounter cutLeft={cutLeft} cutRight={cutRight} />}
                {o ? <CabinetFront plan={o.plan} config={o.config} y={y} /> : <CabinetFront plan={plan} config={config} y={y} />}
              </>
              : sec.upper && <BookcaseElevation plan={plan} bk={sec.upper} width={sec.width} y={y} noCounter cutLeft={cutLeft} cutRight={cutRight} />}
          </g>
        );
      })}
      {run.corner?.cornerUpper && (
        <g transform={`translate(${run.corner.bay.x0} 0)`}>
          <BookcaseElevation plan={plan} bk={run.corner.cornerUpper} width={run.corner.bay.x1 - run.corner.bay.x0} y={y} noCounter />
        </g>
      )}
      {run.fillers.map(fl => (
        <g key={fl.side}>
          {rect(fl.x, 0, fl.width, plan.overallHeight)}
          {run.uppers && (() => { const y1 = run.uppers.y0 + (plan.bookcase ? bookcaseSideCut(plan.bookcase.config) : 0); return rect(fl.x, y1, fl.width, run.uppers.topY - y1); })()}
        </g>
      ))}
      {run.corner?.style === 'blind' && (
        <g>
          {rect(run.corner.bay.x0, plan.baseHeight, run.corner.bay.x1 - run.corner.bay.x0, plan.overallHeight - plan.baseHeight, 'shelf-ply drawer-blind-panel')}
          <text className="shelf-dim-text" x={(run.corner.bay.x0 + run.corner.bay.x1) / 2} y={y(plan.overallHeight / 2)} fontSize={Math.max(run.width, plan.totalHeight) * 0.022} textAnchor="middle" dominantBaseline="central">blind</text>
        </g>
      )}
      {rect(run.countertop.x0, run.countertop.y0, run.countertop.x1 - run.countertop.x0, run.countertop.y1 - run.countertop.y0)}
      {run.cap && rect(run.cap.x0, run.cap.y0, run.cap.x1 - run.cap.x0, run.cap.y1 - run.cap.y0)}
      {run.crown && rect(run.crown.x0, run.crown.y0, run.crown.x1 - run.crown.x0, run.crown.height, 'shelf-ply drawer-baseboard')}
    </>
  );
}

/** A front's Shaker panel outline and its pulls, in the front elevation. */
function FrontDecor({ config, x, y0, w, h, door, y }: { config: DrawerConfig; x: number; y0: number; w: number; h: number; door: { hinge: 'left' | 'right' } | null; y: (v: number) => number }) {
  const rail = shakerRail(config.frontProfile, w, h);
  const hw = config.hardware;
  const { pulls } = pullHoles(hw, w, h, door, rail);
  return (
    <>
      {rail > 0 && <rect className="drawer-shaker" x={x + rail} y={y(y0 + h - rail)} width={w - 2 * rail} height={h - 2 * rail} />}
      {pulls.map(p => {
        const cx = x + p.x;
        const cy = y(y0 + p.y);
        if (hw!.kind === 'knob') return <circle key={`${p.x},${p.y}`} className="drawer-foot" cx={cx} cy={cy} r={0.55} />;
        const len = hw!.spacing + 1;
        const t = hw!.kind === 'cup' ? 1 : 0.45;
        return p.vertical
          ? <rect key={`${p.x},${p.y}`} className="drawer-foot" x={cx - t / 2} y={cy - len / 2} width={t} height={len} rx={t / 2} />
          : <rect key={`${p.x},${p.y}`} className="drawer-foot" x={cx - len / 2} y={cy - t / 2} width={len} height={t} rx={t / 2} />;
      })}
    </>
  );
}

/** The countertop and bookcase above the cabinet, in the front elevation. */
function BookcaseElevation({ bk, width: W, y, noCounter = false, cutLeft = 0, cutRight = 0 }: { plan: DrawerPlan; bk: BookcasePlan; width: number; y: (v: number) => number; noCounter?: boolean; cutLeft?: number; cutRight?: number }) {
  const sp = bk.shelfPlan;
  const t = bk.shelfConfig.thickness;
  const y0 = bk.y0;
  const top = bk.topY;
  // Hung on the wall, the sides stop above the counter.
  const sideY0 = y0 + bookcaseSideCut(bk.config);
  const rect = (x: number, y1: number, w: number, h: number, className = 'shelf-ply') =>
    <rect className={className} x={x} y={y(y1 + h)} width={w} height={h} />;
  return (
    <g>
      {bk.countertop && !noCounter && rect(bk.countertop.x0, bk.countertop.y0, bk.countertop.x1 - bk.countertop.x0, bk.countertop.y1 - bk.countertop.y0)}
      {rect(0, sideY0, W, top - sideY0, 'shelf-side-outline')}
      {rect(0, Math.max(sideY0, y0 + cutLeft), t, top - Math.max(sideY0, y0 + cutLeft))}
      {rect(W - t, Math.max(sideY0, y0 + cutRight), t, top - Math.max(sideY0, y0 + cutRight))}
      {rect(t, top - t, W - 2 * t, t)}
      {rect(t, y0 + sp.kick, W - 2 * t, t)}
      {(() => { const v = valanceSpan(bk.config); return v && rect(t, y0 + v[0], W - 2 * t, v[1] - v[0], 'drawer-foot'); })()}
      {sp.dividerXs.map(x => <g key={`d${x}`}>{rect(x, y0 + sp.interiorBottom, t, sp.interiorTop - sp.interiorBottom)}</g>)}
      {sp.bays.map(bay => (
        <g key={bay.index}>
          {bay.shelfYs.map(sy => <g key={`f${sy}`}>{rect(bay.x, y0 + sy, bay.width, t)}</g>)}
          {bay.adjustableYs.map(sy => <g key={`a${sy}`}>{rect(bay.x + 1 / 16, y0 + sy, bay.width - 1 / 8, t, 'shelf-ply is-shelf')}</g>)}
        </g>
      ))}
      {sp.doors.map(d => <g key={`door${d.bay}-${d.x}`}>{rect(d.x, y0 + d.y, d.width, d.height, 'drawer-front-shape')}</g>)}
      {bk.cap && !noCounter && rect(bk.cap.x0, bk.cap.y0, bk.cap.x1 - bk.cap.x0, bk.cap.y1 - bk.cap.y0)}
      {bk.crown && !noCounter && rect(bk.crown.faces.includes('left') ? -bk.crown.projection : 0, top, W + bk.crown.projection * (bk.crown.faces.length - 1), bk.crown.height, 'shelf-ply drawer-baseboard')}
    </g>
  );
}

function DrawerSection({ plan, config, fmt }: { plan: DrawerPlan; config: DrawerConfig; fmt: (inches: number) => string }) {
  const T = config.thickness;
  const d = plan.drawers.find(x => !x.open);
  if (!d) return null;
  const depth = plan.overallDepth;
  const Hs = Math.max(d.front.height + T * 2, 6);
  const top = d.front.y + d.front.height;
  const base = top - Hs + T; // local origin for the cropped section
  const yy = (v: number) => Hs - (v - base);
  // Overlay fronts stand in front of the case (x 0–T); inset ones fill the opening's first T.
  const zf = plan.frontInset;
  const x = (z: number) => z + T - zf;
  const pad = depth * 0.12;
  const fs = depth * 0.04;
  const reach = pullReach(config.pull, d.front.width);
  const hole = handHole(config.pull);
  const slide = d.box.depth;
  return (
    <figure className="shelf-drawing is-section">
      <svg viewBox={`${-pad} ${-pad} ${depth + pad * 2} ${Hs + pad * 3}`} role="img"
        aria-label={`Side section of the top drawer: ${fmt(slide)} slide, ${fmt(d.box.height)} box behind a ${fmt(d.front.height)} front`}>
        <rect className="shelf-side-outline" x={x(0)} y={yy(plan.overallHeight)} width={plan.caseDepth} height={Hs - yy(plan.overallHeight)} />
        <rect className="shelf-ply" x={x(0)} y={yy(plan.overallHeight)} width={plan.interiorDepth} height={T} />
        <rect className="shelf-ply" x={x(plan.interiorDepth)} y={yy(plan.overallHeight)} width={config.backThickness} height={Hs - yy(plan.overallHeight)} />
        <rect className="drawer-front-shape" x={0} y={yy(top)} width={T} height={d.front.height} />
        {reach > 0 && (hole
          ? <rect className="drawer-notch" x={0} y={yy(top - hole.top)} width={T} height={hole.height} />
          : <rect className="drawer-notch" x={0} y={yy(top)} width={T} height={reach} />)}
        <rect className="shelf-ply is-shelf" x={x(zf)} y={yy(d.box.y + d.box.height)} width={config.boxThickness} height={d.box.height} />
        {d.boxNotchDepth > 0 && <rect className="drawer-notch" x={x(zf)} y={yy(d.box.y + d.box.height)} width={config.boxThickness} height={d.boxNotchDepth} />}
        <rect className="shelf-ply is-shelf" x={x(zf + slide - config.boxThickness)} y={yy(d.box.y + d.box.height)} width={config.boxThickness} height={d.box.height} />
        <rect className="shelf-ply" x={x(zf + config.boxThickness)} y={yy(d.box.y + 0.5 + config.bottomThickness)} width={slide - 2 * config.boxThickness} height={config.bottomThickness} />
        <rect className="drawer-slide" x={x(zf)} y={yy(d.slideY + 45 / 25.4)} width={slide} height={45 / 25.4} />
        <DimH x1={x(zf)} x2={x(zf + slide)} y={Hs + pad * 0.6} fs={fs} label={`Slide ${fmt(slide)}`} />
        <DimH x1={0} x2={depth} y={Hs + pad * 1.5} fs={fs} label={fmt(depth)} />
      </svg>
      <figcaption>Side section through the top drawer{reach > 0 ? ': the box front is notched below the pull so fingers can hook the front' : ''}</figcaption>
    </figure>
  );
}

/** Where a saved design is used: each built-in project, and how many of its copies are placed in the room. */
function DesignUsageNote({ usage }: { usage: LibraryDrawerDesign['used_in'] }) {
  if (usage.length === 0) return <span className="design-usage is-muted">Not used in any room yet</span>;
  return (
    <span className="design-usage">
      Used in{' '}
      {usage.map((u, i) => (
        <span key={u.project_id}>
          {i > 0 && ', '}
          <Link to={`/built-ins/projects/${u.project_id}?step=layout`}>{u.project_name}</Link>
          {` (${u.copies === 1 ? (u.placed ? 'placed' : 'not placed') : `${u.placed} of ${u.copies} placed`})`}
        </span>
      ))}
    </span>
  );
}
