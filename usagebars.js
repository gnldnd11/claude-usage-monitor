// THE USAGE TAB'S TWO CHARTS, COMPOSED. weekly.js reads the hours (recentHours) and this turns them
// into everything the tab draws: every bar's height in per cent, every figure as a string, every
// hover line and the one sentence a screen reader hears per chart. webview.js receives the result
// and does no arithmetic of its own (games/README.md: the host decides and the screen draws).
//
// TOKENS ONLY since 1.56.2. 1.56.0 sent dollars as well, behind a Tokens | $ switch; the owner took
// the switch off this tab (the Weekly Recap keeps its own), so nothing here prices anything. The
// figure format is the recap's own (fmtBig), so one figure is written one way on both screens.
'use strict';
const recappage = require('./recappage');

// A bar that ran at all is at least this tall, in per cent of the busiest one, so a small hour is
// still a mark and not a gap. The recap's hour-of-day row uses the same floor
const MIN_H = 6;
const pad = (n) => String(n).padStart(2, '0');
const fmt = recappage.fmtBig;
const says = (v) => fmt(v) + ' tokens';

// THE HOVER CARD'S ROWS: one slot's models, biggest first. A model with nothing in the slot is
// left out
function rowsOf(e) {
  return Object.keys(e.m || {}).map((n) => ({ n, t: e.m[n].t })).filter((r) => r.t > 0)
    .sort((a, b) => b.t - a.t).map((r) => ({ n: r.n, v: says(r.t) }));
}

// One bar's hover text, the same rows as the card, so nothing on the card is hover-only
function titleOf(head, rows) { return head + rows.map((r) => '\n' + r.n + '  ' + r.v).join(''); }

// Heights in per cent of the busiest entry
function heights(list) {
  const max = Math.max(0, ...list.map((e) => e.t));
  return list.map((e) => (e.t > 0 && max > 0 ? Math.max(MIN_H, Math.round(e.t / max * 100)) : 0));
}

function sum(list) { return list.reduce((a, e) => a + e.t, 0); }

// The busiest entry's index, or -1 when nothing ran
function peakOf(list) {
  let top = -1;
  list.forEach((e, i) => { if (e.t > 0 && (top < 0 || e.t > list[top].t)) top = i; });
  return top;
}

// One bar: height, the card's heading (`k` the hour or day, `s` its total), its rows and its title
function barOf(e, h, k, head) {
  const r = rowsOf(e);
  return { h, k, s: fmt(e.t), r, t: titleOf(head + ' · ' + (e.t > 0 ? says(e.t) : 'no activity'), r) };
}

// The hour chart: the bars, the header's total and the sentence for a screen reader
function hourChart(raw) {
  const clock = (k) => pad(k) + ':' + pad(raw.minute);
  const hs = heights(raw.hours);
  const top = peakOf(raw.hours), total = sum(raw.hours);
  const bars = raw.hours.map((e, k) => barOf(e, hs[k], clock(k), clock(k)));
  const aria = 'Today by hour: ' + says(total) + '.'
    + (top >= 0 ? ' Busiest hour ' + clock(top) + ', ' + says(raw.hours[top].t) + '.' : ' No activity yet.');
  return { bars, total: fmt(total), aria };
}

// The day chart. Since 1.56.1 no figure is printed on a day bar: it is in the bar's title, in the
// chart's sentence and on the hover card
function dayChart(raw, labels) {
  const hs = heights(raw.days);
  const bars = raw.days.map((e, i) => barOf(e, hs[i], labels[i], labels[i] + ' ' + e.day));
  const aria = 'Last 7 days: ' + says(sum(raw.days)) + '. '
    + raw.days.map((e, i) => labels[i] + ' ' + fmt(e.t)).join(', ') + '.';
  return { bars, total: fmt(sum(raw.days)), aria };
}

// The push's `bars` field, or null while weekly.js has not finished its first scan
function compose(raw) {
  if (!raw) return null;
  const labels = recappage.dayLabels(raw.days.map((e) => ({ d: e.day })));
  return {
    hour: raw.hour, today: raw.days.length - 1, days: labels,
    axis: [0, 6, 12, 18].map((k) => pad(k) + ':' + pad(raw.minute)),
    hours: hourChart(raw), week: dayChart(raw, labels)
  };
}

module.exports = { compose, MIN_H, rowsOf };
