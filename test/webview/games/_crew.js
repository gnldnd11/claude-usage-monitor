// The Crew roster, from the keyboard.
//
// Not a game: same reasoning as _agents.js and _chrome.js for living here.
//
// The roster was built out of <div>s with one delegated click on the pool, which is invisible in a
// screenshot and total for anyone without a pointer: no card could be tabbed to, so neither the
// agent nor the gear behind it was reachable at all, and the "Hidden" row was the one way back from
// "every agent is hidden". Nothing in the DOM says which div a delegated handler listens for, so
// what is pinned here is the SHAPE the casino already uses for this (a wrapper holding two buttons,
// games/README.md section 7-3: .gm-row / .gm-open / .gm-fav) and the fact that every one of those
// controls answers Enter or Space.
'use strict';

const { makeEvent } = require('../minidom.js');

module.exports = {
  id: 'crew',
  // `crew-locked` is the appearance picker and only about the drawings the shop sells (1.48.0):
  // that the cell for an unbought one is drawn, is drawn at full strength, carries a mark, and
  // cannot be chosen. Its own mode because it needs a push that says what is locked
  // `crew-roles` is THE LINE UNDER THE TITLE, in all three of its states (1.49.0). It began as the
  // empty role slot: a role nobody set used to fall back to the agent's own name, so every card on
  // a fresh install printed the same word twice. Emptying it then took the agent's name off every
  // NICKNAMED card, which is the opposite fault and was reported the day it shipped, so the rule
  // under test is now "this line never repeats the title" and the three cases are pinned together.
  // Its own mode because it needs a roster where some roles are set and some are not, which is the
  // state the grid has to stay square in
  modes: ['crew-keys', 'crew-locked', 'crew-roles'],
  state: { 'crew-keys': { tab: 'agents' }, 'crew-locked': { tab: 'agents' }, 'crew-roles': { tab: 'agents' } },

  run: function (h, MODE) {
    const { ok, advance, doc, $, toWebview } = h;
    const AGENTS = [
      { name: 'code-reviewer', model: 'opus', description: 'Reviews a change.' },
      { name: 'test-runner', model: 'sonnet', description: 'Runs the suite.' },
      { name: 'designer', model: 'opus', description: 'Draws the screen.' },
      { name: 'old-helper', model: 'haiku', description: 'Put away.' }
    ];
    // The host owns the roster and the hidden set, so a test that wants a hidden agent pushes one
    // and answers the webview's request itself: the harness's own host has no agents on disk and
    // its reply would replace this roster with the three built-ins
    let hiddenNow = { 'old-helper': true }, activity = null, nicks = {}, shopBlock = null, roles = {};
    const pushRoster = () => {
      const data = {
        agents: AGENTS, xp: {}, today: {}, count: 0, cfg: { panelHidden: [] },
        hidden: Object.assign({}, hiddenNow), nicknames: Object.assign({}, nicks),
        roles: Object.assign({}, roles),
        agentActivity: activity || { instances: [], stats: {} },
        credits: { balance: 0, today: 0, frac: 0, perCredit: 10000, counting: false }
      };
      // the shop block rides every real push (shop.js, push). It is left OFF unless a mode asks for
      // it, which is also the case a host older than 1.48.0 puts the page in: nothing is locked
      if (shopBlock) data.shop = shopBlock;
      toWebview({ type: 'data', data: data });
      advance(20);
    };
    h.intercept = function (m) {
      if (m.type !== 'setHidden') return false;
      if (m.hidden) hiddenNow[m.name] = true; else delete hiddenNow[m.name];
      h.later(1, pushRoster);
      return true;
    };
    pushRoster();

    const pool = () => $('pool');
    const cards = () => [...doc.querySelectorAll('#pool .cr-card')];
    const pick = (name) => doc.querySelector('#pool .cr-card[data-agent="' + name + '"] .cr-pick');
    const gear = (name) => doc.querySelector('#pool .cr-card[data-agent="' + name + '"] .cr-gear');
    const card = (name) => doc.querySelector('#pool .cr-card[data-agent="' + name + '"]');
    // press whatever is focused, the way a keyboard does. A missing control is reported rather
    // than thrown, so a roster that is unreachable fails every check instead of only the first
    const press = (el, key) => {
      if (!el) { ok('  (there was a control here to press)', false); return; }
      el.focus(); doc.pressKey(key || 'Enter'); advance(5);
    };
    const attr = (el, k) => (el ? el.getAttribute(k) : null);
    const has = (el, c) => !!el && el.classList.contains(c);

    // --- THE TWO APPEARANCES THE SHOP SELLS -------------------------------------------------------
    //
    // 1.45.0 shipped four crab appearances that no reader could reach, because the picker builds its
    // tab row out of a list that did not name their category: four drawings in the package and no
    // error anywhere. Two of them went on the shop's shelf in 1.48.0, and the failure to avoid this
    // time is the same one wearing a price tag. So what is pinned is that an unbought appearance is
    // STILL DRAWN, is drawn AT FULL STRENGTH, says it has a price, and cannot be chosen.
    if (MODE === 'crew-locked') {
      const shop = require(h.path.join(h.EXT, 'shop.js'));
      const SOLD = shop.CREW.map((c) => c.key);
      // one of the two bought, one not, so every check below has both sides in front of it
      const locked = SOLD.slice(1);
      shopBlock = { owned: [shop.slotOf(SOLD[0])], slots: {}, pool: [], theme: '', npcLocked: locked };
      pushRoster();
      const npcCell = (k) => doc.querySelector('#amAppear .am-npc[data-npc="' + k + '"]');
      press(pick('designer'));
      press(gear('designer'));
      ok('the settings sheet opened, or this mode proves nothing', !$('agentModal').hidden);
      // the crabs are on a tab of their own and the picker drops a category with nothing in it, so
      // the tab has to be pressed before any of this is on the page at all
      const tabs = () => doc.querySelectorAll('#amAppear .am-tab');
      const crabTab = tabs().filter((t) => attr(t, 'data-cat') === 'crab')[0];
      ok('the crabs have a tab of their own, which is what 1.45.0 shipped without',
        !!crabTab, tabs().map((t) => attr(t, 'data-cat')).join());
      crabTab.click(); advance(10);
      ok('and pressing it draws every crab, the unbought ones included',
        SOLD.every((k) => !!npcCell(k)),
        SOLD.map((k) => k + (npcCell(k) ? ' drawn' : ' MISSING')).join(' '));
      // AT FULL STRENGTH AND NOT HIDDEN, both measured rather than preferred: one of the two is a
      // white hat over a cream body and disappears into the plate at reduced opacity, and hiding it
      // is the 1.45.0 fault again
      ok('an unbought one is marked rather than faded, so nothing is lost to the plate',
        locked.every((k) => has(npcCell(k), 'locked'))
        && !/\.am-npc\.locked\{[^}]*opacity/.test(doc.querySelector('style').textContent)
        && !/\.am-npc\.locked\{[^}]*display:none/.test(doc.querySelector('style').textContent),
        (/\.am-npc\.locked\{[^}]*\}/.exec(doc.querySelector('style').textContent) || ['(no rule)'])[0]);
      // THE MARK IS AN INLINE SVG. There is no other kind of icon in this product: no emoji and no
      // icon font, which is a rule this repository keeps everywhere
      ok('and the mark on it is an inline svg at the body text colour',
        locked.every((k) => !!npcCell(k).querySelector('.am-lock svg'))
        && /\.am-lock\{[^}]*color:var\(--text\)/.test(doc.querySelector('style').textContent),
        (/\.am-lock\{[^}]*\}/.exec(doc.querySelector('style').textContent) || ['(no rule)'])[0]);
      ok('the one that WAS bought carries no mark at all',
        !has(npcCell(SOLD[0]), 'locked') && !npcCell(SOLD[0]).querySelector('.am-lock'),
        attr(npcCell(SOLD[0]), 'class'));
      // AND IT CANNOT BE CHOSEN. The host refuses it too; this is here so the press does not look
      // as though it worked and then get taken back by the next push
      const sent0 = h.sent('setAppearance').length;
      npcCell(locked[0]).click(); advance(10);
      ok('a press on an unbought one asks the host for nothing',
        h.sent('setAppearance').length === sent0 && !has(npcCell(locked[0]), 'on'),
        (h.sent('setAppearance').length - sent0) + ' message(s)');
      npcCell(SOLD[0]).click(); advance(10);
      const asked = h.sent('setAppearance').slice(sent0);
      ok('and a press on the one they own asks for it, so the lock is not a dead picker',
        asked.length === 1 && asked[0].appearance === SOLD[0], JSON.stringify(asked));
      // ...AND A FREE ONE IS UNTOUCHED BY ANY OF IT. Forty-eight of the fifty are free and the lock
      // list is a list of REFUSALS, so a shelf that grows must not reach them
      ok('none of the free appearances is marked, whichever tab they are on',
        doc.querySelectorAll('#amAppear .am-npc.locked').every((c) => locked.indexOf(attr(c, 'data-npc')) >= 0),
        doc.querySelectorAll('#amAppear .am-npc.locked').map((c) => attr(c, 'data-npc')).join());
      ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e.message).join('; '));
      return;
    }

    // --- THE ROLE NOBODY SET ----------------------------------------------------------------
    //
    // A role is a PREFERENCE: a fresh install has none, so this is the state every new reader sees
    // and the state the listing pictures are of. It used to be drawn as the agent's own name, which
    // put the same word on the card twice in two colours and read as a rendering fault.
    //
    // What is pinned, in the order it would cost to get wrong:
    //   1. an unset role writes nothing, so the name appears exactly once on a card
    //   2. the slot is still THERE and still a line tall, because a roster where some roles are
    //      set and some are not must not come out with cards of two different heights. Measured
    //      in Chrome off the real page at the same time as this was written: eleven cards at
    //      68.25 x 93.98 with no roles, the same eleven at 68.25 x 93.98 with four set, and the
    //      three grid row tops unmoved. There is no layout here to measure, so what this pins is
    //      the MECHANISM those numbers came out of: the element exists and the stylesheet holds
    //      its line with the same factor its text would have used
    //   3. the hover card and the room's overhead tag say nothing either, and the tag is a filled
    //      pill, so an empty one has to be taken off the art rather than left blank
    if (MODE === 'crew-roles') {
      const VISIBLE = ['code-reviewer', 'test-runner', 'designer'];
      const roleEl = (n) => (card(n) ? card(n).querySelector('.cr-role') : null);
      const countIn = (hay, needle) => String(hay || '').split(needle).length - 1;
      const css = doc.querySelector('style').textContent;
      const hover = (el) => { if (el) el.dispatchEvent(makeEvent('mouseover', {})); advance(320); };
      const prof = () => doc.querySelector('.prof-card');

      // 1. nothing set anywhere, which is the fresh install
      ok('every card has a role slot even with no role set',
        cards().length === 3 && cards().every((c) => !!c.querySelector('.cr-role')),
        'cards ' + cards().length);
      ok('and the slot is empty rather than a second copy of the name',
        cards().every((c) => c.querySelector('.cr-role').textContent === ''),
        cards().map((c) => '"' + c.querySelector('.cr-role').textContent + '"').join(' '));
      ok('so a card writes its name exactly once',
        VISIBLE.every((n) => countIn(card(n).textContent, n) === 1),
        VISIBLE.map((n) => n + ' x' + countIn(card(n).textContent, n)).join(' '));

      // 2. the slot keeps its line from the stylesheet. A filler character would do it too and is
      //    not allowed to: it would be a word nobody wrote, and a screen reader would read it
      const base = /\n\s*\.cr-role\{([^}]*)\}/.exec(css);
      ok('the empty slot is held open by a min-height, not by filler text in the markup',
        !!base && /min-height:1\.2em/.test(base[1]) && /line-height:1\.2(;|$)/.test(base[1]),
        base ? base[1] : '(no rule)');
      ok('the markup puts nothing in it: no space, no dash, no placeholder',
        cards().every((c) => c.querySelector('.cr-role').innerHTML === ''),
        cards().map((c) => '"' + c.querySelector('.cr-role').innerHTML + '"').join(' '));

      // 3. a roster where some are set and some are not
      roles = { 'code-reviewer': 'Review', 'test-runner': 'QA' };
      pushRoster();
      ok('an agent with a role shows that role', roleEl('code-reviewer').textContent === 'Review',
        roleEl('code-reviewer').textContent);
      ok('the other one too', roleEl('test-runner').textContent === 'QA', roleEl('test-runner').textContent);
      ok('and the one with none still shows nothing', roleEl('designer').textContent === '',
        '"' + roleEl('designer').textContent + '"');
      ok('each of the three still writes its name once',
        VISIBLE.every((n) => countIn(card(n).textContent, n) === 1),
        VISIBLE.map((n) => n + ' x' + countIn(card(n).textContent, n)).join(' '));
      ok('every slot is still on the page, so the row cannot go ragged',
        cards().every((c) => !!c.querySelector('.cr-role')));

      // 3b. A NICKNAME WITH NO ROLE, which is the case emptying the slot broke on the day it
      //     shipped. The card's TITLE is then the nickname, so the agent's own name is written
      //     nowhere on it and the reader cannot tell which subagent they are looking at. The rule
      //     is that this line never REPEATS the title, which is what the empty string was for, and
      //     saying the name under a nickname does not repeat anything.
      roles = { 'code-reviewer': 'Review' };
      nicks = { 'test-runner': 'Quea' };
      pushRoster();
      ok('a nicknamed agent is titled by its nickname',
        card('test-runner').querySelector('.cr-name').textContent === 'Quea',
        card('test-runner').querySelector('.cr-name').textContent);
      ok('and the line under it is the agent’s own name, so which one it is still reads',
        roleEl('test-runner').textContent === 'test-runner', '"' + roleEl('test-runner').textContent + '"');
      ok('the two are not the same word, which is the fault that emptied this line',
        countIn(card('test-runner').textContent, 'test-runner') === 1
        && countIn(card('test-runner').textContent, 'Quea') === 1,
        card('test-runner').textContent);
      ok('an agent with neither is still silent, so a fresh install is unchanged',
        roleEl('designer').textContent === '', '"' + roleEl('designer').textContent + '"');
      ok('and a role still wins over the name wherever one is set',
        roleEl('code-reviewer').textContent === 'Review', roleEl('code-reviewer').textContent);
      // ...and with BOTH, the role is what was written and the name gives way to it. There is one
      // line and the reader's own word has it
      roles = { 'code-reviewer': 'Review', 'test-runner': 'QA' };
      pushRoster();
      ok('a nickname and a role together print the role and not the name',
        roleEl('test-runner').textContent === 'QA'
        && countIn(card('test-runner').textContent, 'test-runner') === 0,
        card('test-runner').textContent);

      // 3c. AND THE BOX THAT CLEARS IT SAYS WHAT CLEARING IT GIVES BACK. The placeholder used to
      //     read `Role`, which is what the label beside it already says; a placeholder's job is to
      //     show the value the field falls back to, and here that is the agent's own name
      press(pick('test-runner'));
      press(gear('test-runner'));
      ok('the settings sheet opened, or the rest of this proves nothing', !$('agentModal').hidden);
      ok('the role box holds the role that was set', $('amRole').value === 'QA', $('amRole').value);
      ok('and its placeholder is the agent’s own name rather than the word Role',
        attr($('amRole'), 'placeholder') === 'test-runner', attr($('amRole'), 'placeholder'));
      $('amClose').click(); advance(10);
      ok('the sheet closed again', $('agentModal').hidden);
      // back to one role set and one not, which is what the two steps below are written against
      roles = { 'code-reviewer': 'Review', 'test-runner': 'QA' };
      nicks = {};
      pushRoster();

      // 4. the hover card, which is the same two strings on a bigger plate
      hover(card('designer'));
      ok('the crew card opened, or the rest of this proves nothing', !!prof());
      ok('and an agent with no role has an empty role line on it',
        prof().querySelector('.pf-role').textContent === '',
        '"' + prof().querySelector('.pf-role').textContent + '"');
      ok('so it names the agent once as well', countIn(prof().textContent, 'designer') === 1,
        prof().textContent);
      hover(card('code-reviewer'));
      ok('and an agent with a role has it printed there',
        prof().querySelector('.pf-role').textContent === 'Review',
        prof().querySelector('.pf-role').textContent);

      // 5. the room. The overhead tag carries its own background and padding, so "empty" has to
      //    mean GONE: a blank pill over the room art is a new mark on the picture, not a gap
      activity = { instances: [{ key: 'toolu_r1', agent: 'designer', state: 'active', since: Date.now() - 5000, desc: 'draw it' }], stats: {} };
      pushRoster();
      const tag = () => doc.querySelector('#wsStage .walker .wk-role');
      ok('a walker with no role carries an empty overhead tag', !!tag() && tag().textContent === '',
        tag() && '"' + tag().textContent + '"');
      ok('and the stylesheet takes an empty one off the art instead of painting a blank pill',
        /\.wk-role:empty\{display:none;?\}/.test(css),
        (/\.wk-role:empty\{[^}]*\}/.exec(css) || ['(no rule)'])[0]);
      activity = { instances: [{ key: 'toolu_r2', agent: 'code-reviewer', state: 'active', since: Date.now() - 5000, desc: 'review it' }], stats: {} };
      pushRoster();
      advance(30);
      const tags = doc.querySelectorAll('#wsStage .walker .wk-role').map((t) => t.textContent);
      ok('a walker that does have a role still wears it', tags.indexOf('Review') >= 0, tags.join('|'));

      // 6. THE SAME THREE CASES ON THE OTHER TWO SURFACES, and the crew card is the one that
      //    differs on purpose: it prints the original name on a line of its OWN (`pf-orig`), so
      //    putting the name in its role line too would be the card's second copy of it. That is
      //    why the hover card reads displayRole and the other two read roleLine.
      roles = {};
      nicks = { designer: 'Quea' };
      activity = { instances: [{ key: 'toolu_r3', agent: 'designer', state: 'active', since: Date.now() - 5000, desc: 'draw it' }], stats: {} };
      pushRoster();
      advance(30);
      hover(card('designer'));
      ok('the crew card of a nicknamed agent leaves its role line empty',
        !!prof() && prof().querySelector('.pf-role').textContent === '',
        prof() && '"' + prof().querySelector('.pf-role').textContent + '"');
      ok('because the name is already on the line under it, exactly once',
        countIn(prof().textContent, 'designer') === 1 && /designer/.test(prof().querySelector('.pf-orig').textContent),
        prof().textContent);
      const rtags = doc.querySelectorAll('#wsStage .walker .wk-role').map((t) => t.textContent);
      ok('and the room’s overhead tag carries the agent’s own name, since the one below it is the nickname',
        rtags.indexOf('designer') >= 0, rtags.join('|'));

      ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e.message).join('; '));
      return;
    }

    // 1. the shape. A card is a wrapper, and the thing a reader presses is a button inside it
    ok('the roster drew a card per visible agent', cards().length === 3, 'cards ' + cards().length);
    ok('every card holds a button that picks it',
      cards().every((c) => { const b = c.querySelector('.cr-pick'); return b && b.localName === 'button'; }));
    ok('and a button that opens its settings',
      cards().every((c) => { const g = c.querySelector('.cr-gear'); return g && g.localName === 'button'; }));
    ok('nothing in the roster is a bare div waiting for a mouse',
      doc.querySelectorAll('#pool div.hid-row, #pool div.hid-card, #pool div.cr-gear').length === 0);
    ok('the gear says whose settings it opens', /code-reviewer/.test(attr(gear('code-reviewer'), 'aria-label') || ''),
      attr(gear('code-reviewer'), 'aria-label'));
    ok('no card starts out pressed',
      cards().every((c) => attr(c.querySelector('.cr-pick'), 'aria-pressed') === 'false'));

    // 2. picking an agent, with the keyboard and nothing else
    press(pick('test-runner'));
    ok('Enter on a card picks that agent', has(card('test-runner'), 'selected'));
    ok('and says so where a screen reader can hear it', attr(pick('test-runner'), 'aria-pressed') === 'true');
    press(pick('test-runner'), ' ');
    ok('Space on the same card lets it go', !has(card('test-runner'), 'selected'));
    ok('and the state goes with it', attr(pick('test-runner'), 'aria-pressed') === 'false');

    // 3. the gear, which only exists once a card is picked, is reachable from there
    press(pick('designer'));
    ok('a second agent can be picked', attr(pick('designer'), 'aria-pressed') === 'true');
    ok('and the first one is no longer', attr(pick('test-runner'), 'aria-pressed') === 'false');
    press(gear('designer'));
    ok('Enter on the gear opens that agent’s settings', !$('agentModal').hidden);
    ok('and the sheet is about the agent that was picked', $('amTitle').textContent === 'designer', $('amTitle').textContent);
    press($('amClose'));
    ok('and closes again from the keyboard', $('agentModal').hidden);

    // 4. hidden agents: the way back has to be reachable too, or "every agent is hidden" is a
    //    dead end for anyone without a pointer
    const row = () => $('hidRow');
    ok('the Hidden row is a button', !!row() && row().localName === 'button');
    ok('and it says it is shut', attr(row(), 'aria-expanded') === 'false');
    press(row());
    ok('Enter opens the hidden pool', !!$('hidPool') && attr(row(), 'aria-expanded') === 'true');
    ok('and the focus follows the row that was rebuilt under it', !!row() && doc.activeElement === row(),
      doc.activeElement && doc.activeElement.id);
    const hidCard = doc.querySelector('#pool .hid-card');
    ok('a hidden agent is a button as well', !!hidCard && hidCard.localName === 'button');
    ok('its tooltip has no em dash', ((hidCard && hidCard.title) || '').indexOf('—') < 0, hidCard && hidCard.title);
    press(hidCard);
    ok('Enter on it asks the host to bring that agent back',
      h.sent('setHidden').length === 1 && h.sent('setHidden')[0].name === 'old-helper' && h.sent('setHidden')[0].hidden === false,
      JSON.stringify(h.sent('setHidden')));
    advance(30); // the host owns the set: the row only goes once the answer lands
    ok('and once the answer lands it is a card like any other', !!pick('old-helper') && !row());

    // 5. a live run still paints on the wrapper, which is what carries the ring and the badge,
    //    and a pick has to survive the rebuild a changed roster causes (a nickname landing here)
    press(pick('designer'));
    activity = { instances: [{ key: 'toolu_1', agent: 'code-reviewer', state: 'active', since: Date.now() - 5000, desc: 'review' }], stats: {} };
    nicks = { 'code-reviewer': 'Rev' };
    pushRoster();
    ok('a running agent is marked on its card', has(card('code-reviewer'), 'active'));
    ok('the roster was rebuilt under it', /Rev/.test((card('code-reviewer') || {}).textContent || ''),
      card('code-reviewer') && card('code-reviewer').textContent);
    ok('and the picked card came back pressed, not just ringed',
      has(card('designer'), 'selected') && attr(pick('designer'), 'aria-pressed') === 'true');

    ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e.message).join('; '));
  }
};
