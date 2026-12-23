// The listing's moving picture: the Agents tab while real subagents walk in, work and leave.
//
// WHY A MOVING PICTURE AT ALL. The room is the one screen in this product whose point is movement:
// a subagent is invoked, walks in from the door, types at the desk and walks out when it is done.
// A still of it is either an empty room (which is what media/agents-room.png is, because no agent
// is running when it is shot) or a frozen one, and neither shows the thing the README says.
//
// WHERE EVERY FRAME COMES FROM. Nothing on screen is typed here. Two steps, both on this machine:
//
//   capture   tools/live-readings.cjs, back to back, while you invoke subagents in Claude Code.
//             Each reading is the product's own push() over the real transcripts: who is in the
//             room, the crew, the levels, the weekly figure. Kept in tools/.record/<stamp>/.
//   make      the real panel page (tools/shoot-panels.mjs --only room --keep), opened in Chrome,
//             with those readings posted into it one after another, and a frame taken twelve times
//             a second over the DevTools protocol. ffmpeg turns the frames into a GIF.
//
// THE ONE EDIT IS TIME. Readings that show the same people in the same state are one state, and
// each state is held for a fixed beat instead of for as long as it really lasted (a review can sit
// at the desk for ten minutes). The ORDER is the order they were read in and no state is made up,
// dropped from the middle, or reordered. That is a cut, the way any screen recording is cut.
//
// WHAT IS REFUSED, so a recording cannot carry what a still may not:
//   - a reading with a run in the Waiting block: that block prints the task text somebody typed at
//     a subagent (live-readings.cjs, NO_TASK_TEXT, the same check the still shot makes)
//   - a crew of fewer than four (REQUIRED_ROOM, same again)
//   - a recording that does not start AND end with an empty room. A GIF loops, and an agent that is
//     sitting at the desk on the last frame vanishes on the first one
// The task text of a running agent is in every reading, and it is drawn in exactly two places: the
// Waiting block (refused above) and the folded crew strip, which this never folds. The frames are
// cropped to the tabs, the room and the crew, so nothing above the tabs is in them either.
//
// WHAT IS SET RATHER THAN READ, and the list is the still shot's list:
//   - the cosmetics (`shop`) and the sign-in bar (`signedIn`), copied off the page shoot-panels
//     built, which pushes the free ones for every listing picture (shoot-panels.mjs, the live branch)
//   - December's falling snow is hidden: a season, and a listing picture hangs all year
//   - transitions are ON. The still shot turns them off because a still is of an end state; a walk
//     IS a transition, so the page this plays into has that one rule taken out again
//
//   node tools/record-room.mjs capture [--seconds 900] [--folder <path>]
//        then invoke two or three subagents in Claude Code; it stops once the room is empty again
//   node tools/record-room.mjs make tools/.record/<stamp> [--beat 2000]
//        writes the GIF into the capture folder; to put it on the listing, add --out media/agents-room.gif
//
// NO DEPENDENCIES ARE ADDED. Chrome and ffmpeg are the ones already on the machine, and tools/ is
// kept out of the package by .vscodeignore.

import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const live = require(path.join(HERE, 'live-readings.cjs'));

const CHROME = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
].find((p) => fs.existsSync(p));
// the house width and density of every media/*.png (shoot-panels.mjs, HOUSE), so the GIF sits in
// the README at the same zoom as the stills beside it
const WIDTH = 351, DPR = 2, FPS = 12;
const STILL_RULE = '<style>*,*::before,*::after{transition:none !important;}</style>';
const NO_SNOW = '<style>.sn-l{display:none !important;}</style>';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function flags(argv) {
  const f = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) f[argv[i].slice(2)] = argv[++i];
    else f._.push(argv[i]);
  }
  return f;
}
function folderWithAgents(start) {
  for (let d = start || ROOT; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.claude', 'agents'))) return d;
    if (path.dirname(d) === d) return null;
  }
}
// who is in the room and in what state; two readings with the same signature are the same picture
// as far as the room and the crew's highlights go
function signature(data) {
  return ((data.agentActivity || {}).instances || [])
    .map((s) => s.key + ':' + s.state).sort().join(',');
}

// ---------------------------------------------------------------------------------------------
// capture
// ---------------------------------------------------------------------------------------------
function readOnce(folder) {
  const out = execFileSync(process.execPath, [path.join(HERE, 'live-readings.cjs'), '--json', '--folder', folder],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] });
  return JSON.parse(out);
}
async function capture(f) {
  const folder = f.folder || folderWithAgents();
  if (!folder) throw new Error('no folder with .claude/agents above this checkout; pass --folder');
  const dir = path.join(HERE, '.record', new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(dir, { recursive: true });
  // `make` takes one more reading of the same folder to build the page, so the folder goes with
  // the capture rather than being found again (it could be found differently from another cwd)
  fs.writeFileSync(path.join(dir, 'capture.json'), JSON.stringify({ folder }));
  const end = Date.now() + Number(f.seconds || 900) * 1000;
  let seenEmpty = false, seenPeople = false;
  console.log('reading into ' + path.relative(ROOT, dir));
  console.log('invoke two or three subagents in Claude Code once the first line says the room is empty.');
  while (Date.now() < end) {
    const t = Date.now();
    const r = readOnce(folder);
    const inst = (r.data.agentActivity || {}).instances || [];
    fs.writeFileSync(path.join(dir, 'r_' + t + '.json'), JSON.stringify(r));
    console.log(new Date(t).toLocaleTimeString() + '  ' + (inst.length
      ? inst.map((s) => s.agent + ' ' + s.state).join(', ') : 'the room is empty'));
    if (!inst.length && !seenEmpty) seenEmpty = true;
    if (inst.length && seenEmpty) seenPeople = true;
    if (!inst.length && seenPeople) { console.log('\nempty again. Now:\n  node tools/record-room.mjs make ' + path.relative(ROOT, dir)); return; }
  }
  console.log('time ran out before the room emptied again; `make` will refuse this one');
}

// ---------------------------------------------------------------------------------------------
// make
// ---------------------------------------------------------------------------------------------
// THE CUT, and the only edit a recording gets. Readings in the order they were taken; consecutive
// ones with the same people in the same states become one state. The loop is the stretch from the
// empty room just before the first arrival to the first empty room after it. A capture may begin
// with somebody already there (another session's agent, say) and run on past the end; both ends are
// trimmed, nothing in between is.
export function cutLoop(readings) {
  const runs = [];
  for (const r of readings) {
    live.checkRequired(r.data, 'room'); // throws, naming what is missing, with e.refusal set
    const sig = signature(r.data);
    if (!runs.length || runs[runs.length - 1].sig !== sig) runs.push({ sig, data: r.data, file: r.file });
  }
  const empty = runs.findIndex((r) => !r.sig);
  const first = empty < 0 ? -1 : runs.findIndex((r, i) => i > empty && r.sig);
  // runs are collapsed, so the state just before an arrival that follows an empty one is empty
  const start = first - 1;
  const end = first < 0 ? -1 : runs.findIndex((r, i) => i > first && !r.sig);
  if (first < 0 || end < 0) {
    const e = new Error('a recording has to start and end with an empty room and have somebody in'
      + ' between, because a GIF loops (people per state read: '
      + runs.map((r) => (r.sig ? r.sig.split(',').length : 0)).join(' ') + ').'
      + '\nCapture again: start before invoking anything, and let it run until the room empties.');
    e.refusal = true; throw e;
  }
  return runs.slice(start, end + 1);
}
function readCapture(dir) {
  const files = fs.readdirSync(dir).filter((n) => /^r_\d+\.json$/.test(n)).sort();
  if (!files.length) throw Object.assign(new Error('no readings in ' + dir), { refusal: true });
  return files.map((n) => ({ file: n, data: JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).data }));
}
function refuse(msg) { return Object.assign(new Error(msg), { refusal: true }); }

async function make(f) {
  // relative to the extension, like every path this prints and like --out, so the line `capture`
  // ends with works from wherever it is pasted
  const dir = path.resolve(ROOT, f._[1] || '');
  if (!f._[1] || !fs.existsSync(dir)) throw refuse('make <capture dir>: which capture? (tools/.record/...)');
  if (!CHROME) throw refuse('no Chrome, Chromium or Edge found');
  const runs = cutLoop(readCapture(dir));
  // a beat that is not a number makes the duration NaN, and `t >= NaN` never ends the frame loop:
  // it would write 2x PNGs until the disk was full
  const beat = Number(f.beat || 2000);
  if (!Number.isFinite(beat) || beat < 500 || beat > 10000) throw refuse('--beat is milliseconds, 500 to 10000');
  const saved = fs.existsSync(path.join(dir, 'capture.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'capture.json'), 'utf8')) : {};
  const folder = f.folder || saved.folder || folderWithAgents();
  if (!folder) throw refuse('no folder with .claude/agents to build the room from; pass --folder');
  // the first state is a short breath of the empty room, the last is long enough for the final walk
  // out (1.6s, styles.js .walker) and its fade (.45s) to finish before the loop comes round
  const events = []; let t = 0;
  runs.forEach((r, i) => { events.push({ t, data: r.data }); t += i === 0 ? 900 : beat; });
  const duration = t - beat + 2400;
  console.log(runs.length + ' states, ' + (duration / 1000).toFixed(1) + 's:');
  runs.forEach((r) => console.log('  ' + (r.sig ? r.sig.split(',').map((s) => s.split(':')[1]).join(' ') : 'empty')));

  // the page: the still shot's own, built by its own harness. It takes one more reading and writes
  // its PNG into the capture directory, never into media/
  execFileSync(process.execPath, [path.join(HERE, 'shoot-panels.mjs'), '--only', 'room', '--keep',
    '--out', dir, '--folder', folder], { stdio: ['ignore', 'ignore', 'inherit'] });
  let page = fs.readFileSync(path.join(HERE, '.shoot', 'agents-room-light.html'), 'utf8');
  if (page.indexOf(STILL_RULE) < 0) throw new Error('the room page has no still rule; shoot-panels changed, read it before going on');
  page = page.replace(STILL_RULE, '').replace('</head>', NO_SNOW + '</head>');
  // what every listing picture sets rather than reads, taken off the push the harness composed
  const msgs = /var MSGS = (\[[\s\S]*?\]);\n/.exec(page);
  if (!msgs) throw new Error('the room page has no MSGS boot list; shoot-panels changed, read it before going on');
  const boot = JSON.parse(msgs[1])[0].data;
  for (const e of events) { e.data.shop = boot.shop; e.data.signedIn = boot.signedIn; }
  // ...and the page's own first push is REPLACED by the recording's first state. The harness read
  // the machine again just now, so its push is whoever is in the room at `make` time: drawn first,
  // that agent would walk out across the opening frames, a scene the recording never had
  page = page.replace(msgs[0], 'var MSGS = ' + JSON.stringify([{ type: 'data', data: events[0].data }]) + ';\n');
  const pagePath = path.join(dir, 'room-moving.html');
  fs.writeFileSync(pagePath, page);

  const frames = await play(pagePath, events, duration, path.join(dir, 'frames'));
  const out = path.resolve(ROOT, f.out || path.join(dir, 'agents-room.gif'));
  // written beside the frames and moved into place, so a run that dies halfway leaves the GIF that
  // was there (the README serves media/ straight off GitHub) rather than half of a new one
  const tmp = path.join(dir, 'agents-room.partial.gif');
  // one palette for the whole clip (the room does not change, so a global palette loses nothing),
  // no dithering (pixel art; dithering is what makes a GIF of it shimmer and grow), and only the
  // rectangle that changed is written per frame
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', frames,
    '-vf', 'fps=' + FPS + ',split[a][b];[a]palettegen=max_colors=192:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    tmp], { stdio: 'inherit' });
  fs.renameSync(tmp, out);
  console.log('\n' + path.relative(ROOT, out) + '  ' + (fs.statSync(out).size / 1048576).toFixed(2) + ' MB');
}

// the real page in Chrome, driven over the DevTools protocol with the WebSocket Node already has
async function play(pagePath, events, duration, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-rec-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--lang=en-US', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, '--window-size=' + WIDTH + ',1600', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'], env: Object.assign({}, process.env, { LANG: 'en_US.UTF-8' }) });
  try {
    const wsUrl = await new Promise((res, rej) => {
      let buf = '';
      chrome.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) res(m[1]); });
      setTimeout(() => rej(new Error('Chrome did not start')), 15000);
    });
    const list = await (await fetch('http://127.0.0.1:' + new URL(wsUrl).port + '/json/list')).json();
    const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    let seq = 0; const pending = new Map(); const on = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result); }
      else if (m.method) on.forEach((l) => l(m));
    });
    const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result.value;
    const metrics = (h) => send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: h, deviceScaleFactor: DPR, mobile: false });

    await send('Page.enable');
    await metrics(1600);
    const loaded = new Promise((r) => on.push((m) => { if (m.method === 'Page.loadEventFired') r(); }));
    await send('Page.navigate', { url: pathToFileURL(pagePath).href });
    await loaded;
    // the page posts its own first push on a timer; the first reading then replaces it
    await sleep(2500);
    await evaluate('window.__R = ' + JSON.stringify(events.map((e) => e.data)) + '; true');
    await evaluate("window.postMessage({ type: 'data', data: window.__R[0] }, '*'); true");
    await sleep(800);
    const h = await evaluate('Math.ceil(document.documentElement.scrollHeight)');
    await metrics(h + 40); // room under the crop's bottom pad, or the card's bottom edge is cut
    await sleep(300);
    // the tabs, the room and the crew: #panelAgents and the tab bar above it, nothing higher
    const r = await evaluate(`(function () {
      var a = document.getElementById('panelAgents').getBoundingClientRect();
      var tabs = document.querySelector('.tabs'); var top = tabs ? tabs.getBoundingClientRect().top : a.top;
      return { x: a.left, y: Math.min(top, a.top), w: a.width, b: a.bottom };
    })()`);
    const PAD = 10;
    const clip = { x: Math.max(0, r.x - PAD), y: Math.max(0, r.y - PAD), width: r.w + PAD * 2, height: (r.b - r.y) + PAD * 2, scale: 1 };

    const t0 = Date.now(); const frames = []; let next = 1;
    for (;;) {
      const t = Date.now() - t0;
      while (next < events.length && events[next].t <= t) {
        await evaluate(`window.postMessage({ type: 'data', data: window.__R[${next}] }, '*'); true`);
        next++;
      }
      if (t >= duration) break;
      const shot = await send('Page.captureScreenshot', { format: 'png', clip });
      const f = 'f' + String(frames.length).padStart(5, '0') + '.png';
      fs.writeFileSync(path.join(outDir, f), Buffer.from(shot.data, 'base64'));
      frames.push({ f, at: Date.now() - t0 });
    }
    ws.close();
    // each frame lasts until the next was taken: the clip runs at the speed it was played at,
    // whatever the capture rate managed
    let txt = '';
    frames.forEach((fr, i) => {
      const d = ((i + 1 < frames.length ? frames[i + 1].at : duration) - fr.at) / 1000;
      txt += "file '" + fr.f + "'\nduration " + d.toFixed(4) + '\n';
    });
    txt += "file '" + frames[frames.length - 1].f + "'\n";
    const listPath = path.join(outDir, 'frames.txt');
    fs.writeFileSync(listPath, txt);
    console.log(frames.length + ' frames, ' + (frames.length / (duration / 1000)).toFixed(1) + ' a second');
    return listPath;
  } finally {
    // a Chrome that has already died sends no second 'exit', and waiting on one would leave an empty
    // event loop and a silent exit 0
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const gone = new Promise((r) => chrome.on('exit', r)); chrome.kill(); await gone;
    }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* the OS's temp dir */ }
  }
}

// RUN ONLY WHEN RUN, the way shoot-panels.mjs guards itself: test/record-room.test.js imports
// cutLoop from here, and an import must not start Chrome
const INVOKED = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (INVOKED) {
  const f = flags(process.argv.slice(2));
  const cmd = f._[0];
  (cmd === 'capture' ? capture(f) : cmd === 'make' ? make(f) : Promise.reject(refuse(
    'node tools/record-room.mjs capture | make <dir>   (the head of this file says what each does)')))
    .catch((e) => { console.error(e && e.refusal ? e.message : String((e && e.stack) || e)); process.exit(1); });
}
