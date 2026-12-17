// The header's bubble, and the editor tab it opens.
//
// WHAT THIS FILE IS DEFENDING IS THE STATE WITH NO LETTER IN IT. The bubble has been a heart in the
// panel's header for fifty-one weeks, and the weekly letter's whole arrangement with it is that
// until a week has ended and been written down, the header does not change by one pixel. A reader
// who installed the extension on Tuesday sees the heart for six days.
//
// SO THE HEART'S MARKUP IS WRITTEN OUT BELOW, AS A STRING, and that is the whole of the fifty-one
// weeks. It was compared against the first paint's own markup (h.rawHtml) instead, on the argument
// that a written-out list would pass a change nobody listed -- and that comparison is EMPTY,
// because the page the live element came from IS h.rawHtml: adding `class="bubble xtra"
// data-mutant="1"` to html.js moves both sides of the equation and the whole suite stays green
// (verified by mutation, 2026-12-06). What it actually proved is that webview.js leaves the element
// alone with no letter in the record, which is worth having and is a different sentence.
// A baseline has to come from OUTSIDE the thing it is a baseline for, so HEART is here, in the
// file, and an attribute added to that button anywhere fails this mode.
//
// WHAT IT PINS IS THE MARKUP AND NOTHING ELSE: every attribute, in a fixed order, and the glyph.
// This suite parses, so it has no stylesheet and lays nothing out -- a change to .bubble's RULES in
// styles.js is invisible here and always was. That the two states render the same box (22x20 as a
// heart, 28x26 as a letter, with the header, the crab and the credits button in the same place in
// both) is a measurement taken in a browser and written down in styles.js beside the rule, which is
// where a pixel claim belongs. The string below is the markup as THIS suite's parser prints it
// (minidom lowercases attribute names and closes every tag), so it is a fingerprint of the parsed
// element rather than of html.js's source text.
//
// The three states and their markup (the design of record):
//
//   no letter       heart, `disabled`, `aria-hidden="true"`, no accessible name at all. Not a
//                   control: there is nothing behind it, and a focusable thing with nothing behind
//                   it is worse than an ornament
//   unread          the envelope, enabled, one 240ms scale pop, and since 1.54.0 the words "Check
//                   your weekly recap!" beside it (or "Weekly recap", or the glyph alone, as the
//                   sidebar narrows). The words it shows are its name; only the glyph alone carries
//                   an aria-label, because only then is there nothing to read
//   read            the heart again, and `disabled` again. A read letter is still reachable from
//                   the command palette; what the header stops doing is pointing at it
//
// AND EVERY FIGURE AND SENTENCE IS THE HOST'S. The page is given the recap already composed
// (recappage.js): the summary's figures with their comparisons as words, the hour grid's levels, the
// lists in their order. It is not given the letter, nor the week before, so there is nothing on that
// page that COULD compare two weeks (recap.js says why at length, and games/README.md says it about
// every panel). The nav entries carry an id and a date label and no numbers, which is what makes
// that structural rather than a promise.
'use strict';

const path = require('path');
const { createDocument, makeEvent } = require('../minidom');
const shop = require(path.join(__dirname, '..', '..', '..', 'shop.js'));
const themes = require(path.join(__dirname, '..', '..', '..', 'themes', 'registry.js'));

const DAY_MS = 24 * 3600 * 1000;

// ONE THEME, ALREADY BOUGHT, so this mode can wear it without pressing anything: the letter's tab
// carries a theme as a STYLESHEET in a document it was served once, which is the one place in the
// product where a theme change is not a class on a page that is already open. Read off the catalog
// rather than named, for the reason _theme.js reads it: a theme taken off the price list would
// otherwise turn this into a mode that silently stopped wearing anything
const WORN = themes.THEMES.filter((t) => t.price && !t.retired)[0] || null;

// Two weeks, oldest first. Small on purpose: what is being measured here is the header and the tab,
// and the page's own drawing is letterview.js's (test/letter.test.js).
//
// THE OLDER ONE IS A V1 LETTER AND THE NEWER ONE IS A V2 LETTER, which is the record every reader
// who updates to 1.54.0 has: weeks written by 1.53 stay on the machine as they were written (recap.js
// never rewrites one) and the next week is written in the new shape. Both go through extension.js's
// own postMessage below, which is the one place neither test/recap.test.js nor test/letter.test.js
// can see.
//
// The V1 week is the shape 1.53 wrote: a curve of [percentage, moment] and a row per day.
function v1week(from, end, read) {
  const to = from + 7 * DAY_MS;
  const curve = [[2, from + 3600 * 1000], [end, to - 3600 * 1000]];
  const tail = curve[curve.length - 1];
  return {
    v: 1, id: to, from, to, takenAt: to + 60000, read: !!read,
    curve, end: { p: tail[0], at: tail[1] },
    tokens: { input: 1000, output: 900, cache_creation: 2000, cache_read: 8000 },
    req: 42, cost: 0.1234,
    days: [{ d: '2026-11-21', t: 11900, m: 9000 }],
    projects: [{ n: 'one', t: 11900, c: 0.1234 }],
    models: [{ n: 'claude-opus-5-5', t: 11900, c: 0.1234 }],
    cover: { pts: curve.length, firstAt: curve[0][1], lastAt: tail[1], days: 1 },
    tier: 'max_20x'
  };
}
// The V2 week is the shape recap.js's build() writes now: the week hour by hour (tokens and whole
// cents, one slot per hour from the window's first whole hour), no curve and no day rows. The five
// busy hours add up to the token total, as build()'s do, because both come from one aggregation
const BUSY = [[1, 1000, 1], [5, 2000, 2], [9, 4000, 4], [40, 900, 1], [166, 4000, 4]];
function v2week(from, end, read) {
  const to = from + 7 * DAY_MS;
  const t = new Array(168).fill(0), c = new Array(168).fill(0);
  for (const [i, tok, cents] of BUSY) { t[i] = tok; c[i] = cents; }
  return {
    v: 2, id: to, from, to, takenAt: to + 60000, read: !!read,
    end: { p: end, at: to - 3600 * 1000 },
    tokens: { input: 1000, output: 900, cache_creation: 2000, cache_read: 8000 },
    req: 42, cost: 0.12,
    hours: { t, c },
    projects: [{ n: 'one', t: 11900, c: 0.12 }],
    models: [{ n: 'claude-opus-5-5', t: 11900, c: 0.12 }],
    agents: [{ k: 'main', t: 11900, c: 0.12, r: 3 }],
    kc: { input: 0.01, output: 0.05, cache_creation: 0.04, cache_read: 0.02 },
    cover: { pts: 5, firstAt: from + 3600 * 1000, since: from },
    tier: 'max_20x'
  };
}
// THE HEART STATE, ATTRIBUTE FOR ATTRIBUTE AND PATH FOR PATH. See the header: this is the baseline
// the fifty-one weeks are measured against, and it is here rather than read off the page under
// test. `print` below is what produces this shape (tag, attributes sorted by name, then the glyph).
// If this ever has to change, the thing to be sure of first is that it is the header that changed
// and not that the change was allowed because the string was in the way
const HEART = 'BUTTON aria-hidden="true" class="bubble" disabled="" id="bubble" type="button" '
  + '>> <svg viewbox="0 0 24 24" fill="#e8895a">'
  + '<path d="M12 21s-8-5-8-11a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z"></path></svg>';

const OLDER = Date.UTC(2026, 10, 7, 9, 0);
const NEWER = OLDER + 7 * DAY_MS;
const BOTH_READ = [v1week(OLDER, 75, true), v2week(NEWER, 64, true)];
const ONE_NEW = [v1week(OLDER, 75, true), v2week(NEWER, 64, false)];

module.exports = {
  id: 'recap',
  modes: ['recap-none', 'recap-unread', 'recap-read', 'recap-reduce'],
  // `recap-none` names no letters on purpose: that IS the mode
  letters: { 'recap-unread': ONE_NEW, 'recap-read': BOTH_READ, 'recap-reduce': ONE_NEW },
  // the purchase the tab's theme is worn out of, in the one mode that opens a tab and keeps it
  shop: WORN ? {
    'recap-unread': { by: 'abcdef0123456789', owned: { [shop.slotOf(WORN.key)]: 1 }, moves: 1, spent: WORN.price }
  } : null,

  run: function (h, MODE) {
    const { ok, advance, $, rawHtml, panels, commands, errors } = h;
    const bubble = () => $('bubble');
    const has = (name) => { const b = bubble(); return b ? b.getAttribute(name) : null; };
    // EVERY ATTRIBUTE AND THE GLYPH, as one string, in an order that does not depend on the order
    // they were set in: an element that gained one attribute reads differently, which is the point
    const print = (b) => !b ? '(none)' : b.tagName + ' '
      + Object.keys(b.attrs).sort().map((k) => k + '=' + JSON.stringify(b.attrs[k])).join(' ')
      + ' >> ' + b.innerHTML.replace(/\s+/g, ' ').trim();
    // the bubble as the host first painted it: the same page, parsed again, with no script run on
    // it. Compared against HEART and not against the live element -- it comes off the page under
    // test, so it says what html.js served and cannot say whether that was right (see the header)
    const firstPaint = print(createDocument(rawHtml).getElementById('bubble'));
    const live = () => print(bubble());
    // only said when it is not true: this string is two serialized elements long
    const diff = () => live() === HEART ? '' : 'now=' + live() + ' | want=' + HEART;

    advance(50); // the host's first push, through the fake clock

    // --- the state that has to stay the way it was ------------------------------------------
    if (MODE === 'recap-none') {
      ok('there is a bubble at all', !!bubble());
      ok('no letter: the bubble is the markup this file pins, attribute for attribute',
        live() === HEART, diff());
      ok('no letter: and that is the markup the host served, before a line of script ran',
        firstPaint === HEART, 'served=' + firstPaint);
      ok('no letter: it is disabled', bubble().disabled === true);
      ok('no letter: it is hidden from the reader', has('aria-hidden') === 'true');
      ok('no letter: it has no name', has('aria-label') === null && has('title') === null);
      ok('no letter: it is not the letter', bubble().className.indexOf('letter') < 0);
      // ...and pressing it does nothing, because there is nothing to open. The press is wired on the
      // page rather than on the state, so this is the half that says the wire is gated
      bubble().click();
      advance(50);
      ok('no letter: a press opens no tab', panels.length === 0, 'panels=' + panels.length);
      // ...and the command, which is the one door that is open with no letter, says so rather than
      // drawing an empty page of a letter that does not exist
      commands['claudeUsage.openLetter']();
      advance(50);
      ok('no letter: the command still opens a tab', panels.length === 1, 'panels=' + panels.length);
      panels[0]._onMsg({ type: 'ready' });
      advance(50);
      const e = panels[0].posted[0];
      ok('no letter: the tab states the empty state', e && e.type === 'empty' && !!e.text,
        JSON.stringify(e));
      ok('no letter: and no letter was invented', !e.letter && !e.sum && !e.units);
      ok('no letter: the header is still the pinned markup', live() === HEART, diff());
    }

    // --- a week has ended and nobody has read it ---------------------------------------------
    if (MODE === 'recap-unread' || MODE === 'recap-reduce') {
      const b = bubble();
      ok('unread: it is the envelope', b.className.indexOf('letter') >= 0, 'class=' + b.className);
      ok('unread: it is a control', b.disabled === false);
      ok('unread: it is not hidden', has('aria-hidden') === null);
      // THE WORDS ARE ITS NAME. Both lines are in the markup and CSS shows one; with nothing laid out
      // here fitBubble measures nothing and leaves the long line on, which is the state a reader
      // with room for it sees. A label on top of visible words would be read out twice
      ok('unread: it says so in words', b.className.indexOf('say') >= 0
        && /Check your weekly recap!/.test(b.textContent) && /Weekly recap/.test(b.textContent),
        'class=' + b.className + ' text=' + b.textContent);
      ok('unread: the words are its name, so it carries no label and no tooltip',
        has('aria-label') === null && has('title') === null,
        'aria-label=' + has('aria-label') + ' title=' + has('title'));
      ok('unread: the glyph changed', /evenodd/.test(b.innerHTML), 'svg=' + b.innerHTML.slice(0, 40));
      // the pop is one arrival, not a loop, and reduced motion is the one thing that takes it away
      const popped = b.className.indexOf('pop') >= 0;
      if (MODE === 'recap-reduce') ok('reduced motion: no pop', !popped, 'class=' + b.className);
      else ok('arrival: one pop', popped, 'class=' + b.className);

      // ...AND WHERE THE SIDEBAR IS TOO NARROW FOR EITHER LINE, THE GLYPH ALONE IS NAMED. Boxes are
      // stubbed so that nothing fits (the bubble's right edge past the fold button's left edge), and
      // the end of the pop is what asks for a fit again. The real widths are measured in a browser
      // (tools/shoot-panels.mjs --probe); this is the naming of the state, which a browser cannot see
      const tog = b.closest('.head') && b.closest('.head').querySelector('.hactions');
      if (tog) {
        const realB = b.getBoundingClientRect, realT = tog.getBoundingClientRect;
        b.getBoundingClientRect = () => ({ left: 30, right: 200, top: 0, bottom: 20, width: 170, height: 20 });
        tog.getBoundingClientRect = () => ({ left: 150, right: 170, top: 0, bottom: 20, width: 20, height: 20 });
        b.classList.remove('pop');
        b.dispatchEvent(makeEvent('animationend', { animationName: 'bubPop' }));
        ok('narrow: the glyph alone', b.className.indexOf('fit2') >= 0, 'class=' + b.className);
        ok('narrow: and only then is it named, the name also its tooltip',
          has('aria-label') === 'Check your weekly recap' && has('title') === has('aria-label'),
          'aria-label=' + has('aria-label') + ' title=' + has('title'));
        // a sidebar widened again: the long line fits, and the label goes with the glyph-only state
        tog.getBoundingClientRect = () => ({ left: 400, right: 420, top: 0, bottom: 20, width: 20, height: 20 });
        b.dispatchEvent(makeEvent('animationend', { animationName: 'bubPop' }));
        ok('wide again: the long line, and no label on top of it',
          b.className.indexOf('fit1') < 0 && b.className.indexOf('fit2') < 0 && has('aria-label') === null
          && has('title') === null, 'class=' + b.className + ' aria-label=' + has('aria-label'));
        b.getBoundingClientRect = realB; tog.getBoundingClientRect = realT;
      } else ok('the header has the fold button the bubble is fitted against', false);

      // --- the press, the tab, and the read ------------------------------------------------
      h.mouseClick(b);
      advance(50);
      ok('press: one editor tab opened', panels.length === 1, 'panels=' + panels.length);
      const p = panels[0];
      ok('the tab is a webview panel of this extension', p.viewType === 'claudeUsage.letter');
      ok('the tab is built as a page, not retained', p.options.retainContextWhenHidden === false);
      ok('the page was served before anything was posted', /lt-sheet/.test(p.webview.html));
      ok('nothing is posted until the page says it is ready', p.posted.length === 0);

      p._onMsg({ type: 'ready' });
      advance(50);
      ok('ready: the newest letter is sent', p.posted.length === 1 && p.posted[0].type === 'letter',
        JSON.stringify(p.posted.map((m) => m.type)));
      const m = p.posted[0];
      ok('it is the newest week', m.id === NEWER + 7 * DAY_MS, 'id=' + m.id);
      ok('the range is a finished string', m.range === 'NOV 14 - NOV 21', 'range=' + m.range);
      ok('the tab is named after the week', p.title === 'Weekly Recap · Nov 14', 'title=' + p.title);
      // THE FIGURES ARRIVED FINISHED, AND THE COMPARISON WITH THEM. The week before is a V1 letter
      // and this one is V2, and the limit, the tokens and the requests are compared across the two;
      // the cost is too, because that V1 week ran nothing but Claude (recappage.js, costComparable).
      // A page with one week's numbers could not have worked out a single one of these words
      const cell = (i) => (m.sum && m.sum[i]) || {};
      ok('the summary is four figures, the limit first',
        Array.isArray(m.sum) && m.sum.length === 4 && cell(0).v === '64%' && cell(0).d === 'last week 75%',
        JSON.stringify(m.sum && m.sum[0]));
      ok('the meter\'s tick is last week, placed by the host', cell(0).meter && cell(0).meter.w === 64
        && cell(0).meter.tick === 75, JSON.stringify(cell(0).meter));
      ok('tokens and requests are compared in words',
        cell(1).v === '12k' && cell(1).d === 'same as last week' && cell(2).d === 'same as last week',
        JSON.stringify([cell(1), cell(2)]));
      ok('the cost is compared with a V1 week that ran only Claude',
        cell(3).v === '$0.12' && cell(3).d === '\u22123% vs last week', JSON.stringify(cell(3)));
      // A V2 WEEK IS SENT BOTH UNITS AND THE HOUR GRID. Which hours are where is the host's, and
      // depends on the clock's time zone, so what is held here is the shape that crossed the wire
      const tok = m.units && m.units.tok, usd = m.units && m.units.usd;
      ok('a V2 week is sent the hour grid', tok && tok.when && tok.when.kind === 'heat'
        && Array.isArray(tok.when.rows) && tok.when.rows.length > 0, JSON.stringify(tok && tok.when && tok.when.kind));
      ok('and the same week in dollars, for the switch', usd && usd.when && usd.when.kind === 'heat',
        'units=' + Object.keys(m.units || {}).join());
      ok('the lists arrived composed, two pairs', tok && Array.isArray(tok.lists) && tok.lists.length === 2
        && tok.lists[0][0].label === 'By project' && tok.lists[0][0].rows[0].n === 'one',
        JSON.stringify(tok && tok.lists && tok.lists[0]));
      ok('every hour the transcripts held was drawn, so there is no note', m.note === '' && m.blank === '',
        'note=' + JSON.stringify(m.note) + ' blank=' + JSON.stringify(m.blank));
      // and what it was NOT given: the letter, or the week before. Six numbers of it would be enough
      // to compare, and the record itself would be enough to work anything out
      ok('the page is given no letter and no other week',
        !('letter' in m) && !Array.isArray(m.letters) && !m.prev,
        'keys=' + Object.keys(m).sort().join());
      ok('the nav carries dates and no numbers',
        Array.isArray(m.nav) && m.nav.length === 1
        && Object.keys(m.nav[0]).sort().join() === 'id,label'
        && m.nav[0].label === 'Nov 7', JSON.stringify(m.nav));

      // being drawn is what makes a letter read, and the push that follows takes the envelope off
      ok('the letter is now marked read in storage',
        (h.gs.data.recapLettersV1 || []).every((l) => l.read === true),
        JSON.stringify((h.gs.data.recapLettersV1 || []).map((l) => l.read)));
      ok('read: the bubble is the heart again', bubble().className.indexOf('letter') < 0,
        'class=' + bubble().className);
      ok('read: it is disabled again', bubble().disabled === true);
      ok('read: it is hidden again', has('aria-hidden') === 'true');
      ok('read: it carries no name', has('aria-label') === null && has('title') === null);

      // --- a date button redraws THE SAME TAB ----------------------------------------------
      p._onMsg({ type: 'openLetter', id: OLDER + 7 * DAY_MS });
      advance(50);
      ok('a date button opens no second tab', panels.length === 1, 'panels=' + panels.length);
      const m2 = p.posted[p.posted.length - 1];
      ok('the same tab was sent the older letter',
        m2.type === 'letter' && m2.id === OLDER + 7 * DAY_MS, 'id=' + m2.id);
      ok('the older letter has no week before it to compare with',
        m2.sum && m2.sum[0].v === '75%' && m2.sum.every((c) => c.d === ''), JSON.stringify(m2.sum));
      // ...AND IT IS A V1 LETTER, WRITTEN BY 1.53 AND NEVER REWRITTEN. It has no hours, so it is
      // drawn as the day columns it stored, in tokens only: there is no hour-by-hour cost to switch to
      ok('a V1 letter is sent its day columns', m2.units && m2.units.tok && m2.units.tok.when.kind === 'days'
        && m2.units.tok.when.cols.length === 1, JSON.stringify(m2.units && m2.units.tok && m2.units.tok.when));
      ok('and no dollar view, so no switch', !('usd' in m2.units), 'units=' + Object.keys(m2.units).join());
      ok('and the tab was renamed with it', p.title === 'Weekly Recap · Nov 7', 'title=' + p.title);

      // --- pressing again reveals the tab rather than opening another ----------------------
      const before = p.revealed;
      commands['claudeUsage.openLetter']();
      advance(50);
      ok('the command opens no second tab', panels.length === 1, 'panels=' + panels.length);
      ok('it reveals the one that is open', p.revealed === before + 1, 'revealed=' + p.revealed);
      ok('and it stays on the letter the tab was showing',
        p.posted[p.posted.length - 1].id === OLDER + 7 * DAY_MS);

      // --- and a closed tab is forgotten, not reused ---------------------------------------
      p.dispose();
      commands['claudeUsage.openLetter']();
      advance(50);
      ok('a closed tab is opened fresh', panels.length === 2, 'panels=' + panels.length);

      // --- a theme worn while the tab is open ----------------------------------------------
      // THE LETTER WEARS A THEME AS A DOCUMENT, not as a class. Every other screen in this product
      // is one page whose body attribute moves, and this one is a separate webview whose whole
      // stylesheet was assembled when it was created (extension.js, letterHtml), so a tab left
      // open across a purchase went on wearing the theme it was born with. It is re-served
      // instead, which that page can afford because it holds no live state at all
      if (WORN && MODE === 'recap-unread') {
        const q = panels[1];
        // the free theme is a theme and not an empty list (shop.js says so), so this is what a
        // reader who has bought one but not put it on is served
        ok('the tab was served wearing the free theme',
          q.webview.html.indexOf('<body data-theme="' + themes.FREE + '">') > 0,
          'body=' + (/<body[^>]*>/.exec(q.webview.html) || [''])[0]);
        h.hostSend({ type: 'panelTheme', id: WORN.key });
        advance(50);
        ok('wearing one re-serves the open tab with it',
          q.webview.html.indexOf('<body data-theme="' + WORN.key + '">') > 0,
          'body=' + (/<body[^>]*>/.exec(q.webview.html) || [''])[0]);
      }

      // --- ...and the extension taking the tab with it when it goes -------------------------
      // A WEBVIEW PANEL IS THE EXTENSION'S OWN OBJECT AND NOTHING ELSE CLOSES IT. An update, a
      // disable or a window reload disposes what activate() put on the pile, and a letter tab that
      // is not on that pile is left standing with no host behind it: its date buttons post into
      // nothing. This is LAST in the mode on purpose (h.unload says why)
      h.unload();
      ok('the extension unloading closes the letter tab', panels[1].disposed === true);
    }

    // --- every letter read: the header is quiet again ----------------------------------------
    if (MODE === 'recap-read') {
      ok('read: the bubble is the heart', bubble().className.indexOf('letter') < 0,
        'class=' + bubble().className);
      ok('read: it is disabled', bubble().disabled === true);
      ok('read: it is hidden from the reader', has('aria-hidden') === 'true');
      ok('read: the markup is the pinned heart again, attribute for attribute',
        live() === HEART, diff());
      ok('read: and the host still served that same markup', firstPaint === HEART,
        'served=' + firstPaint);
      // the letters are still there, and the command still opens them
      commands['claudeUsage.openLetter']();
      advance(50);
      ok('the command still opens the tab', panels.length === 1, 'panels=' + panels.length);
      panels[0]._onMsg({ type: 'ready' });
      advance(50);
      ok('and it is the newest letter', panels[0].posted[0].id === NEWER + 7 * DAY_MS);
    }

    ok('nothing threw', errors.length === 0, errors.map((e) => e && e.message).join(' | '));
  }
};
