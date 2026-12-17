// The Usage tab's two charts: today by hour and the last 7 days (html.js, #pm_bars).
//
// WHAT IS PINNED HERE:
//   1. absent until the host has a reading: the real host's first push carries `bars: null`
//      (weekly.js has not scanned yet), and an empty chart would claim a day with nothing in it.
//   2. 24 hour bars and 7 day bars, drawn from the host's composition (the real usagebars.js on a
//      fixture), with exactly the running hour and today lit.
//   3. the Tokens | $ switch flips every figure, total and name, and the choice outlives a push.
//   4. each chart is named by the host's sentence and every bar carries its own figure as a title.
'use strict';

module.exports = {
  id: 'bars',
  modes: ['usage-bars'],
  run: function (h) {
    const { ok, advance, $, doc, toWebview } = h;
    const usagebars = require(h.path.join(h.EXT, 'usagebars.js'));
    advance(50);
    const box = $('pm_bars');
    ok('1. the charts are on the Usage tab', !!box);
    ok('1. and hidden while the host has no reading yet (its first push carries none)', box.hidden === true);

    // a day with a busy 14:00, a running 15:00 that cost nothing (a local model), and seven days
    const hours = Array.from({ length: 24 }, () => ({ t: 0, c: 0 }));
    hours[3] = { t: 6800, c: 0.4 };
    hours[14] = { t: 2700, c: 1.25, m: { 'Opus 5.5': { t: 2500, c: 1.2, local: false }, 'Sonnet 4': { t: 200, c: 0.05, local: false } } };
    hours[15] = { t: 7900, c: 0, m: { 'qwen3.8:27b': { t: 7900, c: 0, local: true } } };
    const days = [330, 0, 0, 0, 0, 110, 17400].map((t, i) => ({ day: '2026-12-1' + (1 + i), t: t, c: t ? 1.65 + i : 0 }));
    days[6].m = { 'Opus 5.5': { t: 9500, c: 7.65, local: false }, 'qwen3.8:27b': { t: 7900, c: 0, local: true } };
    const bars = usagebars.compose({ at: 0, hour: 15, minute: 0, hours: hours, days: days });
    const base = {
      agents: [], xp: {}, today: {}, count: 0, cfg: { panelHidden: [] },
      credits: { balance: 0, today: 0, frac: 0, perCredit: 10000, counting: false }
    };
    const push = (b) => { toWebview({ type: 'data', data: Object.assign({}, base, { bars: b }) }); advance(20); };
    push(bars);

    const hourBars = () => $('ubHours').querySelectorAll('.ub-b');
    const dayBars = () => $('ubDays').querySelectorAll('.ub-d');
    const idx = (list, cls) => { const out = []; for (let i = 0; i < list.length; i++) if (list[i].classList.contains(cls)) out.push(i); return out; };
    const pressed = () => { const b = $('ubSeg').querySelector('button[aria-pressed="true"]'); return b && b.getAttribute('data-unit'); };
    const press = (u) => { $('ubSeg').querySelector('button[data-unit="' + u + '"]').click(); advance(5); };

    ok('2. shown once the host sends a reading', box.hidden === false);
    ok('2. 24 hour bars', hourBars().length === 24, 'got ' + hourBars().length);
    ok('2. 7 day bars', dayBars().length === 7, 'got ' + dayBars().length);
    ok('2. only the running hour is lit', JSON.stringify(idx(hourBars(), 'now')) === '[15]', JSON.stringify(idx(hourBars(), 'now')));
    ok('2. only today is lit, and it is the last day', JSON.stringify(idx(dayBars(), 'now')) === '[6]', JSON.stringify(idx(dayBars(), 'now')));
    ok('2. four clock marks under the hours', $('ubAxis').querySelectorAll('span').length === 4);
    ok('2. the day labels are the host\'s', dayBars()[6].querySelector('.d').textContent === bars.days[6]);

    // 3. the switch, starting on tokens
    const hourTitle = (k) => hourBars()[k].getAttribute('title');
    const height = (k) => hourBars()[k].querySelector('i').getAttribute('style');
    ok('3. tokens is the first unit', pressed() === 'tok');
    ok('3. the header total is the day in tokens', $('ubHourTot').textContent === bars.tok.hours.total, $('ubHourTot').textContent);
    ok('3. no value is printed above a day bar (1.56.1), and no empty row is left for one', dayBars()[6].querySelectorAll('.n').length === 0 && dayBars()[6].children.length === 2);
    ok('3. the day\'s value is still there without a pointer, in its title', dayBars()[6].getAttribute('title') === bars.tok.week.bars[6].t && bars.tok.week.bars[6].t.indexOf(bars.tok.week.bars[6].s) >= 0);
    const tokTitle = hourTitle(15), tokHeight = height(15);
    press('usd');
    ok('3. pressing $ presses $', pressed() === 'usd');
    ok('3. and the header total is the day in dollars', $('ubHourTot').textContent === bars.usd.hours.total, $('ubHourTot').textContent);
    ok('3. and the 7-day total too', $('ubWeekTot').textContent === bars.usd.week.total);
    ok('3. a bar\'s figure flips', hourTitle(15) !== tokTitle && hourTitle(15) === bars.usd.hours.bars[15].t, hourTitle(15));
    ok('3. and its height (the local model costs nothing)', height(15) !== tokHeight && /height:0%/.test(height(15)), height(15));
    ok('3. the day value flips, in its title', dayBars()[6].getAttribute('title') === bars.usd.week.bars[6].t);
    ok('3. the chart\'s name flips', $('ubHours').getAttribute('aria-label') === bars.usd.hours.aria);
    push(bars);
    ok('3. the choice survives the next push', pressed() === 'usd' && $('ubHourTot').textContent === bars.usd.hours.total);
    press('tok');
    ok('3. and back to tokens', pressed() === 'tok' && hourTitle(15) === tokTitle);

    // 4. names
    ok('4. the hour chart is an image named by the host\'s sentence',
      $('ubHours').getAttribute('role') === 'img' && $('ubHours').getAttribute('aria-label') === bars.tok.hours.aria);
    ok('4. the day chart too', $('ubDays').getAttribute('role') === 'img' && $('ubDays').getAttribute('aria-label') === bars.tok.week.aria);
    let titled = 0;
    for (const b of [].concat(Array.from(hourBars()), Array.from(dayBars()))) if (b.getAttribute('title')) titled++;
    ok('4. every bar carries its own figure as a title', titled === 31, titled + ' of 31');
    ok('4. the switch is a labelled group of pressed buttons', $('ubSeg').getAttribute('role') === 'group' && !!$('ubSeg').getAttribute('aria-label'));

    // 5. THE HOVER CARD (1.56.1): the bar lights, the card lists its models in the unit on screen
    const tip = $('ubTip');
    const over = (node) => { node.dispatchEvent({ type: 'mouseover', target: node, stopPropagation() { this._stop = true; }, preventDefault() {} }); advance(1); };
    const leave = () => { box.dispatchEvent({ type: 'mouseleave', target: box, stopPropagation() {}, preventDefault() {} }); advance(1); };
    const rows = () => Array.from(tip.querySelectorAll('.tr')).map((r) => r.textContent);
    ok('5. no card before a hover', tip.hidden === true);
    over(hourBars()[14].querySelector('i'));
    ok('5. hovering a bar shows the card', tip.hidden === false);
    ok('5. the bar under the pointer is lit, and only it', JSON.stringify(idx(hourBars(), 'hot')) === '[14]' && idx(dayBars(), 'hot').length === 0);
    ok('5. the heading names the hour and its total', tip.querySelector('.th').textContent === '14:00' + bars.tok.hours.bars[14].s, tip.querySelector('.th').textContent);
    ok('5. one row per model that ran, biggest first', JSON.stringify(rows()) === JSON.stringify(['Opus 5.53k tokens', 'Sonnet 4200 tokens']), JSON.stringify(rows()));
    ok('5. the rows are in the bar\'s title too, so they are not hover-only', /\nOpus 5\.5  3k tokens\nSonnet 4  200 tokens$/.test(hourTitle(14)), hourTitle(14));
    over(dayBars()[6]);
    ok('5. a day bar has its card, headed by its day', tip.querySelector('.th').textContent.indexOf(bars.days[6]) === 0 && rows().length === 2);
    ok('5. moving to another bar moves the light', JSON.stringify(idx(dayBars(), 'hot')) === '[6]' && idx(hourBars(), 'hot').length === 0);
    press('usd');
    over(dayBars()[6]);
    ok('5. in dollars the rows are dollars, and the local model says local at the bottom (the recap\'s rule)',
      JSON.stringify(rows()) === JSON.stringify(['Opus 5.5$7.7', 'qwen3.8:27blocal']), JSON.stringify(rows()));
    press('tok');
    ok('5. the switch drops the card', tip.hidden === true);
    over(hourBars()[3]);
    ok('5. a bar with no split by model still says what it is', rows().length === 1 && rows()[0] === 'no activity');
    leave();
    ok('5. leaving the charts hides the card and the light', tip.hidden === true && idx(hourBars(), 'hot').length === 0);
    // KEPT INSIDE THE BOX at both ends. minidom lays nothing out, so the geometry the page reads is
    // set here: a 300px box, a 120px card, and the first and last 10px bars
    box.clientWidth = 300; tip.offsetWidth = 120; tip.offsetHeight = 50;
    const place = (k, left) => { const b = hourBars()[k]; b.offsetLeft = left; b.offsetWidth = 10; b.offsetTop = 80; b.offsetHeight = 40; over(b); return parseFloat(tip.style.left); };
    ok('5. at the left edge the card is clamped to 0', place(0, 0) === 0, String(tip.style.left));
    ok('5. at the right edge it ends at the box\'s edge', place(23, 290) === 180, String(tip.style.left));
    ok('5. in the middle it is centred on the bar', place(12, 150) === 95, String(tip.style.left));
    ok('5. and it sits above the bar', parseFloat(tip.style.top) === 24, String(tip.style.top));
    leave();

    // 6. SETTINGS: each chart is its own key, and both off takes the divider with them
    const pushHidden = (hid) => { toWebview({ type: 'data', data: Object.assign({}, base, { bars: bars, cfg: { panelHidden: hid } }) }); advance(20); };
    const gone = (id) => $(id).style.display === 'none';
    ok('6. the sheet has a checkbox for each chart', !!doc.querySelector('.pmk[data-k="hours"]') && !!doc.querySelector('.pmk[data-k="days"]'));
    pushHidden([]);
    ok('6. both shown by default, the switch in the hours header only', !gone('pm_hours') && !gone('pm_days') && !gone('pm_bars') && $('ubSeg2').hidden === true);
    pushHidden(['hours']);
    ok('6. hiding the hours hides that block', gone('pm_hours') && !gone('pm_days') && !gone('pm_bars'));
    ok('6. and the switch moves to the 7-day header', $('ubSeg2').hidden === false);
    press('usd');
    ok('6. which still flips the unit', $('ubWeekTot').textContent === bars.usd.week.total && $('ubSeg2').querySelector('button[aria-pressed="true"]').getAttribute('data-unit') === 'usd');
    press('tok');
    pushHidden(['days']);
    ok('6. hiding the days hides only that block', !gone('pm_hours') && gone('pm_days') && !gone('pm_bars') && $('ubSeg2').hidden === true);
    pushHidden(['hours', 'days']);
    ok('6. hiding both removes the whole box, divider and all', gone('pm_bars'));
    doc.querySelector('.pmk[data-k="hours"]').checked = true;
    doc.querySelector('.pmk[data-k="days"]').checked = false;
    doc.querySelector('.pmk[data-k="days"]').dispatchEvent({ type: 'change', stopPropagation() {}, preventDefault() {} });
    advance(5);
    const cfg = h.sent('setConfig').filter((m) => m.key === 'panel.hidden').pop();
    ok('6. unticking a box writes the hidden list the others write', !!cfg && cfg.value.indexOf('days') >= 0 && cfg.value.indexOf('hours') < 0, JSON.stringify(cfg));
    pushHidden([]);

    // and gone again if the host has nothing
    push(null);
    ok('1. a push with no reading hides them again', box.hidden === true);
    ok('no errors in the page', h.errors.length === 0, h.errors.join(' | '));
    void doc;
  }
};
