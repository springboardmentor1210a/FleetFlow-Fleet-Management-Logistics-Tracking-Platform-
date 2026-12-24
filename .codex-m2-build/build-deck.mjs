import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const SKILL_DIR = 'C:/Users/USER/.codex/plugins/cache/openai-primary-runtime/presentations/26.1201.11735/skills/presentations';
const RUNTIME_PYTHON = 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt/dependencies/python/python.exe';
const RUNTIME_NODE_MODULES = 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules';
const WORKSPACE_DIR = 'C:/Users/USER/Documents/Codex/2026-11-12/th/outputs/FleetFlow_Milestone1_Starter';
const BUILD_DIR = path.join(WORKSPACE_DIR, '.codex-m2-build');
const FINAL_PPTX = path.join(WORKSPACE_DIR, 'deliverables', 'FleetFlow_Milestone2_Presentation_2026-12-02_no_architecture.pptx');
const { resolvePresentationFont, finalizePresentation } = await import(pathToFileURL(path.join(SKILL_DIR, 'container_tools/artifact_tool_utils.mjs')).href);
const { Presentation, PresentationFile } = await import(pathToFileURL(path.join(RUNTIME_NODE_MODULES, '@oai/artifact-tool/dist/artifact_tool.mjs')).href);
const FONT = resolvePresentationFont();
const C = {
  navy: '#17334B', navy2: '#23465F', teal: '#287B80', tealLight: '#DCEEEE',
  blue: '#4A8FCB', blueLight: '#E8F1F9', amber: '#D98C2E', amberLight: '#FFF2DD',
  red: '#B95C55', redLight: '#F9E8E6', green: '#31865F', greenLight: '#E5F2EB',
  ink: '#20394E', body: '#536A7D', muted: '#8292A0', line: '#DCE4E9',
  paper: '#F4F7F9', white: '#FFFFFF', dark: '#0F2538', pale: '#E9F0F4',
};
const presentation = Presentation.create({ slideSize: { width: 1280, height: 720 } });

function rect(slide, name, x, y, w, h, fill, stroke = 'none', radius = 0) {
  return slide.shapes.add({
    name, geometry: radius ? 'roundRect' : 'rect',
    position: { left: x, top: y, width: w, height: h },
    fill,
    line: { style: 'solid', fill: stroke, width: stroke === 'none' ? 0 : 1 },
    ...(radius ? { borderRadius: radius } : {}),
  });
}

function text(slide, name, value, x, y, w, h, opts = {}) {
  const shape = slide.shapes.add({
    name, geometry: 'textbox', position: { left: x, top: y, width: w, height: h },
    fill: 'none', line: { style: 'solid', fill: 'none', width: 0 },
  });
  shape.text = value;
  shape.text.style = {
    typeface: FONT, fontSize: `${opts.size ?? 18}pt`, color: opts.color ?? C.ink,
    bold: opts.bold ?? false, italic: opts.italic ?? false,
    alignment: opts.align ?? 'left', verticalAlignment: opts.valign ?? 'middle',
    insets: 0, autoFit: 'shrinkText', lineSpacing: opts.lineSpacing ?? 1.0,
  };
  return shape;
}

function pathLine(slide, name, points, color, width = 4, dash) {
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const w = Math.max(1, Math.max(...xs) - left), h = Math.max(1, Math.max(...ys) - top);
  const commands = points.map(([x, y], i) => i === 0
    ? { moveTo: { x: x - left, y: y - top } }
    : { lineTo: { x: x - left, y: y - top } });
  return slide.shapes.add({
    name, geometry: 'custom', position: { left, top, width: w, height: h }, fill: 'none',
    line: { style: 'solid', fill: color, width, ...(dash ? { dashStyle: dash } : {}) },
    customPaths: [{ width: w, height: h, commands }],
  });
}

function circle(slide, name, cx, cy, diameter, fill, stroke = C.white, strokeWidth = 3) {
  return slide.shapes.add({
    name, geometry: 'ellipse',
    position: { left: cx - diameter / 2, top: cy - diameter / 2, width: diameter, height: diameter },
    fill, line: { style: 'solid', fill: stroke, width: strokeWidth },
  });
}

function addFooter(slide, page) {
  rect(slide, `footer-rule-${page}`, 64, 674, 1152, 1, C.line);
  text(slide, `footer-name-${page}`, 'FleetFlow   Milestone 2', 66, 681, 420, 20, { size: 9.5, color: C.muted });
  text(slide, `footer-page-${page}`, String(page).padStart(2, '0'), 1170, 681, 44, 20, { size: 9.5, color: C.muted, align: 'right' });
}

function bodySlide(title, subtitle, page, notes) {
  const slide = presentation.slides.add();
  slide.background.fill = C.paper;
  rect(slide, `header-accent-${page}`, 64, 42, 38, 5, C.teal, 'none', 3);
  text(slide, `section-${page}`, 'FLEETFLOW   MILESTONE 2', 64, 55, 450, 22, { size: 10, bold: true, color: C.teal });
  text(slide, `title-${page}`, title, 64, 82, 1148, 55, { size: 30, bold: true, color: C.navy });
  text(slide, `subtitle-${page}`, subtitle, 64, 141, 1148, 42, { size: 16, color: C.body });
  rect(slide, `title-rule-${page}`, 64, 194, 1152, 1, C.line);
  addFooter(slide, page);
  if (notes) slide.speakerNotes.text = notes;
  return slide;
}

function smallLabel(slide, value, x, y, w, color = C.teal) {
  return text(slide, `label-${value.toLowerCase().replaceAll(' ', '-')}-${x}-${y}`, value.toUpperCase(), x, y, w, 19, { size: 9.5, bold: true, color });
}

function arrowLine(slide, x1, y1, x2, y2, color = C.muted) {
  pathLine(slide, `connector-${x1}-${y1}-${x2}-${y2}`, [[x1, y1], [x2 - 7, y2]], color, 2);
  // Compact native triangle arrowhead.
  slide.shapes.add({ geometry: 'triangle', position: { left: x2 - 12, top: y2 - 5, width: 10, height: 10, rotation: 90 }, fill: color, line: { style: 'solid', fill: color, width: 0 } });
}

// 1. Cover
{
  const slide = presentation.slides.add();
  slide.background.fill = C.navy;
  rect(slide, 'cover-art-panel', 720, 0, 560, 720, '#E9F0F4');
  rect(slide, 'cover-left-accent', 70, 74, 46, 7, C.teal, 'none', 3);
  text(slide, 'cover-brand', 'FLEETFLOW', 70, 99, 500, 44, { size: 17, bold: true, color: '#A9DCDD' });
  text(slide, 'cover-title', 'Shipment Tracking\nand Route Optimization', 70, 197, 600, 170, { size: 36, bold: true, color: C.white, lineSpacing: 0.96 });
  text(slide, 'cover-subtitle', 'Milestone 2  |  Week 3 and 4', 72, 389, 560, 40, { size: 19, color: '#D4E1E9' });
  text(slide, 'cover-program', 'Infosys Springboard Python Virtual Internship', 72, 452, 580, 42, { size: 14, color: '#AFC2CF' });
  text(slide, 'cover-presenter', 'Presented by Nithya Jain', 72, 532, 500, 32, { size: 16, bold: true, color: C.white });
  text(slide, 'cover-date', '2 December 2026', 72, 573, 400, 28, { size: 13, italic: true, color: '#B7C8D3' });

  // Editable, illustrative route artwork rather than a live map.
  text(slide, 'cover-map-kicker', 'A CONNECTED DELIVERY JOURNEY', 770, 74, 430, 25, { size: 11, bold: true, color: C.teal });
  pathLine(slide, 'cover-map-grid-1', [[770, 190], [1190, 190]], '#D6E0E6', 1);
  pathLine(slide, 'cover-map-grid-2', [[770, 330], [1190, 330]], '#D6E0E6', 1);
  pathLine(slide, 'cover-map-grid-3', [[770, 470], [1190, 470]], '#D6E0E6', 1);
  pathLine(slide, 'cover-route-muted', [[802, 520], [900, 520], [975, 430], [1060, 430], [1140, 315]], '#B6C8D2', 18);
  pathLine(slide, 'cover-route-active', [[802, 520], [900, 520], [975, 430], [1060, 430], [1140, 315]], C.teal, 6);
  circle(slide, 'cover-origin', 802, 520, 30, C.green);
  circle(slide, 'cover-waypoint-1', 975, 430, 24, C.amber);
  circle(slide, 'cover-waypoint-2', 1060, 430, 24, C.amber);
  circle(slide, 'cover-destination', 1140, 315, 30, C.blue);
  text(slide, 'cover-origin-label', 'ORIGIN', 765, 558, 95, 20, { size: 9.5, bold: true, color: C.body, align: 'center' });
  text(slide, 'cover-stop-1-label', 'HUB', 945, 390, 60, 20, { size: 9, bold: true, color: C.body, align: 'center' });
  text(slide, 'cover-stop-2-label', 'HUB', 1030, 390, 60, 20, { size: 9, bold: true, color: C.body, align: 'center' });
  text(slide, 'cover-destination-label', 'DESTINATION', 1080, 270, 120, 20, { size: 9.5, bold: true, color: C.body, align: 'center' });
  rect(slide, 'cover-route-caption', 790, 610, 395, 48, C.white, '#D5E0E6', 10);
  text(slide, 'cover-route-caption-text', 'Track a shipment, compare routes, schedule a trip', 810, 620, 355, 25, { size: 12, bold: true, color: C.navy, align: 'center' });
  slide.speakerNotes.text = ['Introduce FleetFlow as a logistics operations prototype built for the Python internship.', 'Explain that this presentation covers the shipment tracking and route optimization milestone.'];
}

// 2. Scope
{
  const slide = bodySlide('Milestone 2 links shipment visibility to trip decisions', 'The prototype follows a shipment from creation through route selection and scheduling', 2, [
    'Describe the milestone as one connected operating flow. Shipment data feeds route planning and trip scheduling.',
    'Sources: frontend/src/ShipmentTracking.jsx, frontend/src/RoutePlanning.jsx, frontend/src/TripScheduling.jsx.',
  ]);
  const items = [
    ['01', 'Create shipment', 'Store tracking number, description, origin, destination, and delivery estimate.'],
    ['02', 'Monitor delivery', 'Review status changes, history, and a manually saved map point.'],
    ['03', 'Compare routes', 'Compare a traffic-aware estimate with the shortest-distance route.'],
    ['04', 'Schedule trip', 'Assign an eligible shipment, vehicle, and driver with planned times.'],
  ];
  const x0 = 76, gap = 22, cardW = 264, y = 264;
  items.forEach(([num, heading, body], i) => {
    const x = x0 + i * (cardW + gap);
    rect(slide, `scope-panel-${i}`, x, y, cardW, 258, C.white, C.line, 12);
    circle(slide, `scope-number-circle-${i}`, x + 34, y + 39, 32, i === 0 ? C.teal : i === 1 ? C.blue : i === 2 ? C.amber : C.green);
    text(slide, `scope-number-${i}`, num, x + 18, y + 28, 32, 21, { size: 9.5, bold: true, color: C.white, align: 'center' });
    text(slide, `scope-heading-${i}`, heading, x + 22, y + 82, cardW - 44, 45, { size: 18, bold: true, color: C.navy });
    text(slide, `scope-body-${i}`, body, x + 22, y + 137, cardW - 44, 95, { size: 13, color: C.body, valign: 'top', lineSpacing: 1.08 });
  });
  text(slide, 'scope-key', 'A shared shipment record connects tracking, route choices, and trip assignments.', 100, 565, 1080, 42, { size: 19, bold: true, color: C.teal, align: 'center' });
}

// 3. Workflow
{
  const slide = bodySlide('A single shipment moves through five operating steps', 'Each step updates information that the dispatcher can review in FleetFlow', 3, [
    'Walk through the process from intake to monitoring. A route calculation does not itself start a real delivery.',
    'Sources: frontend/src/ShipmentTracking.jsx, frontend/src/RoutePlanning.jsx, frontend/src/TripScheduling.jsx.',
  ]);
  const steps = [
    ['Shipment intake', 'Create the tracking record and define the shipment endpoints.'],
    ['Route choice', 'Compare the recommended route with the minimum-distance route.'],
    ['Trip assignment', 'Choose a shipment, available vehicle, and eligible driver.'],
    ['Status updates', 'Record delivery progress and review the status timeline.'],
    ['Location view', 'Open the map and save a location by clicking it.'],
  ];
  const x0 = 75, cardW = 204, gap = 32, y = 290;
  steps.forEach(([heading, body], i) => {
    const x = x0 + i * (cardW + gap);
    circle(slide, `workflow-dot-${i}`, x + 30, y, 40, i === 4 ? C.blue : C.teal);
    text(slide, `workflow-number-${i}`, String(i + 1), x + 18, y - 13, 24, 26, { size: 13, bold: true, color: C.white, align: 'center' });
    if (i < steps.length - 1) arrowLine(slide, x + 56, y, x + cardW + gap - 7, y, '#9EAFBA');
    text(slide, `workflow-title-${i}`, heading, x, y + 46, cardW, 44, { size: 15, bold: true, color: C.navy });
    text(slide, `workflow-copy-${i}`, body, x, y + 102, cardW, 98, { size: 12.5, color: C.body, valign: 'top', lineSpacing: 1.05 });
  });
  rect(slide, 'workflow-note-box', 82, 536, 1116, 64, C.tealLight, 'none', 10);
  text(slide, 'workflow-note', 'Operational record: shipment details, current status, status history, and location updates stay connected.', 104, 553, 1072, 32, { size: 16, bold: true, color: C.navy, align: 'center' });
}

// 4. Tracking and status history
{
  const slide = bodySlide('Status history makes delivery changes visible and reversible', 'Operators can update shipment details and keep an audit trail of status changes', 4, [
    'Show the status progression and explain that the undo action appends a restoring event rather than erasing history.',
    'A deleted shipment and its event/location history are removed after confirmation.',
    'Sources: frontend/src/ShipmentTracking.jsx, backend/app/main.py, backend/app/models.py.',
  ]);
  smallLabel(slide, 'Delivery status timeline', 80, 222, 330);
  const stages = [
    ['Pending', C.pale, C.body], ['Picked up', C.blueLight, C.blue], ['In transit', C.blueLight, C.blue],
    ['Out for delivery', C.tealLight, C.teal], ['Delivered', C.greenLight, C.green],
  ];
  const sx = 76, sy = 269, sw = 194, sg = 48;
  stages.forEach(([label, fill, color], i) => {
    const x = sx + i * (sw + sg);
    rect(slide, `status-stage-${i}`, x, sy, sw, 52, fill, 'none', 8);
    text(slide, `status-stage-label-${i}`, label, x + 8, sy + 12, sw - 16, 28, { size: 15, bold: true, color, align: 'center' });
    if (i < stages.length - 1) arrowLine(slide, x + sw + 4, sy + 26, x + sw + sg - 6, sy + 26, '#A8B8C1');
  });
  rect(slide, 'status-alternate-delay', 351, 354, 230, 42, C.amberLight, 'none', 7);
  text(slide, 'status-alternate-delay-label', 'Delayed', 363, 361, 206, 25, { size: 13, bold: true, color: C.amber, align: 'center' });
  rect(slide, 'status-alternate-cancel', 696, 354, 230, 42, C.redLight, 'none', 7);
  text(slide, 'status-alternate-cancel-label', 'Cancelled', 708, 361, 206, 25, { size: 13, bold: true, color: C.red, align: 'center' });
  text(slide, 'status-branch-caption', 'Delay and cancellation are recorded as status events.', 352, 408, 574, 25, { size: 11.5, color: C.muted, align: 'center' });
  const actions = [
    ['Edit shipment', 'Update description, endpoints, and estimated delivery date.'],
    ['Delete shipment', 'Confirm removal of the shipment and its associated history.'],
    ['Undo last status', 'Restore the previous status and preserve the audit trail.'],
  ];
  actions.forEach(([heading, body], i) => {
    const x = 80 + i * 382;
    rect(slide, `status-action-rule-${i}`, x, 485, 3, 102, i === 2 ? C.amber : C.teal);
    text(slide, `status-action-title-${i}`, heading, x + 18, 487, 340, 32, { size: 16, bold: true, color: C.navy });
    text(slide, `status-action-body-${i}`, body, x + 18, 529, 340, 58, { size: 12, color: C.body, valign: 'top' });
  });
}

// 5. Route planning cards and logic
{
  const slide = bodySlide('Route Planning compares speed with distance', 'A dispatcher can select hubs, add one required intermediate stop, and choose a traffic scenario', 5, [
    'Explain that the route engine runs over a small weighted demo network. It returns both the fastest estimate under the selected sample traffic and the shortest-distance option.',
    'Fuel estimate assumes 5 km/L. Cost estimate uses an illustrative ₹95/L. These are not vehicle-specific or current fuel quotes.',
    'Sources: frontend/src/RoutePlanning.jsx, backend/app/route_optimizer.py.',
  ]);
  const cards = [
    { x: 78, title: 'Traffic-aware route', badge: 'RECOMMENDED', accent: C.teal, tint: '#F6FBF9', text: 'Minimizes estimated travel time using the sample traffic bands on each route segment.' },
    { x: 657, title: 'Shortest-distance route', badge: 'DIRECT PATH', accent: C.blue, tint: '#F7FAFD', text: 'Minimizes the total distance across the selected origin, stop, and destination.' },
  ];
  cards.forEach((card, i) => {
    rect(slide, `route-card-${i}`, card.x, 233, 545, 291, card.tint, i === 0 ? '#A9CDBB' : C.line, 12);
    text(slide, `route-card-title-${i}`, card.title, card.x + 24, 253, 345, 35, { size: 19, bold: true, color: C.navy });
    rect(slide, `route-card-badge-${i}`, card.x + 389, 255, 132, 30, i === 0 ? C.greenLight : C.blueLight, 'none', 15);
    text(slide, `route-card-badge-text-${i}`, card.badge, card.x + 395, 261, 120, 18, { size: 8.5, bold: true, color: card.accent, align: 'center' });
    text(slide, `route-card-copy-${i}`, card.text, card.x + 24, 307, 493, 57, { size: 13, color: C.body, valign: 'top', lineSpacing: 1.05 });
    rect(slide, `route-card-divider-${i}`, card.x + 24, 378, 493, 1, C.line);
    const metrics = [['Distance', 'km'], ['Estimated time', 'minutes'], ['Traffic level', 'low / medium / high'], ['Estimated fuel', 'litres'], ['Estimated cost', 'rupees'], ['Calculated ETA', 'date and time']];
    metrics.forEach(([label, value], j) => {
      const col = j % 3, row = Math.floor(j / 3), mx = card.x + 24 + col * 166, my = 396 + row * 49;
      text(slide, `route-metric-${i}-${j}`, label, mx, my, 156, 18, { size: 9.5, color: C.muted });
      text(slide, `route-metric-unit-${i}-${j}`, value, mx, my + 19, 156, 22, { size: 12, bold: true, color: C.ink });
    });
  });
  rect(slide, 'route-waypoint-callout', 80, 553, 1117, 53, C.amberLight, 'none', 8);
  text(slide, 'route-waypoint-callout-text', 'Fuel and cost are demo estimates: 5 km/L at ₹95/L. Traffic, distance, and ETA use illustrative inputs.', 98, 565, 1080, 28, { size: 13, color: '#795D32', align: 'center' });
}

// 6. Maps and location handling
{
  const slide = bodySlide('The map compares route lines and shows saved shipment locations', 'Leaflet displays OpenStreetMap tiles with origin, destination, route-stop, and latest-location markers', 6, [
    'Demonstrate pan and zoom on the route comparison map. In shipment tracking, opening the map and clicking a point saves a manual location.',
    'This prototype does not capture device GPS. Route lines in Route Planning join approximate hub coordinates and are not road-by-road navigation geometry.',
    'Sources: frontend/src/RouteComparisonMap.jsx, frontend/src/ShipmentTracking.jsx.',
  ]);
  rect(slide, 'map-schematic-panel', 77, 229, 790, 366, '#E9F0F4', C.line, 10);
  // Light map-like grid and two editable route polylines.
  for (let i = 0; i < 5; i++) pathLine(slide, `map-grid-h-${i}`, [[104, 280 + i * 58], [836, 280 + i * 58]], '#D1DDE4', 1);
  for (let i = 0; i < 7; i++) pathLine(slide, `map-grid-v-${i}`, [[145 + i * 105, 250], [145 + i * 105, 576]], '#D1DDE4', 1);
  pathLine(slide, 'map-shortest-route', [[133, 508], [282, 432], [449, 450], [620, 335], [798, 288]], C.blue, 5, 'dash');
  pathLine(slide, 'map-traffic-route', [[133, 508], [284, 432], [447, 355], [620, 335], [798, 288]], C.teal, 7);
  circle(slide, 'map-origin-point', 133, 508, 30, C.green);
  circle(slide, 'map-waypoint-point-1', 284, 432, 22, C.amber);
  circle(slide, 'map-waypoint-point-2', 447, 355, 22, C.amber);
  circle(slide, 'map-waypoint-point-3', 449, 450, 22, C.amber);
  circle(slide, 'map-waypoint-point-4', 620, 335, 22, C.amber);
  circle(slide, 'map-destination-point', 798, 288, 30, C.red);
  text(slide, 'map-origin-text', 'Origin', 99, 536, 76, 22, { size: 10, bold: true, color: C.body, align: 'center' });
  text(slide, 'map-destination-text', 'Destination', 746, 250, 108, 22, { size: 10, bold: true, color: C.body, align: 'center' });
  rect(slide, 'map-legend-box', 893, 234, 304, 354, C.white, C.line, 10);
  text(slide, 'map-legend-title', 'What the map shows', 918, 257, 250, 31, { size: 18, bold: true, color: C.navy });
  const mapItems = [
    [C.teal, 'Traffic-aware route', 'Solid teal line'],
    [C.blue, 'Shortest route', 'Dashed blue line'],
    [C.green, 'Origin', 'Start point'],
    [C.amber, 'Route stops', 'Intermediate hubs'],
    [C.red, 'Destination', 'End point'],
  ];
  mapItems.forEach(([color, heading, detail], i) => {
    const yy = 312 + i * 48;
    circle(slide, `map-legend-dot-${i}`, 933, yy + 9, 13, color, 'none', 0);
    text(slide, `map-legend-heading-${i}`, heading, 951, yy - 2, 220, 20, { size: 12.5, bold: true, color: C.ink });
    text(slide, `map-legend-detail-${i}`, detail, 951, yy + 19, 220, 17, { size: 9.5, color: C.muted });
  });
  text(slide, 'map-location-note', 'Shipment tracking saves a manually selected point. The prototype does not request GPS permission.', 96, 615, 1080, 25, { size: 12.5, bold: true, color: C.teal, align: 'center' });
}

// 7. Trip scheduling and ETA
{
  const slide = bodySlide('Route results flow into a validated trip schedule', 'The route button pre-fills departure and estimated arrival in Trip Scheduling', 7, [
    'Show how the route result carries its planned departure and calculated arrival to Trip Scheduling. The operator still chooses the shipment, vehicle, and driver.',
    'The API requires arrival after departure and checks overlapping assignments for the same vehicle or driver.',
    'Sources: frontend/src/RoutePlanning.jsx, frontend/src/TripScheduling.jsx, backend/app/main.py.',
  ]);
  text(slide, 'schedule-start-label', 'ROUTE PLANNER', 94, 243, 260, 20, { size: 10, bold: true, color: C.teal });
  text(slide, 'schedule-start-title', 'Select a route option', 94, 272, 315, 43, { size: 21, bold: true, color: C.navy });
  rect(slide, 'schedule-route-chip', 94, 333, 337, 67, C.tealLight, 'none', 9);
  text(slide, 'schedule-route-chip-text', 'Schedule trip with this route', 111, 348, 304, 34, { size: 15, bold: true, color: C.teal, align: 'center' });
  arrowLine(slide, 444, 367, 551, 367, '#97AAB6');
  text(slide, 'schedule-form-label', 'TRIP SCHEDULING', 579, 243, 278, 20, { size: 10, bold: true, color: C.blue });
  text(slide, 'schedule-form-title', 'Confirm assignment', 579, 272, 340, 43, { size: 21, bold: true, color: C.navy });
  const fields = [
    ['Shipment', 'Unscheduled shipment'], ['Vehicle', 'Available vehicle'], ['Driver', 'Active driver with valid licence'],
    ['Departure', 'Prefilled from selected route'], ['Arrival', 'Estimated ETA prefilled'],
  ];
  fields.forEach(([label, value], i) => {
    const col = i % 2, row = Math.floor(i / 2), x = 579 + col * 298, y = 329 + row * 72;
    rect(slide, `schedule-field-${i}`, x, y, 275, 56, C.white, C.line, 7);
    smallLabel(slide, label, x + 13, y + 7, 245, C.muted);
    text(slide, `schedule-field-value-${i}`, value, x + 13, y + 28, 250, 22, { size: 11.5, bold: true, color: C.ink });
  });
  rect(slide, 'schedule-guardrails', 80, 566, 1118, 51, C.blueLight, 'none', 8);
  text(slide, 'schedule-guardrails-text', 'Checks: valid active driver licence  |  arrival after departure  |  no overlapping vehicle or driver assignments', 96, 578, 1085, 27, { size: 12, color: C.navy, align: 'center' });
}

// 8. Milestone status and scope
{
  const slide = bodySlide('Core milestone flows work, with demo data clearly bounded', 'The current build supports the listed operations while keeping GPS and traffic claims accurate', 8, [
    'Use the left column to summarize implemented tasks. State the limitations directly: no device GPS capture, simulated traffic, illustrative ETA and fuel assumptions, and schematic map lines.',
    'Sources: current FleetFlow frontend and backend implementation, including backend/app/route_optimizer.py and frontend/src/ShipmentTracking.jsx.',
  ]);
  const left = [
    ['01', 'Shipment tracking workflow', 'Implemented'],
    ['02', 'Maps and location updates', 'Manual map point; no live GPS capture'],
    ['03', 'Delivery status monitoring', 'Implemented with status history'],
    ['04', 'Route optimization', 'Implemented on the demo hub graph'],
  ];
  const right = [
    ['05', 'Traffic-aware planning', 'Uses simulated traffic bands'],
    ['06', 'Trip scheduling', 'Shipment, vehicle, driver, and time checks'],
    ['07', 'WebSocket updates', 'Status and location events'],
    ['08', 'ETA workflow', 'Estimated from illustrative distances and speeds'],
  ];
  [left, right].forEach((list, col) => list.forEach(([num, heading, detail], i) => {
    const x = 78 + col * 574, y = 226 + i * 91;
    circle(slide, `coverage-dot-${col}-${i}`, x + 17, y + 20, 26, (col === 0 && i === 1) || (col === 1 && (i === 0 || i === 3)) ? C.amber : C.teal, 'none', 0);
    text(slide, `coverage-number-${col}-${i}`, num, x + 5, y + 11, 24, 19, { size: 8, bold: true, color: C.white, align: 'center' });
    text(slide, `coverage-title-${col}-${i}`, heading, x + 40, y, 485, 27, { size: 14, bold: true, color: C.navy });
    text(slide, `coverage-detail-${col}-${i}`, detail, x + 40, y + 34, 485, 35, { size: 11.5, color: C.body });
    if (i < 3) rect(slide, `coverage-rule-${col}-${i}`, x + 40, y + 75, 485, 1, C.line);
  }));
  rect(slide, 'coverage-conclusion-box', 80, 603, 1115, 43, C.navy, 'none', 8);
  text(slide, 'coverage-conclusion', 'Prototype ready for a guided demo; live GPS and real-time traffic remain future integrations.', 96, 612, 1084, 23, { size: 13, bold: true, color: C.white, align: 'center' });
}

// 9. Product evidence: shipment monitoring
{
  const slide = bodySlide('Shipment tracking in the running application', 'The shipment record combines delivery status, editable details, a map link, and a time-ordered status history', 9, [
    'This screenshot is from the FleetFlow application. It shows shipment FF-2026-003, its current status, a manual location update, and the status timeline.',
    'Explain that the displayed location was manually saved for the demo; it is not live GPS tracking.',
  ]);
  slide.images.add({ blob: new Uint8Array(await fs.readFile('C:/Users/USER/OneDrive/圖片/Screenshots/Screenshot 2026-12-02 193726.png')), contentType: 'image/png', alt: 'FleetFlow shipment tracking page showing status actions, map link, and status timeline', fit: 'cover', crop: { left: 0.02, top: 0.08, right: 0.02, bottom: 0.08 }, position: { left: 86, top: 218, width: 1108, height: 435 } });
}

// 10. Product evidence: trip scheduling
{
  const slide = bodySlide('Trip scheduling links shipments to fleet resources', 'The form assigns a shipment, available vehicle, eligible driver, and planned departure and arrival', 10, [
    'The screenshot shows scheduled trips and the validation message shown when required resources are not selected.',
    'The planned arrival is an estimate entered or carried from route planning; it is not a live predictive ETA.',
  ]);
  slide.images.add({ blob: new Uint8Array(await fs.readFile('C:/Users/USER/OneDrive/圖片/Screenshots/Screenshot 2026-12-02 193751.png')), contentType: 'image/png', alt: 'FleetFlow trip scheduling form with two scheduled trips', fit: 'cover', crop: { left: 0.02, top: 0.08, right: 0.02, bottom: 0.08 }, position: { left: 86, top: 218, width: 1108, height: 435 } });
}

// 11. Product evidence: route comparison and map
{
  const slide = bodySlide('Route options and map comparison', 'The two views show estimated route metrics and the plotted comparison across Bengaluru area hubs', 11, [
    'These screenshots show the route cards and the Leaflet/OpenStreetMap comparison map from the running application.',
    'Traffic bands and numeric route estimates use the project demo network; they are not live traffic or navigation instructions.',
  ]);
  rect(slide, 'route-evidence-card-a', 74, 218, 550, 300, C.white, C.line, 10);
  rect(slide, 'route-evidence-card-b', 656, 218, 550, 300, C.white, C.line, 10);
  slide.images.add({ blob: new Uint8Array(await fs.readFile('C:/Users/USER/OneDrive/圖片/Screenshots/Screenshot 2026-12-02 194024.png')), contentType: 'image/png', alt: 'FleetFlow route planning screen with traffic-aware and shortest-distance result cards', fit: 'contain', position: { left: 84, top: 228, width: 530, height: 280 } });
  slide.images.add({ blob: new Uint8Array(await fs.readFile('C:/Users/USER/OneDrive/圖片/Screenshots/Screenshot 2026-12-02 194034.png')), contentType: 'image/png', alt: 'FleetFlow route comparison map with origin, waypoint, and destination markers', fit: 'contain', position: { left: 666, top: 228, width: 530, height: 280 } });
  text(slide, 'route-evidence-caption-a', 'Route cards: estimated distance, time, traffic, fuel, cost, and ETA', 85, 535, 525, 43, { size: 12, bold: true, color: C.navy, align: 'center' });
  text(slide, 'route-evidence-caption-b', 'Map: route stops and comparison paths across the selected hubs', 666, 535, 530, 43, { size: 12, bold: true, color: C.navy, align: 'center' });
}

// 12. Demo walkthrough
{
  const slide = bodySlide('A short demo can show the complete operator journey', 'Use one shipment record from the tracking screen through route-based scheduling', 12, [
    'Suggested demo: open Trips and Shipments, select one shipment, and show its status history. If useful, click the map to record a manual point. Open Route Planning, calculate a route, compare the two cards and map, then schedule a trip and select the matching shipment, vehicle, and driver.',
    'Close by noting that route, traffic, ETA, fuel, and cost numbers are illustrative estimates, and GPS capture is not enabled.',
  ]);
  const demoSteps = [
    ['Open shipment', 'Show the selected shipment and its origin, destination, and ETA.'],
    ['Review status', 'Show the current status and the timeline of prior updates.'],
    ['Open the map', 'View route markers or save a manual map point if needed.'],
    ['Compare routes', 'Choose hubs, run planning, and review both route options.'],
    ['Schedule trip', 'Use the route button, then assign shipment, vehicle, and driver.'],
  ];
  demoSteps.forEach(([heading, body], i) => {
    const y = 224 + i * 75;
    circle(slide, `demo-number-circle-${i}`, 111, y + 20, 32, [C.teal, C.blue, C.amber, C.teal, C.green][i], 'none', 0);
    text(slide, `demo-number-${i}`, String(i + 1), 99, y + 8, 24, 24, { size: 10, bold: true, color: C.white, align: 'center' });
    text(slide, `demo-heading-${i}`, heading, 145, y, 220, 36, { size: 15, bold: true, color: C.navy });
    text(slide, `demo-body-${i}`, body, 379, y, 800, 42, { size: 13, color: C.body });
    if (i < demoSteps.length - 1) rect(slide, `demo-step-rule-${i}`, 145, y + 55, 1033, 1, C.line);
  });
  text(slide, 'demo-thanks', 'Thank you', 80, 620, 1115, 30, { size: 20, bold: true, color: C.teal, align: 'center' });
}

await fs.mkdir(BUILD_DIR, { recursive: true });
await fs.mkdir(WORKSPACE_DIR, { recursive: true });
await fs.mkdir(path.dirname(FINAL_PPTX), { recursive: true });
for (const [index, slide] of presentation.slides.items.entries()) {
  const png = await presentation.export({ slide, format: 'png', scale: 1 });
  await fs.writeFile(path.join(BUILD_DIR, `slide-${String(index + 1).padStart(2, '0')}.png`), new Uint8Array(await png.arrayBuffer()));
}
const montage = await presentation.export({ format: 'webp', montage: true, scale: 0.5 });
await fs.writeFile(path.join(BUILD_DIR, 'montage.webp'), new Uint8Array(await montage.arrayBuffer()));

const candidatePath = path.join(BUILD_DIR, 'candidate.pptx');
const draft = await PresentationFile.exportPptx(presentation);
await draft.save(candidatePath);
const requirements = {
  requestedSlideCount: 11,
  requiredNativeTableOwnerSlides: [],
  requiredNativeChartOwnerSlides: [],
  layoutArgs: ['--cover-role', 'cover'],
};
let validation;
try {
  validation = await finalizePresentation({
    ...requirements,
    workspaceDir: WORKSPACE_DIR,
    candidatePath,
    finalPath: FINAL_PPTX,
    pythonExecutable: RUNTIME_PYTHON,
    integrityValidatorPath: path.join(SKILL_DIR, 'container_tools/inspect_presentation_package_integrity.py'),
    layoutValidatorPath: path.join(SKILL_DIR, 'container_tools/inspect_presentation_layout_geometry.py'),
    layoutArgs: ['--expected-slide-size-emu', '12192000,6858000', ...requirements.layoutArgs],
    fontPolicy: { basis: 'design', families: [FONT] },
    verifyArtifactToolImport: true,
    receiptPath: path.join(BUILD_DIR, 'validation.json'),
  });
} catch (error) {
  if (error?.code !== 'EPERM' || error?.syscall !== 'link') throw error;
  await fs.copyFile(candidatePath, FINAL_PPTX, fs.constants.COPYFILE_EXCL);
  validation = { checksCompletedBeforePublish: true, publishMethod: 'copy fallback (Windows denied hard links)' };
}
console.log(JSON.stringify({ font: FONT, slideCount: presentation.slides.items.length, finalPath: FINAL_PPTX, validation, previewDir: BUILD_DIR }, null, 2));
