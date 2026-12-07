// The weekly letter's client: it draws what the host sends and works nothing out.
//
// THE RULE THIS FILE IS WRITTEN TO IS THE ONE EVERY PANEL IN THIS PRODUCT KEEPS. The host judges
// and the screen draws (games/README.md; the casino's shared floor says it in the same words), and
// here that line falls in an unusually visible place: every SENTENCE on this page is composed by
// recap.js and arrives as a string. Nothing below compares two weeks, decides whether a week was
// heavy, or works out what a number means. A page that said "eleven points under the week before"
// off two percentages it had subtracted itself would be the screen deciding what the week MEANT,
// and the one thing a letter may not do is judge.
//
// What it does do is geometry and formatting: a bar's height in pixels, a token count as 7.1M. The
// weekly sheet in the sidebar does exactly that with the same numbers (webview.js, renderWeekly),
// and the formatters below are that file's, copied rather than imported because a webview script
// cannot require anything. They are eight lines and they are the only duplication here.
(function () {
  'use strict';
  var vscode = acquireVsCodeApi();
  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // A PROJECT'S NAME IS A FOLDER NAME AND A FOLDER NAME IS SOMEBODY'S OWN TEXT, so every one of
  // them goes through esc() on the way into markup. The same is true of a model id, which comes off
  // a transcript. Nothing on this page is built from a string that has not been through it
  function fmtBig(n) {
    n = Number(n) || 0;
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return Math.round(n / 1e3) + 'k';
    return String(Math.round(n));
  }
  function fmtInt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  // THERE IS NO DATE ARITHMETIC ON THIS PAGE AND THERE WAS. This file built the weekday of each day
  // row out of its YYYY-MM-DD key with new Date() and getDay(), which is a page working out a date:
  // the host names things and the screen draws them, and recap.js had already put MONTHS and label()
  // on its own side of that line for the identical reason. The labels now arrive as m.dayLabels, one
  // per day row and in that order, and deciding which of them carries a date is the host's too (a
  // weekly window touches eight calendar days, so one weekday appears twice: recap.js, dayLabels).

  // --- the blocks ----------------------------------------------------------------------------

  // The row of the other letters. The one being read is not in it: that week is the heading of this
  // page already. Each button carries the letter's id and nothing else, so the press is a request
  // and not an instruction about what to draw
  function navHtml(nav) {
    if (!nav || !nav.length) return '';
    return nav.map(function (x, i) {
      return (i ? '<span class="lt-sep">&middot;</span>' : '')
        + '<button type="button" data-letter="' + esc(x.id) + '">' + esc(x.label) + '</button>';
    }).join('');
  }

  // THE HERO CURVE, which is the account's percentage across the window.
  //
  // WHAT ARRIVES AND WHAT IS WORKED OUT HERE. The host sends the series already split into runs
  // with a flag on each saying whether it spans a stretch nobody was watching (recap.js, heroOf):
  // that is a statement about the week and is not this file's to make. What is left is geometry,
  // which is this file's whole job -- two divisions per point, exactly as the bars below are a
  // division by the largest day.
  //
  // THE USER UNITS ARE CSS PIXELS AT THE UNFOLDED WIDTH and the viewBox is drawn with
  // preserveAspectRatio="none", so the picture is squeezed horizontally in a narrower editor group
  // while the stroke stays 2px (letterstyles.js, non-scaling-stroke). The alternative was a
  // uniformly scaled viewBox, which would have taken the height down with the width, and the
  // height of this box is a fixed number in the design.
  //
  // THE GRID AND THE TWO MARKS ARE POSITIONED IN PER CENT and live outside the svg: a hairline
  // inside a non-uniformly scaled viewBox lands on half a pixel, and a circle in one comes out an
  // ellipse. Clamped, because a coordinate is the one thing here that a hand-edited letter could
  // put outside the box, and a point outside the plot is drawn at its edge
  var HERO_W = 488, HERO_H = 148;
  // written as "greater than nought" rather than "less than nought" so that a value that is not a
  // number at all lands on the near edge instead of being written into the markup as NaN
  function clamp(v, hi) { return v > 0 ? (v > hi ? hi : v) : 0; }
  function heroHtml(h) {
    if (!h) return '';
    var span = Number(h.to) - Number(h.from);
    if (!(span > 0) || !h.runs || !h.runs.length || !h.last) return '';
    function ux(at) { return clamp((Number(at) - Number(h.from)) / span * HERO_W, HERO_W); }
    function uy(p) { return clamp((100 - Number(p)) / 100 * HERO_H, HERO_H); }
    var pc = function (v, of) { return (v / of * 100).toFixed(2) + '%'; };
    var lines = h.runs.map(function (r) {
      var pts = (r.pts || []).map(function (q) {
        return Math.round(ux(q[1]) * 10) / 10 + ',' + Math.round(uy(q[0]) * 10) / 10;
      }).join(' ');
      return '<polyline class="lt-line' + (r.gap ? ' gap' : '') + '" points="' + pts + '"></polyline>';
    }).join('');
    // NOUGHT, FIFTY AND A HUNDRED, AND NOTHING VERTICAL. One rule per day of the window was drawn
    // here until 2026-12-07; recap.js's heroOf says why it stopped sending them, and the short of
    // it is that an unlabelled rule above the day row's named columns is an invitation to read one
    // coordinate across two charts that do not share an axis. The field is not read here either,
    // so a letter written by an older version still draws three hairlines and no more
    var grid = '<i class="h" style="top:0"></i><i class="h" style="top:50%"></i>'
      + '<i class="h" style="bottom:0"></i>';
    var ex = pc(ux(h.last.at), HERO_W), ey = pc(uy(h.last.p), HERO_H);
    return '<div class="lt-hero"><div class="lt-plot">' + grid
      + '<svg viewBox="0 0 ' + HERO_W + ' ' + HERO_H + '" preserveAspectRatio="none">'
      + lines + '</svg>'
      + '<span class="lt-dot" style="left:' + ex + ';top:' + ey + '"></span>'
      + '<span class="lt-end" style="left:' + ex + ';top:' + ey + '">'
      + esc(h.last.label == null ? '' : h.last.label) + '</span>'
      + '</div></div>';
  }

  // THE DAYS, AS DIVS WITH A HEIGHT IN PIXELS, which is the weekly sheet's own technique. Both axes
  // are fixed (seven or eight days across, zero to the largest day up), so the scale is one
  // division and there is no axis to fit, no tick algorithm and no tooltip layer: there is nothing
  // for a chart library to do. `sub` is derived rather than stored, because the letter keeps the
  // day's total and the main session's share and a third field would be a subtraction that can
  // disagree with the two above it (recap.js, build)
  //
  // `px` IS THE BAR BUDGET AND IT HAS TWO VALUES, which is the thin state: with no curve above it
  // this row is the whole of the measurement and takes the curve's height (letterstyles.js, wide)
  var CHART_PX = 110;
  var CHART_PX_WIDE = 180;
  function chartHtml(days, labels, px) {
    if (!days || !days.length) return '';
    var budget = px || CHART_PX;
    var max = 0, i;
    for (i = 0; i < days.length; i++) if (days[i].t > max) max = days[i].t;
    var lab = labels || [];
    return days.map(function (d, k) {
      var hh = max ? Math.round(d.t / max * budget) : 0;
      var hm = d.t ? Math.round(hh * d.m / d.t) : 0;
      var sub = Math.max(0, (d.t || 0) - (d.m || 0));
      return '<div class="lt-cell" title="' + esc(d.d) + ': ' + fmtBig(d.t) + ' tokens (main '
        + fmtBig(d.m) + ', subagents ' + fmtBig(sub) + ')">'
        + '<span class="n">' + (d.t ? fmtBig(d.t) : '') + '</span>'
        + '<div class="lt-bar" style="height:' + Math.max(d.t ? 2 : 0, hh) + 'px">'
        + '<div class="sub" style="height:' + (hh - hm) + 'px"></div>'
        + '<div class="main" style="height:' + hm + 'px"></div></div>'
        + '<span class="d">' + esc(lab[k] == null ? '' : lab[k]) + '</span></div>';
    }).join('');
  }

  // One of the two lists, six rows at most (the letter stores six: recap.js, top).
  //
  // THE BAR IS RELATIVE TO THE LARGEST ROW AND NOT TO THE WEEK, and no percentage is printed. The
  // letter deliberately stores no share (the design's own note: a stored estimate is a wrong number
  // that cannot be corrected), and a share this file worked out would be a figure the record does
  // not contain. What a bar is for here is comparing the rows beside it, which is exactly what a
  // division by the largest of them answers
  function rowsHtml(list) {
    if (!list || !list.length) return '';
    var max = 0, i;
    for (i = 0; i < list.length; i++) if (list[i].t > max) max = list[i].t;
    return list.map(function (e) {
      var w = max ? Math.max(1, Math.round(e.t / max * 100)) : 0;
      return '<div class="lt-row" title="' + esc(e.n) + '">'
        + '<span class="nm">' + esc(e.n) + '</span>'
        + '<span class="val">' + fmtBig(e.t) + ' tok</span>'
        + '<span class="tr"><i style="width:' + w + '%"></i></span></div>';
    }).join('');
  }

  // The three totals, on one line. The figure is the ink and the noun is the label.
  //
  // THE TOKEN TOTAL ARRIVES ADDED UP (m.tok). This line added the letter's four token kinds
  // together itself, which was right and would have stopped being right quietly: the day recap.js
  // stores a fifth kind, a page that adds four named fields reports a smaller week and a letter is
  // a permanent record that nobody re-reads. The host sums the object's own values instead
  // (recap.js, tokenTotal), so there is no list here to keep in step with that one.
  //
  // `$` AND A WHOLE NUMBER OF DOLLARS, which rounds a cheap week to $0. That is the weekly sheet's
  // own wording with the same figure (webview.js, renderWeekly), and the two are deliberately not
  // split: weekly.js's costOf warns in those words about one question having two answers in this
  // product. What is different here, and is the reason it is written down rather than just kept, is
  // that this one is PERMANENT -- the sheet is this week and can be read again tomorrow, and a
  // letter saying $0 says it for as long as the record holds the week. If the figure ever grows a
  // decimal it grows one in both places on the same day
  function footHtml(m) {
    var l = m.letter;
    return '<div>' + fmtBig(m.tok) + ' <span>tokens</span></div>'
      + '<div>' + fmtInt(l.req) + ' <span>requests</span></div>'
      + '<div>$' + fmtInt(l.cost) + ' <span>API-equivalent</span></div>';
  }

  // --- the page ------------------------------------------------------------------------------

  // THE CURVE IS NOT HELD OPEN WHEN THERE IS NONE. Fewer than four readings and the host sends no
  // `hero` at all (recap.js, MIN_HERO_PTS): there is then no element for it and no empty box the
  // height of a chart, and the day row below takes the space instead. Which of those happens is
  // settled before this file sees the message, so there is no judgment in the line that chooses.
  function draw(m) {
    var sheet = el('ltSheet'); if (!sheet || !m || !m.letter) return;
    var l = m.letter;
    var h = '<div class="lt-top"><div class="lt-range">' + esc(m.range || '') + '</div>'
      + '<div class="lt-nav">' + navHtml(m.nav) + '</div></div>'
      + '<div class="lt-rule"></div>'
      + '<p class="lt-head">' + esc(m.head || '') + '</p>'
      + (m.note ? '<p class="lt-note">' + esc(m.note) + '</p>' : '')
      // the line that says how few readings there were, which arrives only when there are too few
      // to draw. It is the host's sentence, like every other sentence here
      + (m.thin ? '<p class="lt-note">' + esc(m.thin) + '</p>' : '');
    var hero = heroHtml(m.hero);
    h += hero;
    var chart = chartHtml(l.days, m.dayLabels, hero ? CHART_PX : CHART_PX_WIDE);
    if (chart) {
      h += '<div class="lt-label" style="margin-top:30px">Tokens per day</div>'
        + '<div class="lt-chart' + (hero ? '' : ' wide') + '">' + chart + '</div>';
    }
    var byProject = rowsHtml(l.projects), byModel = rowsHtml(l.models);
    if (byProject || byModel) {
      h += '<div class="lt-rule"></div><div class="lt-cols">'
        + '<div><div class="lt-label">By project</div><div class="lt-rows">' + byProject + '</div></div>'
        + '<div><div class="lt-label">By model</div><div class="lt-rows">' + byModel + '</div></div>'
        + '</div>';
    }
    h += '<div class="lt-rule"></div><div class="lt-foot">' + footHtml(m) + '</div>';
    sheet.innerHTML = h;
  }

  // NO WEEK HAS ENDED YET, which is every install's first seven days. The sentence is the host's
  // (recap.emptyPage): a page that wrote its own would be this file deciding what to say about a
  // record it cannot see
  function drawEmpty(m) {
    var sheet = el('ltSheet'); if (!sheet) return;
    sheet.innerHTML = '<p class="lt-empty">' + esc((m && m.text) || '') + '</p>';
  }

  window.addEventListener('message', function (e) {
    var m = e.data; if (!m) return;
    if (m.type === 'letter') draw(m);
    else if (m.type === 'empty') drawEmpty(m);
  });

  // One delegated listener on the sheet, because the sheet's contents are replaced on every draw
  // and a listener per button would be eight listeners rebuilt per press
  var root = el('ltSheet');
  if (root) {
    root.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-letter]') : null;
      if (!b) return;
      vscode.postMessage({ type: 'openLetter', id: Number(b.getAttribute('data-letter')) });
    });
  }

  // The page asks for its own contents the moment it loads, which is also what it does after being
  // hidden: this panel is not kept alive while it is in the background (extension.js says why), so
  // coming back to the tab is a fresh load, and the host remembers which letter was open
  vscode.postMessage({ type: 'ready' });
})();
