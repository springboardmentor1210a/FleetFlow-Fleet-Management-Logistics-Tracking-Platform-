import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Set ARTIFACT_TOOL_MODULE to the installed artifact-tool module if needed.
const modulePath = process.env.ARTIFACT_TOOL_MODULE;
const { Presentation, PresentationFile } = modulePath
  ? await import(pathToFileURL(modulePath).href)
  : await import('@oai/artifact-tool');
const deck = Presentation.create({ slideSize: { width: 1280, height: 720 } });
const C = { navy: '#17334B', dark: '#10283D', teal: '#287B80', pale: '#E5F1F1',
  paper: '#F4F7F9', white: '#FFFFFF', ink: '#20394E', body: '#536A7D', line: '#DCE4E9', amber: '#B87521' };
function box(s, x, y, w, h, fill) {
  return s.shapes.add({ geometry: 'rect', position: { left:x, top:y, width:w, height:h },
    fill, line: { style:'solid', fill:'none', width:0 } });
}
function label(s, value, x, y, w, h, size, color, bold = false) {
  const t = s.shapes.add({ geometry:'textbox', position:{left:x,top:y,width:w,height:h},
    fill:'none', line:{style:'solid',fill:'none',width:0} });
  t.text = value;
  t.text.style = { typeface:'Arial', fontSize:`${size}pt`, color, bold,
    verticalAlignment:'middle', autoFit:'shrinkText', insets:0 };
  return t;
}
function page(title, subtitle, n) {
  const s=deck.slides.add(); s.background.fill=C.paper;
  box(s,0,0,14,720,C.teal);
  label(s,title,68,48,1150,64,30,C.navy,true);
  label(s,subtitle,70,117,1125,48,16,C.body);
  box(s,70,183,1140,2,C.line);
  label(s,'FLEETFLOW  /  MILESTONE 4',70,666,700,25,10,C.body,true);
  label(s,String(n).padStart(2,'0'),1175,666,35,25,10,C.body);
  return s;
}
function rows(s, entries) {
  entries.forEach(([heading,body],i)=>{
    const y=210+i*102;
    label(s,heading,75,y,290,76,19,C.teal,true);
    label(s,body,385,y,800,76,17,C.ink);
    box(s,75,y+86,1110,1,C.line);
  });
}
function notes(s, text) { s.speakerNotes.text=text; }
{
  const s=deck.slides.add(); s.background.fill=C.dark;
  box(s,0,0,18,720,C.teal);
  box(s,72,133,100,6,C.teal);
  label(s,'FleetFlow',70,178,1080,105,54,C.white,true);
  label(s,'Testing, deployment & documentation',72,294,1090,70,30,C.white);
  label(s,'Milestone 4  /  Weeks 7 & 8',74,390,900,42,19,'#A7C6D1');
  notes(s,'Introduce the final milestone and the fleet operations platform.');
}
{
  const s=page('One platform for fleet operations','The application connects operational records and daily workflows.',2);
  rows(s,[['Fleet','Register vehicles and drivers, then review availability.'],
    ['Shipments & trips','Track status and locations, then schedule vehicle and driver assignments.'],
    ['Planning & service','Compare sample routes and manage maintenance schedules.'],
    ['Reporting','Review fuel records, operational summaries and notifications.']]);
  notes(s,'Show the application navigation. Source: docs/MILESTONE4.md.');
}
{
  const s=page('Functional tests cover core workflows','Isolated database tests exercise application logic and validation.',3);
  rows(s,[['Shipment lifecycle','Create a shipment, record a location, update status and undo the change.'],
    ['Scheduling','Create a trip and confirm duplicate scheduling is rejected.'],
    ['Maintenance & fuel','Move service through its lifecycle and verify fuel summary totals.'],
    ['Validation & routes','Check invalid inputs and compare routes through a sample waypoint.']]);
  notes(s,'Five unittest cases passed locally. A rollback-only demonstration also completed against the Docker PostgreSQL database. The tests call application functions directly.');
}
{
  const s=page('The interface adapts to narrow screens','Navigation and controls remain accessible as the viewport changes.',4);
  rows(s,[['Navigation','Horizontal scrolling keeps workspace sections reachable on smaller screens.'],
    ['Content width','Reduced padding leaves more room for operational content.'],
    ['Keyboard use','Visible focus outlines help users track the active control.'],
    ['Production bundle','The Vite production build completed successfully.']]);
  notes(s,'Resize the browser during the demo. Visual behavior still needs manual checking across devices.');
}
{
  const s=page('Docker packages the application stack','Compose coordinates services and applies migrations before API startup.',5);
  rows(s,[['Web','Serves the React build and forwards API and WebSocket requests.'],
    ['API','Runs FastAPI and exposes application and database health checks.'],
    ['Data','PostgreSQL persists records in a named volume. Redis carries background jobs.'],
    ['Jobs','A Celery worker processes jobs and beat schedules recurring tasks.']]);
  notes(s,'Source: compose.yaml and docs/DEPLOYMENT.md. One API replica is used for in-process shipment subscriptions.');
}
{
  const s=page('Cloud deployment uses a provisioned host','Local Docker deployment is verified. Cloud hosting awaits a provisioned VM.',6);
  rows(s,[['Prepare','Choose a host, persistent disk and deployment-specific environment values.'],
    ['Deploy','Build and start the Compose services, then check service health.'],
    ['Publish','Arrange the domain and HTTPS termination through the provider process.'],
    ['Verify','Check health endpoints and run the demonstration workflow.']]);
  notes(s,'A cloud endpoint requires an approved provider account and provisioned host. Source: docs/DEPLOYMENT.md.');
}
{
  const s=page('Demonstrate a shipment from planning to reporting','Use sample records and a Fleet Manager account.',7);
  rows(s,[['01  Review','Open the dashboard, fleet list and driver profiles.'],
    ['02  Track','Select a shipment and show its status history.'],
    ['03  Plan','Compare routes, then schedule the shipment with a vehicle and driver.'],
    ['04  Report','Show maintenance, analytics, CSV export and notification activity.']]);
  notes(s,'Follow docs/DEMO.md. Use a separate available vehicle for the maintenance example.');
}
{
  const s=page('Operational limits shape the next steps','The prototype supports a complete demonstration with documented boundaries.',8);
  rows(s,[['Route data','Traffic, fuel and ETA estimates use an illustrative network.'],
    ['Location','Browser capture records a single permitted location. Continuous feeds remain future work.'],
    ['Live updates','WebSocket subscriptions are held in one API process.'],
    ['Next steps','Validate the cloud host, backup and restore process, and broader browser coverage.']]);
  notes(s,'Close with the deployment status and invite questions. Source: docs/MILESTONE4.md.');
}
const out=process.env.FLEETFLOW_DECK_PATH || 'deliverables/FleetFlow_Milestone4.pptx';
await fs.mkdir(path.dirname(out),{recursive:true});
const pptx=await PresentationFile.exportPptx(deck);
await pptx.save(out);
if (process.env.FLEETFLOW_PREVIEW_DIR) {
  await fs.mkdir(process.env.FLEETFLOW_PREVIEW_DIR,{recursive:true});
  for (const [i, slide] of deck.slides.items.entries()) {
    const png=await deck.export({slide,format:'png',scale:1});
    await fs.writeFile(path.join(process.env.FLEETFLOW_PREVIEW_DIR,`slide-${i+1}.png`),new Uint8Array(await png.arrayBuffer()));
  }
  const montage=await deck.export({format:'webp',montage:true,scale:0.5});
  await fs.writeFile(path.join(process.env.FLEETFLOW_PREVIEW_DIR,'montage.webp'),new Uint8Array(await montage.arrayBuffer()));
}
