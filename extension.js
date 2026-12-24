const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { AuthManager } = require('./auth');
const { buildNpcCatalog } = require('./sprites');
const spriteData = require('./sprite-data'); // character sprites as base64 (not shipped as raw png)
const { USAGE_FIELDS, zeroTokens, lineUsage, usageKey, usageVec, addUsageOnce, localDayKey } = require('./usage');
const credits = require('./credits');
const weekly = require('./weekly'); // this PC's 7 days + its share of the account's week
const usagebars = require('./usagebars'); // the Usage tab's two charts, composed from weekly's hours
const drive = require('./drive');   // how hard this machine is being worked right now (the crab's axis)
const forecast = require('./forecast'); // when the nearer of the two limits fills, if it fills at all
const recap = require('./recap');   // the week that ended, copied down before forecast.js forgets it
const team = require('./team');     // opt-in: the same account's PCs side by side
const IC = require('./icons');
const registry = require('./games/registry');
const shop = require('./shop');     // the one screen in the casino that spends rather than stakes
const gift = require('./gift');     // the Christmas gift of 2026: one box per PC, 2026-12-24 to 2027-01-01
const themes = require('./themes/registry');   // the panel themes it sells, for their art alone
const tables = require('./games/tables'); // refusal(): one engine throw, one sentence (gameReply)
const claudedir = require('./claudedir'); // where Claude Code's configuration directory is

// Every path read off the disk, derived in one place from one directory (claudedir.js).
// NOT a constant: the directory comes from the settings, so it is resolved again when they change
// (repointConfigDir). Everything that reads a file takes it from here at the moment it reads, so
// nothing can go on pointing at the directory the window started in.
// This first value is the environment or the default, which is all that can be known before
// activation; activate() resolves it again with the settings in hand.
let claudePaths = claudedir.resolveConfigDir({});

let statusItem;
let lastStatusData = null;
let provider;
let timer;
let usageTimer;
let usageLoaded = false;
let usageFails = 0;
let lastFetch = 0;
let lastUsageAt = 0;
let lastSeenT = 0; // burn-rate: requests newer than this are "unseen"; the peak survives other sessions' replies until dismissed
let log; // debug OutputChannel — every fetch logs its status/values here
let auth; // our own OAuth token (own rate-limit budget) when signed in
let lastTapAt = 0; // last time we read Claude Code's own usage response via diagnostics_channel
const pendingUsageRequests = new WeakSet(); // in-flight Claude Code requests to /api/oauth/usage
const pendingMessageRequests = new WeakSet(); // in-flight Claude Code /v1/messages turns
let turnRefreshTimer; // debounced refresh fired after a turn completes
let extContext; // for persisting the last-good usage value across reloads
let agentNicknames = {}; // agentName -> user nickname (persisted, editable in the panel)
let agentRoles = {};     // agentName -> user role/title alias (persisted, editable)
let agentAppearance = {}; // agentName -> chosen NPC sprite key (persisted, overrides auto-assignment)
let agentHidden = {};     // agentName -> 1: display-only hide (roster + room + strip)
// tool_use id -> that invocation's own start time (ms). Invocations the user has swept off the
// Agents tab because they were sitting on "?" with nothing written back. Display only: there are
// no hooks here, so nothing about this reaches the agent. See dismissAgentRun in the message
// handler. globalState, because two windows look at the same room and a row cleared in one has to
// be cleared in the other. Unlike a nickname this is a record WITH A LIFESPAN: the invocation it
// hides leaves the list by itself AGENT_RUN_WINDOW_MS after the call, and the id is dropped at the
// same moment (pruneAgentDismissed), so the set cannot grow without bound.
let agentDismissed = {};
// gameId -> 1: the games the player keeps at the top of the list. Global, not per workspace: which
// games are mine is a fact about me, and a game is not part of a project the way a hidden agent is
let gameFavorites = {};
let debounceTimer;
let usageCache = null; // { five_hour:{used_percentage,resets_at}, seven_day:{...} } — from oauth/usage endpoint
const watchers = [];

function fmtCountdown(resetsAt) {
  if (!resetsAt) return '';
  let rem = Math.floor(resetsAt - Date.now() / 1000);
  if (rem <= 0) return 'now';
  const d = Math.floor(rem / 86400); rem %= 86400;
  const h = Math.floor(rem / 3600); rem %= 3600;
  const m = Math.floor(rem / 60);
  if (d) return `${d}d${h}h`;
  if (h) return `${h}h${String(m).padStart(2, '0')}m`;
  return `${m}m`;
}

// --- sharing consent, one answer per Claude account ------------------------------------------
// Consent is not a property of this PC. The question is "share with the other PCs signed in to the
// same Claude account", so what is being agreed to is WHO WILL SEE THE ROW, and changing the
// configuration directory changes that set of people (claudedir.js, 1.29.0). Until then there was
// one answer for the PC: switch to a work account and a yes given about your own two machines was
// quietly a yes about your colleagues' machines too.
// So: one answer per account, kept under accountKey(), which is a hash. The account's own id is
// never written to storage, the same rule that holds for what is sent to the server.
// An account with no answer is OFF and is asked once (teamAsk). Off first, then asked: an account
// that started on would have sent one report to a group nobody agreed to before the question
// appeared, and that report cannot be taken back.
const SHARE_KEY = 'teamShareByAccountV1';   // { [accountKey]: true | false }; false is "asked, no"
const SHARE_MOVED_KEY = 'teamShareMovedV1'; // the single pre-1.29.0 answer has been moved across
// A SECOND QUESTION, AND NOT A WIDER READING OF THE FIRST. The sharing question names one purpose,
// that the other PCs on your own account can see your figures, and somebody who said yes to that
// said yes to that. Counting those same figures into an aggregate that gets published is a
// different purpose, so it is asked for separately and it defaults to no. Refusing it changes
// nothing else: the PC stays in its own account's table exactly as before.
const STATS_KEY = 'teamStatsByAccountV1';   // { [accountKey]: true | false }, same shape as SHARE_KEY

// Rebuilt rather than read through, so only real account keys and real booleans travel and a
// "__proto__" in a hand-edited store cannot ride along (credits.js does this with its replica ids)
function shareMap() {
  const out = {};
  const raw = extContext ? extContext.globalState.get(SHARE_KEY) : null;
  if (!raw || typeof raw !== 'object') return out;
  for (const k in raw) if (team.validAccountKey(k) && typeof raw[k] === 'boolean') out[k] = raw[k];
  return out;
}

// true (agreed), false (asked and declined), or undefined (this account has never been asked)
function shareConsent(key) {
  if (!team.validAccountKey(key)) return undefined;
  const v = shareMap()[key];
  return typeof v === 'boolean' ? v : undefined;
}

// Returns false when there is no account to record an answer about. The write itself is left to
// run on its own, as every other globalState write in this file is: what the rest of the extension
// reads back is this map, and shareMap reads it through the same memento
function setShareConsent(key, on) {
  if (!extContext || !team.validAccountKey(key)) return false;
  const next = shareMap();
  next[key] = !!on;
  extContext.globalState.update(SHARE_KEY, next);
  return true;
}

// The aggregate answer, in the same shape and read by the same rules. No migration and no
// fallback to the sharing answer: a reader who has not been asked this question has not answered
// it, and the only safe reading of silence is no
function statsMap() {
  const out = {};
  const raw = extContext ? extContext.globalState.get(STATS_KEY) : null;
  if (!raw || typeof raw !== 'object') return out;
  for (const k in raw) if (team.validAccountKey(k) && typeof raw[k] === 'boolean') out[k] = raw[k];
  return out;
}
function statsConsent(key) {
  if (!team.validAccountKey(key)) return undefined;
  const v = statsMap()[key];
  return typeof v === 'boolean' ? v : undefined;
}
function setStatsConsent(key, on) {
  if (!extContext || !team.validAccountKey(key)) return false;
  const next = statsMap();
  next[key] = !!on;
  extContext.globalState.update(STATS_KEY, next);
  return true;
}

// Team sharing (team.js). Nothing is sent until the person agrees, for this account. The PC id is
// random and kept per install, so a renamed person is still one row; the group is the signed-in
// Claude account
function teamCfg() {
  const c = vscode.workspace.getConfiguration('claudeUsage');
  let pcId = extContext ? extContext.globalState.get('teamPcIdV1') : null;
  if (!pcId && extContext) { pcId = crypto.randomUUID(); extContext.globalState.update('teamPcIdV1', pcId); }
  const gs = extContext ? extContext.globalState : null;
  const key = team.accountKey(team.readAccountId(claudePaths.configJson));
  return {
    on: shareConsent(key) === true,
    // never inferred from `on`: silence on the second question is a no (STATS_KEY above)
    stats: statsConsent(key) === true,
    key,
    name: String(c.get('team.name', '') || (gs && gs.get('teamNameV1')) || ''),
    pcId: pcId || 'unsaved-pc-id',
    plan: planTier() || null
  };
}

// The choice goes to the extension's own storage first: a settings write can be refused (a window
// still holding the settings of the version before an update does not know team.share yet), and a
// refused write used to leave Share looking dead. The settings are written too, for anyone who
// looks there, but nothing depends on that write.
// `key` names the account the choice is about. It is passed in rather than read here because the
// question is asked on a delay and the directory can move while it is on screen: the answer has to
// land on the account the person was shown, or on nothing at all
async function setTeamShare(on, name, key) {
  const c = vscode.workspace.getConfiguration('claudeUsage');
  const G = vscode.ConfigurationTarget.Global;
  const acct = key === undefined ? teamCfg().key : key;
  if (extContext) {
    if (!setShareConsent(acct, on) && log) log.appendLine('[team] no account could be read, so there is nobody to share with and nothing to remember');
    if (name != null) await extContext.globalState.update('teamNameV1', String(name).trim().slice(0, 24));
  }
  try {
    if (name != null) await c.update('team.name', String(name).trim().slice(0, 24), G);
    await c.update('team.share', on, G);
  } catch (e) {
    if (log) log.appendLine('[team] settings not written (' + (e && e.message) + '); the choice is kept in extension storage');
  }
}
let teamBusy = null;
function teamSync() {
  const cfg = teamCfg();
  const sd = usageCache ? usageCache.seven_day : null;
  if (!cfg.on || !cfg.key || !sd || !sd.resets_at) return Promise.resolve(null);
  if (teamBusy) return teamBusy;
  const version = extContext && extContext.extension ? extContext.extension.packageJSON.version : '';
  teamBusy = weekly.scan()
    .then(() => team.sync(cfg, weekly.windowTotals(sd.resets_at), sd, version))
    .then((res) => { if (log && !res.ok) log.appendLine('[team] sync: ' + res.error); return res; })
    .finally(() => { teamBusy = null; });
  return teamBusy;
}

// The plan tier, for the weekly share's reference rate. Only the tier field is read. On macOS the
// credentials live in the keychain, so the tier .claude.json keeps for the account is used there
function readPlanTier() {
  try {
    const o = JSON.parse(fs.readFileSync(claudePaths.credentials, 'utf8')).claudeAiOauth || {};
    if (o.rateLimitTier || o.subscriptionType) return o.rateLimitTier || o.subscriptionType;
  } catch (e) { /* not there: try .claude.json */ }
  return team.readAccountTier(claudePaths.configJson);
}

// ...and the same thing as a key, cached, for the reader that wants it on every push.
//
// The crab's drive is a RATIO against the plan's weekly allowance (drive.js), so every ten-second
// push needs the tier. readPlanTier parses .claude.json, which holds Claude Code's whole project
// history and is routinely 200KB on a machine that has been used for a while: parsing it six times
// a minute to answer a question whose answer changes when somebody changes their subscription is
// work for nothing. A minute old is as good as now for that.
let planTierAt = 0;
let planTierKey = '';
function planTier() {
  const now = Date.now();
  // a clock that went backwards must not freeze the answer for a minute of wall time it never had
  if (!planTierAt || now < planTierAt || now - planTierAt >= 60000) {
    planTierKey = weekly._internal.tierKey(readPlanTier()) || '';
    planTierAt = now;
  }
  return planTierKey;
}

function readRate() {
  try { return JSON.parse(fs.readFileSync(claudePaths.usageBar, 'utf8')); }
  catch (e) { return null; }
}

// Extract the first text block from a transcript user message (skips tool_result turns).
function userText(msg) {
  const c = msg && msg.content;
  if (typeof c === 'string') return c.trim();
  if (Array.isArray(c)) { for (const b of c) { if (b && b.type === 'text' && b.text) return String(b.text).trim(); } }
  return '';
}

// Claude Code stores each launch dir's transcripts under projects/<path-with-slashes-as-dashes>/.
// We hand fileInProject the workspace fsPaths RAW (not pre-encoded). That encoding is lossy,
// '/' and '-' both become '-', and the original path is the only thing that can tell a parent
// directory from a same-named sibling. Used to scope the Context gauge and the agent room to
// this window's workspace instead of every session on the machine.
function activeProjectPaths() {
  const folders = vscode.workspace.workspaceFolders || [];
  return folders.map((f) => f.uri.fsPath).filter(Boolean);
}
// 'all' drops the workspace filter on the room and the crew's activity. Default stays
// 'workspace': one window showing one project's agents is the point of the room.
function agentScopeAll() { return vscode.workspace.getConfiguration('claudeUsage').get('agents.scope', 'workspace') === 'all'; }
// What becomes a dash. Claude Code replaces EVERY character outside [A-Za-z0-9-], not only the
// separators: measured, not guessed, by running it in three directories and reading back the
// folder it made under projects/.
//
//   /…/_GITHUB/probe.github.io              -> …--GITHUB-probe-github-io
//   /…/p2/a b@c+d#e(f)g,h~i'j=k%l           -> …-p2-a-b-c-d-e-f-g-h-i-j-k-l
//   /…/p3/한글폴더-테스트                     -> …-p3---------
//
// This was /[\\/:]/g, which kept dots and underscores, so a workspace holding either could never
// equal the folder Claude Code wrote and the room stayed empty for good. That is issue #1: a
// window open on /home/…/_GITHUB/…/name.github.io encoded two characters differently in one path.
// Case is NOT folded here (GITHUB and ValentinHerrmann came back untouched), and every
// replacement is still 1:1 in length, including Hangul, which the ancestor test below depends on.
const PATH_SEP_RE = /[^A-Za-z0-9-]/g;
// Windows hands back the drive letter in whichever case the launcher used. One machine had
// c--dev-workspace and C--Users-URP-... side by side, and fsPath is not guaranteed to agree
// with either, so the comparison folds case there. POSIX paths stay case-sensitive.
const FOLD_CASE = process.platform === 'win32';
function foldPath(s) { return FOLD_CASE ? s.toLowerCase() : s; }

function fileInProject(p, wsPaths) {
  const rel = path.relative(claudePaths.projects, p);
  const folder = foldPath(rel.split(path.sep)[0]); // top-level project folder under projects/, dash-encoded
  for (const ws of wsPaths) {
    const pre = foldPath(ws.replace(PATH_SEP_RE, '-'));
    // Session launched at the workspace root, or somewhere below it. The lossy encoding also lets
    // a same-named SIBLING through here (/a/b/saegim matching /a/b/saegim-studio's transcripts),
    // and the raw path cannot settle that one because the launch path is exactly what we lost.
    // Left as is on purpose: the cost is a stray neighbour in the room, while any stricter test
    // has to guess, and a wrong guess empties the room, which is the bug this all exists to fix.
    if (folder === pre || folder.startsWith(pre + '-')) return true;
    // Session launched in a PARENT dir of the workspace, the normal monorepo case (window opened
    // on repo/projects/foo, Claude Code run at repo/). Without this the folder name is shorter
    // than the encoded workspace, every file fails, and the room plus Crew stay empty forever.
    // Encoding is 1:1 in length, so folder.length indexes straight into the raw workspace path:
    // a real ancestor has '/' there, a sibling like /a/b/saegim vs /a/b/saegim-studio has '-'.
    // Checking the raw character is what keeps the neighbour out.
    // The separator is '/' on POSIX and '\\' on Windows. Folding case does not change length,
    // so this still indexes straight into the raw path.
    if (pre.startsWith(folder + '-')) {
      const ch = ws.charAt(folder.length);
      if (ch === '/' || ch === '\\') return true;
    }
  }
  return false;
}

// The harness stamps each finished subagent's cost into the transcript itself:
// tool_result text ends with "<usage>subagent_tokens: N\ntool_uses: N\nduration_ms: N</usage>",
// and background agents report the same numbers in a <task-notification> XML block.
// Tolerant of both spellings ("key: N" and "<key>N</key>").
function parseSubUsage(text) {
  const m = String(text).match(/<usage>[\s\S]*?subagent_tokens[:>\s]+(\d+)[\s\S]*?tool_uses[:>\s]+(\d+)[\s\S]*?duration_ms[:>\s]+(\d+)[\s\S]*?<\/usage>/);
  return m ? { tokens: +m[1], tools: +m[2], durMs: +m[3] } : null;
}
function toolResultText(b) {
  if (typeof b.content === 'string') return b.content;
  if (Array.isArray(b.content)) { let s = ''; for (const p of b.content) { if (p && p.type === 'text' && p.text) s += p.text; } return s; }
  return '';
}

// From transcript JSONL: today's tokens + latest message + today's request count.
// wsPaths (raw workspace fsPaths) scopes which transcripts count as "this workspace".
//
// Transcripts are append-only and heavy sessions run to hundreds of MB, so re-reading
// every file on each tick doesn't scale. Each file gets a persistent accumulator and
// only the bytes appended since the last tick are parsed; a full re-parse happens only
// when a file shrinks (rewrite) or the local day rolls over (the "today" sums move).
const fileCache = {}; // path -> { mtimeMs, size, carry, dayKey, s: accumulator }

// How far back a subagent run can still be considered live. Everything that reaches back past
// midnight derives from this ONE number so the windows cannot drift apart: the transcript file
// cut, the invocation cut, and NO_RESULT_MS in computeAgentActivity. Collecting calls the
// activity pass would immediately discard is pure waste, and a file cut narrower than the call
// cut silently drops the very runs the wider call cut was meant to keep.
// Sized from measurement: over 965 completed runs the longest was 5056s (84 min), so 4 hours
// clears the observed maximum with room to spare while keeping the pre-midnight re-read small.
const AGENT_RUN_WINDOW_MS = 4 * 60 * 60 * 1000;

function freshAcc() {
  return {
    today: { input: 0, output: 0, cache_creation: 0, cache_read: 0 },
    count: 0,
    // today's response key -> per-field max usage. It lives in the accumulator, so the next line
    // of the same response is recognised even across incremental-parse boundaries. The whole
    // accumulator is rebuilt when the day rolls, so only today's keys are ever held
    seen: new Map(),
    lastMsg: null,      // latest usage-bearing message in this file
    firstT: 0,          // earliest of TODAY's usage-bearing messages in this file
    maxCtx: 0,          // this session's peak context — window tier is a session property
    lastUserText: '',   // latest real user prompt in this session file
    calls: [],          // {agent, id, t, today, desc}: Agent/Task invocations back to AGENT_RUN_WINDOW_MS before midnight
    callIds: {},        // every Agent/Task tool_use id seen (any day) — results are only kept for these
    results: {},        // tool_use_id -> {t, tokens?, tools?, durMs?}
    peaks: [],          // skyline of {t, total, prompt}: each entry's total beats everything after it
    // THE DRIVE RING (drive.js): this file's share of the last hour of work, as API-equivalent
    // dollars in ten-second cells, and the per-response maxima that de-duplicate it.
    //
    // It is its OWN accumulator rather than a reading taken off `today` above, for three reasons
    // that each one would be enough: its window reaches back across midnight while `today` is
    // rebuilt there; it is priced per model, because an hour of Sonnet and an hour of Opus are not
    // the same work; and it is trimmed to the hour, so a session running all day holds 360 numbers
    recent: drive.emptyRing(),
    rseen: new Map()    // response key -> { b: cell, v: per-field max } for the ring's window only
  };
}

// One usage line into the drive ring, de-duplicated and priced.
//
// WHY A SECOND DE-DUPLICATION rather than `addUsageOnce`'s. One response is written as one line per
// content block, and only output grows between them (usage.js), so a response has to be counted
// once at its per-field maximum or the ring reads about twice the work. `s.seen` already does that
// for `today`, but it holds TODAY's keys and is thrown away when the day rolls, and this window
// reaches an hour back across that roll. So the rule is shared and the bookkeeping is not.
//
// Only the INCREASE is priced, so a later line of a response adds the cost of what it added and
// nothing more, and twenty incremental reads of a file come to what one pass over it does (the one
// exception is a response whose lines straddle the window's own edge, where a full re-read files the
// whole of it inside and an incremental read files only the tail). It is charged to the line's own
// cell rather than to the response's first, so a reply that streamed for a minute is a minute of
// work and not a spike at its start.
function accrueDrive(s, o, u, t, nowMs) {
  const v = usageVec(u);
  const key = usageKey(o);
  const prev = key ? s.rseen.get(key) : null;
  const delta = zeroTokens();
  let grew = false;
  for (const [k] of USAGE_FIELDS) {
    const d = prev ? v[k] - prev.v[k] : v[k];
    if (d > 0) { delta[k] = d; grew = true; }
  }
  // A line with no message.id cannot be recognised again, so it is counted as it stands: the same
  // concession usage.js makes, and for the same reason
  // weighed by workOf and not costOf: a local model costs nothing but is still work (weekly.js)
  if (grew) drive.add(s.recent, t, weekly.workOf(o.message && o.message.model, delta), nowMs);
  if (!key) return;
  // `b` is the LATEST cell this response has written into, not its first, so the key is always at
  // least as young as every cell it is answering for: a key cut while one of its cells was still in
  // the ring would let that response be counted a second time
  const b = drive.cellOf(t, nowMs);
  if (prev) {
    for (const [k] of USAGE_FIELDS) { if (v[k] > prev.v[k]) prev.v[k] = v[k]; }
    if (b > prev.b) prev.b = b;
  } else s.rseen.set(key, { b: b, v: Object.assign({}, v) });
}

// The ring and its de-duplication keys, cut back to the hour, on the same cut. Both have to be cut
// together: keys kept for cells that are gone are memory nothing can ever read again, and cells
// kept for keys that are gone would be counted twice if that response were somehow re-read
function trimDrive(s, nowMs) {
  drive.trim(s.recent, nowMs);
  const cut = drive.oldestKept(nowMs);
  for (const [key, e] of s.rseen) { if (e.b < cut) s.rseen.delete(key); }
}

// callsSince is the (earlier) cutoff for agent invocations and startOfToday still gates the
// token/request sums and the per-call `today` flag. nowMs is the clock the DRIVE RING is measured
// from, at both ends (drive.js): it is the one window here that moves with the clock rather than
// with midnight. Leaving nowMs out leaves the ring EMPTY rather than filling it with the whole
// file, which is the safe direction of the two: an empty ring reads as a quiet machine.
function parseLinesInto(s, chunk, startOfToday, callsSince, nowMs) {
  // the exact instant the oldest cell the ring may hold begins, so the cut here and the cut in
  // drive.trim are one line and not two that differ by a cell
  const recentSince = drive.oldestKept(nowMs) * drive.BUCKET_MS;
  for (const line of chunk) {
    if (!line) continue;
    let o;
    try { o = JSON.parse(line); } catch (e) { continue; }
    if (o.type === 'user' && o.message) { const _ut = userText(o.message); if (_ut) s.lastUserText = _ut; }
    // agent activity: subagent invocations (tool_use name Agent/Task) and their results.
    // Results carry the subagent's own token/tool/duration numbers (see parseSubUsage).
    const _content = o.message && o.message.content;
    const _ts = o.timestamp ? Date.parse(o.timestamp) : 0;
    if (Array.isArray(_content)) {
      for (const b of _content) {
        if (b && b.type === 'tool_use' && (b.name === 'Agent' || b.name === 'Task') && b.input && b.input.subagent_type) {
          s.callIds[b.id] = true;
          if (_ts >= callsSince) s.calls.push({ agent: b.input.subagent_type, id: b.id, t: _ts, today: _ts >= startOfToday, desc: (b.input.description || '').slice(0, 60) });
        } else if (b && b.type === 'tool_result' && b.tool_use_id && s.callIds[b.tool_use_id]) {
          const txt = toolResultText(b);
          const uu = parseSubUsage(txt);
          // A background launch acks immediately with no usage block — the agent is
          // still working, so that ack is NOT a completion (the real one arrives as a
          // task-notification). Only sync results (or anything carrying usage) complete.
          if (uu) s.results[b.tool_use_id] = { t: _ts, tokens: uu.tokens, tools: uu.tools, durMs: uu.durMs };
          else if (txt.lastIndexOf('Async agent launched', 0) !== 0 && !s.results[b.tool_use_id]) s.results[b.tool_use_id] = { t: _ts };
        }
      }
    } else {
      // A background subagent never returns a tool_result — it finishes out of band and
      // the harness writes a task-notification instead, in any of three record shapes.
      // Reading only the plain user turn left background agents "running" until the
      // 15-minute stale window expired, which is exactly the case this tab exists for.
      const notif = (o.type === 'user' && typeof _content === 'string') ? _content
        : (o.type === 'queue-operation' && typeof o.content === 'string') ? o.content
        : (o.type === 'attachment' && o.attachment && typeof o.attachment.prompt === 'string') ? o.attachment.prompt
        : '';
      if (notif.lastIndexOf('<task-notification>', 0) === 0) {
        const idm = notif.match(/<tool-use-id>([^<]+)<\/tool-use-id>/);
        const stm = notif.match(/<status>([^<]+)<\/status>/);
        if (idm && stm && stm[1] !== 'running') {
          const uu = parseSubUsage(notif);
          const next = uu ? { t: _ts, tokens: uu.tokens, tools: uu.tools, durMs: uu.durMs } : { t: _ts };
          // the same notification is written up to three times; keep the one carrying usage
          const prev = s.results[idm[1]];
          if (!prev || (!prev.tokens && next.tokens)) s.results[idm[1]] = next;
        }
      }
    }
    const u = lineUsage(o);
    if (!u) continue;
    const t = o.timestamp ? Date.parse(o.timestamp) : NaN;
    if (isNaN(t)) continue;
    // One response is written as one line per content block; adding every line roughly doubles
    // tokens and requests. Count each response once at its per-field max, and bump the request
    // count only on first sight (usage.js). maxCtx, lastMsg and peaks below only look at maxima
    // and the latest line, so the repeated lines do not change them
    if (t >= startOfToday && addUsageOnce(s.today, s.seen, usageKey(o), usageVec(u))) s.count += 1;
    // ...AND THE SAME LINE INTO THE DRIVE RING, which is the crab's whole axis now (drive.js).
    //
    // The cutoff is checked FIRST and that is the load-bearing part: a transcript is re-read from
    // byte zero when the day rolls or the file shrinks, the real ones run to hundreds of MB, and
    // pouring all of it in would both cost memory and make a crab that reads last night's shift.
    // A line older than the hour costs one comparison here and nothing else.
    if (t >= recentSince) accrueDrive(s, o, u, t, nowMs);
    const ctxUsed = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    if (ctxUsed > s.maxCtx) s.maxCtx = ctxUsed;
    // today's first, which with lastMsg's t is the only span of real activity this extension can
    // read. The whole accumulator is rebuilt when the day rolls, so only today's messages reach it
    if (t >= startOfToday && (!s.firstT || t < s.firstT)) s.firstT = t;
    if (!s.lastMsg || t > s.lastMsg.t) {
      s.lastMsg = {
        t,
        input: u.input_tokens || 0,
        output: u.output_tokens || 0,
        cache_creation: u.cache_creation_input_tokens || 0,
        cache_read: u.cache_read_input_tokens || 0
      };
    }
    // Burn-rate peak is "largest request newer than lastSeenT", but lastSeenT moves after
    // this line is parsed (and never again re-parsed), so keep a tiny skyline instead:
    // drop any earlier entry a later-or-equal total makes redundant. Query answers any
    // threshold later without touching the file again.
    const tot = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    while (s.peaks.length && s.peaks[s.peaks.length - 1].total <= tot) s.peaks.pop();
    s.peaks.push({ t, total: tot, prompt: s.lastUserText });
    if (s.peaks.length > 200) s.peaks.shift();
  }
}

function readTokens(wsPaths) {
  wsPaths = wsPaths || [];
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const callsSince = startOfToday - AGENT_RUN_WINDOW_MS;
  // the clock the drive ring is measured from, read ONCE for the whole pass: a tick that asked the
  // clock twice could file a line on one side of the window and trim it on the other
  const nowMs = now.getTime();

  const files = [];
  const stack = [claudePaths.projects];
  while (stack.length) {
    const dir = stack.pop();
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(p); continue; }
      if (!e.name.endsWith('.jsonl')) continue;
      try {
        const st = fs.statSync(p);
        // Same cut as callsSince, not startOfToday. A session that launched a background agent
        // at 23:50 and then sat waiting writes nothing more, so its mtime stays on yesterday;
        // cutting the file list at midnight dropped it from `files`, and the `!live[p]` sweep
        // below then discarded its cache entry too. The widened call window has to be backed by
        // a matching file window or it keeps nothing.
        if (st.mtimeMs >= callsSince) files.push({ p, st });
      } catch (e2) { /* skip */ }
    }
  }

  // Update per-file accumulators, reading only appended bytes.
  const live = {}; // paths seen this tick — lets us drop cache entries for stale files
  for (const f of files) {
    const p = f.p, st = f.st;
    live[p] = true;
    let c = fileCache[p];
    const fullParse = !c || c.dayKey !== startOfToday || st.size < c.size;
    if (c && !fullParse && st.size === c.size) continue; // unchanged
    try {
      if (fullParse) { c = fileCache[p] = { mtimeMs: 0, size: 0, carry: '', dayKey: startOfToday, s: freshAcc() }; }
      const fd = fs.openSync(p, 'r');
      let text;
      try {
        const len = st.size - c.size;
        const buf = Buffer.allocUnsafe(len);
        fs.readSync(fd, buf, 0, len, c.size);
        text = c.carry + buf.toString('utf8');
      } finally { fs.closeSync(fd); }
      const lines = text.split('\n');
      c.carry = lines.pop() || ''; // partial trailing line waits for the next append
      parseLinesInto(c.s, lines, startOfToday, callsSince, nowMs);
      c.mtimeMs = st.mtimeMs; c.size = st.size;
    } catch (e) { delete fileCache[p]; }
  }
  for (const p in fileCache) { if (!live[p]) delete fileCache[p]; }

  // Merge accumulators. inProj is stamped here (not cached) so a workspace change
  // doesn't serve stale scoping.
  const today = { input: 0, output: 0, cache_creation: 0, cache_read: 0 };
  let last = null;      // globally latest message (today), any session
  let lastProj = null;  // latest message from this workspace's transcripts — drives Context %
  let firstT = 0;       // earliest message of today, any session: with last.t it is today's span
  let count = 0;
  const recent = drive.emptyRing();   // every live transcript's last hour, summed (drive.js)
  const agentCalls = [];
  const agentResults = {};
  let peak = null; // largest request newer than lastSeenT (survives other sessions' replies)
  for (const f of files) {
    const c = fileCache[f.p];
    if (!c) continue;
    const s = c.s;
    // No folder open in this window: there is nothing to scope against, so scoping to nothing
    // just empties the room. Treat every transcript as in-scope, matching the Context gauge,
    // which already falls back from lastProj to last for exactly this case.
    const inProj = wsPaths.length ? fileInProject(f.p, wsPaths) : true;
    today.input += s.today.input; today.output += s.today.output;
    today.cache_creation += s.today.cache_creation; today.cache_read += s.today.cache_read;
    count += s.count;
    // the drive ring is NOT scoped to the workspace, unlike the room and the Context gauge: the
    // question it answers is how hard this machine is working, and a second window's agents are
    // working it just as hard. Trimmed here, which is also where a file that was not re-read this
    // tick gets its cells aged out
    trimDrive(s, nowMs);
    drive.merge(recent, s.recent);
    if (s.lastMsg) {
      const msg = Object.assign({ sessMax: s.maxCtx }, s.lastMsg);
      if (!last || msg.t > last.t) last = msg;
      if (inProj && (!lastProj || msg.t > lastProj.t)) lastProj = msg;
    }
    if (s.firstT && (!firstT || s.firstT < firstT)) firstT = s.firstT;
    // dir is the dash-encoded project folder this transcript sits in. Nothing on screen reads it;
    // it is what logScope compares against the encoded workspace when the room comes up empty.
    const dir = path.relative(claudePaths.projects, f.p).split(path.sep)[0];
    for (const call of s.calls) agentCalls.push({ agent: call.agent, id: call.id, t: call.t, today: call.today, inProj, dir, desc: call.desc });
    for (const id in s.results) agentResults[id] = s.results[id];
    // Freshness cut: a spike is only worth warning about while it's recent — an
    // undismissed one from a previous day would otherwise sit in the banner forever.
    const burnMin = Math.max(lastSeenT, now.getTime() - 3 * 3600 * 1000);
    for (const pk of s.peaks) { // skyline: the first entry newer than the threshold is the file's max
      if (pk.t > burnMin) { if (!peak || pk.total > peak.total) peak = pk; break; }
    }
  }
  // dayStart: which day `today` sums. If the caller read the clock again, a tick straddling
  // midnight would file yesterday's total under today (the ledger is a max merge, so a wrong
  // entry can never be taken back)
  return { today, dayStart: startOfToday, last, lastProj, firstT, count, peak, recent, agentCalls, agentResults };
}

// Derive each agent's live state from its invocations (M2 MVP, hook-free — read
// straight from the transcript the extension already watches).
// This harness runs subagents in the background, so a tool_result can land ~2s
// after the call while real work continues; MIN_ACTIVE keeps the "active" state
// visible long enough to actually see.
// `dismissed` is {tool_use_id: callTime} for invocations the user swept off the list. See
// agentDismissed. It only ever subtracts the still-waiting ones, never a run with a real result.
// scopeAll: the user turned workspace scoping off (claudeUsage.agents.scope). It is opt-in and
// not a fallback, because guessing the scope is what put a stray neighbour in the room before;
// the empty-room note below hands the choice to the person who can actually see both paths.
function computeAgentActivity(calls, results, dismissed, scopeAll) {
  const NOW = Date.now();
  const swept = dismissed || {};
  // The panel is pushed every 10s, so a run visible for less than that can fall entirely
  // between two ticks and never be drawn. MIN_ACTIVE + DONE_MS = 30s guarantees any run,
  // however short, lands on at least two refreshes (measured: 32 runs finished under 12s).
  const MIN_ACTIVE = 10000;             // show "active" at least this long even on a fast result
  const DONE_MS = 20000;                // then flash "done" for this long
  // A call with no result older than this is from a dead session. It used to be 1 hour, which
  // erased the longest-running agents first: measured over 965 completed runs the max was
  // 5056s (84 min) with 8 runs past 60 min, so an hour is inside the normal range, not outside.
  // The stuck badge below (median*3, floor 10 min) still flags an over-long run well before this.
  // Derived, not re-typed: readTokens collects calls over exactly this window, and a mismatch
  // either collects calls nothing reads or drops calls that are still live.
  const NO_RESULT_MS = AGENT_RUN_WINDOW_MS;
  const STUCK_FLOOR = 10 * 60 * 1000;   // never call an agent stuck before this much elapsed

  // Today's per-agent totals from completed runs — real numbers, straight from the
  // transcript, so "which agent eats my limit" is a fact, not an estimate.
  const stats = {};
  const durs = {};
  for (const c of calls) {
    // calls reach back before midnight so live runs survive the day roll; the daily
    // totals must not, so anything stamped as not-today is skipped here only.
    if (!(c.inProj || scopeAll) || c.today === false) continue;
    const r = results[c.id];
    if (!r) continue;
    const s = stats[c.agent] || (stats[c.agent] = { runs: 0, tokens: 0, medMs: 0 });
    s.runs += 1;
    if (r.tokens) s.tokens += r.tokens;
    // Only the harness-reported duration counts: for background agents the tool_result
    // lands ~2s after launch while work continues, so (result - call) is not a duration.
    if (r.durMs > 0) (durs[c.agent] = durs[c.agent] || []).push(r.durMs);
  }
  for (const k in durs) { const a = durs[k].sort((x, y) => x - y); stats[k].medMs = a[(a.length - 1) >> 1]; }

  // One entry per INVOCATION (keyed by tool_use id), so parallel calls of the
  // same agent show as separate characters instead of collapsing into one.
  // Unlike stats above, this loop deliberately looks at pre-midnight calls too: a run that
  // started yesterday evening and is still going is exactly what the room should be showing.
  const instances = [];
  for (const c of calls) {
    if (!(c.inProj || scopeAll) || !c.t) continue; // scope to this workspace
    const r = results[c.id];
    const sweptHere = swept[c.id] != null;
    if (r) {
      const end = Math.max(r.t, c.t + MIN_ACTIVE);
      // A swept run that DID finish comes back for the done flash. Hiding that too would hide the
      // one thing the user needs to learn from sweeping it: that it was alive after all. Only the
      // "active" half is withheld, because an id reaches this branch days late by definition.
      if (NOW < end) { if (!sweptHere) instances.push({ key: c.id, agent: c.agent, state: 'active', since: c.t, desc: c.desc }); }
      else if (NOW - end <= DONE_MS) instances.push({ key: c.id, agent: c.agent, state: 'done', since: end, desc: c.desc, tokens: r.tokens || 0, durMs: r.durMs || 0, swept: sweptHere || undefined });
    } else if (NOW - c.t <= NO_RESULT_MS && !sweptHere) {
      // Still running. Instead of silently dropping long runs (the exact case where
      // visibility matters most), flag ones well past this agent's usual runtime.
      const med = (stats[c.agent] || {}).medMs || 0;
      const limit = Math.max(med * 3, STUCK_FLOOR);
      instances.push({ key: c.id, agent: c.agent, state: NOW - c.t > limit ? 'stuck' : 'active', since: c.t, desc: c.desc });
    }
  }
  // What the room may not keep to itself. Three different situations drew the same empty room:
  // nobody was invoked, someone is still running, and someone ran but matched no open folder.
  // The third one looks exactly like a quiet afternoon, so it went unexplained for seven weeks
  // while the crew cards' XP (which is awarded with no scoping at all) kept rising beside it.
  // verdict is decided HERE and nowhere else. The diagnostic log and the room's note are the two
  // readers, and they are read together when someone is chasing exactly this fault: a log that
  // says none-matched beside a room that says nothing would send the next investigation sideways.
  const todays = calls.filter((c) => c.today !== false);
  const matched = todays.filter((c) => c.inProj).length;
  const scope = {
    all: !!scopeAll, calls: todays.length, matched,
    verdict: !todays.length ? 'no-runs' : matched ? 'matched' : 'none-matched'
  };
  return { instances, stats, scope };
}

// Drop swept ids whose invocation has aged out of the window anyway.
// The value stored is the CALL's time, not the moment of the sweep, so the record dies on exactly
// the tick the row it hides would have left the list on its own. After that the id hides nothing
// and keeping it would make this a set that only ever grows (a nickname may live for ever, a
// sweep may not). Returns true when something was dropped, so the caller can persist once.
function pruneAgentDismissed(now) {
  let dropped = false;
  for (const id in agentDismissed) {
    const t = agentDismissed[id];
    if (!(t > 0) || now - t > AGENT_RUN_WINDOW_MS) { delete agentDismissed[id]; dropped = true; }
  }
  if (dropped && extContext) extContext.globalState.update('agentDismissedV1', agentDismissed);
  return dropped;
}

// --- agent XP ----------------------------------------------------------------
// Invocations earn XP: a completed run = base XP + a bonus scaled by the tokens
// the subagent actually burned (real work, real numbers — nothing invented).
// Cumulative, never resets. On first run a one-time backfill sweeps historical
// transcripts so long-time users start at their earned level, not Lv.1.
let xpState = null; // { agents: {name: {xp, runs, tokens}}, seen: {tool_use_id: 1}, backfilled }
let xpDirty = false;

function xpForRun(tokens) { return 10 + Math.min(40, Math.round((tokens || 0) / 2000)); }
function xpLevel(xp) { return Math.floor(Math.sqrt(Math.max(0, xp) / 20)) + 1; } // fast early, slow late

function awardXp(agent, id, tokens, durMs) {
  if (!xpState || !agent || !id || xpState.seen[id]) return;
  xpState.seen[id] = 1;
  const a = xpState.agents[agent] || (xpState.agents[agent] = { xp: 0, runs: 0, tokens: 0, ms: 0 });
  a.xp += xpForRun(tokens); a.runs += 1; a.tokens += tokens || 0;
  a.ms = (a.ms || 0) + (durMs || 0); // active time: displayed in the profile, deliberately NOT part of XP (time is cost, not achievement)
  xpDirty = true;
}

function saveXp() {
  if (!xpDirty || !xpState || !extContext) return;
  const ids = Object.keys(xpState.seen); // cap the dedup set (insertion order ≈ age)
  if (ids.length > 6000) for (let i = 0; i < ids.length - 4000; i++) delete xpState.seen[ids[i]];
  extContext.globalState.update('agentXpV2', xpState);
  xpDirty = false;
}

// One-time historical sweep. Same pairing as the live path (tool_use id -> agent),
// but regex-only per line — no JSON.parse — so even big transcripts stay cheap.
function backfillXp() {
  const dirs = [claudePaths.projects];
  const files = [];
  while (dirs.length) {
    const dir = dirs.pop();
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) dirs.push(p);
      else if (e.name.endsWith('.jsonl')) files.push(p);
    }
  }
  const step = () => {
    const started = Date.now();
    while (files.length && Date.now() - started < 40) { // stay off the extension host's back
      const p = files.pop();
      let st; try { st = fs.statSync(p); } catch (e) { continue; }
      if (st.size > 60e6) continue; // monster transcripts: not worth the memory spike
      let content; try { content = fs.readFileSync(p, 'utf8'); } catch (e) { continue; }
      if (content.indexOf('subagent_type') < 0) continue;
      const byId = {}; // tool_use id -> agent name, within this file
      for (const line of content.split('\n')) {
        if (line.indexOf('"subagent_type"') >= 0) {
          // one line can carry several parallel tool_use blocks — pair each id with
          // the subagent_type inside its own block (id comes before input in the JSON)
          const re = /"id":"(toolu_[^"]+)","name":"(?:Agent|Task)"[\s\S]*?"subagent_type":"([^"]+)"/g;
          let mm; while ((mm = re.exec(line))) byId[mm[1]] = mm[2];
        } else if (line.indexOf('subagent_tokens') >= 0) {
          const idm = line.match(/"tool_use_id":"(toolu_[^"]+)"/) || line.match(/<tool-use-id>(toolu_[^<]+)<\/tool-use-id>/);
          const tm = line.match(/subagent_tokens[":\s]+(\d+)/);
          const dm = line.match(/duration_ms[":\s]+(\d+)/);
          if (idm && byId[idm[1]]) awardXp(byId[idm[1]], idm[1], tm ? parseInt(tm[1], 10) : 0, dm ? parseInt(dm[1], 10) : 0);
        }
      }
    }
    if (files.length) setTimeout(step, 150);
    else { xpState.backfilled = true; xpDirty = true; saveXp(); try { push(); } catch (e) { /* view not ready */ } }
  };
  setTimeout(step, 3000); // let activation settle first
}

// --- credits -------------------------------------------------------------------
// The ledger (credits.js) lives in globalState. Past days come from sweeps, today from every
// collect. All reads and writes go through creditStore, which keeps this window's own copy and
// max-merges it with storage (see createLedgerStore for why writes are throttled).
let creditStore = null; // created in activate()
let creditRun = null;   // sweep in progress, if any

// A write rewrites every key of the extension (agentXpV2 alone is ~31KB), so at most one a minute.
// A sweep result is written at once. The display always shows the merged in-memory ledger
const CREDIT_WRITE_MS = 60 * 1000;
// backfillXp starts at 3000ms and both sweeps cycle ~190ms (40ms of work, 150ms of rest).
// Starting half a cycle later makes their slices alternate on first install instead of running
// back to back as one 80ms block
const CREDIT_SWEEP_DELAY_MS = 3000 + 95;

function logLine(msg) {
  if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] ' + msg);
}

function logSweep(sweep, since, startedAt) {
  logLine('credits: swept ' + sweep.stats.files + ' files, ' + Math.round(sweep.stats.bytes / 1e6) + 'MB'
    + (since ? ' since ' + localDayKey(since) : ' (full backfill)') + ', ' + ((Date.now() - startedAt) / 1000).toFixed(1) + 's'
    + (sweep.stats.errors ? ', ' + sweep.stats.errors + ' unreadable' : ''));
  // backfilled is still set: the files could not be read now and would not be read next time either
  if (!since && sweep.stats.errors) logLine('credits: WARNING first backfill could not read ' + sweep.stats.errors + ' file(s); their history is missing from the balance');
}

// Which transcripts directory the ledger's `backfilled` is a claim about. A plain globalState key,
// deliberately NOT a field in the ledger: the ledger merges by max across windows and a path is not
// a number, so it has no place in those rules
const CREDIT_SWEEP_DIR_KEY = 'creditSweepDirV1';

// First run: full backfill. After that: catch up from the midnight before the last sweep's day.
// A catch-up fills days Claude Code was used from the terminal with VS Code closed, and the
// seconds between the last tick before midnight and midnight.
//
// A configuration directory the ledger has not been swept from is a full backfill as well, because
// `backfilled` means "the past has been counted" and the past it counted is the past of the
// directory it read. Carried across to a second account's directory it claims the counting is done
// when none of it has been done, and that account's history never arrives. Nothing is cleared to
// arrange this: days merge per field with max, so reading a directory again can only raise a day
// and can never take credits back. An install upgrading to 1.29.0 has no record here and is taken
// to have been swept from the default directory, which is where every earlier version read.
function startCreditSweep() {
  const led = creditStore.read();
  const stored = extContext ? extContext.globalState.get(CREDIT_SWEEP_DIR_KEY) : null;
  const sweptDir = (typeof stored === 'string' && stored) ? stored : claudedir.defaultPaths().projects;
  const sameDir = foldPath(sweptDir) === foldPath(claudePaths.projects);
  const since = (led.backfilled && sameDir) ? credits.catchUpSince(led.sweptAt) : 0;
  if (led.backfilled && !sameDir) {
    logLine('credits: the ledger was last counted from ' + sweptDir + '; counting ' + claudePaths.projects
      + ' from the start. A day counted twice keeps the larger of the two figures, so nothing is taken off the balance.');
  }
  // Taken before the file list (and so each file's size) is fixed: lines appended after it are
  // not in this sweep, so the next catch-up must start no later than here
  const startedAt = Date.now();
  const sweep = credits.createSweep(claudePaths.projects, since);
  creditRun = credits.runSweep(sweep, { sliceMs: 40, gapMs: 150, startDelayMs: CREDIT_SWEEP_DELAY_MS }, (err) => {
    creditRun = null;
    if (err) {
      // backfilled and sweptAt stay as they were, so the next activation sweeps the same range again
      logLine('credits: sweep failed: ' + (err && err.message));
    } else {
      creditStore.record({ days: sweep.days, backfilled: true, sweptAt: startedAt }, true);
      if (extContext) extContext.globalState.update(CREDIT_SWEEP_DIR_KEY, claudePaths.projects);
      logSweep(sweep, since, startedAt);
    }
    try { push(); } catch (e) { logLine('credits: push after sweep failed: ' + (e && e.message)); }
  });
}

// Raises today's cell with the live (de-duplicated) total and builds the webview summary.
// "counting" only during the first backfill: a catch-up adds seconds to minutes of history,
// not worth a "Counting past sessions" flash on every window open
function syncCredits(tokens) {
  if (!creditStore) return null;
  const todayKey = localDayKey(tokens.dayStart);
  const ledger = creditStore.record({ days: { [todayKey]: tokens.today } }, false);
  return credits.creditSummary(ledger, todayKey, !!creditRun && !ledger.backfilled);
}

// --- the crab's casino (solo, crab dealer) ----------------------------------------
// One purse, one register (games/registry.js). The host owns every round and every ruling; the
// webview only sends a bet and an action. This file holds what the games SHARE and nothing that
// belongs to one of them: each game's rules are its engine, each game's wiring is games/<id>/.
//
// Rounds live in memory only. Stakes move only when a round settles, so reloading VS Code mid-round
// voids that round and loses nothing. In solo mode that loophole (reload away a bad hand) is
// accepted on purpose. The market is the exception and has to be: a coin position is not a round but
// a thing the player owns, so it is stored (see games/market/meta.js).
// Results go to the ledger's bank as this activation's own grow-only counters (credits.js). Every
// game shares one set of counters: the balance is built from credits won and lost, which is the
// same currency either way, and a key per game would have to be migrated into every window's
// stored ledger to buy nothing.
// A round settles exactly once: only the move that turns it to 'done' records it, and every later
// action on a done round is refused before it gets that far.
let gameReplica = null;                          // this activation's bank key, made at the first bet
const gameCount = { won: 0, lost: 0, hands: 0 }; // this replica's counters: they only ever grow
// A seed is the whole shuffle (blackjack's face-down card included), so it stays in the host; the
// round id the webview sees is a separate random value
const gameRandom = () => crypto.randomBytes(12).toString('hex');

function creditBalance() {
  if (!creditStore) return 0;
  return credits.creditSummary(creditStore.read(), localDayKey(Date.now()), false).balance;
}

// What a live round in the OTHER games still has a claim on. Several games may be live at the same
// time, since they share nothing but the purse and making one wait on the others would be a rule
// the player can feel for no reason. But a stake does not leave the balance until its round
// settles, so without this the rounds would be measured against the same credits and losing them
// all would overdraw. Each game is therefore bet against the balance minus what the others have
// riding, which is what each game's own held() reports (games/tables.js).
function heldBy(game) {
  let held = 0;
  for (const key in gameHandlers) { if (key !== game) held += gameHandlers[key].held(); }
  return held;
}

function budgetFor(game) {
  return creditBalance() - heldBy(game);
}

// One reply per message, for any game. The balance is read once and used as the engine's budget,
// as what the header shows and as what the chips are lit against, so the three cannot disagree
// inside a single reply.
// `free` is the balance this game may actually stake: another game's live round is spoken for, and
// without it the chips would offer credits the host is about to refuse.
// seq only in the reply to the action that produced it: an 'open' or a rejection replays nothing.
// A game with no seq at all (one card a move, one draw a hand) has nothing to clear here
function gameReply(game, engine, round, reqN, error, withSeq) {
  const balance = creditBalance();
  const free = balance - heldBy(game);
  const msg = { type: game, balance, free };
  if (reqN != null) msg.n = reqN; // lets the webview tell its reply from a late one
  if (error) msg.error = error;
  // view() is the last engine call a reply makes, and a throw here would leave the message with NO
  // reply at all: the panel then sits out its four-second no-reply timeout, which the player reads
  // as a screen that has stopped working. So the reply goes out WITHOUT `state`, which is the
  // webview's "the table cannot be described, and this is why" (games/README.md, section 5).
  // The round is not touched: it is the describing that failed, so the round stands exactly as it
  // was and the next message finds it there.
  // A ruling and a fault are told apart by games/tables.js's refusal(), not by a second rule
  // written here, and the player never reads a fault's own message: that goes to the log, whole
  try {
    const state = engine.view(round, free);
    if (!withSeq && state.seq) state.seq = [];
    msg.state = state;
  } catch (e) {
    logLine(game + ': could not describe the round: ' + ((e && e.stack) || e)
      + (error ? ' (the refusal it was carrying: ' + error + ')' : ''));
    msg.error = tables.refusal(e, 'describe the round');
  }
  if (provider && provider.view) {
    try { provider.view.webview.postMessage(msg); }
    catch (e) { logLine(game + ': reply failed: ' + (e && e.message)); }
  }
}

// Records a settled round in the bank at once (not throttled: hands come at human speed).
// `extra` is other ledger keys that belong to this same settlement, and it goes in the SAME write:
// a market trade moves the wallet and pays its stake in one move, and two writes could leave a
// window crashing between them with the money gone and the position not saved (or the other way
// round).
// Returns the merged ledger the write settled on, which is how a stored game finds out whether the
// move it just made is the one every window will see
function recordGameResult(net, extra) {
  if (net > 0) gameCount.won += net;
  else if (net < 0) gameCount.lost -= net;
  gameCount.hands += 1;
  return creditStore.record(Object.assign({ bank: { [gameReplica]: Object.assign({}, gameCount) } }, extra), true);
}

function ensureReplica() {
  if (gameReplica) return;
  gameReplica = crypto.randomBytes(8).toString('hex');
  // The id this window signs its records with (the shop's `by`, the bank's key). Logged so a stored
  // record can be traced to the window that wrote it. It is random per activation and names nobody
  logLine('window replica ' + gameReplica + ' (pid ' + process.pid + ')');
}

// The reply goes first and the data push (header balance) after it: the other way round, the
// header would show the result while the webview is still dealing the cards
function afterMove(settled, net, reply, tag) {
  if (settled) recordGameResult(net);
  reply(null, true);
  if (settled) {
    try { push(); } catch (e) { logLine(tag + ': push after settle failed: ' + (e && e.message)); }
  }
}

// Every game's host side, keyed by the message type it answers. A round-based game runs on the
// shared driver; a game with its own settlement (the coin market) brings its own handler. Adding a
// game adds no code here: it adds a directory under games/.
//
// The one thing a game CAN need from this list is a door to its own stored record, because the
// ledger's keys are this file's to hand out (storedMarket). A game that stores nothing needs none of
// them
const gameHandlers = registry.createHandlers({
  reply: gameReply,
  afterMove: afterMove,
  budget: budgetFor,
  random: gameRandom,
  ensureReplica: ensureReplica,
  replica: () => gameReplica,
  record: recordGameResult,
  storedMarket: () => (creditStore ? creditStore.read().market : null),
  storedMine: () => (creditStore ? creditStore.read().mine : null),
  // The claw machine's record (claw.js), read by its handler (games/claw/host.js) on every message
  storedClaw: () => (creditStore ? creditStore.read().claw : null),
  // The mine's own ruler, and the one dep that hands a game something read OUT of the ledger rather
  // than a door to write through. Its depth is this count and nothing else (mine.js), so it is taken
  // here, from the same merged ledger a reply's balance is read from, and never off the wire.
  // Weighted, because 97.2% of this reader's tokens are cache reads and a raw count would measure
  // the length of the conversations instead of the work (credits.weightedTotal)
  tokens: () => (creditStore ? credits.weightedTotal(creditStore.read()) : 0),
  push: () => push(),
  log: logLine,
  live: () => !!(provider && provider.view)
});

// --- the shop ---------------------------------------------------------------------------------
// NOT A GAME, so it is not in the register: no round, no stake, no return band, and a register
// entry for it would mean webview.js learning the name of something that is not a game
// (docs/shop-spec.md, section 4-5). It answers its own message type instead, and everything it
// knows is shop.js's: the catalog, the prices, the refusals and the record's merge.
//
// IT RIDES THE SAME THREE PIECES OF PLUMBING EVERY GAME DOES, which is the point of handing it
// gameReply: one balance read per reply, `free` measured against what the live rounds are holding,
// and the reply going out before the data push. What it does NOT ride is heldBy(): the shop is not
// in gameHandlers, so it holds nothing back from the tables, which is right because the credits
// leave the balance the instant something is bought. The other direction matters and is kept: a
// purchase is budgeted against balance MINUS what the live rounds hold, so a bet in progress
// cannot be spent twice (budgetFor('shop')).
// WHICH DRAWING IS IN WHICH SCENE. A preference, not money, so it is here with the nicknames and
// the agents' appearances and not in the credit ledger: a reader changing their mind may not
// rewrite a record that says what they paid for (credits.js's rules), and "what was bought" and
// "what is worn" are two questions that must not share one field.
// globalState rather than workspaceState for the reason the appearances are: this is what the crab
// IS, which is not a property of one open folder. Two windows disagreeing is last writer wins, and
// that is fine for a preference.
let mascotSlots = {};
const storedShop = () => (creditStore ? creditStore.read().shop : null);
const shopHandler = shop.createHandler({
  pref: () => mascotSlots,
  reply: gameReply,
  budget: budgetFor,
  replica: () => gameReplica,
  ensureReplica: ensureReplica,
  record: recordGameResult,
  storedShop: storedShop,
  push: () => push(),
  // ...and the one write a purchase makes outside the record: which theme the panel wears. See
  // wearTheme below, and shop.js's `settle` for when it is called
  wear: (key) => wearTheme(key),
  // ...and the other one, since appearances are bought in the agent's own settings sheet (1.55.0):
  // which agent wears the one just bought. The same write the picker's own press makes
  wearNpc: (name, key) => wearAppearance(name, key),
  log: logLine
});

// --- the Christmas gift of 2026 ------------------------------------------------------------------
// NOT A GAME and not the shop: no stake, no price, no catalog. It answers its own two messages
// (openGift, giftMail) and everything it decides is gift.js's: the nine days, the once per PC and the
// amount. The claim goes into the credit ledger in one forced write of the store itself, NOT through
// recordGameResult: that one counts a hand on this window's bank row, and opening a present is not a
// hand. So the bank's counters stay as they were (the amount is gift.netOf's, read out of the merged
// record) and the write hands back the ledger it settled on.
// THE CLOCK IS A VARIABLE so test/host.test.js can put the real dispatch on either side of the
// window; nothing else ever assigns it
let giftClock = () => Date.now();
const giftHandler = gift.createHandler({
  stored: () => (creditStore ? creditStore.read().gift : null),
  record: (patch) => (creditStore ? creditStore.record(patch, true) : null),
  balance: creditBalance,
  now: () => giftClock(),
  post: (msg) => {
    if (!(provider && provider.view)) return;
    try { provider.view.webview.postMessage(msg); }
    catch (e) { logLine('gift: reply failed: ' + (e && e.message)); }
  },
  push: () => push(),
  log: logLine
});

// The letter's address, as a mail draft in the reader's own mail program. The address and the
// subject are gift.js's, so nothing off the wire can name where the draft goes.
// THE ADDRESS GOES NOWHERE BUT THE LETTER AND THIS DRAFT (the owner's condition, 2026-12-24). So the
// failure line is a fixed sentence: an opener's error message can quote the URI it refused, and the
// output channel is a log a reader pastes into an issue
function openGiftMail() {
  if (!(vscode.env && vscode.env.openExternal)) return;
  Promise.resolve(vscode.env.openExternal(vscode.Uri.parse(gift.mailto())))
    .then(undefined, () => logLine('gift: the mail draft did not open'));
}

// WHICH APPEARANCE AN AGENT WEARS, written in one place for the two ways it is chosen: a press on a
// cell the reader owns (the setAppearance message below) and a purchase made from that agent's sheet
// (shop.js, settle). The same reason wearTheme is one function: the day this write grows a second
// thing to do, a purchase must not do half of it. A preference beside the nicknames, so globalState.
// NO PUSH OF ITS OWN, for wearTheme's reason: each caller pushes once, with everything on it.
// An empty key takes the choice off, which is how the picker hands an agent back to the deal
function wearAppearance(name, key) {
  if (key) agentAppearance[name] = key; else delete agentAppearance[name];
  if (extContext) extContext.globalState.update('agentAppearanceV1', agentAppearance);
}

// A THEME IS WORN THE MOMENT IT IS BOUGHT, and this is the half of that the host owns: the choice
// is a PREFERENCE, so it lives in globalState beside the scenes and the nicknames, exactly where a
// theme chosen off the shelf lands (the panelTheme message below). shop.js decides WHEN, because
// the purchase and the choice have to be one write and one push: asked for after the handler had
// already replied, the shop said "Forest bought" and the push after it said "Forest is on the
// panel", which is two announcements for one press.
//
// NO PUSH OF ITS OWN, for that reason. The caller pushes once, with both halves on it.
// AND THE LETTER'S TAB IS RE-SERVED, which is the one place in the product where a theme change is
// not just a class on a live page. letterHtml() builds that document's whole stylesheet once, at
// creation, so a tab left open across a purchase went on wearing the theme it was born with until
// it was closed and opened again (hiding it and coming back serves the same string). Setting .html
// reloads it, which that page can afford and the sidebar could not: it holds no live state at all
// (no timer, no animation, nothing streaming -- see retainContextWhenHidden), and the reload makes
// it ask for its letter again, which is what draws it. The cost is a scroll position.
// A purchase that does NOT wear what was bought changes the owned list without coming through here,
// so that tab is served one theme's CSS short -- of a theme nobody is wearing, which draws nothing.
function wearTheme(key) {
  if (mascotSlots[shop.THEME_ID] === key) return;
  mascotSlots = Object.assign({}, mascotSlots, { [shop.THEME_ID]: key });
  if (extContext) extContext.globalState.update('mascotSlotsV1', mascotSlots);
  if (letterPanel) {
    try { letterPanel.webview.html = letterHtml(letterPanel.webview); } catch (e) { /* a closed tab */ }
  }
}

// Shared state (a market position) can move without any message of ours, so every data push gives
// each game a chance to say so. A game with nothing shared has no onPush and costs nothing here
function gamesAfterPush() {
  for (const key in gameHandlers) {
    const h = gameHandlers[key];
    if (h.onPush) { try { h.onPush(); } catch (e) { logLine(key + ': push hook failed: ' + (e && e.message)); } }
  }
}

// --- agent roster (M1) -------------------------------------------------------
// Scan .claude/agents/*.md definitions (workspace first, then user-level) and
// parse their frontmatter. Deterministic species/colour assignment happens in
// the webview from the name hash, so here we only surface the raw facts.
function parseAgentFrontmatter(text) {
  const m = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fm = m[1];
  const get = (k) => {
    const r = fm.match(new RegExp('^' + k + ':\\s*(.*)$', 'm'));
    return r ? r[1].trim().replace(/^["']|["']$/g, '') : '';
  };
  const name = get('name');
  if (!name) return null;
  // description is a single quoted line with literal \n examples — keep the lead only
  const desc = get('description').split('\\n')[0].slice(0, 200);
  return { name, model: get('model') || 'inherit', description: desc };
}

function readAgentsFrom(dir, into, seen) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of ents) {
    if (!e.isFile() || !e.name.endsWith('.md')) continue;
    let text;
    try { text = fs.readFileSync(path.join(dir, e.name), 'utf8'); } catch (e2) { continue; }
    const a = parseAgentFrontmatter(text);
    if (a && !seen.has(a.name)) { a.file = path.join(dir, e.name); seen.add(a.name); into.push(a); }
  }
}

// Claude Code's own subagent types. They have no .md file but do get invoked
// (and would otherwise walk into the room as strangers, which reads as a bug),
// so they sit in the roster by default. No file → the model dropdown is disabled.
const BUILTIN_AGENTS = [
  { name: 'Explore', model: 'inherit', description: 'Built into Claude Code. Read-only codebase search and exploration.', builtin: true },
  { name: 'Plan', model: 'inherit', description: 'Built into Claude Code. Designs implementation plans.', builtin: true },
  { name: 'general-purpose', model: 'inherit', description: 'Built into Claude Code. General research and multi-step tasks.', builtin: true }
];

function readAgents() {
  const out = [], seen = new Set();
  // workspace agents win over user-level ones with the same name
  const folders = vscode.workspace.workspaceFolders || [];
  for (const f of folders) readAgentsFrom(path.join(f.uri.fsPath, '.claude', 'agents'), out, seen);
  readAgentsFrom(claudePaths.agents, out, seen);
  out.sort((a, b) => a.name.localeCompare(b.name));
  // built-ins go last, after the user's own agents
  for (const b of BUILTIN_AGENTS) { if (!seen.has(b.name)) out.push(Object.assign({}, b)); }
  return out;
}

// Rewrite the `model:` field in an agent's .md frontmatter (adds it if missing).
// This is what makes the roster's model dropdown actually change the agent's model.
function writeAgentModel(file, model) {
  let text = fs.readFileSync(file, 'utf8');
  const fm = text.match(/^(---\s*\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!fm) return false;
  let body = fm[2];
  if (/^model:\s*.*$/m.test(body)) body = body.replace(/^model:\s*.*$/m, 'model: ' + model);
  else body = body + '\nmodel: ' + model;
  fs.writeFileSync(file, fm[1] + body + fm[3] + text.slice(fm[0].length));
  return true;
}

// Live session/weekly limits from Claude's own usage endpoint (same source as the built-in dialog).
// The stored OAuth token is sent ONLY to api.anthropic.com and nowhere else.
function fetchUsage() {
  return new Promise((resolve) => {
    // Prefer our own signed-in token — its own budget, so polls succeed during active use
    // and session % updates live. Fall back to Claude Code's shared token when not signed in.
    let token = auth && auth.getAccessToken();
    if (!token) {
      try {
        const cred = JSON.parse(fs.readFileSync(claudePaths.credentials, 'utf8'));
        token = (cred.claudeAiOauth || {}).accessToken;
      } catch (e) { resolve({ status: 0, data: null }); return; }
    }
    if (!token) { resolve({ status: 0, data: null }); return; }
    // Match Claude Code's own request to this endpoint exactly.
    const req = https.request({
      hostname: 'api.anthropic.com', path: '/api/oauth/usage', method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
        'anthropic-beta': 'oauth-2025-04-20',
        'x-cuc-self': '1'
      }
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        let data = null;
        try { data = JSON.parse(body); } catch (e) { /* non-JSON */ }
        resolve({ status: res.statusCode, data: data });
      });
    });
    req.on('error', () => resolve({ status: 0, data: null }));
    req.setTimeout(12000, () => { req.destroy(); resolve({ status: 0, data: null }); });
    req.end();
  });
}

function isoToEpoch(s) { const t = Date.parse(s); return isNaN(t) ? null : Math.floor(t / 1000); }
function resetsToEpoch(v) {
  if (typeof v === 'number') return v > 1e12 ? Math.floor(v / 1000) : v; // ms vs s
  return isoToEpoch(v);
}

// WHEN A RESTORED READING WAS TAKEN, or 0 for "cannot say".
//
// The stored entry carries its own stamp, and that stamp is the age of the reading a new window
// draws: a window opened an hour after the last answer is looking at an hour-old number, and the
// panel's freshness line is the only thing on screen that can say so. The restore path read
// `saved.at` and threw it away, so every new window drew its restored figures with no reading time
// at all, which is the dash a reader saw where the age belonged.
//
// The stamp is not believed blindly, for two reasons that both really happen:
//   FUTURE. globalState is synced between machines and survives a clock change, so a stamp ahead
//   of this clock is possible, and it would make the reading look fresh for as long as the skew
//   lasts. That is the exact failure this line exists to prevent, so it is the one case that may
//   not be waved through.
//   TOO OLD. Seven days is the longest window the data describes (the weekly limit), so a reading
//   older than that is certainly about a window that has since reset. It is still the last good
//   value and still worth drawing, but its age is no longer a useful number.
// In both cases the answer is 0, which the panel reads as "no reading yet" and therefore as stale.
// Saying nothing is the honest answer; saying "now" is the bug.
const USAGE_STAMP_MAX_AGE_MS = 7 * 86400 * 1000;
function restoredUsageAt(saved, now) {
  const at = Number(saved && saved.at) || 0;
  if (at <= 0 || at > now || now - at >= USAGE_STAMP_MAX_AGE_MS) return 0;
  return at;
}

// Persist the last-good usage so a reload shows it instantly instead of "loading".
function saveUsage() {
  lastUsageAt = Date.now();
  try { if (extContext && usageCache) extContext.globalState.update('usageCacheV1', { at: lastUsageAt, value: usageCache }); } catch (e) { /* ignore */ }
}

// After a Claude Code turn finishes, the usage token is briefly free, so a direct
// fetch usually succeeds. Debounced so a turn with many tool-use round trips fires once.
function scheduleTurnRefresh() {
  clearTimeout(turnRefreshTimer);
  // Fire ~7s after the turn's last transcript write. By then generation is done and the
  // user is reading (a lull), so the usage window is free and our fetch gets through —
  // exactly like clicking refresh, but automatic after every turn.
  turnRefreshTimer = setTimeout(() => {
    if (Date.now() - lastFetch < 15000) return; // fetched very recently, skip
    if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] turn done — refreshing usage');
    refreshUsage();
  }, 7000);
}

// Normalize undici raw headers (Buffer[] of [name,value,name,value,...]) to a lowercase map.
function undiciHeaders(h) {
  const out = {};
  try {
    if (Array.isArray(h)) {
      for (let i = 0; i + 1 < h.length; i += 2) out[String(h[i]).toLowerCase()] = String(h[i + 1]);
    } else if (h && typeof h === 'object') {
      for (const k in h) out[String(k).toLowerCase()] = String(h[k]);
    }
  } catch (e) {}
  return out;
}

// DIAGNOSTIC: log any anthropic rate-limit response headers so we can see whether
// per-message usage is available in message responses (and in what format).
function applyRateLimitHeaders(hdrs, path, source) {
  const rl = {};
  for (const k in hdrs) {
    if (k.indexOf('ratelimit') !== -1 || k.indexOf('unified') !== -1) rl[k] = hdrs[k];
  }
  if (!Object.keys(rl).length) return;
  if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] [' + source + '] ' + String(path).slice(0, 24) + ' rate-limit headers: ' + JSON.stringify(rl));
  // Every message response carries the account's 7-day utilization, so it is the densest source of
  // weekly readings for the share estimate. The value may be a fraction (0..1) or a percent; it is
  // read as whichever lies closer to the last known percent
  let u7 = null, r7 = null;
  for (const k in rl) {
    if (/7d/.test(k) && /utilization/.test(k)) u7 = parseFloat(rl[k]);
    else if (/7d/.test(k) && /reset/.test(k)) r7 = resetsToEpoch(isNaN(Number(rl[k])) ? rl[k] : Number(rl[k]));
  }
  if (u7 != null && !isNaN(u7)) {
    const known = usageCache && usageCache.seven_day;
    const ref = known && known.used_percentage != null ? known.used_percentage : null;
    let pctVal = u7;
    if (u7 <= 1 && (ref == null || Math.abs(u7 * 100 - ref) < Math.abs(u7 - ref))) pctVal = u7 * 100;
    weekly.sample(Math.round(pctVal * 10) / 10, r7 || (known && known.resets_at));
  }
}

// --- diagnostics_channel tap -------------------------------------------------
// Claude Code fetches /api/oauth/usage for its own display. Since its extension
// runs in the same host process, we can observe its request via diagnostics_channel
// and read the RESPONSE BODY as it streams — without making our own call. That means
// no rate limit competition (no 429) and no sign-in: we ride Claude Code's success.
function setupUsageTap(context) {
  let dc;
  try { dc = require('diagnostics_channel'); } catch (e) { return; }
  const reqHandler = (message) => {
    try {
      const req = message && message.request;
      if (!req) return;
      if (req.getHeader && req.getHeader('x-cuc-self')) return; // our own fetch, not Claude Code's
      const p = req.path;
      const host = req.getHeader && req.getHeader('host');
      if (!p || !host || String(host).indexOf('anthropic.com') === -1) return;
      if (p.indexOf('/api/oauth/usage') !== -1) {
        pendingUsageRequests.add(req);
        if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] tap: saw Claude Code request to /api/oauth/usage');
      } else if (p.indexOf('/v1/messages') !== -1 && p.indexOf('count_tokens') === -1) {
        pendingMessageRequests.add(req); // a real message turn (not token counting)
      }
    } catch (e) { /* never break other extensions */ }
  };
  const resHandler = (message) => {
    try {
      if (!message) return;
      const req = message.request;
      if (pendingUsageRequests.has(req)) {
        pendingUsageRequests.delete(req);
        const res = message.response;
        if (res && res.statusCode === 200) tapResponseBody(res);
        return;
      }
      if (pendingMessageRequests.has(req)) {
        pendingMessageRequests.delete(req);
        const mres = message.response;
        if (mres && mres.headers) applyRateLimitHeaders(mres.headers, req.path || '', 'http-msg');
        scheduleTurnRefresh(); // a Claude Code turn finished — pull fresh usage right after
      }
    } catch (e) { /* never break */ }
  };
  // undici (global fetch) path: Claude Code likely streams /v1/messages over fetch, which
  // does NOT publish http.client.* but publishes undici:request:headers with the response
  // headers. Read anthropic rate-limit headers there.
  const undiciHandler = (message) => {
    try {
      const req = message && message.request;
      const res = message && message.response;
      if (!req || !res) return;
      const origin = String(req.origin || '');
      const path = String(req.path || '');
      if (origin.indexOf('anthropic.com') === -1 && path.indexOf('/v1/') === -1 && path.indexOf('/api/') === -1) return;
      applyRateLimitHeaders(undiciHeaders(res.headers), path, 'undici');
    } catch (e) {}
  };
  try {
    dc.subscribe('http.client.request.start', reqHandler);
    dc.subscribe('http.client.response.finish', resHandler);
    let undiciOk = false;
    try { dc.subscribe('undici:request:headers', undiciHandler); undiciOk = true; } catch (e) {}
    if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] tap active — reading Claude Code\'s own usage responses' + (undiciOk ? ' (+ undici header tap)' : ''));
    context.subscriptions.push({ dispose: () => {
      try { dc.unsubscribe('http.client.request.start', reqHandler); dc.unsubscribe('http.client.response.finish', resHandler); } catch (e) {}
      try { dc.unsubscribe('undici:request:headers', undiciHandler); } catch (e) {}
    } });
  } catch (e) {
    if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] tap unavailable: ' + (e && e.message));
  }
}

// Pass response chunks through to Claude Code's own listeners while copying the
// body for ourselves. Monkey-patch res.on so we never consume the stream.
function tapResponseBody(res) {
  let body = '';
  const MAX = 200000;
  const origOn = res.on.bind(res);
  res.on = function (event, listener) {
    if (event === 'data') {
      return origOn('data', (chunk) => { if (body.length < MAX) body += chunk.toString(); listener(chunk); });
    }
    if (event === 'end') {
      return origOn('end', (...args) => { try { if (body) processTapped(body); } catch (e) {} listener(...args); });
    }
    return origOn(event, listener);
  };
}

// Parse a tapped usage payload (either the /api/oauth/usage shape or the
// statusLine rate_limits shape) into usageCache and push to the panel.
// The usage endpoint returns a `limits` array; the weekly limit scoped to the Fable
// model is what we surface as the "Fable" meter. Returns {used_percentage, resets_at} or null.
function extractFable(u) {
  const arr = (u && u.limits) || (u && u.rate_limits && u.rate_limits.limits);
  if (!Array.isArray(arr)) return null;
  for (const l of arr) {
    if (l && l.group === 'weekly' && l.scope && l.scope.model && /fable/i.test(l.scope.model.display_name || '')) {
      return { used_percentage: l.percent, resets_at: l.resets_at ? resetsToEpoch(l.resets_at) : null };
    }
  }
  return null;
}

// ONE LIMIT'S PERCENTAGE, FOR BOTH OF THE WIRES THAT FILL usageCache, and it is a gate rather than
// a read. The field has two names across the shapes this product is answered in (`utilization` from
// the usage endpoint, `used_percentage` from the statusLine shape), which is the fallback below and
// is not the point: the point is that EVERY consumer of the value then puts it through Math.round or
// Number, and `Number('')`, `Number([])` and `Number(true)` are 0, 0 and 1. So a body answering
// `used_percentage: ''` was a reading of nought that went down every path a reading goes down:
//
//     the panel drew a weekly bar at 0% with a reader's 79% week behind it
//     forecast.js filed a row at nought and read the week as having just reset
//     recap.js wrote "The week ended at 0%." into a letter, which is PERMANENT and cannot be
//       corrected -- and guarding that sentence alone does not close it, because the same nought
//       arrives through the curve as well (recap.js, readingOf, says it at length)
//
// WHAT A REFUSED READING BECOMES IS AN EMPTY FIELD AND NOT A DROPPED WINDOW, and the difference is
// a whole layout. `used_percentage: null` is a state every consumer already handles and was written
// for: the panel's meters and ring draw an em dash (webview.js, meter), the status bar leaves the
// figure out, weekly.sample returns, forecast.observe and recap.observe skip the window, team.js
// sends null. Dropping the window OBJECT would say something else entirely -- `fh == null` is how
// the panel recognises an account with no five-hour limit at all (webview.js, noSessionWindow), so
// one bad figure would redraw the tab as a different kind of account.
//
// A NUMERAL IN QUOTES IS STILL A READING, so it is converted rather than refused. Nothing in this
// repository has seen one (the stored usageCacheV1 on this machine holds JSON numbers, and both
// shapes above are JSON bodies), but every consumer passes the field through Math.round or Number,
// so a string percentage works today end to end: refusing it here would throw away a reading that
// is drawing a correct panel in order to catch a defect. Converting it also hands the rest of the
// product a number, which is what it already assumed it had.
const badPct = {};
function pctOf(key, o) {
  if (o == null) return null;
  const raw = o.utilization != null ? o.utilization : o.used_percentage;
  if (Number.isFinite(raw)) { badPct[key] = null; return raw; }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw);
    if (Number.isFinite(n)) { badPct[key] = null; return n; }
  }
  // ONE LINE WHEN IT STARTS, NOT ONE PER POLL. The answer arrives every ten seconds, so a body that
  // goes on saying the same thing would write thousands of identical lines into the Output channel;
  // what a reader needs is that it happened and what the value was. The most expensive defect this
  // feature has had was a panel that stopped with nothing anywhere saying why, so this is not
  // silent either: it is remembered per window, and a different value says so again
  const tag = typeof raw + ':' + String(raw);
  if (badPct[key] !== tag) {
    badPct[key] = tag;
    if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] the ' + key
      + ' answer carried no percentage (' + tag + '): that meter reads as unknown rather than as 0%');
  }
  return null;
}

function processTapped(body) {
  let u;
  try { u = JSON.parse(body); } catch (e) { return; }
  const fh = u.five_hour || (u.rate_limits && u.rate_limits.five_hour);
  const sd = u.seven_day || (u.rate_limits && u.rate_limits.seven_day);
  if (fh == null && sd == null) return;
  usageCache = {
    five_hour: fh ? { used_percentage: pctOf('five_hour', fh), resets_at: resetsToEpoch(fh.resets_at) } : null,
    seven_day: sd ? { used_percentage: pctOf('seven_day', sd), resets_at: resetsToEpoch(sd.resets_at) } : null,
    fable: extractFable(u)
  };
  usageLoaded = true;
  if (usageCache.seven_day) weekly.sample(usageCache.seven_day.used_percentage, usageCache.seven_day.resets_at);
  // ONE READING, ONE MOMENT: both lines below are handed the same stamp, because they are two
  // readers of one answer and a reading that arrived at two times is not one reading
  const readAt = Date.now();
  // THIS LINE GOES BEFORE THE NEXT ONE AND THE ORDER IS THE WHOLE FEATURE. recap.js copies the
  // finished week out of forecast.js's series, and forecast.observe() throws that series away the
  // moment it sees a new reset moment (recap.js says it at length; test/host.test.js fails if these
  // two are swapped)
  recap.observe(usageCache, readAt, planTier());
  // ...and the same answer as a reading of HOW FAST each limit is filling (forecast.js). Fed from
  // usageCache rather than from `u`, so both windows arrive in one shape and at one resolution
  forecast.observe(usageCache, readAt);
  lastTapAt = Date.now();
  lastFetch = Date.now();
  if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] tap (Claude Code) -> '
    + (usageCache.five_hour ? 'session=' + Math.round(usageCache.five_hour.used_percentage) + '%' : '')
    + (usageCache.seven_day ? '  weekly=' + Math.round(usageCache.seven_day.used_percentage) + '%' : ''));
  saveUsage();
  push();
}

// returns the HTTP status (200 ok, 429 rate-limited, 0 unreachable) so the
// manual-refresh command can tell the user what happened.
async function refreshUsage() {
  if (auth && auth.isLoggedIn()) await auth.ensureFresh(); // refresh our token before it expires
  const r = await fetchUsage();
  lastFetch = Date.now();
  const ts = new Date().toLocaleTimeString();
  if (r.status !== 200 || !r.data) {
    // 429 is expected while Claude Code is busy (shared token) and harmless (we keep the
    // last value and the tap covers active use), so don't spam the log with it.
    if (log && r.status !== 429) log.appendLine('[' + ts + '] fetch -> ' + (r.status ? 'HTTP ' + r.status : 'unreachable') + ' — keeping last values');
    return r.status;
  }
  const u = r.data;
  // THE SAME GATE AS THE TAP'S, through the same function (pctOf). This is the second wire into
  // usageCache and it read `utilization` straight off the body, so fixing the tap alone would have
  // left the identical nought coming in here whenever the tap is quiet and this fetch is what the
  // panel, the forecast and the letter are all built from
  usageCache = {
    five_hour: u.five_hour ? { used_percentage: pctOf('five_hour', u.five_hour), resets_at: isoToEpoch(u.five_hour.resets_at) } : null,
    seven_day: u.seven_day ? { used_percentage: pctOf('seven_day', u.seven_day), resets_at: isoToEpoch(u.seven_day.resets_at) } : null,
    fable: extractFable(u)
  };
  usageLoaded = true;
  if (usageCache.seven_day) weekly.sample(usageCache.seven_day.used_percentage, usageCache.seven_day.resets_at);
  const readAt = Date.now();                        // one reading, one moment: see the tap
  recap.observe(usageCache, readAt, planTier()); // BEFORE the next line: see the tap's own copy
  forecast.observe(usageCache, readAt);       // the same reading, as a pace (forecast.js)
  if (log) log.appendLine('[' + ts + '] fetch -> 200  session=' + (u.five_hour ? u.five_hour.utilization + '%' : '–') + '  weekly=' + (u.seven_day ? u.seven_day.utilization + '%' : '–'));
  saveUsage();
  push();
  return 200;
}

// context window %: input + cache tokens of the latest message.
// Window tier is a property of the SESSION, not the message: judge by the session's
// peak context (sessMax), so a 1M session that dips under 200k after compaction
// doesn't get misread as a nearly-full 200k window.
function contextPct(last) {
  if (!last) return null;
  const used = (last.input || 0) + (last.cache_read || 0) + (last.cache_creation || 0);
  const win = Math.max(used, last.sessMax || 0) > 200000 ? 1000000 : 200000;
  return { used_percentage: Math.min(100, Math.round(used / win * 100)), window: win };
}

function xpSummary() {
  const out = {};
  if (xpState) for (const n in xpState.agents) {
    const a = xpState.agents[n];
    out[n] = { xp: a.xp, level: xpLevel(a.xp), runs: a.runs, tokens: a.tokens, ms: a.ms || 0 };
  }
  return out;
}

// Why a diagnostic and not another guess: the report is "XP rises, nobody walks in", which is
// exactly what a failed workspace match looks like, and a first fix (path encoding) did not
// change it. Showing what the match actually saw beats theorising about a machine this session
// cannot reach.
//
// Printing only the first scan was itself a defect. Activation almost always happens BEFORE the
// day's first agent runs, so the single line printed read calls=0, and that cannot tell "never
// invoked" from "invoked and dropped by the scope test", the only question this exists to
// answer. It now prints whenever that verdict changes, which is a handful of lines a session.
//
// The verdict is computeAgentActivity's, not this function's. Counting it here as well is how a
// log and a screen end up disagreeing on the night a day rolls over, and this log is the tool for
// chasing exactly that fault.
//
// `from` is the other half. The readdir below lists what exists under projects/; `from` lists
// the folders the invocations actually came from, and that is the exact string the encoded
// workspace has to equal. Without it the log printed everything except the comparison.
let scopeState = '', scopeWs = null;
function logScope(wsPaths, calls, scope) {
  if (!log || !scope) return;
  const wsSig = wsPaths.join('|');
  if (wsSig !== scopeWs) { scopeWs = wsSig; scopeState = ''; } // folders changed: say it all again
  if (scope.verdict === scopeState) return; // quiet unless the verdict itself moved
  const first = !scopeState;
  scopeState = scope.verdict;
  if (first) {
    let folders = [];
    try { folders = fs.readdirSync(claudePaths.projects); } catch (e) { folders = ['<unreadable>']; }
    log.appendLine('[scope] platform=' + process.platform + ' sep=' + JSON.stringify(path.sep));
    log.appendLine('[scope] workspace=' + JSON.stringify(wsPaths));
    log.appendLine('[scope] encoded=' + JSON.stringify(wsPaths.map((w) => w.replace(PATH_SEP_RE, '-'))));
    log.appendLine('[scope] projectsDir=' + claudePaths.projects + ' (from ' + claudedir.SOURCE_LABEL[claudePaths.source] + ')');
    log.appendLine('[scope] folders(' + folders.length + ')=' + JSON.stringify(folders.slice(0, 40)));
  }
  const from = {};
  for (const c of calls) { if (c.today !== false) from[c.dir || '?'] = (from[c.dir || '?'] || 0) + 1; }
  log.appendLine('[scope] ' + scope.verdict + ' calls=' + scope.calls + ' inProj=' + scope.matched
    + (scope.all ? ' scope=all' : '')
    + ' from=' + JSON.stringify(Object.keys(from).map((d) => d + ' x' + from[d])));
}

// ===========================================================================
// DECEMBER'S SNOW, AND THE HOST OWNS THE MONTH.
//
// WHY THE HOST AND NOT THE PANEL. The rule of this product is that the host decides and the webview
// draws, and a month is a decision: a panel that read `new Date()` for itself would be judging, and
// two windows open side by side would each judge separately and disagree. Two things fall out of
// keeping it here and neither had to be built. NO NEW TIMER: the push loop already runs every ten
// seconds, so the turn of the month arrives within ten seconds of midnight without anything being
// scheduled. And two windows agree, because there is one answer rather than two readings.
//
// IT USED TO CARRY A DEPTH AS WELL, integrated against the clock and melted by the drive, and the
// panel grew snow on three shelves out of it. That was taken out on 2026-12-03: the user saw it on
// a real install and said the settling looked bad. Only the month is left, which is why this is one
// line of arithmetic and no state. The falling snow stayed (styles.js).
function snowNow() {
  return { on: new Date().getMonth() === 11 };   // December, in the reader's own timezone
}

function collect() {
  const wsPaths = activeProjectPaths();
  const tokens = readTokens(wsPaths);
  // XP accrues the moment a completed run shows up in today's transcripts
  for (const c of tokens.agentCalls) {
    const r = tokens.agentResults[c.id];
    if (r) awardXp(c.agent, c.id, r.tokens || 0, r.durMs || 0);
  }
  saveXp();
  pruneAgentDismissed(Date.now()); // before the activity pass, so an expired sweep stops hiding on the same tick
  const activity = computeAgentActivity(tokens.agentCalls, tokens.agentResults, agentDismissed, agentScopeAll());
  logScope(wsPaths, tokens.agentCalls, activity.scope); // the log reads the pass's verdict, never its own
  // Context reflects THIS workspace's most recent turn; fall back to the global
  // latest only when no workspace transcript is found (e.g. no folder open).
  const cp = contextPct(tokens.lastProj || tokens.last);
  // HOW HARD THIS MACHINE IS BEING WORKED, read once. December's weather used to melt against this
  // same figure and shared the read for that reason; now the crab is the only thing that reads it
  const dr = drive.of(tokens.recent, Date.now(), planTier());
  return {
    fh: usageCache ? usageCache.five_hour : null,
    sd: usageCache ? usageCache.seven_day : null,
    fable: usageCache ? usageCache.fable : null,
    ctx: cp,
    // WHEN THE NEARER LIMIT FILLS, judged here and drawn there. null almost always, because the
    // window reopening first is the ordinary case and a line that says "you are fine" every ten
    // seconds is a line nobody reads (forecast.js). The panel gets the finished sentence: a page
    // that worked out its own dates would be the second answer to this question
    wall: forecast.wall(usageCache, Date.now()),
    usageLoading: !usageLoaded,
    today: tokens.today,
    last: tokens.last,
    // today's first message. The panel's Active tile reads the five-hour window's elapsed part,
    // which an account with no window has none of; this and last.t are what it falls back to
    firstT: tokens.firstT || 0,
    count: tokens.count,
    refreshedAt: Date.now(),
    usageAt: (usageCache ? lastUsageAt : 0),
    avg: (tokens.count > 0) ? (((tokens.today.input || 0) + (tokens.today.output || 0) + (tokens.today.cache_creation || 0) + (tokens.today.cache_read || 0)) / tokens.count) : 0,
    peak: tokens.peak,
    // HOW HARD THIS MACHINE IS BEING WORKED RIGHT NOW, and the only thing the crab reads (drive.js).
    // 1.0 is working at exactly the pace the week allows. It is a figure about the last hour of
    // replies, not about a limit: every limit on this panel keeps the place it already had, and the
    // crab is the one reader that stopped being about them
    drive: dr,
    // whether it is December, which is the whole of what the host knows about the weather
    snow: snowNow(),
    agents: readAgents().map((a) => ({ name: a.name, model: a.model, description: a.description })),
    agentActivity: activity,
    nicknames: agentNicknames,
    roles: agentRoles,
    appearance: agentAppearance,
    hidden: agentHidden,
    favGames: gameFavorites,
    xp: xpSummary(),
    credits: syncCredits(tokens),
    // WHAT THE SHOP HAS SOLD AND WHICH CRAB IS IN WHICH SCENE, on every push. The panel has to be
    // able to draw the right crab without the shop ever having been opened, and a purchase or a
    // change made in another window has to reach this one: both of those are this field
    // (shop.js, push)
    shop: shopHandler.pushed(),
    // WHETHER THE HEADER OFFERS THE CHRISTMAS GIFT, decided here on every push (gift.js). After
    // 2027-01-01 this is false for everyone, which is what takes the box away by itself
    gift: giftHandler.pushed()
  };
}

function renderStatusBar(data) {
  lastStatusData = data;
  const mode = vscode.workspace.getConfiguration('claudeUsage').get('statusBar.show', 'session+weekly');
  if (mode === 'off') { statusItem.hide(); return; }
  const showSession = mode === 'session' || mode === 'session+weekly';
  // THIS ACCOUNT HAS NO FIVE-HOUR WINDOW (an authenticated Ultra). `session` mode then had nothing
  // to print, and an empty segment list below reads "Claude usage: loading…" for ever. A status bar
  // claiming to be fetching something when there is nothing to fetch. The render falls through to
  // the week; the setting itself is not rewritten, because the account is what changed, not the wish
  const noWindow = data.fh == null && data.sd != null;
  const showWeekly = mode === 'weekly' || mode === 'session+weekly' || (noWindow && mode === 'session');
  const segs = [];
  const tip = [];
  let worst = 0;
  if (showSession && data.fh && data.fh.used_percentage != null) {
    const p = Math.round(data.fh.used_percentage);
    worst = Math.max(worst, p);
    segs.push(`5h ${p}%`);
    const cd = fmtCountdown(data.fh.resets_at);
    tip.push(`Session (5h): ${p}%${cd ? ' · resets ' + cd : ''}`);
  }
  if (showWeekly && data.sd && data.sd.used_percentage != null) {
    const p = Math.round(data.sd.used_percentage);
    worst = Math.max(worst, p);
    segs.push(`wk ${p}%`);
    const cd = fmtCountdown(data.sd.resets_at);
    tip.push(`Weekly (7d): ${p}%${cd ? ' · resets ' + cd : ''}`);
  }
  // THE WALL COMES TO THE STATUS BAR ONLY WHEN IT IS CLOSE. The bar is always on screen and it is
  // narrow, and a percentage is already sitting in it; a forecast that is two days out belongs on
  // the panel and nowhere else. Inside a day it is the thing the reader needs without looking.
  // It is NOT gated on `statusBar.show`: those settings pick which percentage to carry, and this
  // is not a percentage. An account whose nearer wall is the session's still gets told about it
  // with the bar set to `weekly`, because the wall is what the setting was never about
  // `bar`, not `near`: the segment has to say WHICH limit, because this line carries both windows
  // and the panel's line does not (forecast.js, WINDOWS)
  if (data.wall && data.wall.bar && data.wall.hours <= 24) {
    segs.push(data.wall.bar);
    tip.push(data.wall.text);
  }
  statusItem.text = segs.length ? segs.join(' · ') : 'Claude usage: loading…';
  if (worst >= 90) statusItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
  else if (worst >= 70) statusItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
  else statusItem.backgroundColor = undefined;
  tip.push('Click to open the panel');
  statusItem.tooltip = tip.join('\n');
  statusItem.show();
}

const { renderHtml } = require('./html');
// ...and the weekly letter's page, which is an editor TAB rather than this view (see openLetter)
const { renderLetter } = require('./letter');

class UsageViewProvider {
  constructor(extensionUri) { this.extensionUri = extensionUri; this.view = null; }
  resolveWebviewView(view) {
    this.view = view;
    this.ready = false;
    this.weeklyShown = false; // a new page starts with Details closed
    view.webview.options = { enableScripts: true, localResourceRoots: [this.extensionUri] };
    view.webview.html = this.html(view.webview);
    view.webview.onDidReceiveMessage((m) => {
      if (!m) return;
      if (m.type === 'ready') {
        this.ready = true;
        push();
        if (weeklyOpenPending) { weeklyOpenPending = false; view.webview.postMessage({ type: 'openWeekly' }); }
      }
      else if (m.type === 'weeklyOpen') { this.weeklyShown = true; this.sendWeekly(); }
      else if (m.type === 'weeklyClose') this.weeklyShown = false;
      else if (m.type === 'teamShare') {
        setTeamShare(!!m.on, m.on ? (m.name || '') : null)
          .catch((e) => { if (log) log.appendLine('[team] could not save the choice: ' + (e && e.message)); })
          .then(() => this.sendWeekly());
      }
      // every game answers on its own message type, straight from the register
      else if (gameHandlers[m.type]) gameHandlers[m.type].handle(m);
      // ...and the shop answers on its own, because it is not a game (see the shop block above)
      else if (m.type === 'shop') shopHandler.handle(m);
      else if (m.type === 'login') vscode.commands.executeCommand('claudeUsage.login');
      // THE HEADER'S BUBBLE, and it names no letter: which one is waiting is the host's answer
      // (recap.page), so the press is a request to open the letter rather than an instruction
      // about which. Called directly rather than through the command, because the command is a
      // second name for this function and not a second behaviour
      else if (m.type === 'openLetter') openLetter();
      // ...and the Christmas gift in the same bubble. The press carries nothing: whether there is a
      // gift to open and what it pays are the host's (gift.js), and the reply says what landed
      else if (m.type === 'openGift') giftHandler.open();
      else if (m.type === 'giftMail') openGiftMail();
      else if (m.type === 'setConfig' && m.key) {
        vscode.workspace.getConfiguration('claudeUsage').update(m.key, m.value, vscode.ConfigurationTarget.Global)
          .then(function () { push(); }, function (e) { if (log) log.appendLine('[settings] ' + m.key + ' not written: ' + (e && e.message)); });
      }
      else if (m.type === 'dismissBurn') { lastSeenT = Date.now(); if (extContext) extContext.globalState.update('burnSeenT', lastSeenT); push(); }
      else if (m.type === 'setNickname' && m.name) {
        const nick = (m.nick || '').trim().slice(0, 24);
        if (nick && nick !== m.name) agentNicknames[m.name] = nick; else delete agentNicknames[m.name];
        if (extContext) extContext.globalState.update('agentNicknamesV1', agentNicknames);
        push();
      }
      else if (m.type === 'setRole' && m.name) {
        const role = (m.role || '').trim().slice(0, 24);
        if (role && role !== m.name) agentRoles[m.name] = role; else delete agentRoles[m.name];
        if (extContext) extContext.globalState.update('agentRolesV1', agentRoles);
        push();
      }
      else if (m.type === 'setHidden' && m.name) {
        // display-only: a hidden agent still runs as usual, it just stays out of
        // the roster, the room, and the collapsed strip until restored
        if (m.hidden) agentHidden[m.name] = 1; else delete agentHidden[m.name];
        // workspaceState, not globalState: nickname/appearance/XP say who an agent IS and
        // travel with it, but hiding is a statement about THIS project's roster. Kept global
        // it followed you into unrelated folders and emptied their Crew.
        if (extContext) extContext.workspaceState.update('agentHiddenV1', agentHidden);
        push();
      }
      // Sweep ONE waiting invocation off the Agents tab. This clears a row and nothing else: the
      // extension has no hooks, so it cannot and must not touch the agent itself.
      //
      // The host decides, the webview only asks. A key is taken only while that invocation is
      // actually showing as 'stuck' in the data this window last pushed, which is what keeps a
      // healthy run from being swept by a stale page or a stray click: the webview cannot name a
      // row that is not waiting. The call's own time is read from that instance rather than taken
      // from the message, so the record's lifespan is the host's number, not the page's.
      else if (m.type === 'dismissAgentRun' && m.key) {
        const inst = (((lastStatusData || {}).agentActivity || {}).instances || []).find((s) => s.key === m.key);
        if (inst && inst.state === 'stuck' && inst.since > 0) {
          agentDismissed[m.key] = inst.since;
          if (extContext) extContext.globalState.update('agentDismissedV1', agentDismissed);
        } else if (log) log.appendLine('[agents] not swept, it is not waiting on a result: ' + m.key);
        push();
      }
      // A star on a list row. globalState, so both windows show one set of favourites: the write is
      // broadcast and push() redraws every webview, which is also why the row does not move until
      // the answer comes back. An id no game claims is dropped rather than stored for ever
      else if (m.type === 'favGame' && m.id && registry.BY_ID[m.id]) {
        if (m.on) gameFavorites[m.id] = 1; else delete gameFavorites[m.id];
        if (extContext) extContext.globalState.update('gameFavoritesV1', gameFavorites);
        push();
      }
      // THE SCENE'S DRAWING. The host refuses, not the screen: a drawing nobody bought cannot be
      // worn however the press was made, and a key that does not belong to that scene is not a
      // key at all. Both answers come from shop.js, which is also what the push is composed with,
      // so the refusal and the drawing cannot disagree.
      // No reply: the data push is what says which drawing is worn, here as for the panel's own
      // crab, and a second channel for it would be a second answer
      else if (m.type === 'mascotSlot' && typeof m.slot === 'string') {
        const key = typeof m.key === 'string' ? m.key : '';
        const why = shop.whyNotWear(shopHandler.owned(), m.slot, key);
        if (why) logLine('[mascot] ' + m.slot + ' <- ' + key + ': ' + why);
        else if (mascotSlots[m.slot] !== key) {
          mascotSlots = Object.assign({}, mascotSlots, { [m.slot]: key });
          if (extContext) extContext.globalState.update('mascotSlotsV1', mascotSlots);
          push();
        }
      }
      // WHETHER A DRAWING WITH NO SCENE IS IN PLAY. The same preference object, a different shape
      // in it (a list, under a key that may not be a scene's: shop.js asserts that at load), and
      // the same two rules: the host refuses, and the data push is the only thing that says what
      // the state now is. `on` is the state the window WANTS rather than "the other one", so two
      // windows pressing at once settle on a value instead of flipping past each other.
      else if (m.type === 'mascotPool' && typeof m.key === 'string') {
        const why = shop.whyNotPool(shopHandler.owned(), m.key);
        if (why) logLine('[mascot] pool ' + m.key + ': ' + why);
        else {
          const next = shop.poolAfter(shopHandler.owned(), mascotSlots, m.key, m.on !== false);
          if (next) {
            mascotSlots = Object.assign({}, mascotSlots, { [shop.POOL_ID]: next });
            if (extContext) extContext.globalState.update('mascotSlotsV1', mascotSlots);
            push();
          }
        }
      }
      // WHICH THEME THE PANEL WEARS. The same preference object as the scenes and the pool, under
      // a key shop.js asserts is neither (THEME_ID), and the same two rules: the HOST refuses, so
      // a theme nobody bought cannot be worn however the press was made, and the data push is the
      // only thing that says what is worn now. No reply, for the reason mascotSlot has none.
      // IT IS A VALUE AND NOT A TOGGLE, which matters here as it does for the pool: the window
      // says which theme it wants, so two windows pressing at the same moment land on one of the
      // two rather than flipping past each other.
      // THE WRITE ITSELF GOES THROUGH wearTheme, which is the other way a theme gets worn (the
      // shop's own settle, on a purchase). This block had its own copy of the two lines, and the
      // day wearTheme grew a third thing to do -- re-serving an open letter tab, which holds a
      // theme's stylesheet as a document and not as a class -- a press on the shelf would have
      // done two thirds of it. The guard stays out here because `push` belongs to the press
      else if (m.type === 'panelTheme' && typeof m.id === 'string') {
        const why = shop.whyNotTheme(shopHandler.owned(), m.id);
        if (why) logLine('[theme] ' + m.id + ': ' + why);
        else if (mascotSlots[shop.THEME_ID] !== m.id) {
          wearTheme(m.id);
          push();
        }
      }
      // WHICH APPEARANCE AN AGENT WEARS. A preference again, beside the nicknames, and the same two
      // rules the three above keep: the HOST refuses, so an appearance nobody bought cannot be worn
      // however the press was made, and the data push is what says what is locked (shop.js,
      // whyNotNpc and npcLocked). Forty-six of the fifty are free and `whyNotNpc` says yes to every
      // one of them, so this is in the way of exactly four keys
      else if (m.type === 'setAppearance' && m.name) {
        const why = m.appearance ? shop.whyNotNpc(shopHandler.owned(), m.appearance) : null;
        if (why) logLine('[crew] ' + m.name + ' <- ' + m.appearance + ': ' + why);
        else {
          wearAppearance(m.name, m.appearance);
          push();
        }
      }
      // Global, not workspace: the person clicking this has just been told their launch path and
      // their open folder do not line up, and that is a property of how they work, not of one repo.
      else if (m.type === 'setAgentScope') {
        // no push on success: onDidChangeConfiguration already does one, and it covers the person
        // who edits settings.json by hand too. Pushing from both ran the whole collect() twice
        vscode.workspace.getConfiguration('claudeUsage').update('agents.scope', m.all ? 'all' : 'workspace', vscode.ConfigurationTarget.Global)
          .then(undefined, (e) => logLine('[scope] could not write claudeUsage.agents.scope: ' + (e && e.message)));
      }
      else if (m.type === 'setModel' && m.name && m.model) {
        const a = readAgents().find((x) => x.name === m.name);
        if (a && a.file) {
          try { writeAgentModel(a.file, m.model); }
          catch (e) { if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] setModel failed: ' + (e && e.message)); }
        }
        push();
      }
    });
    view.onDidChangeVisibility(() => {
      if (view.visible && Date.now() - lastFetch > 300000) refreshUsage();
    });
    push();
  }
  // This PC's week for the Details page: drawn at once, again when the account's rows come back
  sendWeekly() {
    const sd = usageCache ? usageCache.seven_day : null;
    weekly.report(sd, Date.now(), readPlanTier()).then(async (r) => {
      const cfg = teamCfg();
      r.teamCfg = { on: cfg.on, account: !!cfg.key, name: cfg.name };
      // the page first, then the team rows when the server answers (up to a few seconds)
      if (this.view) this.view.webview.postMessage({ type: 'weekly', data: r });
      if (!cfg.on || !cfg.key) return;
      const res = await teamSync();
      r.team = res && res.ok ? team.split(res.summary, cfg.pcId, r.plan.rate, r.plan.pct, r.plan.share) : { error: res ? res.error : 'off' };
      if (this.view) this.view.webview.postMessage({ type: 'weekly', data: r });
    }).catch((e) => { if (log) log.appendLine('[weekly] report failed: ' + (e && e.message)); });
  }
  post(data) {
    if (this.view) { try { this.view.webview.postMessage({ type: 'data', data }); } catch (e) { /* ignore */ } }
  }
  html(webview) {
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'webview.js'));
    // The header crab wears the winter hat (1.46.0) and the dealer on the felt does not: this is
    // the header's own picture, and `ui.crab` further down is the one the games ask for by
    // CUC.crab(). They were already two separate reads of the same file, which is the only reason
    // the header could change alone -- .bj-crab sizes its img by WIDTH with height:auto, so the
    // same swap there would have grown the dealer 12.7px upward into the felt in two games.
    const crabUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'crab-winter.png'));
    const mascotIdleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-idle.png'));
    const mascotStunnedUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-stunned.png'));
    // the activity axis: which drawing the step picks depends on whether anything is being answered
    // right now (webview.js, MASCOT_ART)
    const mascotCodingUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-coding.png'));
    const mascotFloatUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-float.png'));
    // the one that belongs to no scene at all (shop.js, POOL)
    const mascotBlackholeUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-blackhole.png'));
    // 1.57.0: the two desk drawings left (the owner threw them out) and four of the owner's GIFs came
    // in. The working and burning scenes fall back to the snowball and the dozing laptop, and the
    // merry stocking is in the pool (shop.js, SLOTS and POOL). The sleeping and digging Claude and
    // the first stocking were served here too, until 1.58.2 withdrew them from everybody (shop.js,
    // RETIRED) and their pictures left the extension
    const mascotSnowballUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-snowball.png'));
    const mascotDozingUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-dozing.png'));
    const mascotMerryUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-merry.png'));
    // 1.60.0: the quiet scene's second drawing, the owner's fish-bun Claude (shop.js, ITEMS)
    const mascotFishbunUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-fishbun.png'));
    // THE CHRISTMAS GIFT OF 2026: the opening's script, and the first frames of the two Claudes on
    // its letter for a reader without motion (gift.js, giftscene.js). Goes with the event
    const giftSceneUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'giftscene.js'));
    const mascotMerryStillUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-merry-still.png'));
    const mascotSnowballStillUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'mascot-snowball-still.png'));
    // The shop's door of the crossroads (html.js, #panelCross). The other doors' pictures come
    // with the doors themselves, below: the shop is not a game, so its door is the one the register
    // does not own (docs/shop-spec.md, section 4-5). Since 1.60.0 it is the owner's market-stall
    // Claude, an APNG, and its first frame for a reader without motion (html.js, crossDoor)
    const heroShopUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'hero-stall.png'));
    const heroShopStillUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'hero-stall-still.png'));
    const roomMinecraftUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'room-minecraft.png'));
    const spriteUri = (n) => webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, n)).toString();
    // The register draws the list and every panel heading. The tiles are 96px art drawn at 48, so
    // they live in the published root (media/** is not published), and games/** has to be published
    // too or the panels have no script (see .vscodeignore)
    const gameList = registry.view(spriteUri, (k) => IC[k]);
    const gameScripts = registry.panels().map(spriteUri);
    // ...and the doors the register owns: one per area that has a game behind it, each with its
    // own picture out of the published root (games/registry.js's `doors`)
    const doors = registry.doors(spriteUri);
    // THE PANEL THEME, in two pieces, and both of them are data rather than a name. `theme` is the
    // one the reader is wearing, which is what was bought and what was chosen read together in the
    // one place that answers that question (shop.js, wornTheme); it is on the first paint so a
    // bought theme does not flash the default card every time the sidebar opens.
    // `themeVars` is each theme's PICTURES resolved into webview URIs, which is the host's job for
    // the same reason a game's `art` is: a stylesheet cannot ask for a URI. It is empty today,
    // because every theme is still painted in CSS (themes/README.md, section 5)
    // ...and `themeOwned` is the third piece and it is the same answer read once: which themes'
    // CSS this page has to carry at all. A withdrawn theme nobody bought can never be bought
    // (shop.js, whyNot refuses it), so it can never be needed either, and leaving it out is 35KB
    // of <style> that no reader on the free theme was ever going to render
    const themeOwned = shopHandler.owned();
    const theme = shop.wornTheme(themeOwned, mascotSlots);
    const themeVars = themes.artCss(spriteUri, themeOwned);
    // sprites resolve to embedded base64 (data URI); room images stay as file URIs (own assets)
    const spriteSrc = (n) => spriteData[n] || spriteUri(n);
    const npcs = buildNpcCatalog(spriteSrc, path.join(this.extensionUri.fsPath, 'sprite-bbox.json'));
    // each room theme: image(s) + walker entry/desk spots (normalized 0..1 of the square image)
    // entry/desk are the walker's FEET, normalized 0..1 of the wide vignette
    const rooms = {
      cave: { name: 'Blocky Cave', dark: spriteUri('room-minecraft.png'), light: spriteUri('room-minecraft-light.png'), entry: [0.22, 0.97], desk: [0.42, 0.90] },
      backrooms: { name: 'Backrooms', dark: spriteUri('room-backrooms.png'), entry: [0.10, 0.86], desk: [0.30, 0.93] },
      liminal: { name: 'Liminal Office', dark: spriteUri('room-liminal.png'), entry: [0.12, 0.82], desk: [0.46, 0.95] },
      rootwood: { name: 'Rootwood Cabin', dark: spriteUri('room-rootwood.png'), entry: [0.28, 0.95], desk: [0.36, 0.75] },
      pocketden: { name: 'Pocket Den', dark: spriteUri('room-pocketden.png'), entry: [0.72, 0.58], desk: [0.32, 0.62] },
      office: { name: 'Corner Office', dark: spriteUri('room-office.png'), entry: [0.14, 0.72], desk: [0.38, 0.92] },
      cell: { name: 'Cell Block', dark: spriteUri('room-cell.png'), entry: [0.14, 0.80], desk: [0.60, 0.92] },
      neon: { name: 'Neon Loft', dark: spriteUri('room-neon.png'), entry: [0.88, 0.78], desk: [0.42, 0.93] },
      coral: { name: 'Coral Vault', dark: spriteUri('room-coral.png'), entry: [0.16, 0.62], desk: [0.38, 0.90] },
      // the only standable ground is the tiled island; both spots sit on it, entry by the ladder
      // walkers retreat to `entry` on the way out, so it has to be solid ground too —
      // just off the island here and they walk on water while leaving
      poolrooms: { name: 'Poolrooms', dark: spriteUri('room-poolrooms.png'), entry: [0.36, 0.85], desk: [0.47, 0.80] },
      // low tables: standing spots sit on the mat/dirt beside the screen, not on the tabletop
      tatami: { name: 'Tatami Room', dark: spriteUri('room-tatami.png'), entry: [0.08, 0.70], desk: [0.26, 0.60] },
      burrow: { name: 'Lamplit Burrow', dark: spriteUri('room-burrow.png'), entry: [0.06, 0.70], desk: [0.20, 0.63] }
    };
    // small quantized still of each room for the picker grid — loading twelve full-size
    // backgrounds at once just to choose one would stall the webview
    for (const k in rooms) rooms[k].thumb = spriteUri('thumb-' + k + '.png');
    // `ui` is what a game's panel needs to build its own markup at open time: the dealer image and
    // its own row of the register (title, hint, glyph)
    // chevron draws every game's back arrow (webview.js frameHtml). It was never sent, so the arrow
    // was a button with nothing in it: 6px of padding, clickable by accident and findable by nobody,
    // on all five games at once. Esc and the games tab hid how long that had been true
    // `tag` is the shop's own heading glyph, and it travels the same way the chevron does: the shop
    // screen is drawn by the webview, so the one piece of markup it cannot build is an icon
    const assetsJson = JSON.stringify({ rooms, npcs, ui: { crab: spriteUri('crab.png'), chevron: IC.chevron, tag: IC.tag, games: gameList } })
      .replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
    return renderHtml({
      csp: webview.cspSource,
      scriptUri, crabUri,
      mascotIdleUri, mascotStunnedUri,
      mascotCodingUri, mascotFloatUri, mascotBlackholeUri,
      mascotSnowballUri, mascotDozingUri, mascotMerryUri, mascotFishbunUri,
      giftSceneUri, mascotMerryStillUri, mascotSnowballStillUri,
      doors, heroShopUri, heroShopStillUri,
      roomMinecraftUri, assetsJson, gameList, gameScripts,
      theme, themeVars, themeOwned
    });
  }
}

// ---------------------------------------------------------------------------------------------
// THE WEEKLY RECAP'S TAB
// ---------------------------------------------------------------------------------------------
// recap.js writes a letter at every weekly reset and letter.js is the page it is read on (the
// Weekly Recap, since 1.54.0; the code keeps the word letter for the record it draws). This is
// the lifetime of that page, and it is the product's first editor-tab webview: there was one
// registerWebviewViewProvider and no createWebviewPanel at all before it, so four decisions a
// sidebar view never has to make are made here. Each is written down because none of them is
// visible in the code.
//
// ONE TAB, EVER. A letter per tab would put eight weeks in the tab strip and leave closing them to
// the reader. A second press reveals the tab that is already open; the row of dates at the head of
// the page asks for another letter and the same tab redraws. `reveal` takes `false` for
// preserveFocus, because a press that opens a letter is a press that wants to read it.
//
// retainContextWhenHidden IS OFF, and that is the cheap side of a real trade. Left on, VS Code
// keeps the hidden page's DOM and its script alive for as long as the tab exists; this page has no
// live state at all (no timer, no animation, nothing streaming) and is rebuilt from globalState in
// one message, so what retaining it would buy is a scroll position and what it would cost is a
// resident webview per letter anybody ever opened. What it costs instead is below: the page is
// re-created when the tab comes back, so WHICH letter was open has to be remembered out here
// (`letterShown`) rather than in the page.
//
// THERE IS NO WebviewPanelSerializer, so a letter tab does not survive a window reload. That is a
// decision and not an omission: a serializer is a second way into the same read, with its own
// failure mode at the one moment the extension has the least state (the restore happens before
// anything has been read off disk), and what it would restore is a page that is one command press
// away. The record is on disk either way. If a reader ever asks for the tab to come back, the
// serializer is six lines and `letterShown` is already the state it would need.
let letterPanel = null;
let letterShown = null;     // which letter the open tab is showing: see retainContextWhenHidden

function letterHtml(webview) {
  // `themeOwned` decides which themes' CSS the page carries at all and `theme` is the one worn,
  // read exactly as the sidebar reads them (the one place that answers it: shop.js, wornTheme).
  // No art URIs: the three painted layers are scoped to the Usage tab and are not on this page
  const owned = shopHandler.owned();
  return renderLetter({
    csp: webview.cspSource,
    scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(extContext.extensionUri, 'letterview.js')),
    title: 'Weekly Recap',
    theme: shop.wornTheme(owned, mascotSlots),
    themeOwned: owned
  });
}

// What the page draws, and the one write a reader causes.
//
// A LETTER IS READ ONCE IT HAS BEEN PUT ON THE SCREEN, and the host is what says so: the page is
// drawn from this message, so there is nothing for the page to report back. The mark is written
// only when it moves, and the push that follows it is what takes the envelope off the header.
function sendLetter(id) {
  if (!letterPanel) return;
  const p = recap.page(id);
  if (!p) {
    const sd = usageCache ? usageCache.seven_day : null;
    const next = sd && sd.resets_at ? Number(sd.resets_at) * 1000 : null;
    const e = recap.emptyPage(next);
    letterPanel.title = e.title;
    letterShown = null;
    try { letterPanel.webview.postMessage({ type: 'empty', text: e.text }); } catch (err) { /* a closed tab */ }
    return;
  }
  letterShown = p.letter.id;
  // the tab's name is the week, because a tab strip tells two of these apart by nothing else
  letterPanel.title = p.title;
  try {
    // WHAT THE PAGE DRAWS AND NOTHING ELSE: the week's dates, the row of other weeks, and the view
    // recappage.js composed (the summary, both units of the hour grid and the lists, and the host's
    // sentences). The record itself is not sent, so the page has no number to work anything out of
    const v = p.view;
    letterPanel.webview.postMessage({
      type: 'letter', id: p.letter.id, range: p.range, nav: p.nav,
      sum: v.sum, units: v.units, blank: v.blank, note: v.note
    });
  } catch (err) { /* a closed tab */ }
  if (recap.markRead(p.letter.id)) push();
}

// The command, the header's bubble and the date row all arrive here. `id` is null for "whichever
// one you would show me", which is the newest (recap.page); the page's own date buttons name one
function openLetter(id) {
  if (letterPanel) {
    letterPanel.reveal(vscode.ViewColumn.Active, false);
    sendLetter(id != null ? id : letterShown);
    return;
  }
  letterPanel = vscode.window.createWebviewPanel('claudeUsage.letter', 'Weekly Recap',
    vscode.ViewColumn.Active,
    { enableScripts: true, localResourceRoots: [extContext.extensionUri], retainContextWhenHidden: false });
  const want = id != null ? id : null;
  letterPanel.webview.html = letterHtml(letterPanel.webview);
  letterPanel.onDidDispose(() => { letterPanel = null; letterShown = null; });
  letterPanel.webview.onDidReceiveMessage((m) => {
    if (!m) return;
    // the page asks on every load, which is also every time the tab comes back from hidden
    if (m.type === 'ready') sendLetter(letterShown != null ? letterShown : want);
    // ...and a date button asks for one by id. An id the record no longer holds falls back to the
    // newest rather than to an error: eight letters are a FIFO and a tab left open for two months
    // will ask for one that has gone (recap.page)
    else if (m.type === 'openLetter') sendLetter(m.id);
  });
}

function push() {
  const data = collect();
  data.signedIn = !!(auth && auth.isLoggedIn());
  const _cfg = vscode.workspace.getConfiguration('claudeUsage');
  data.cfg = { statusBar: _cfg.get('statusBar.show', 'session+weekly'), panelHidden: _cfg.get('panel.hidden', []), burnRate: _cfg.get('burnRate.enabled', true) };
  // HOW MANY LETTERS THERE ARE AND HOW MANY ARE UNREAD, which is two numbers and the whole of what
  // the header's bubble is told (recap.counts says why it is not the letters themselves). Zero
  // letters and zero unread are different answers: with no letter the bubble does not change by one
  // pixel from what fifty-one weeks of this panel have drawn
  data.recap = recap.counts();
  data.bars = usageBars();
  if (statusItem) renderStatusBar(data);
  if (provider) provider.post(data);
  gamesAfterPush(); // the data push carries no game state, and a market position is shared
}

// THE USAGE TAB'S TWO CHARTS (usagebars.js), off the hours weekly.js last scanned. That scan runs
// every five minutes for the weekly sheet, which is too slow for a bar that says "this hour": so a
// push that finds it older than a minute asks for another, and the scan's end pushes again. The
// scan is incremental (appended bytes only), and a push right after it finds it fresh, so this
// cannot loop. Nothing is asked before the FIRST scan: that one waits 20 seconds after activation
// on purpose (activate, weeklyFirst), and until it lands the charts are absent rather than empty.
const BARS_STALE_MS = 60 * 1000;
function usageBars() {
  const at = weekly.scannedAt();
  if (at && Date.now() - at > BARS_STALE_MS) weekly.scan().then(scheduleRefresh, () => {});
  return usagebars.compose(weekly.recentHours(Date.now()));
}

function scheduleRefresh() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(push, 200);
}

// Show the panel and open Weekly > Details in it. A panel that was never shown has no page yet, so
// the request waits for the page's 'ready'
let weeklyOpenPending = false;
function openWeeklyDetails() {
  weeklyOpenPending = true;
  vscode.commands.executeCommand('claudeUsage.view.focus').then(() => {
    if (weeklyOpenPending && provider && provider.view && provider.ready) {
      weeklyOpenPending = false;
      provider.view.webview.postMessage({ type: 'openWeekly' });
    }
  }, () => {});
}

// Ask about the account in front of the person, once. Called at activation and again whenever the
// configuration directory moves, because a second account is a second set of people and has never
// answered. Only on a PC that is signed in to Claude Code and has not turned VS Code telemetry off.
// Dismissing the question counts as no, for that account; the Details page can change it later.
let teamAskTimer = null;
function teamAsk() {
  clearTimeout(teamAskTimer);
  const key = teamCfg().key;
  if (!key) return;                            // not signed in here: nobody to ask about
  // A choice made before 1.29.0 that did not make it across is still a choice. Read again here, and
  // not only at activation, because this is the last point before the question appears and a PC that
  // has been sharing for weeks must not be asked as though it never had.
  if (shareConsent(key) === undefined) {
    const legacy = legacyShareAnswer();
    if (legacy !== undefined) {
      setShareConsent(key, legacy);
      logLine('[team] an earlier sharing choice (' + (legacy ? 'on' : 'off') + ') was still in storage, so this account is not asked again');
    }
  }
  if (shareConsent(key) !== undefined) return; // this account has already answered
  if (!(vscode.env && vscode.env.isTelemetryEnabled)) return;
  teamAskTimer = setTimeout(async () => {
    // Written before the question is shown, so a dismissed dialog is a no rather than a question
    // that comes back on the next window
    setShareConsent(key, false);
    const pick = await vscode.window.showInformationMessage(
      'Claude Usage: share this PC\'s weekly usage with the other PCs signed in to the same Claude account? '
      + 'Sent: a name you choose, your plan type, tokens and an API-price equivalent per model. Never prompts, files or projects. Off unless you agree. '
      + 'Asked once per Claude account, so a second account is off until you say so there too.',
      'Share', 'Don\'t share');
    if (pick !== 'Share') return;
    const name = await vscode.window.showInputBox({ prompt: 'Your name as the others on this account see it', placeHolder: os.hostname().slice(0, 24), validateInput: (v) => v.length > 24 ? 'Up to 24 characters' : null });
    // The directory can have moved while the question was on screen. A yes about the account that
    // was named in it must not land on whichever account is signed in now
    if (teamCfg().key !== key) {
      logLine('[team] the account changed while the question was open; the answer was not recorded');
      return;
    }
    await setTeamShare(true, name || null, key);
    teamSync().catch(() => {});
    // Sharing changes nothing on screen by itself, so say it is on and where the table is
    const go = await vscode.window.showInformationMessage('Claude Usage: sharing is on for this account. This PC is listed under Weekly > Details, next to the other PCs on this account that share.', 'Open Details');
    if (go) openWeeklyDetails();
    statsAsk(key);
  }, 30000);
}

// THE SECOND QUESTION. Asked only of an account that already shares, because there is nothing to
// count otherwise, and asked once per account like the first. Silence is no: the answer is
// written before the dialog appears, so a dismissed window leaves the figures out of the
// aggregate rather than leaving the question to come back.
//
// What it buys, and why it is worth asking for: everything this extension says about a shared
// account's weekly limit rests on how much of the limit a dollar of use costs, and that number is
// borrowed from the API price list rather than measured. Read cleanly on three accounts it came
// out 0.0319, 0.0364 and 0.0462 percent per dollar, a 1.45x spread, which is why those figures
// are bounds and not readings. Fitting a weight per token kind across many accounts replaces the
// borrowed number with a measured one, and the same fit says when Anthropic has changed it.
async function statsAsk(key) {
  if (!team.validAccountKey(key)) return;
  if (statsConsent(key) !== undefined) return;
  if (!(vscode.env && vscode.env.isTelemetryEnabled)) return;
  setStatsConsent(key, false);
  const pick = await vscode.window.showInformationMessage(
    'Claude Usage: may these same figures also be counted into published statistics? '
    + 'They would go into one aggregate, with other accounts, to measure how much of the weekly limit a token of each kind actually costs, which Anthropic does not publish. '
    + 'Nothing identifying is in it: no name, no account, no project, no prompt. '
    + 'Separate from sharing, off unless you agree, and declining changes nothing else.',
    'Count mine', 'No');
  if (pick !== 'Count mine') return;
  if (teamCfg().key !== key) {
    logLine('[team] the account changed while the statistics question was open; the answer was not recorded');
    return;
  }
  setStatsConsent(key, true);
  logLine('[team] this account\'s figures may be counted into published statistics');
}

// An account that was already sharing before this question existed has answered the first one and
// not the second, so it is asked at the next activation rather than being read as a yes
function statsAskExisting() {
  const cfg = teamCfg();
  if (cfg.on && statsConsent(cfg.key) === undefined) statsAsk(cfg.key).catch(() => {});
}

// 1.21.0 shared by a typed code: those PCs already agreed, so they move to the account group as
// they are. Then the single pre-1.29.0 answer becomes this account's answer, so nobody who turned
// sharing on loses it on the upgrade. Activation only: the answer was given while the extension was
// reading the directory it was reading then, so it belongs to the account that directory holds, and
// if no account can be read now it waits for a later activation rather than landing on another one
function teamMigrateAndAsk(context) {
  const c = vscode.workspace.getConfiguration('claudeUsage');
  const G = vscode.ConfigurationTarget.Global;
  if (team.validCode(String(c.get('team.code', '') || ''))) {
    setTeamShare(true, null).then(() => c.update('team.code', undefined, G)).catch(() => {});
    return;
  }
  moveLegacyShareConsent(context);
  teamAsk();
  // and the aggregate question for an account that was already sharing when it did not exist
  setTimeout(statsAskExisting, 90000);
}

// The answer as versions before 1.29.0 stored it. In order: the choice the extension kept, then the
// fact of having been asked (dismissing was a no), then the setting on its own for someone who only
// ever edited settings.json.
//
// These keys are no longer deleted once read. 1.29.0 deleted them as soon as it had copied the
// answer across, which is tidy right up to the moment the copy does not land: a PC that had been
// sharing for weeks asked to Share again, with nothing left in storage to say it ever had. Two small
// keys are a cheaper thing to carry than an answer that cannot be recovered, and keeping them is
// what lets teamAsk fall back on one below.
function legacyShareAnswer() {
  const gs = extContext ? extContext.globalState : null;
  if (!gs) return undefined;
  const kept = gs.get('teamShareV1');
  if (typeof kept === 'boolean') return kept;
  if (gs.get('teamAskedV1')) return false;
  return vscode.workspace.getConfiguration('claudeUsage').get('team.share', false) === true ? true : undefined;
}

function moveLegacyShareConsent(context) {
  const gs = context.globalState;
  if (gs.get(SHARE_MOVED_KEY) === true) return;
  const key = teamCfg().key;
  if (!key) return; // try again next activation
  const legacy = legacyShareAnswer();
  // The answer first, the "moved" mark second, so an interruption between them repeats a move that
  // is already a no-op rather than dropping an answer on the way
  if (legacy !== undefined && shareConsent(key) === undefined) {
    setShareConsent(key, legacy);
    logLine('[team] the sharing choice you had made is now this account\'s choice (' + (legacy ? 'on' : 'off') + '); another account is asked separately');
  } else if (legacy === undefined) {
    logLine('[team] no earlier sharing choice was found in storage, so this account is asked about it');
  }
  gs.update(SHARE_MOVED_KEY, true);
}

// --- the configuration directory ------------------------------------------------------------
// fs.watch holds the directory it was handed, not the name of a variable, so a window that keeps
// watching the old one shows nothing new after the setting changes, which looks exactly like the
// setting having been ignored. Hence one place that puts them all back.
function closeWatchers() {
  while (watchers.length) { const w = watchers.pop(); try { w.close(); } catch (e) { /* already gone */ } }
}

function installWatchers() {
  closeWatchers();
  try {
    watchers.push(fs.watch(claudePaths.dir, (ev, fn) => { if (!fn || fn === 'usage-bar.json') scheduleRefresh(); }));
  } catch (e) { /* covered by timer */ }
  try {
    // A transcript write refreshes token/request counts (real-time) AND schedules a usage
    // refresh ~7s later, in the post-turn reading lull when the window is free.
    watchers.push(fs.watch(claudePaths.projects, { recursive: true }, () => { scheduleRefresh(); scheduleTurnRefresh(); }));
  } catch (e) { /* covered by timer */ }
  // watch .claude/agents/ dirs so newly created agents appear in the Crew immediately
  // (workspace-level first, then user-level). Cold start — before the dir exists — is
  // still covered by the 10s poll.
  const dirs = (vscode.workspace.workspaceFolders || []).map((f) => path.join(f.uri.fsPath, '.claude', 'agents'));
  dirs.push(claudePaths.agents);
  dirs.forEach((dir) => { try { watchers.push(fs.watch(dir, () => scheduleRefresh())); } catch (e) { /* dir may not exist yet; timer covers it */ } });
}

// What the settings say, handed to the resolver. claudeCode.environmentVariables belongs to the
// Claude Code extension, so it is read in a try of its own: if that setting is renamed there, this
// one keeps working off our own
function resolveConfigDirNow() {
  let setting = '';
  let claudeCodeEnv = null;
  try { setting = vscode.workspace.getConfiguration('claudeUsage').get('configDir', ''); }
  catch (e) { logLine('config: claudeUsage.configDir could not be read (' + (e && e.message) + ')'); }
  try { claudeCodeEnv = vscode.workspace.getConfiguration('claudeCode').get('environmentVariables', null); }
  catch (e) { logLine('config: claudeCode.environmentVariables could not be read (' + (e && e.message) + ')'); }
  return claudedir.resolveConfigDir({ setting, claudeCodeEnv });
}

function logConfigDir() {
  logLine('config dir: ' + claudePaths.dir + ' (from ' + claudedir.SOURCE_LABEL[claudePaths.source] + ')');
  for (const n of claudePaths.notes) logLine('config dir: ' + n);
}

// The settings that feed the resolver changed. Re-point everything that reads off the directory,
// and only then: re-resolving costs a stat, re-arming the watchers and re-sweeping does not
function repointConfigDir() {
  const next = resolveConfigDirNow();
  if (foldPath(next.dir) === foldPath(claudePaths.dir)) { claudePaths = next; return; }
  claudePaths = next;
  logConfigDir();
  weekly.setProjectsDir(claudePaths.projects); // clears its per-file state as well
  for (const p in fileCache) delete fileCache[p]; // accumulators of a directory nobody reads now
  scopeLogged = false;                            // the workspace match is worth logging again
  installWatchers();
  if (creditRun) { creditRun.cancel(); creditRun = null; }
  startCreditSweep();
  teamAsk(); // a moved directory is usually a different account, and that account has not answered
  scheduleRefresh();
}

function activate(context) {
  log = vscode.window.createOutputChannel('Claude Usage');
  context.subscriptions.push(log);
  log.appendLine('[' + new Date().toLocaleTimeString() + '] Claude Usage activated — every usage fetch is logged below (open via View > Output > Claude Usage, or the refresh button).');
  // Which build this window runs and which extension host it is. Two windows on two builds share
  // one ledger, and an older one rewrites it with its own rules until it is reloaded (shop.js, the
  // block under `clean`), so a report about the shop starts by reading these lines off each window.
  // The pid tells windows apart; it is not stable across reloads and names nobody
  logLine('build ' + ((context.extension && context.extension.packageJSON.version) || '?')
    + ', extension host pid ' + process.pid);
  // A game the register could not list (a broken meta.js, a key two games claim) drops out rather
  // than taking the extension with it, so this is the only place a user can find out that it did.
  // The list is built at require time, which is before this channel exists, hence the replay here
  for (const line of registry.PROBLEMS) logLine(line);
  // ...AND THE SAME FOR A PANEL THEME, which has more riding on it than a game does. A game that
  // fails to list costs itself a row on a screen nobody has paid for. A THEME that fails to list
  // is a theme somebody may have bought: its row leaves the shelf and the key in their record
  // stops matching anything this build knows. The record keeps it (shop.js, clean) so nothing is
  // lost, but the reader is wearing the default panel with no explanation anywhere, and the
  // register's own console.error goes to the extension host log, which they never open.
  for (const line of themes.PROBLEMS) logLine(line);

  // Where Claude Code keeps its configuration. Resolved before anything reads a file out of it,
  // because the first value this module had was the environment's and the settings can override it
  claudePaths = resolveConfigDirNow();
  logConfigDir();

  // Restore last-good usage immediately so a reload never shows "loading" when we
  // have a prior value (this is what the other extensions do — show last, update later).
  extContext = context;
  lastSeenT = context.globalState.get('burnSeenT', 0); // restore burn-rate dismiss point across reloads
  agentNicknames = context.globalState.get('agentNicknamesV1', {}) || {}; // restore agent nicknames
  agentRoles = context.globalState.get('agentRolesV1', {}) || {}; // restore agent role/title aliases
  agentAppearance = context.globalState.get('agentAppearanceV1', {}) || {}; // restore appearance overrides
  // ...and which crab is in which scene. Nothing is validated here: a stored choice is read
  // against what the reader owns on every push, in one place (shop.js, wornSlots)
  mascotSlots = context.globalState.get('mascotSlotsV1', {}) || {};
  // ...except one thing, ONCE: a drawing that was sold and is free now was worn by its buyers
  // because it was bought, and the raw record (before clean() drops the free key) is the last
  // place that says who bought it (shop.js, carryFreed)
  const carried = shop.carryFreed((context.globalState.get(credits.LEDGER_KEY) || {}).shop, mascotSlots);
  if (carried) {
    logLine('shop: carried into the scene choice ' + JSON.stringify(carried));
    mascotSlots = carried;
    context.globalState.update('mascotSlotsV1', mascotSlots);
  }
  gameFavorites = context.globalState.get('gameFavoritesV1', {}) || {};     // restore the starred games
  // restore the swept invocations, then expire on the spot: after a night's reload every id in
  // there is older than the window and would otherwise sit in storage until the next sweep
  agentDismissed = context.globalState.get('agentDismissedV1', {}) || {};
  pruneAgentDismissed(Date.now());
  // display-only hides are per workspace (see setHidden). One-time migration: the old global
  // set seeds whichever workspace is open first, so the folder you set it up in keeps its
  // hides and every other folder starts clean.
  agentHidden = context.workspaceState.get('agentHiddenV1') || null;
  if (!agentHidden) {
    const legacyHidden = context.globalState.get('agentHiddenV1');
    agentHidden = legacyHidden ? Object.assign({}, legacyHidden) : {};
    context.workspaceState.update('agentHiddenV1', agentHidden);
    context.globalState.update('agentHiddenV1', undefined); // only the first workspace inherits it
  }
  // v2 adds active-time (ms) accumulation — a fresh backfill rebuilds everything from
  // the transcripts, so v1 state is simply dropped rather than migrated
  xpState = context.globalState.get('agentXpV2') || { agents: {}, seen: {}, backfilled: false };
  context.globalState.update('agentXpV1', undefined); // clear the superseded v1 blob
  if (!xpState.backfilled) backfillXp(); // one-time historical sweep → earned levels from day one
  creditStore = credits.createLedgerStore(context.globalState, {
    minIntervalMs: CREDIT_WRITE_MS,
    onError: (e) => logLine('credits: ledger write failed: ' + (e && e.message))
  });
  startCreditSweep(); // full backfill on first run, catch-up otherwise
  // ...AND WHAT WAS FREE YESTERDAY IS HANDED OVER RATHER THAN TAKEN BACK. Four of the agents'
  // appearances are on the shop's price list and each was free before it, so anybody already
  // wearing one is given it for nothing: no credit is minted and none is charged (shop.js, `grant`).
  //
  // HERE AND NOT EARLIER because it writes through the ledger store, which is the line above. It is
  // safe to run at every activation and usually writes nothing at all: a key already in the record
  // is not granted again, so the write happens on one activation per machine (shop.js, `adopt`).
  // What it is handed is whatever the reader is wearing, which is mostly the free ones, and
  // `grant` keeps only the keys the catalog has a priced row for
  try { shopHandler.adopt(Object.keys(agentAppearance).map((n) => agentAppearance[n])); }
  catch (e) { logLine('shop: the free appearances could not be handed over: ' + (e && e.message)); }
  weekly.setProjectsDir(claudePaths.projects); // it defaults to the default directory on its own
  // Weekly readings are kept so the share estimate survives reloads. The first scan reads up to
  // a gigabyte, so it waits until startup has settled and then runs in slices
  weekly.init({ load: () => context.globalState.get('weeklySamplesV1', []), save: (arr) => context.globalState.update('weeklySamplesV1', arr) });
  // The pace series, which is persisted for one reason: four points of gain take hours to collect
  // (forecast.js), and a reader who reloads the window should not have to earn them again
  forecast.init({ load: () => context.globalState.get('forecastV1', null), save: (v) => context.globalState.update('forecastV1', v) });
  // The weeks that have ended, written once each at the reset (recap.js). Two keys: the letters
  // themselves, and the one-line mark of the last weekly reading that is how a reset is noticed at
  // all. The mark is separate because the letters are an array and 8 letters FIFO is the shape the
  // page will read; a header field on an array is a shape neither side can state
  recap.init({
    letters: { load: () => context.globalState.get('recapLettersV1', []), save: (v) => context.globalState.update('recapLettersV1', v) },
    seen: { load: () => context.globalState.get('recapSeenV1', null), save: (v) => context.globalState.update('recapSeenV1', v) },
    // it writes once a week and has no screen yet, so the output channel is the only place a
    // refusal can be seen from
    log: logLine
  });
  const weeklyFirst = setTimeout(() => { weekly.scan().then(scheduleRefresh, () => {}); }, 20000); // the charts appear when it lands (usageBars)
  const weeklyTimer = setInterval(() => { weekly.scan().catch(() => {}); }, 5 * 60 * 1000);
  teamMigrateAndAsk(context);
  // Team rows stay current for the others even when nobody here opens the page; an open Details
  // page is drawn again with the new rows
  const teamTimer = setInterval(() => {
    if (provider && provider.view && provider.view.visible && provider.weeklyShown) provider.sendWeekly();
    else teamSync().catch(() => {});
  }, 5 * 60 * 1000);
  const teamFirst = setTimeout(() => { teamSync().catch(() => {}); }, 60000);
  context.subscriptions.push({ dispose: () => { clearTimeout(weeklyFirst); clearInterval(weeklyTimer); clearInterval(teamTimer); clearTimeout(teamFirst); clearTimeout(teamAskTimer); } });
  context.subscriptions.push({ dispose: () => { if (creditRun) creditRun.cancel(); } });
  try {
    const saved = context.globalState.get('usageCacheV1');
    if (saved && saved.value && (saved.value.five_hour || saved.value.seven_day)) {
      usageCache = saved.value;
      usageLoaded = true;
      // the age comes back with the value, or stays unknown: see restoredUsageAt
      lastUsageAt = restoredUsageAt(saved, Date.now());
      log.appendLine('[' + new Date().toLocaleTimeString() + '] restored last-good usage: session=' + (saved.value.five_hour ? Math.round(saved.value.five_hour.used_percentage) + '%' : '–') + ' weekly=' + (saved.value.seven_day ? Math.round(saved.value.seven_day.used_percentage) + '%' : '–')
        + (lastUsageAt ? ', read ' + Math.round((Date.now() - lastUsageAt) / 1000) + 's ago' : ', read at an unknown time'));
      if (saved.at && !lastUsageAt) logLine('[usage] the restored reading is stamped ' + new Date(Number(saved.at)).toISOString() + ', which this window cannot place (a clock change, or another machine): the panel will treat it as stale until a fresh answer arrives');
    }
  } catch (e) { /* ignore */ }

  // Primary source: ride Claude Code's own usage responses (no own calls, no 429).
  // Our own fetch is only a fallback for when the tap has been quiet for a while.
  setupUsageTap(context);

  // Optional own-token sign-in (own rate-limit budget → live session %). Never forced.
  auth = new AuthManager(context.secrets, log);
  auth.initialize().then((ok) => {
    if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] auth: ' + (ok ? 'signed in (own token — session % updates live)' : 'not signed in (Claude Code token fallback; click the sign-in button for live session %)'));
    vscode.commands.executeCommand('setContext', 'claudeUsage.signedIn', ok);
    if (ok) refreshUsage();
  });

  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusItem.name = 'Claude Usage';
  statusItem.command = 'claudeUsage.view.focus';
  context.subscriptions.push(statusItem);

  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration((e) => {
    if (e.affectsConfiguration('claudeUsage.statusBar') && lastStatusData) renderStatusBar(lastStatusData);
    // the configuration directory can move while the window is open: our own setting, or the
    // Claude Code extension's environment variables, which is where someone running a second
    // account from a VS Code profile usually sets it
    if (e.affectsConfiguration('claudeUsage.configDir') || e.affectsConfiguration('claudeCode.environmentVariables')) repointConfigDir();
    // the room's population changes with this one, so redraw now rather than on the next 10s tick
    if (e.affectsConfiguration('claudeUsage.agents.scope')) push();
    // someone turned sharing on or off in the settings themselves: that is the choice now, and it
    // is a choice about the account signed in here, which is the only group this PC could join
    if (e.affectsConfiguration('claudeUsage.team.share')) {
      const on = vscode.workspace.getConfiguration('claudeUsage').get('team.share', false) === true;
      if (!setShareConsent(teamCfg().key, on)) logLine('[team] claudeUsage.team.share was changed, but no Claude account can be read here, so there is no group to join');
    }
  }));

  provider = new UsageViewProvider(context.extensionUri);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider('claudeUsage.view', provider));

  push();

  installWatchers();
  context.subscriptions.push({ dispose: closeWatchers });

  timer = setInterval(push, 10000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });

  // live session/weekly limits from the usage endpoint.
  // Poll gently (every 5 min once loaded) and back off on failure so we never hammer the
  // endpoint or trip its rate limit. Session/weekly windows change slowly, so 5 min is plenty.
  const usageLoop = () => {
    // The endpoint only lets a token through about once every few minutes, so polling
    // faster just wastes calls on silent 429s. Poll ~every 2 min; whichever get through keep
    // the panel current, the tap adds Claude Code's own checks, and /usage or the refresh
    // button pulls instantly. Skip a cycle if a tapped value just arrived.
    if (Date.now() - lastTapAt < 110000) {
      usageTimer = setTimeout(usageLoop, 110000);
      return;
    }
    refreshUsage().then((status) => {
      // Signed in (own budget) → poll every 60s, it succeeds. Shared token → 2 min on success,
      // 30s retry on 429 to grab the window when it frees.
      const signedIn = auth && auth.isLoggedIn();
      usageTimer = setTimeout(usageLoop, status === 200 ? (signedIn ? 60000 : 120000) : 30000);
    }, () => {
      usageTimer = setTimeout(usageLoop, 30000);
    });
  };
  usageLoop();
  context.subscriptions.push({ dispose: () => clearTimeout(usageTimer) });

  // refresh when the window regains focus (e.g. after sleep/wake), throttled to 5 min so
  // focus churn during active use can't burst the endpoint's short rate limit
  context.subscriptions.push(vscode.window.onDidChangeWindowState((e) => {
    if (e.focused && Date.now() - lastFetch > 300000) refreshUsage();
  }));

  // manual refresh (panel title button + command palette) — forces a fetch, ignores throttle
  context.subscriptions.push(vscode.commands.registerCommand('claudeUsage.openSettings', () => {
    if (provider && provider.view) provider.view.webview.postMessage({ type: 'openSettings' });
  }));

  context.subscriptions.push(vscode.commands.registerCommand('claudeUsage.refresh', async () => {
    if (log) log.show(true);
    const tapAge = Date.now() - lastTapAt;
    // Only short-circuit if Claude Code's own reading just arrived; otherwise the button
    // should actually try to pull a current value.
    if (usageLoaded && tapAge < 45000) {
      const secs = Math.round(tapAge / 1000);
      if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] refresh: already up to date (from Claude Code ' + secs + 's ago). Type /usage in the terminal to force a fresh reading.');
      push();
      vscode.window.setStatusBarMessage('Claude usage up to date (' + secs + 's ago)', 3000);
      return;
    }
    if (log) log.appendLine('[' + new Date().toLocaleTimeString() + '] manual refresh — tap has been quiet, trying a direct fetch');
    const status = await refreshUsage();
    if (status === 200) {
      vscode.window.setStatusBarMessage('Claude usage refreshed', 2500);
    } else if (status === 429) {
      vscode.window.showInformationMessage('Claude Code was busy, so the direct refresh was rate-limited. The panel keeps updating from Claude Code\'s own usage checks; last value kept.');
    } else {
      vscode.window.showWarningMessage('Could not reach the Claude usage endpoint. Showing the last known values.');
    }
  }));

  // sign in with our own token (own budget → live session %). Logs every step.
  context.subscriptions.push(vscode.commands.registerCommand('claudeUsage.login', async () => {
    if (log) log.show(true);
    const ok = await auth.login();
    vscode.commands.executeCommand('setContext', 'claudeUsage.signedIn', ok);
    if (ok) {
      vscode.window.setStatusBarMessage('Claude Usage: signed in — session % is now live', 4000);
      refreshUsage();
    } else {
      vscode.window.showWarningMessage('Claude Usage: sign-in did not complete. Open the Claude Usage output to see where it stopped.');
    }
  }));
  // The fifth command, and the only way to a letter that has already been read: the header's
  // bubble goes back to a heart once a letter has been opened (that is the design's own rule -- a
  // mark that stays is a mark nobody sees), so the way back has to be somewhere that does not
  // depend on a mark. It opens the newest letter, and with no letter at all it opens the tab and
  // says so: a command that answered nothing would be indistinguishable from one that is broken.
  context.subscriptions.push(vscode.commands.registerCommand('claudeUsage.openLetter', () => {
    openLetter();
  }));
  // ...AND THE TAB IT OPENS IS DISPOSED WITH THE EXTENSION. A webview panel is the extension's own
  // object and nothing else closes it, so without this an unload (an update, a disable, a reload)
  // leaves a letter tab standing with no host behind it. It is registered once and closes whichever
  // panel is open at the time, rather than pushing the panel itself on every openLetter: that
  // pushes a dead entry per open and this list is never swept
  context.subscriptions.push({ dispose: () => { if (letterPanel) letterPanel.dispose(); } });
  context.subscriptions.push(vscode.commands.registerCommand('claudeUsage.logout', async () => {
    await auth.logout();
    vscode.commands.executeCommand('setContext', 'claudeUsage.signedIn', false);
    vscode.window.setStatusBarMessage('Claude Usage: signed out', 3000);
  }));
}

// One last forced write: the bank cannot be re-counted from transcripts, so if another window's
// stale copy has overwritten storage since this window's last write, this puts it back
function deactivate() {
  if (creditStore) creditStore.record(null, true);
}

module.exports = { activate, deactivate };
if (process.env.CUC_TEST) module.exports._test = {
  readTokens, parseLinesInto, freshAcc, collect, computeAgentActivity, parseSubUsage, contextPct,
  // the status bar, given a reading rather than the machine's own: what it prints for an account
  // with no five-hour window is not derivable from the panel's code
  renderStatusBar,
  // the pace series, so a test can feed readings at chosen moments and read the sentence back
  forecast,
  // THE TAP'S OWN DOOR, so a test can force a weekly reset through the real path rather than
  // through a reconstruction of it. What that path's ORDER does is the whole of recap.js (the
  // finished week's curve is gone one line later), and an order is not something a module's own
  // test can see: this is how test/host.test.js reads the letter back out of globalState
  processTapped,
  // how old a restored reading is allowed to claim to be. A pure function so the two stamps that
  // cannot be placed (one from the future, one from last month) are testable without a window
  restoredUsageAt,
  // the resolved configuration directory, so a test can see that the settings really reach the readers
  claudePaths: () => claudePaths,
  // sharing consent, which is per Claude account: a test can answer for one and ask about another
  teamCfg, shareConsent, setShareConsent, shareMap,
  // the swept-run set and its expiry, so a test can age one out without waiting four hours
  dismissedRuns: () => agentDismissed,
  pruneAgentDismissed,
  // the scope log speaks once per verdict, so a test has to be able to start it listening again
  resetScopeLog: () => { scopeState = ''; scopeWs = null; },
  // the names stay as they were: every seed hook now goes through the game's own handler
  setBjSeeds: (fn) => { gameHandlers.bj.setSeeds(fn); },
  setHlSeeds: (fn) => { gameHandlers.hl.setSeeds(fn); },
  setSeeds: (key, fn) => { gameHandlers[key].setSeeds(fn); }, // for every other game, by its key
  // the deck the next run will shuffle. A seed only names a run together with this, because the
  // shoe carries: tests that want a particular run have to search the seed against it
  hlDeck: () => { const shoe = gameHandlers.hl.carry(); return shoe ? shoe.slice() : null; },
  // the Christmas gift's clock, so the real dispatch can be put before, inside and after its window
  setGiftClock: (fn) => { giftClock = fn || (() => Date.now()); }
};
