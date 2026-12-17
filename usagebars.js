// THE USAGE TAB'S TWO CHARTS, COMPOSED. weekly.js reads the hours (recentHours) and this turns them
// into everything the tab draws: every bar's height in per cent, every figure as a string, every
// hover line and the one sentence a screen reader hears per chart. webview.js receives the result
// and does no arithmetic of its own (games/README.md: the host decides and the screen draws).
//
// BOTH UNITS ARRIVE TOGETHER, as on the Weekly Recap (recappage.js): the Tokens | $ switch only
// chooses which half is drawn, so a press is not a round trip to the host. The formats are the
// recap's own (fmtBig, dollars), so one figure is written one way on both screens.
'use strict';
const recappage = require('./recappage');

// A bar that ran at all is at least this tall, in per cent of the busiest one, so a small hour is
// still a mark and not a gap. The recap's hour-of-day row uses the same floor
const MIN_H = 6;
const pad = (n) => String(n).padStart(2, '0');

// `short` is the figure printed ON a day bar, whose column is about 27px at a 300px sidebar: the
// recap's whole dollars ($1,052) do not fit it, so from a thousand up a bar says $1k
const UNITS = {
  tok: { val: (e) => e.t, fmt: recappage.fmtBig, short: recappage.fmtBig, says: (v) => recappage.fmtBig(v) + ' tokens' },
  usd: {
    val: (e) => e.c, fmt: recappage.dollars, says: (v) => recappage.dollars(v) + ' at API prices',
    short: (v) => (v >= 999.5 ? '$' + recappage.fmtBig(v) : recappage.dollars(v))
  }
};

// Heights in per cent of the busiest entry, for one unit
function heights(list, u) {
  const max = Math.max(0, ...list.map(u.val));
  return list.map((e) => (u.val(e) > 0 && max > 0 ? Math.max(MIN_H, Math.round(u.val(e) / max * 100)) : 0));
}

function sum(list, u) { return list.reduce((a, e) => a + u.val(e), 0); }

// The busiest entry's index, or -1 when nothing ran
function peakOf(list, u) {
  let top = -1;
  list.forEach((e, i) => { if (u.val(e) > 0 && (top < 0 || u.val(e) > u.val(list[top]))) top = i; });
  return top;
}

// One unit of the hour chart: the bars, the header's total and the sentence for a screen reader
function hourUnit(raw, u) {
  const clock = (k) => pad(k) + ':' + pad(raw.minute);
  const hs = heights(raw.hours, u);
  const top = peakOf(raw.hours, u), total = sum(raw.hours, u);
  const bars = raw.hours.map((e, k) => ({
    h: hs[k],
    t: clock(k) + ' · ' + (u.val(e) > 0 ? u.says(u.val(e)) : e.t > 0 ? recappage.dollars(0) : 'no activity')
  }));
  const aria = 'Today by hour: ' + u.says(total) + '.'
    + (top >= 0 ? ' Busiest hour ' + clock(top) + ', ' + u.says(u.val(raw.hours[top])) + '.' : ' No activity yet.');
  return { bars, total: u.fmt(total), aria };
}

// One unit of the day chart. `v` is the figure printed on the bar, empty for a day that ran nothing
function dayUnit(raw, labels, u) {
  const hs = heights(raw.days, u);
  const bars = raw.days.map((e, i) => ({
    h: hs[i],
    v: u.val(e) > 0 ? u.short(u.val(e)) : '',
    t: labels[i] + ' ' + e.day + ' · ' + (u.val(e) > 0 ? u.says(u.val(e)) : e.t > 0 ? recappage.dollars(0) : 'no activity')
  }));
  const aria = 'Last 7 days: ' + u.says(sum(raw.days, u)) + '. '
    + raw.days.map((e, i) => labels[i] + ' ' + u.fmt(u.val(e))).join(', ') + '.';
  return { bars, total: u.fmt(sum(raw.days, u)), aria };
}

// The push's `bars` field, or null while weekly.js has not finished its first scan
function compose(raw) {
  if (!raw) return null;
  const labels = recappage.dayLabels(raw.days.map((e) => ({ d: e.day })));
  const out = { hour: raw.hour, today: raw.days.length - 1, axis: [0, 6, 12, 18].map((k) => pad(k) + ':' + pad(raw.minute)), days: labels };
  for (const k of Object.keys(UNITS)) {
    out[k] = { hours: hourUnit(raw, UNITS[k]), week: dayUnit(raw, labels, UNITS[k]) };
  }
  return out;
}

module.exports = { compose, MIN_H };
