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

module.exports = {
  id: 'crew',
  // `crew-locked` is the appearance picker and only about the two drawings the shop sells (1.48.0):
  // that the cell for an unbought one is drawn, is drawn at full strength, carries a mark, and
  // cannot be chosen. Its own mode because it needs a push that says what is locked
  modes: ['crew-keys', 'crew-locked'],
  state: { 'crew-keys': { tab: 'agents' }, 'crew-locked': { tab: 'agents' } },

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
    let hiddenNow = { 'old-helper': true }, activity = null, nicks = {}, shopBlock = null;
    const pushRoster = () => {
      const data = {
        agents: AGENTS, xp: {}, today: {}, count: 0, cfg: { panelHidden: [] },
        hidden: Object.assign({}, hiddenNow), nicknames: Object.assign({}, nicks), roles: {},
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
      // ...AND A FREE ONE IS UNTOUCHED BY ANY OF IT. Forty of the forty-two are free and the lock
      // list is a list of REFUSALS, so a shelf that grows must not reach them
      ok('none of the free appearances is marked, whichever tab they are on',
        doc.querySelectorAll('#amAppear .am-npc.locked').every((c) => locked.indexOf(attr(c, 'data-npc')) >= 0),
        doc.querySelectorAll('#amAppear .am-npc.locked').map((c) => attr(c, 'data-npc')).join());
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
