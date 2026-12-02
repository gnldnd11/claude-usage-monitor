// THE PANEL THEME, on the real page: the shelf that sells it, the attribute that wears it, and the
// two states a reader can be in about it.
//
// Not a game, which is why the file is named for what it is. It lives beside the games for the
// reason _shop.js and _chrome.js do: the harness reads one directory, and a mode here is the same
// thing a game's mode is -- one page, one script, one process.
//
// WHAT IS PINNED HERE, and why each one would be expensive to get wrong:
//   1. A READER WHO HAS BOUGHT NOTHING IS ON THE FREE THEME FROM THE FIRST PAINT, and the page
//      carries not one rule about any other one. This is the panel the usage monitor is for.
//   2. THE SECOND SHELF IS SOLD BY THE SAME ONE BUTTON as the first. A theme is a priced row, so
//      pressing it aims the button, and what the block beside that button shows is the theme's own
//      cell rather than a crab, because a theme has no drawing.
//   3. BUYING IS NOT WEARING. The purchase is money and lands in the record; putting it on the
//      panel is a preference and lands in globalState, and the two are different presses.
//   4. THE HOST REFUSES, NOT THE SCREEN. A theme nobody bought cannot be worn however the message
//      was made.
//   5. THE LAYERS ARE BOXES AND NOT PAINT. They are on the page whatever is worn, they are inside
//      the card and before its content, and the badge is inside the crab's own box.
'use strict';

const shop = require('../../../shop.js');
const reg = require('../../../themes/registry.js');
const SHELF = shop.CATALOG.reduce((n, i) => n + i.price, 0);
// THE RETIRED ONE THIS MODE SAYS WAS BOUGHT, named out here rather than inside run() because the
// record has to be in storage before the host renders the page: which themes' CSS the page carries
// is decided then (themes/registry.js, wanted), and a theme nobody can buy any more is only in it
// because the record already said so. Shelf order, so it is the same theme run() picks as GONE[0]
const BOUGHT_GONE = reg.THEMES.filter((t) => t.price && t.retired)[0] || null;

module.exports = {
  id: 'theme',
  // `theme-off` is a reader who has bought nothing, which is most readers and the one state that
  // has to be byte for byte what this product shipped before any of this existed. Its own mode
  // because it has to be a page NOBODY has pressed anything on
  // `theme-gone` is a theme that is NO LONGER SOLD, from both sides of it at once: the reader who
  // bought one before it was retired, and the reader who did not. Its own mode because the first of
  // those needs a RECORD holding a purchase nobody can make any more, which is a stored ledger and
  // not a press
  modes: ['theme', 'theme-off', 'theme-gone'],
  // enough for the whole shelf and change, read off the catalog rather than written: a row added
  // to either shelf must not quietly turn this into a purse that ran out
  start: { theme: SHELF + 5000, 'theme-off': 1000, 'theme-gone': SHELF + 5000 },
  // ...and the one record this register seeds: the purchase `theme-gone` is about, made while that
  // theme was still on sale. `moves` is 1, which is what makes it the later of the two records
  shop: BOUGHT_GONE ? {
    'theme-gone': {
      by: 'abcdef0123456789', owned: { [shop.slotOf(BOUGHT_GONE.key)]: 1 }, moves: 1, spent: BOUGHT_GONE.price
    }
  } : null,
  state: {
    theme: { tab: 'games', door: 'shop', lastTab: 'usage' }
  },

  run: function (h, MODE) {
    const { ok, advance, doc, $, openList, openDoor } = h;
    const css = () => doc.querySelector('style').textContent;
    const themes = require(h.path.join(h.EXT, 'themes', 'registry.js'));
    const FREE = themes.FREE;
    const PAID = themes.THEMES.filter((t) => t.price);
    // ...AND THE TWO HALVES OF THAT, because a priced theme is not necessarily one that can be
    // bought any more (2026-11-26: five of the seven were taken off the price list, themes/README.md
    // section 7). Everything about buying below is written against SOLD, and GONE is its own block
    const SOLD = PAID.filter((t) => !t.retired);
    const GONE = PAID.filter((t) => t.retired);
    const wornAttr = () => doc.body.getAttribute('data-theme');
    const themeCell = (id) => doc.querySelector('#shThemes .sh-cell[data-theme="' + id + '"]');
    const themeCells = () => doc.querySelectorAll('#shThemes .sh-cell');
    // WHAT THE SHELF IS AS LONG AS, which is no longer the list of themes (2026-11-28): a theme
    // that is no longer sold and was never bought has no cell at all. So the length is computed
    // from the same two facts the screen is sent, and a theme retired or sold tomorrow moves both
    const shelfWidth = (owned) => themes.THEMES
      .filter((t) => !t.price || !t.retired || (owned || []).indexOf(t.id) >= 0).length;
    const stored = () => h.gs.data.creditLedgerV1.shop || null;
    const pref = () => h.gs.data.mascotSlotsV1 || {};
    const btn = () => $('shAct');

    // ---------- the layers, which are on every page whatever is worn ----------
    // THE BOXES ARE THE SHELL'S AND THE PAINT IS A THEME'S (styles.js, the .th-l block). So they
    // are here before anything has been bought, and they are empty
    const layers = doc.querySelectorAll('.th-l');
    ok('the four card-and-wrap layers are on the page',
      layers.length === 4,
      layers.map((e) => e.getAttribute('class')).join(' | '));
    // ...AND EACH ONE HOLDS A FIXED NUMBER OF EMPTY PIECES (html.js, pieces; styles.js, .th-l > i).
    // Empty is the property that matters and it is still the same one: not one of these boxes
    // carries a byte of content, so a reader on no theme renders nothing for any of them. The
    // COUNTS are pinned because the markup is the shell's and a theme cannot add a piece it needs
    // (the frame went 10 -> 24 on 2026-12-02: a piece is one animation clock, so an edge that
    // carries a wave along itself needs one box per phase. themes/forest/meta.js, 3b)
    const PIECES = { 'th-scene': 2, 'th-frame': 24, 'th-floor': 6, 'th-motes': 8 };
    ok('and each one holds its own fixed number of empty pieces, with nothing in them',
      layers.every((e) => {
        const want = PIECES[e.getAttribute('class').split(/\s+/)[1]];
        const kids = e.children;
        return kids.length === want && kids.every((k) => k.localName === 'i' && k.innerHTML === '');
      }),
      layers.map((e) => e.getAttribute('class').split(/\s+/)[1] + '=' + e.children.length).join(' '));
    // THE FRAME IS A CHILD OF THE WRAP AND THE OTHER THREE ARE THE CARD'S, which is not a tidying
    // detail: the frame runs the full height of the panel and its outer strips are wider than the
    // card's own padding, so a frame boxed to the card could not reach the edge it draws
    {
      const frame = doc.querySelector('.th-frame');
      const scene = doc.querySelector('.th-scene');
      ok('the frame hangs off the wrap and the scene off the card',
        frame.parentNode.classList.contains('wrap') && scene.parentNode.classList.contains('card'),
        frame.parentNode.getAttribute('class') + ' / ' + scene.parentNode.getAttribute('class'));
      const kids = scene.parentNode.children.map((e) => e.id || e.getAttribute('class') || e.localName);
      ok('and the card layers come before everything the card says',
        kids.slice(0, 3).join(' ') === 'th-l th-scene th-l th-floor th-l th-motes'.replace(/ th-/g, ' th-'),
        kids.join(' > '));
    }
    // the badge is in the crab's own box, and the orbit in the ring: the two places a theme
    // reaches that are not the card itself
    ok('the badge is inside the mascot box and the orbit inside the ring',
      doc.querySelectorAll('.th-badge').length === 1 && !!doc.querySelector('#pm_mascot .th-badge')
      && doc.querySelectorAll('.th-orbit').length === 1 && !!doc.querySelector('.ringwrap .th-orbit'),
      doc.querySelectorAll('.th-badge').length + ' badge, ' + doc.querySelectorAll('.th-orbit').length + ' orbit');

    // ---------- A THEME THAT IS NO LONGER SOLD, from both sides ----------
    //
    // WHAT MUST NOT HAPPEN HERE is the reason this mode exists: a theme taken off the price list is
    // taken off the SHELF'S PRICE and off nobody's panel. The reader who paid for it goes on wearing
    // it, choosing it and seeing it marked in use; the reader who did not sees a grey cell with no
    // figure on it, cannot press it, and cannot buy it however the message is made.
    if (MODE === 'theme-gone') {
      // Both halves have to exist or this mode is checking nothing
      if (!GONE.length || !SOLD.length) {
        ok('this build retires a theme and still sells one, or this mode proves nothing',
          false, GONE.length + ' retired, ' + SOLD.length + ' still sold');
        return;
      }
      const paid = GONE[0];                       // bought before it was retired
      const never = GONE[1] || null;              // retired and nobody bought it
      // ---------- 1. THE RECORD WAS SEEDED, BECAUSE THIS PURCHASE CANNOT BE MADE ANY MORE ----------
      // That is the whole subject of the mode, so the purchase is a STORED ledger rather than a
      // press: a reader who paid while it was on sale, read back by the host on its next sync
      // (shop.js, createHandler). It is seeded by this file's `shop` block rather than here, because
      // the host decides which themes' CSS the page carries while it renders it
      ok('the record this window opened on already holds the purchase',
        !!stored() && !!stored().owned[shop.slotOf(paid.key)], JSON.stringify(stored()));
      h.hostSend({ type: 'panelTheme', id: paid.key }); advance(40);
      ok('a theme bought before it was retired is still worn, and the host allowed it',
        wornAttr() === paid.key && pref().theme === paid.key,
        wornAttr() + ' / ' + JSON.stringify(pref()));
      // ...and it is in force, which is what says the CSS did not go with the sale. BOTH SCOPES:
      // the shell's, which is the surfaces and is in force on every screen, and the Usage tab's
      ok('and it is in force on the card it repaints, with its rules still in the page',
        h.bodyTabs().indexOf('tab-usage') >= 0
        && css().indexOf(reg.shellScope(paid.key)) >= 0
        && css().indexOf(reg.tabScope(paid.key)) >= 0,
        h.bodyTabs());
      // ---------- 2. AND IT IS STILL ON THE SHELF, AS THEIRS ----------
      openDoor('shop'); advance(20);
      ok('the shelf holds the free one, the ones still sold, and the retired one they BOUGHT',
        themeCells().length === shelfWidth([paid.key])
        && themeCells().map((c) => c.getAttribute('data-theme')).indexOf(paid.key) >= 0,
        themeCells().map((c) => c.getAttribute('data-theme')).join(' ')
        + ' against ' + shelfWidth([paid.key]));
      ok('the one that was bought is pressable and says it is in use, with no word about the sale',
        themeCell(paid.key).localName === 'button'
        && themeCell(paid.key).classList.contains('on')
        && themeCell(paid.key).textContent.trim() === 'in use'
        && themeCell(paid.key).getAttribute('aria-label') === paid.name + ', in use',
        (themeCell(paid.key).getAttribute('class') || '') + ' | '
        + themeCell(paid.key).getAttribute('aria-label'));
      // ...AND IT CAN BE TAKEN OFF AND PUT BACK ON, which is the half a reader would notice first:
      // a theme they cannot return to is a theme they have lost by trying the free one
      themeCell(FREE).click(); advance(40);
      ok('pressing the free cell takes the panel off it, as it does for one still on sale',
        wornAttr() === FREE && !themeCell(paid.key).classList.contains('on'), wornAttr());
      themeCell(paid.key).click(); advance(40);
      ok('and pressing it again puts it back, so nothing was lost by looking away',
        wornAttr() === paid.key && pref().theme === paid.key
        && themeCell(paid.key).classList.contains('on'),
        wornAttr() + ' / ' + JSON.stringify(pref()));
      // ---------- 3. AND IT CANNOT BE BOUGHT BY ANYBODY ELSE ----------
      if (never) {
        // NO CELL AT ALL, which is the reversal of 2026-11-28 (webview.js, shopThemeCellHtml): a
        // grey plate reading "Gone" was the right answer while one theme was withdrawn and the
        // wrong one at six, because a shelf that is mostly withdrawals advertises what it will not
        // sell. So there is nothing on the shelf, nothing in the tab order, and nothing to press
        ok('one nobody bought is not on the shelf at all',
          themeCell(never.key) === null
          && themeCells().map((c) => c.getAttribute('data-theme')).indexOf(never.key) < 0,
          themeCells().map((c) => c.getAttribute('data-theme')).join(' '));
        // ...AND THE HOST IS WHAT REFUSES IT ANYWAY, which is the half that has to hold whatever
        // the screen draws: a hand-made buy is answered with the sentence and not one credit moves
        // (shop.js, whyNot). A screen that simply stopped drawing the cell would be no defence
        const spent0 = stored().spent, bal0 = h.ledgerBalance();
        h.hostSend({ type: 'shop', op: 'buy', key: never.key, n: 7101 }); advance(40);
        ok('and a message buying it is refused by the host, which says which theme and why',
          !$('shErr').hidden && new RegExp(never.name + ' is no longer sold').test($('shErr').textContent),
          ($('shErr').hidden ? '(no warning)' : $('shErr').textContent));
        ok('nothing was charged for it and nothing was added to the record',
          stored().spent === spent0 && h.ledgerBalance() === bal0
          && !stored().owned[shop.slotOf(never.key)],
          JSON.stringify(stored()));
        ok('and the refusal did not put a cell on the shelf either',
          themeCell(never.key) === null, 'a cell appeared');
        // ---------- 3a. AN AIM THAT WAS SET WHILE IT WAS STILL ON SALE ----------
        // The one button is pointed at a KEY, and that key outlives the shelf being redrawn
        // (webview.js, sh.aim). So the aim is set on a shelf where this theme is still for sale,
        // which is the screen a window that was open before the retirement had, and then the real
        // shelf is drawn over it: what has to happen is that the button and the block go, because
        // the host would refuse that purchase and a Buy the host refuses is the worst button on
        // this screen. The answer is in what is FOR SALE rather than in how the cell is drawn
        // (webview.js, shopForSale), which is why it is checked through this path and not by eye
        h.intercept = (m) => {
          if (m.type !== 'shop') return false;
          const st = shop.view(shop.clean(h.gs.data.creditLedgerV1.shop));
          st.themes.opts = st.themes.opts.map((o) => (o.key === never.key
            ? Object.assign({}, o, { retired: false }) : o));
          h.toWebview({ type: 'shop', n: m.n, state: st,
            balance: h.ledgerBalance(), free: h.ledgerBalance() });
          return true;
        };
        openList(); advance(20); openDoor('shop'); advance(20);
        ok('on a shelf that still sells it, its cell is a price like any other',
          themeCell(never.key).localName === 'button'
          && themeCell(never.key).classList.contains('buy'),
          themeCell(never.key).localName + ' ' + (themeCell(never.key).getAttribute('class') || ''));
        h.mouseClick(themeCell(never.key)); advance(40);
        ok('and the one button can be aimed at it there',
          themeCell(never.key).classList.contains('aim') && !$('shCtl').hidden,
          ($('shCtl').hidden ? 'no button' : 'button'));
        h.intercept = null;
        openList(); advance(20); openDoor('shop'); advance(20);
        ok('and the real shelf takes the aim, the block and the button away with the cell',
          $('shCtl').hidden && $('shTry').hidden
          && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 0
          && themeCell(never.key) === null,
          ($('shCtl').hidden ? 'no button' : 'BUTTON') + ', '
          + doc.querySelectorAll('#panelShop .sh-cell.aim').length + ' aimed, cell '
          + (themeCell(never.key) ? 'still there' : 'gone'));
      }
      // ---------- 4. AND THE ONES STILL ON SALE ARE SOLD EXACTLY AS BEFORE ----------
      // The flag is per row, and this is what says so: a refusal written one line too wide would
      // close the shelf rather than five cells of it
      const sale = doc.querySelectorAll('#shThemes .sh-cell.buy').map((c) => c.getAttribute('data-theme'));
      ok('exactly the themes still on the price list wear a price, in the shelf’s own order',
        sale.join() === SOLD.map((t) => t.id).join(), sale.join() + ' vs ' + SOLD.map((t) => t.id).join());
      const buy = SOLD[0];
      const spentBefore = stored().spent;
      h.mouseClick(themeCell(buy.id)); advance(40);
      ok('pressing one of them aims the one button at it, as it always did',
        themeCell(buy.id).classList.contains('aim') && !$('shCtl').hidden
        && $('shName').textContent === buy.name,
        $('shName').textContent + ' | ' + ($('shCtl').hidden ? 'no button' : 'button'));
      btn().click(); advance(40);
      ok('and one press buys it, at its own price, beside the retired one in the same record',
        stored().spent === spentBefore + buy.price
        && stored().owned[shop.slotOf(buy.id)] === 1
        && stored().owned[shop.slotOf(paid.key)] === 1,
        JSON.stringify(stored()));
      ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
      return;
    }

    if (MODE === 'theme-off') {
      // ---------- 1. THE READER WHO HAS BOUGHT NOTHING ----------
      ok('the first paint already names the free theme, so a bought one never flashes the default',
        wornAttr() === FREE, JSON.stringify(wornAttr()));
      // AND NOT ONE RULE ABOUT ANY OTHER THEME IS IN FORCE. The ones that are in the page cannot
      // match, because none of them is worn: every rule carries its own attribute
      const sheet = css();
      ok('what is still for sale is in the page, and every rule of it is behind its own attribute',
        SOLD.every((t) => sheet.indexOf(reg.shellScope(t.id)) >= 0),
        SOLD.map((t) => t.id).join(' '));
      // ...AND WHAT IS NO LONGER SOLD IS NOT IN THE PAGE AT ALL (2026-12-01). A withdrawn theme can
      // never be bought (shop.js refuses it on the message), so for a reader who did not buy it
      // while it was on sale there is nothing that could ever render it: shipping its rules is
      // 35.5KB of <style> this reader was never going to use (themes/registry.js, wanted)
      ok('and the ones nobody can buy any more are not in this reader’s page at all',
        GONE.every((t) => sheet.indexOf(reg.shellScope(t.id)) < 0
          && sheet.indexOf(reg.tabScope(t.id)) < 0),
        GONE.filter((t) => sheet.indexOf(reg.shellScope(t.id)) >= 0).map((t) => t.id).join(' ') || 'none');
      ok('and the free theme has no rule at all, so the card is what it has always been',
        sheet.indexOf('data-theme="' + FREE + '"') < 0 && sheet.indexOf('data-th="' + FREE + '"') < 0,
        'free = ' + FREE);
      // the accent token is the ember and nothing moved it, which is what makes the bars, the ring
      // and the deltas render exactly what they rendered before the shelf existed
      ok('the accent is still the ember, and the ring reads it rather than its own attribute',
        /--accent:#e8895a/.test(sheet) && /#ringArc\{stroke:var\(--accent\)/.test(sheet),
        (/#ringArc\{[^}]*\}/.exec(sheet) || ['(no rule)'])[0]);
      // ...and a push that says nothing about a theme leaves it exactly where it was. A host older
      // than this build sends no `theme` at all, and the answer to that is the free one
      h.toWebview({ type: 'data', data: { agents: [], agentActivity: { instances: [], stats: {} }, xp: {}, today: {}, count: 0, cfg: { panelHidden: [] } } });
      advance(20);
      ok('a push with no theme on it leaves the panel on the free one',
        wornAttr() === FREE, JSON.stringify(wornAttr()));
      ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
      return;
    }

    // ---------- 2. THE SECOND SHELF ----------
    ok('the stored door comes back as the shop, with the second shelf on it',
      !!$('shThemes') && themeCells().length === shelfWidth([]),
      themeCells().map((c) => c.getAttribute('data-theme')).join(' ')
      + ' against ' + shelfWidth([]));
    ok('it names itself and says when, the way the scenes do',
      $('shThemes').querySelector('.sh-sn').textContent === shop.THEME_NAME
      && $('shThemes').querySelector('.sh-sw').textContent === shop.THEME_WHEN,
      $('shThemes').querySelector('.sh-sn').textContent + '/' + $('shThemes').querySelector('.sh-sw').textContent);
    // THE SHELF HAS NO EMPTY CELLS, unlike the scenes above it: a theme is a directory, so the
    // shelf is however many there are and there is no fixed count for a missing one to leave a
    // hole in (themes/README.md)
    ok('and no empty slots on it, because there is no fixed number of themes',
      doc.querySelectorAll('#shThemes .sh-cell.soon').length === 0);
    ok('the free theme is the one in use and says so without a price',
      themeCell(FREE).classList.contains('on') && themeCell(FREE).textContent.trim() === 'in use',
      themeCell(FREE).getAttribute('aria-label'));
    // NO NAME IS PRINTED, which is the scenes' own rule: a cell carries a tag, and its name is in
    // the label. A theme may not grow words on this screen
    ok('every cell still for sale is a price, written the way the stake chips write a figure',
      SOLD.length > 0 && SOLD.every((t) => themeCell(t.id).classList.contains('buy')
        && themeCell(t.id).textContent.trim() === (t.price / 1000) + 'K'),
      SOLD.map((t) => t.id + ':' + themeCell(t.id).textContent.trim()).join(' '));
    // ...AND ONE THAT IS NO LONGER SOLD IS NOT ON THE SHELF, for a reader who never bought it
    // (webview.js, shopThemeCellHtml, and the reversal written there). The state an OWNER of one of
    // these is in is checked in the `theme-gone` mode, because that needs a record to exist
    ok('and one that is no longer sold has no cell on it at all',
      GONE.length > 0 && GONE.every((t) => themeCell(t.id) === null),
      GONE.map((t) => t.id + ':' + (themeCell(t.id) ? 'DRAWN' : '-')).join(' '));
    // ...so the one button can never be pointed at one: there is nothing to press, and the list of
    // what is for sale does not hold it either (webview.js, shopForSale)
    ok('and nothing on this shelf is a price that cannot be paid',
      doc.querySelectorAll('#shThemes .sh-cell.buy')
        .every((c) => SOLD.map((t) => t.id).indexOf(c.getAttribute('data-theme')) >= 0),
      doc.querySelectorAll('#shThemes .sh-cell.buy').map((c) => c.getAttribute('data-theme')).join(' '));
    // ...AND NO STYLE IS LEFT BEHIND FOR A CELL NOTHING DRAWS. A rule for a shape that cannot
    // appear is dead CSS served to every reader, and the next writer cannot tell it from a live one
    ok('and the stylesheet carries no rule for a cell this screen no longer draws',
      css().indexOf('.sh-cell.gone') < 0,
      (/\.sh-cell\.gone[^}]*\}/.exec(css()) || ['(no rule)'])[0]);
    ok('and every cell says what it is for a reader who cannot see it',
      themeCells().every((c) => !!c.getAttribute('aria-label'))
      && themeCells().every((c) => c.hasAttribute('aria-pressed')
        || c.getAttribute('role') === 'img'),
      themeCells().map((c) => JSON.stringify(c.getAttribute('aria-label'))).join(' '));
    // A CELL SHOWS THE THEME'S COLOUR, because it cannot show a panel: the thing on sale is this
    // whole card repainted, so a 36px thumbnail of it would be a smudge
    ok('a cell carries its own chip rather than a picture of a crab',
      themeCells().every((c) => !!c.querySelector('.th-chip') && !c.querySelector('.sh-pic'))
      && themeCell(SOLD[0].id).querySelector('.th-chip').getAttribute('data-th') === SOLD[0].id,
      themeCells().map((c) => (c.querySelector('.th-chip') || {}).getAttribute
        ? c.querySelector('.th-chip').getAttribute('data-th') : '-').join(' '));

    // ---------- 3. IT IS SOLD BY THE SAME ONE BUTTON ----------
    const buyId = SOLD[0].id;
    ok('nothing is aimed at until a price is pressed, on this shelf as on the one above',
      $('shCtl').hidden && $('shTry').hidden
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 0);
    h.mouseClick(themeCell(buyId)); advance(40);
    ok('pressing a theme’s price aims the one button at it, and marks only that cell',
      themeCell(buyId).classList.contains('aim')
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 1
      && !$('shCtl').hidden,
      doc.querySelectorAll('#panelShop .sh-cell.aim').map((c) => c.getAttribute('data-theme')
        || c.getAttribute('data-key') || c.getAttribute('data-pool')).join());
    // THE BLOCK BESIDE THE BUTTON SHOWS WHAT IS ON SALE IN THE FORM IT HAS. A drawing is shown in
    // the box it will be drawn in; a theme has no drawing, so what it shows is its own cell again
    ok('the block beside the button shows the theme’s chip, not an empty picture frame',
      $('shArt').hidden && !$('shChip').hidden
      && $('shChip').getAttribute('data-th') === buyId
      && $('shName').textContent === SOLD[0].name,
      ($('shArt').hidden ? 'no art' : 'ART') + ', chip=' + $('shChip').getAttribute('data-th'));
    const bal0 = h.ledgerBalance();
    btn().click(); advance(20);
    ok('one press buys it, and the record holds the purchase and the price together',
      !!stored() && stored().owned[shop.slotOf(buyId)] === 1 && stored().spent === SOLD[0].price,
      JSON.stringify(stored()));
    ok('and the purse is down by exactly that, with the second prefix on the key',
      h.ledgerBalance() === bal0 - SOLD[0].price
      && Object.keys(stored().owned).join() === 'theme:' + buyId,
      bal0 + ' -> ' + h.ledgerBalance());
    ok('it said so out loud, once', new RegExp(SOLD[0].name + ' bought').test($('shLive').textContent),
      $('shLive').textContent);

    // ---------- 4. BUYING IS WEARING ----------
    // THE HALF THAT IS WORTH A TEST OF ITS OWN, AND IT IS A REVERSAL (2026-12-01). It was a second
    // press until then, on the reasoning that a purchase which repainted the whole card under the
    // reader would be the shop changing the thing they were looking at. That is true of a DRAWING
    // and false of a theme, which is the thing itself: what the second press bought was a reader
    // who had paid 10,000 credits and whose panel looked exactly as it had before, with nothing on
    // the screen saying what was left to do. It was reported as the theme not applying.
    // A drawing is still a second choice, because a scene holds exactly one and the purchase does
    // not answer WHICH scene; the panel wears exactly one theme and the purchase answers all of it
    ok('buying a theme puts it on the panel, with no second press',
      wornAttr() === buyId && pref().theme === buyId, wornAttr() + ' / ' + JSON.stringify(pref()));
    ok('and its cell stopped being a price and says it is in use',
      !themeCell(buyId).classList.contains('buy') && !themeCell(buyId).classList.contains('aim')
      && themeCell(buyId).localName === 'button' && themeCell(buyId).classList.contains('on')
      && themeCell(buyId).textContent.trim() === 'in use',
      (themeCell(buyId).getAttribute('class') || '') + ' ' + themeCell(buyId).textContent.trim());
    // WEARING IS STILL NOT MONEY, which is the half the reversal must not have moved: what was
    // bought is in the record and what is worn is in globalState, and the purchase wrote one of
    // each rather than one field holding both (shop.js's header)
    ok('what was bought is in the record and what is worn is in the preference, still two homes',
      !!stored().owned[shop.slotOf(buyId)] && pref().theme === buyId && !stored().theme,
      JSON.stringify(stored()) + ' / ' + JSON.stringify(pref()));
    // the button leaves with the purchase, the same as on the first shelf
    ok('the button and its block leave again, with the rest of the shelf still for sale',
      $('shCtl').hidden && $('shTry').hidden
      && doc.querySelectorAll('#panelShop .sh-cell.buy').length > 0,
      doc.querySelectorAll('#panelShop .sh-cell.buy').length + ' still for sale');

    // ...AND IT CAN BE TAKEN OFF AND PUT BACK ON. The free theme is always on the shelf, which is
    // what makes every owned cell pressable where a scene with one drawing is not: there is always
    // somewhere to move to, and a reader who tries the free one has not lost what they paid for
    const ledgerBefore = JSON.stringify(h.gs.data.creditLedgerV1);
    themeCell(FREE).click(); advance(40);
    ok('pressing the free cell takes the panel off what was just bought',
      wornAttr() === FREE && themeCell(FREE).classList.contains('on')
      && !themeCell(buyId).classList.contains('on'),
      wornAttr());
    themeCell(buyId).focus();
    themeCell(buyId).click(); advance(40);
    ok('one press puts it back on the panel, and the body is what carries it',
      wornAttr() === buyId && pref().theme === buyId,
      wornAttr() + ' / ' + JSON.stringify(pref()));
    ok('the cell says it is in use, and the free one stopped saying so',
      themeCell(buyId).classList.contains('on') && themeCell(buyId).textContent.trim() === 'in use'
      && !themeCell(FREE).classList.contains('on'),
      themeCell(buyId).textContent.trim() + ' / ' + themeCell(FREE).textContent.trim());
    // WEARING IS NOT MONEY. A reader changing their mind may not move the record that says what
    // they paid (shop.js: what was bought and what is worn are two questions with two homes)
    ok('and not one credit moved for either press',
      JSON.stringify(h.gs.data.creditLedgerV1) === ledgerBefore, 'the ledger moved');
    ok('a repaint on a press hands the keyboard back to the cell that was pressed',
      doc.activeElement === themeCell(buyId),
      doc.activeElement && (doc.activeElement.getAttribute('aria-label') || doc.activeElement.localName));
    ok('it was read out, once, by its own name',
      new RegExp(SOLD[0].name + ' is on the panel').test($('shLive').textContent), $('shLive').textContent);

    // ---------- 5. THE HOST REFUSES, NOT THE SCREEN ----------
    // The screen only ever draws cells for what it was sent, so the refusal is asked for on the
    // MESSAGE: a theme nobody bought cannot be worn however that message was made
    // ...and "nobody bought it" is the only thing that matters here, so a theme no longer sold will
    // do just as well as a second one on sale. With one theme on the price list (2026-11-28) it has
    // to: SOLD[1] is not there, and the check this covers is the host's refusal rather than the sale
    const notMine = (SOLD[1] || GONE[0] || { id: null }).id;
    if (notMine) {
      h.hostSend({ type: 'panelTheme', id: notMine }); advance(20);
      ok('a theme nobody bought is refused by the host and nothing moves',
        wornAttr() === buyId && pref().theme !== notMine,
        wornAttr() + ' / ' + JSON.stringify(pref()));
    }
    for (const junk of ['', 'float', 'nope', '__proto__']) {
      h.hostSend({ type: 'panelTheme', id: junk }); advance(5);
    }
    ok('and so is a drawing’s key, an empty one and a name off a prototype',
      wornAttr() === buyId && pref().theme === buyId, wornAttr() + ' / ' + JSON.stringify(pref()));
    ok('nothing was charged for any of it',
      JSON.stringify(h.gs.data.creditLedgerV1) === ledgerBefore);

    // ---------- 6. IT FOLLOWS THE READER OUT OF THE SHOP, AND IT KEEPS APPLYING ----------
    // THAT SECOND HALF IS THE REVERSAL OF 2026-12-01. A theme's tokens were scoped to the Usage tab
    // and the reader read that as the theme not working: they had bought a forest and four screens
    // out of five were the panel they had before. What keeps a game's BOARD out of a theme's reach
    // is no longer where the class is -- it is that a board paints from tokens no theme may set
    // (themes/registry.js, BOARD) and from its own literals, while every surface token the casino
    // reads is chrome
    openList(); advance(20);
    ok('the theme is still the chosen one on a game screen',
      wornAttr() === buyId && h.bodyTabs().indexOf('tab-usage') < 0,
      wornAttr() + ' / ' + h.bodyTabs());
    {
      const sheet = doc.querySelector('style').textContent;
      // the surfaces are on the shell's scope, which has no tab in it, so they are in force here
      ok('and its surfaces are in force here, because they are on the shell and not on the tab',
        sheet.indexOf(reg.shellScope(buyId) + '{') >= 0,
        (new RegExp(reg.shellScope(buyId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]{0,80}')
          .exec(sheet) || ['(no token block)'])[0]);
      // ...AND EVERY RULE ON THAT SCOPE IS ABOUT THE SHELL. This is the whole of what stops the
      // reversal reaching a game: the list is the register's and the check is read off it, so a
      // theme that starts painting a game's row fails here rather than on somebody's screen
      const loose = [];
      const s = reg.shellScope(buyId);
      for (const m of sheet.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
        for (const g of m[1].split(',')) {
          const one = g.trim();
          if (one.indexOf(s) !== 0) continue;
          const rest = one.slice(s.length).replace(/^[\s>+~]+/, '');
          if (!rest) continue;
          const cls = /^\.[-\w]+/.exec(/^[^\s>+~]+/.exec(rest)[0]);
          if (!cls || reg.SHELL.indexOf(cls[0]) < 0) loose.push(one);
        }
      }
      ok('and not one rule on that scope reaches past the shell’s own chrome',
        loose.length === 0, loose.join(' | ') || 'none');
      // ...and the one surface that did NOT travel: a game's panel, the room, the crossroads and
      // the shop keep an opaque floor off the Usage tab, so no landscape is drawn behind a felt
      ok('a panel is only see-through on the Usage tab, so nothing is drawn through a game',
        /body\.tab-usage\[data-theme\]:not\(\[data-theme=""\]\) \.inner\{background:transparent;\}/.test(sheet)
        && !/body\[data-theme\]:not\(\[data-theme=""\]\) \.inner\{/.test(sheet),
        'the panel surface rule');
    }
    doc.getElementById('tabUsage').click(); advance(40);
    ok('and it is still on when the reader is back on the card it repaints',
      wornAttr() === buyId && h.bodyTabs().indexOf('tab-usage') >= 0,
      wornAttr() + ' / ' + h.bodyTabs());

    // ---------- 7. FOLDED ----------
    // A fold takes the readings away and the theme stays: it is what the card IS, not one of the
    // things on it. The one layer that goes with them is the landscape, because the stat row it
    // stands behind is gone and there is no ground left for it (styles.js, .compact .th-floor)
    $('toggle').click(); advance(600);
    ok('folded, the panel keeps its theme',
      doc.body.classList.contains('compact') && wornAttr() === buyId,
      h.bodyTabs() + ' ' + (doc.body.classList.contains('compact') ? 'compact' : 'open'));
    ok('and the layers are still on the page, with the landscape switched off by a rule',
      doc.querySelectorAll('.th-l').length === 4
      && /\.compact \.th-floor\{height:0;\}/.test(css()),
      (/\.compact \.th-floor\{[^}]*\}/.exec(css()) || ['(no rule)'])[0]);
    $('toggle').click(); advance(600);
    ok('and unfolding brings it back', !doc.body.classList.contains('compact') && wornAttr() === buyId);
    ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
  }
};
