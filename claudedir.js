// Where Claude Code keeps its configuration on this machine, and every path this extension reads
// out of it. Knows nothing about vscode, so it can be tested headless (test/claudedir.test.js).
//
// Claude Code reads CLAUDE_CONFIG_DIR, and moving that directory is the usual way to keep two
// accounts side by side (a work login and a personal one). Until 1.29.0 this file did not exist and
// extension.js read ~/.claude unconditionally, which was not only "the panel shows the wrong
// folder": team.js DID read the variable, so on such a PC the account id came out of the moved
// directory while the tokens came out of the default one, and weekly sharing posted one account's
// usage into the other account's group. That is why there is one resolver and both callers take the
// path from it. Nothing else in the extension is allowed to work out where the directory is.
//
// WINDOWS IS TESTED HERE RATHER THAN REASONED ABOUT. 1.29.0 shipped with a note on the issue saying
// the code names no separator and therefore ought to work on Windows, which was true and was not
// enough: two of the things that go wrong on Windows are not separators at all. A caller may pass
// its own `path` flavour (`path.win32`), so the whole resolution can be run against Windows rules
// on any machine, and the suite does that beside every POSIX case.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const ENV_NAME = 'CLAUDE_CONFIG_DIR';

// For the log: how a resolved directory was chosen
const SOURCE_LABEL = {
  setting: 'the claudeUsage.configDir setting',
  claudeCode: ENV_NAME + ' in claudeCode.environmentVariables',
  env: 'the ' + ENV_NAME + ' environment variable',
  default: 'the default location'
};

function isDirSync(p) {
  try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } // missing, or not ours to read
}

// A leading ~ means the person's home directory. People type it into settings, and path.join does
// not expand it, so '~/.claude-work' would otherwise be looked for under the extension host's own
// working directory. Both separators, because the setting travels between machines.
// Anything that is not a string is nothing at all, not a path spelled oddly: a hand-edited
// settings.json can hold a number there, and `0` is no more a directory than an empty line is
function expandHome(raw, home, P) {
  const p = P || path;
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s) return '';
  if (s === '~') return home;
  if (s[0] === '~' && (s[1] === '/' || s[1] === '\\')) return p.join(home, s.slice(2));
  return s;
}

// A WINDOWS PATH FLAVOUR MEANS WINDOWS RULES. Both of the things below follow from the flavour and
// not from what machine this is, so injecting `path.win32` gets Windows behaviour and Windows tests
const foldsCase = (P) => P.sep === '\\';

// TRAILING SEPARATORS COME OFF, because a person types one and nothing downstream expects it. It is
// harmless in path.join, and it is not harmless in the one place a directory is COMPARED: a setting
// written `~/.claude/` used to miss the default-layout test below and send the account id read to
// `~/.claude/.claude.json`, a file that does not exist. The root keeps its own separator, since `/`
// and `C:\` are directories and `` and `C:` are not
function trimTail(p, P) {
  const root = P.parse(p).root;
  let s = p;
  while (s.length > root.length && (s[s.length - 1] === '/' || s[s.length - 1] === '\\')) s = s.slice(0, -1);
  return s;
}

// CLAUDE_CONFIG_DIR out of the Claude Code extension's own setting, which is an array of
// { name, value }. That setting belongs to another extension, so nothing about its shape is
// assumed: anything that is not an array, an item that is not an object, a name that is not this
// one and a value that is not a non-empty string all simply yield nothing
function fromEnvVarSetting(list, P) {
  if (!Array.isArray(list)) return '';
  for (const e of list) {
    if (!e || typeof e !== 'object') continue;
    if (e.name !== ENV_NAME) continue;
    if (typeof e.value !== 'string' || !e.value.trim()) continue;
    return e.value;
  }
  return '';
}

// .claude.json is NOT inside the directory in the default layout: Claude Code keeps ~/.claude.json
// next to ~/.claude, and a moved directory holds its own copy inside itself. The second line is
// also what covers someone who writes the default path into the setting by hand.
//
// THE COMPARISON IS THE DEFECT-PRONE PART, and both ways it was wrong were invisible: this file is
// where the signed-in ACCOUNT is read from, so getting it wrong does not throw, it reports no
// account and no plan tier. On Windows `c:\Users\me\.claude` and `C:\Users\me\.claude` are one
// directory and were two strings here, and a typed trailing separator did the same thing on every
// platform. Case is folded exactly where the filesystem folds it, which is the rule extension.js's
// own foldPath already follows
function configJsonFor(dir, home, P) {
  const def = trimTail(P.normalize(P.join(home, '.claude')), P);
  const same = foldsCase(P) ? dir.toLowerCase() === def.toLowerCase() : dir === def;
  return same ? P.join(home, '.claude.json') : P.join(dir, '.claude.json');
}

function paths(dir, home, source, notes, P) {
  const p = P || path;
  return {
    dir,
    projects: p.join(dir, 'projects'),      // session transcripts
    agents: p.join(dir, 'agents'),          // user-level agent definitions
    credentials: p.join(dir, '.credentials.json'),
    usageBar: p.join(dir, 'usage-bar.json'),
    configJson: configJsonFor(dir, home, p),   // the signed-in account and its plan tier
    source, notes
  };
}

// Where every version before 1.29.0 read, whatever the environment said. The ledger uses this to
// tell an upgraded install from one whose directory has actually moved
function defaultPaths(homedir, P) {
  const p = P || path;
  const home = homedir || os.homedir();
  return paths(trimTail(p.normalize(p.join(home, '.claude')), p), home, 'default', [], p);
}

// In order: our own setting, CLAUDE_CONFIG_DIR as the Claude Code extension's setting holds it,
// CLAUDE_CONFIG_DIR in the environment, then ~/.claude.
//
// Our own setting is first although the reporter of issue #2 asked for it second, because the
// claudeCode one is another extension's property: if it is renamed there, a person who set it here
// still has a working extension. The environment is third rather than second because a variable
// set in a VS Code profile reaches the Claude Code process and NOT the extension host, so
// process.env is the one place a profile's choice does not show up.
//
// A candidate that is relative, or names something that is not an existing directory, is passed
// over for the next one and the reason is put in `notes` for the log: falling back quietly is how
// a typo in a path looks exactly like the setting being ignored.
//
// input: { setting, claudeCodeEnv, env, homedir, isDir, path } — all optional. `path` is a path
// flavour: pass `require('path').win32` to resolve by Windows rules on any machine, which is how
// the suite covers the platform this was reported from.
function resolveConfigDir(input) {
  const o = input || {};
  const P = o.path || path;
  const home = o.homedir || os.homedir();
  const isDir = o.isDir || isDirSync;
  const env = o.env || process.env;
  const notes = [];
  const candidates = [
    ['setting', o.setting],
    ['claudeCode', fromEnvVarSetting(o.claudeCodeEnv, P)],
    ['env', env ? env[ENV_NAME] : '']
  ];
  for (const [source, raw] of candidates) {
    const p = expandHome(raw, home, P);
    if (!p) continue;
    if (!P.isAbsolute(p)) { notes.push(SOURCE_LABEL[source] + ' is not an absolute path (' + p + '); passed over'); continue; }
    const dir = trimTail(P.normalize(p), P);
    if (!isDir(dir)) { notes.push(SOURCE_LABEL[source] + ' is not an existing directory (' + dir + '); passed over'); continue; }
    return paths(dir, home, source, notes, P);
  }
  const def = defaultPaths(home, P);
  def.notes = notes;
  return def;
}

module.exports = { ENV_NAME, SOURCE_LABEL, resolveConfigDir, defaultPaths, expandHome, fromEnvVarSetting, trimTail };
