import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  applyVisibleProjectOrder,
  buildBambuProjectPayload,
  buildProjectPayload,
  buildShaperProjectPayload,
  filterBambuProjects,
  filterProjects,
  filterShaperProjects,
  groupShoppingItems,
  selectFocusProject,
  shoppingSummary,
  sortProjects,
} from '../src/lib/coreWorkflows.ts';
import { buildCutPieces, optimizeCuts, parseInches } from '../src/lib/cutPlan.ts';

const readSource = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

const project = (overrides = {}) => ({
  id: 1,
  sort_order: 0,
  title: 'Walnut bench',
  description: 'Entry bench with shoe shelf',
  source_url: null,
  cut_plan_url: null,
  status: 'planning',
  difficulty: 'Intermediate',
  estimated_hours: 8,
  wood_types: ['Walnut'],
  tools_needed: ['Table saw'],
  parts_count: 4,
  total_cost: 120,
  hero_image_id: null,
  cut_list_names: 'Leg Shelf',
  material_names: 'Walnut screws',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

const shaperProject = (overrides = {}) => ({
  id: 10,
  title: 'CNC tray',
  shaper_url: 'https://hub.shapertools.com/shares/tray',
  description: 'Serving tray with curved handles',
  photo_url: null,
  materials: [{ name: 'Maple', qty: '1 board' }],
  instructions: null,
  hero_image_id: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

const bambuProject = (overrides = {}) => ({
  id: 20,
  title: 'Systainer insert',
  source_url: 'https://www.printables.com/model/20-systainer-insert',
  source_site: 'printables',
  source_model_id: '20',
  description: 'Modular tool organizer',
  creator_name: 'Kende',
  license_name: 'Creative Commons Attribution',
  import_warnings: [],
  image_count: 2,
  file_count: 4,
  hero_asset_id: 21,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

test('project, Shaper, and Bambu searches stay independent and project status applies only to projects', () => {
  const projects = [
    project(),
    project({
      id: 2,
      title: 'Oak stool',
      status: 'in_progress',
      wood_types: ['Oak'],
      cut_list_names: 'Seat stretcher',
      material_names: 'Oak glue',
    }),
  ];
  const shaperProjects = [
    shaperProject(),
    shaperProject({ id: 11, title: 'Plywood clock', materials: [{ name: 'Birch plywood', qty: '1 sheet' }] }),
  ];
  const bambuProjects = [
    bambuProject(),
    bambuProject({ id: 21, title: 'Table saw sled', source_site: 'makerworld', creator_name: 'SparksTech' }),
  ];

  assert.deepEqual(filterProjects(projects, 'planning', '').map(item => item.id), [1]);
  assert.deepEqual(filterProjects(projects, 'all', 'oak').map(item => item.id), [2]);
  assert.deepEqual(filterProjects(projects, 'all', 'screws').map(item => item.id), [1]);
  assert.deepEqual(filterShaperProjects(shaperProjects, 'maple').map(item => item.id), [10]);
  assert.deepEqual(filterShaperProjects(shaperProjects, 'clock').map(item => item.id), [11]);
  assert.deepEqual(filterBambuProjects(bambuProjects, 'kende').map(item => item.id), [20]);
  assert.deepEqual(filterBambuProjects(bambuProjects, 'makerworld').map(item => item.id), [21]);
  assert.equal(selectFocusProject(projects)?.id, 2);
});

test('project-type payload builders preserve API field names and normalize editable input', () => {
  assert.deepEqual(buildProjectPayload({
    title: '  Workbench  ',
    description: 'Shop bench',
    source_url: 'https://example.com/plan',
    cut_plan_url: '',
    status: 'planning',
    difficulty: 'Advanced',
    estimated_hours: 20,
    wood_types: [],
    tools_needed: [],
  }, 'Fir, plywood, ', 'Track saw, Drill'), {
    title: 'Workbench',
    description: 'Shop bench',
    source_url: 'https://example.com/plan',
    cut_plan_url: '',
    status: 'planning',
    difficulty: 'Advanced',
    estimated_hours: 20,
    wood_types: ['Fir', 'plywood'],
    tools_needed: ['Track saw', 'Drill'],
  });

  assert.deepEqual(buildShaperProjectPayload({
    title: '  Tray ',
    shaperUrl: ' https://hub.shapertools.com/shares/tray ',
    description: ' ',
    photoUrl: ' https://example.com/tray.jpg ',
    materials: [{ name: ' Maple ', qty: ' 1 board ' }, { name: ' ', qty: '2' }],
    instructions: ' Cut handles first ',
  }), {
    title: 'Tray',
    shaper_url: 'https://hub.shapertools.com/shares/tray',
    description: null,
    photo_url: 'https://example.com/tray.jpg',
    materials: [{ name: 'Maple', qty: '1 board' }],
    instructions: 'Cut handles first',
  });

  assert.deepEqual(buildBambuProjectPayload({
    title: '  Systainer insert ',
    sourceUrl: ' https://www.printables.com/model/20-systainer-insert ',
    description: '  Tool organizer ',
    creatorName: ' Kende ',
    licenseName: ' ',
  }), {
    title: 'Systainer insert',
    source_url: 'https://www.printables.com/model/20-systainer-insert',
    description: 'Tool organizer',
    creator_name: 'Kende',
    license_name: null,
  });
});

test('manual project order preserves hidden positions, data, and the original array', () => {
  const projects = [
    project({ id: 1, sort_order: 0, title: 'First' }),
    project({ id: 2, sort_order: 1, title: 'Hidden' }),
    project({ id: 3, sort_order: 2, title: 'Third' }),
    project({ id: 4, sort_order: 3, title: 'Last' }),
  ];
  const reordered = applyVisibleProjectOrder(projects, [4, 1, 3]);
  assert.deepEqual(reordered.map(item => item.id), [4, 2, 1, 3]);
  assert.deepEqual(reordered.map(item => item.sort_order), [0, 1, 2, 3]);
  assert.deepEqual(projects.map(item => item.id), [1, 2, 3, 4]);
  assert.equal(reordered[1].title, 'Hidden');
  assert.deepEqual(sortProjects([...reordered].reverse(), 'manual'), reordered);
  assert.deepEqual(applyVisibleProjectOrder(projects, []), projects);
  assert.throws(() => applyVisibleProjectOrder(projects, [1, 1]), /duplicate/);
  assert.throws(() => applyVisibleProjectOrder(projects, [999]), /unknown/);
});

test('shopping grouping preserves item identity, project provenance, filtering, and totals', () => {
  const items = [
    { id: 1, project_id: 7, project_title: 'Bench', name: 'Walnut', qty_label: '2 boards', cost: 80, purchased: false, sort_order: 0 },
    { id: 2, project_id: 7, project_title: 'Bench', name: 'Screws', qty_label: '1 box', cost: 10, purchased: true, sort_order: 1 },
    { id: 3, project_id: 9, project_title: 'Clock', name: 'Plywood', qty_label: '1 sheet', cost: 32, purchased: false, sort_order: 0 },
  ];

  const outstanding = groupShoppingItems(items, '', false);
  assert.deepEqual(outstanding.map(group => [group.id, group.items.map(item => item.id)]), [
    [7, [1]],
    [9, [3]],
  ]);
  assert.deepEqual(groupShoppingItems(items, 'bench', true)[0].items.map(item => item.id), [1, 2]);
  assert.deepEqual(shoppingSummary(items), {
    outstandingCount: 2,
    purchasedCount: 1,
    outstandingCost: 112,
  });
});

test('cut-plan UI boundary preserves fraction parsing and exact optimizer layout ordering', () => {
  assert.equal(parseInches('1\' 11 3/4"'), 23.75);
  assert.equal(parseInches('27½"'), 27.5);
  assert.equal(parseInches('3/4'), 0.75);
  assert.equal(parseInches('762 mm'), 30);
  assert.equal(parseInches('76.2cm'), 30);
  assert.equal(parseInches('0,762 m'), 30);
  assert.equal(parseInches('18mm plywood'), 18 / 25.4);

  const cutList = [
    { id: 1, project_id: 1, part_name: 'Side', qty: 2, length: '24', width: '12', thickness: '3/4', material: 'Plywood', sort_order: 0 },
    { id: 2, project_id: 1, part_name: 'Shelf', qty: 2, length: '18', width: '10', thickness: '3/4', material: 'Plywood', sort_order: 1 },
    { id: 3, project_id: 1, part_name: 'Back', qty: 1, length: '36', width: '24', thickness: '1/4', material: 'Plywood', sort_order: 2 },
  ];
  const { pieces, skipped } = buildCutPieces(cutList);
  const result = optimizeCuts([
    { id: 'stock-34', length: 48, width: 24, qty: 2, label: 'plywood', thickness: '3/4' },
    { id: 'stock-14', length: 48, width: 24, qty: 1, label: 'plywood', thickness: '1/4' },
  ], pieces, 0.125);

  assert.deepEqual(skipped, []);
  assert.equal(result.totalSheets, 2);
  assert.equal(result.overallYieldPercent, 78.125);
  assert.equal(result.totalCuts, 5);
  assert.deepEqual(result.layouts.map(layout => ({
    stockId: layout.stockId,
    placed: layout.placed.map(piece => [
      piece.pieceId,
      piece.length,
      piece.width,
      piece.x,
      piece.y,
    ]),
  })), [
    { stockId: 'stock-14', placed: [['3-0', 36, 24, 0, 0]] },
    {
      stockId: 'stock-34',
      placed: [
        ['1-0', 12, 24, 0, 0],
        ['1-1', 12, 24, 12.125, 0],
        ['2-0', 18, 10, 24.25, 0],
        ['2-1', 18, 10, 24.25, 10.125],
      ],
    },
  ]);
});

test('cut plan fits parts typed in millimetres on an inch sheet', () => {
  const { pieces, skipped } = buildCutPieces([
    { id: 1, part_name: 'Shelf', qty: 4, length: '762 mm', width: '285 mm', thickness: '18 mm', material: 'plywood' },
  ]);
  assert.deepEqual(skipped, []);
  const stock = thickness => [{ id: 's', length: 96, width: 48, thickness, qty: 1, label: '' }];
  for (const thickness of ['', '18 mm', '18mm']) {
    const plan = optimizeCuts(stock(thickness), pieces, 0.125);
    assert.equal(plan.totalSheets, 1);
    assert.deepEqual(plan.unplacedPieces, []);
  }
});

test('create menus, route context, demo blocking, upload ownership, and state copy remain wired', async () => {
  const [workflows, shell, dashboard, projectForm, shaperForm, bambuForm, bambuDetail, settings, shopping, api] = await Promise.all([
    readSource('src/components/workflows.tsx'),
    readSource('src/components/AppShell.tsx'),
    readSource('src/pages/Dashboard.tsx'),
    readSource('src/pages/ProjectForm.tsx'),
    readSource('src/pages/ShaperProjectForm.tsx'),
    readSource('src/pages/BambuProjectForm.tsx'),
    readSource('src/pages/BambuProjectDetail.tsx'),
    readSource('src/pages/Settings.tsx'),
    readSource('src/pages/ShoppingList.tsx'),
    readSource('src/services/api.ts'),
  ]);

  assert.match(workflows, /to="\/projects\/new"[\s\S]*selectProjectType\(event, 'projects'\)/);
  assert.match(workflows, /to="\/shaper\/new"[\s\S]*selectProjectType\(event, 'shaper'\)/);
  assert.match(workflows, /to="\/bambu\/new"[\s\S]*selectProjectType\(event, 'bambu'\)/);
  assert.match(workflows, /closest\('details'\)\?\.removeAttribute\('open'\)/);
  // The sidebar's menu turns compact when the sidebar folds to its icon rail.
  assert.match(shell, /<CreateProjectMenu compact=\{collapsed\} \/>/);
  assert.match(shell, /<CreateProjectMenu align="end" compact \/>/);
  assert.match(dashboard, /No matching projects/);
  assert.match(dashboard, /No matching Shaper projects/);
  assert.match(dashboard, /No matching 3D projects/);
  assert.match(projectForm, /Project could not be saved/);
  assert.match(shaperForm, /Shaper project needs attention/);
  assert.match(bambuForm, /MakerWorld, Thingiverse, or Printables/);
  assert.match(bambuForm, /Importing files…/);
  assert.match(bambuDetail, /project\.import_warnings/);
  assert.match(bambuDetail, /await fetchBambuAsset\(file\.id\)/);
  assert.match(bambuDetail, /await uploadBambuAsset\(projectId, file/);
  assert.match(bambuDetail, /await startMakerWorldBridgeJob\(project\.id\)/);
  assert.match(bambuDetail, /await requestMakerWorldBridge/);
  assert.match(settings, /saveThingiverseToken/);
  assert.match(settings, /type="password"/);
  assert.match(shopping, /No matching shopping items/);
  assert.match(api, /if \(demo && method !== 'GET'\) blockIfDemo\(\)/);
  assert.match(api, /\/projects\/\$\{projectId\}\/images/);
  assert.match(api, /\/shaper-projects\/\$\{shaperProjectId\}\/images/);
  assert.match(api, /request<BambuImportResult>\('\/bambu-projects'/);
  assert.match(api, /\/bambu-assets\/\$\{id\}\/image/);
  assert.match(api, /\/provider-connections\/thingiverse/);
});

test('Bambu image preview wires modal arrow keys to wrapping image-only navigation', async () => {
  const source = await readSource('src/pages/BambuProjectDetail.tsx');
  assert.match(source, /const images = assets\.filter\(asset => asset\.kind === 'image'\)/);
  assert.match(source, /onClick=\{\(\) => setLightbox\(image\)\}/);
  assert.match(source, /onNavigate=\{direction => setLightbox\(current => \{/);
  assert.match(source, /if \(!current \|\| images\.length < 2\) return current/);
  assert.match(source, /images\.findIndex\(image => image\.id === current\.id\)/);
  assert.match(source, /images\[\(index \+ direction \+ images\.length\) % images\.length\]/);
  assert.match(source, /aria-keyshortcuts="ArrowLeft ArrowRight Escape"/);
  assert.match(source, /className="media-lightbox"\s+tabIndex=\{-1\}/);
  assert.match(source, /!event\.altKey && !event\.ctrlKey && !event\.metaKey && !event\.shiftKey/);
  assert.match(source, /event\.key === 'ArrowLeft' \|\| event\.key === 'ArrowRight'/);
  assert.match(source, /event\.preventDefault\(\);\s+onNavigate\(event\.key === 'ArrowLeft' \? -1 : 1\)/);
  assert.match(source, /if \(event\.key === 'Escape'\) onClose\(\)/);
  assert.match(source, /if \(event\.key === 'Tab'\) \{\s+event\.preventDefault\(\);\s+closeRef\.current\?\.focus\(\)/);
  assert.match(source, /return \(\) => previous\?\.focus\(\)/);
});

test('all libraries share accessible reordering and both hubs expose completion on cards and details', async () => {
  const [dashboard, grid, completion, bambu, shaper] = await Promise.all([
    readSource('src/pages/Dashboard.tsx'),
    readSource('src/components/ProjectLibraryGrid.tsx'),
    readSource('src/components/HubCompletionButton.tsx'),
    readSource('src/pages/BambuProjectDetail.tsx'),
    readSource('src/pages/ShaperProjectDetail.tsx'),
  ]);
  assert.equal((dashboard.match(/<ProjectLibraryGrid/g) ?? []).length, 3);
  assert.equal((dashboard.match(/<HubCompletionButton/g) ?? []).length, 2);
  assert.match(dashboard, /setSetting\('defaultDashboardSort', 'manual'\)/);
  assert.match(grid, /useSensor\(KeyboardSensor, \{ coordinateGetter: sortableKeyboardCoordinates \}\)/);
  assert.match(grid, /Move \$\{title\} earlier/);
  assert.match(grid, /Move \$\{title\} later/);
  assert.match(completion, /disabled=\{demo \|\| disabled \|\| saving\}/);
  assert.match(completion, /aria-pressed=\{project\.is_completed\}/);
  assert.match(bambu, /<HubCompletionButton\s+library="bambu"/);
  assert.match(shaper, /<HubCompletionButton\s+library="shaper"/);
});

test('Bambu print notes retain drafts during file refreshes and guard unsaved navigation', async () => {
  const [detail, api] = await Promise.all([
    readSource('src/pages/BambuProjectDetail.tsx'),
    readSource('src/services/api.ts'),
  ]);
  assert.match(detail, /title="Print notes"/);
  assert.match(detail, /aria-labelledby="bambu-notes-title"/);
  assert.match(detail, /MAX_BAMBU_NOTES_LENGTH = 10_000/);
  assert.match(detail, /maxLength=\{MAX_BAMBU_NOTES_LENGTH\}/);
  assert.match(detail, /readOnly=\{demo \|\| savingNotes \|\| deleting\}/);
  assert.match(detail, /notesProjectRef\.current !== nextProject\.id/);
  assert.match(detail, /setSavedNotes\(saved\.notes\)/);
  assert.match(detail, /useBlocker\(protectNotes\)/);
  assert.match(detail, /addEventListener\('beforeunload'/);
  assert.match(detail, /setNotes\(savedNotes\)/);
  assert.match(api, /\/bambu-projects\/\$\{id\}\/notes`, json\('PUT', \{ notes \}\)/);
});
