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
    hours[14] = { t: 2700, c: 1.25 };
    hours[15] = { t: 7900, c: 0 };
    const days = [330, 0, 0, 0, 0, 110, 17400].map((t, i) => ({ day: '2026-12-1' + (1 + i), t: t, c: t ? 1.65 + i : 0 }));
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
    ok('3. each day bar carries its value', dayBars()[6].querySelector('.n').textContent === bars.tok.week.bars[6].v);
    const tokTitle = hourTitle(15), tokHeight = height(15);
    press('usd');
    ok('3. pressing $ presses $', pressed() === 'usd');
    ok('3. and the header total is the day in dollars', $('ubHourTot').textContent === bars.usd.hours.total, $('ubHourTot').textContent);
    ok('3. and the 7-day total too', $('ubWeekTot').textContent === bars.usd.week.total);
    ok('3. a bar\'s figure flips', hourTitle(15) !== tokTitle && hourTitle(15) === bars.usd.hours.bars[15].t, hourTitle(15));
    ok('3. and its height (the local model costs nothing)', height(15) !== tokHeight && /height:0%/.test(height(15)), height(15));
    ok('3. the day value flips', dayBars()[6].querySelector('.n').textContent === bars.usd.week.bars[6].v);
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

    // and gone again if the host has nothing
    push(null);
    ok('1. a push with no reading hides them again', box.hidden === true);
    ok('no errors in the page', h.errors.length === 0, h.errors.join(' | '));
    void doc;
  }
};
