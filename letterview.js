// The Weekly Recap page's client: it draws what the host sends and works nothing out.
//
// THE RULE THIS FILE IS WRITTEN TO IS THE ONE EVERY PANEL IN THIS PRODUCT KEEPS. The host judges
// and the screen draws (games/README.md; the casino's shared floor says it in the same words), and
// here that line falls in an unusually visible place: every figure, every sentence, every level of
// the hour grid and every bar's width arrives composed (recappage.js). Nothing below compares two
// weeks, ranks a list, formats a number or works out a date. A page that did any of it would be the
// screen deciding what the week MEANT, and a recap may describe and compare but never judge.
//
// What it does do is markup, the one switch, and remembering which side of the switch the reader
// last chose (vscode.setState, which survives the tab being hidden and shown again).
(function () {
  'use strict';
  var vscode = acquireVsCodeApi();
  var saved = vscode.getState() || {};
  var shown = null;            // the last message drawn, so the switch can redraw without a round trip
  function el(id) { return document.getElementById(id); }
  // A PROJECT'S NAME IS A FOLDER NAME AND A FOLDER NAME IS SOMEBODY'S OWN TEXT, so every string the
  // host sends goes through esc() on the way into markup. So does a model id, which comes off a
  // transcript. Nothing on this page is built from a string that has not been through it
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // A width or height from the host, as a CSS per cent. Clamped because a coordinate is the one
  // thing a hand-edited record could put outside its box, and written as "greater than nought" so a
  // value that is not a number lands on the near edge instead of reaching the markup as NaN
  function pc(v) { return (v > 0 ? (v < 100 ? v : 100) : 0) + '%'; }
  var LEVEL = ['l0', 'l1', 'l2', 'l3', 'l4'];
  var MID = '<span class="lt-mid">&middot;</span>';

  // --- the head and the summary --------------------------------------------------------------
  // The row of the other weeks. The one being read is not in it: that week is the heading of this
  // page already. Each button carries the letter's id and nothing else, so the press is a request
  // and not an instruction about what to draw
  function navHtml(nav) {
    return (nav || []).map(function (x, i) {
      return (i ? '<span class="lt-sep">&middot;</span>' : '')
        + '<button type="button" data-letter="' + esc(x.id) + '">' + esc(x.label) + '</button>';
    }).join('');
  }

  function headHtml(m) {
    return '<div class="lt-top"><div class="lt-range"><b>Weekly Recap</b>' + MID + esc(m.range) + '</div>'
      + '<div class="lt-nav">' + navHtml(m.nav) + '</div></div><div class="lt-rule"></div>';
  }

  function meterHtml(mt) {
    return '<div class="lt-mini" role="img" aria-label="' + esc(mt.aria) + '">'
      + '<i style="width:' + pc(mt.w) + '"></i>'
      + (mt.tick != null ? '<b style="left:' + pc(mt.tick) + '"></b>' : '') + '</div>';
  }

  // Four figures, or three when the week has no limit reading: the grid is told which (n3)
  function sumHtml(sum) {
    var cells = sum || [];
    return '<div class="lt-flat' + (cells.length === 3 ? ' n3' : '') + '">' + cells.map(function (c) {
      return '<div class="lt-stat"' + (c.title ? ' title="' + esc(c.title) + '"' : '') + '>'
        + '<div class="v">' + esc(c.v) + '</div><div class="k">' + esc(c.k) + '</div>'
        + (c.meter ? meterHtml(c.meter) : '')
        + (c.d ? '<div class="d">' + esc(c.d) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }

  // --- by hour ---------------------------------------------------------------------------------
  // The switch, which exists only where both units do (a letter written before 1.54.0 has no cost
  // per hour, and a week that cost nothing has nothing to rank in dollars)
  function segHtml(m, unit) {
    if (!m.units || !m.units.usd) return '';
    var b = function (u, text) {
      return '<button type="button" data-unit="' + u + '" aria-pressed="' + (unit === u) + '">' + text + '</button>';
    };
    return '<div class="lt-seg" role="group" aria-label="Show values as">' + b('tok', 'Tokens') + b('usd', '$') + '</div>';
  }

  function cellHtml(c) {
    if (!c) return '<i class="c x"></i>';
    return '<i class="c ' + (LEVEL[c.l] || 'l0') + (c.pk ? ' pk' : '') + '" title="' + esc(c.t) + '"></i>';
  }

  // The four clock labels above the grid, each spanning the six columns it starts
  var AXIS = '<span></span>' + [['2', '00'], ['8', '06'], ['14', '12'], ['20', '18']].map(function (a) {
    return '<span class="ax" style="grid-column:' + a[0] + ' / span 6">' + a[1] + '</span>';
  }).join('') + '<span></span>';

  function hodHtml(hod) {
    var bars = (hod.bars || []).map(function (b, k) {
      return '<span class="hb' + (k === hod.top ? ' top' : '') + '" title="' + esc(b.t) + '">'
        + (b.h > 0 ? '<i style="height:' + pc(b.h) + '"></i>' : '') + '</span>';
    }).join('');
    return '<span class="dl hl">All week</span>' + bars + '<span class="tot hl">' + esc(hod.label) + '</span>';
  }

  var LEGEND = '<span class="lt-legend"><span>Less</span><i class="c l0"></i><i class="c l1"></i>'
    + '<i class="c l2"></i><i class="c l3"></i><i class="c l4"></i><span>More</span></span>';

  function heatHtml(w) {
    var rows = (w.rows || []).map(function (r) {
      return '<span class="dl">' + esc(r.label) + '</span>' + (r.cells || []).map(cellHtml).join('')
        + '<span class="tot' + (r.top ? ' top' : '') + '">' + esc(r.total) + '</span>';
    }).join('');
    return '<div class="lt-heat" role="img" aria-label="' + esc(w.aria) + '">' + AXIS + rows
      + (w.hod ? hodHtml(w.hod) : '') + '</div>'
      + '<div class="lt-foot"><span class="lt-aside">' + (w.foot || []).map(esc).join(MID) + '</span>'
      + (w.legend ? LEGEND : '') + '</div>';
  }

  // A letter written before 1.54.0: a column per day, main sessions under subagents
  function daysHtml(w) {
    var cols = (w.cols || []).map(function (c) {
      return '<div class="lt-day" title="' + esc(c.t) + '"><span class="n">' + esc(c.n) + '</span>'
        + '<div class="col"><div class="bar" style="height:' + pc(c.h) + '">'
        + (c.s > 0 ? '<i class="sub" style="flex-grow:' + c.s + '"></i>' : '')
        + (c.m > 0 ? '<i class="main" style="flex-grow:' + c.m + '"></i>' : '')
        + '</div></div><span class="d">' + esc(c.d) + '</span></div>';
    }).join('');
    var keys = (w.keys || []).map(function (k, i) {
      return '<i' + (i ? ' class="sub"' : '') + '></i><span>' + esc(k) + '</span>';
    }).join('');
    return '<div class="lt-days">' + cols + '</div><div class="lt-keys">' + keys + '</div>';
  }

  function whenHtml(m, w, unit) {
    if (!w) return '';
    return '<div class="lt-rule"></div><div class="lt-sec"><span class="lt-label">' + esc(w.label) + '</span>'
      + segHtml(m, unit) + '</div>' + (w.kind === 'heat' ? heatHtml(w) : daysHtml(w))
      + (m.note ? '<p class="lt-note">' + esc(m.note) + '</p>' : '');
  }

  // --- the lists -------------------------------------------------------------------------------
  function rowHtml(r) {
    return '<div class="lt-row' + (r.local ? ' local' : '') + '" title="' + esc(r.t) + '">'
      + '<span class="nm">' + esc(r.n) + '</span><span class="v">' + esc(r.v) + '</span>'
      + '<span class="s">' + esc(r.s) + '</span><span class="tr">'
      + (r.w != null ? '<i style="width:' + pc(r.w) + '"></i>' : '') + '</span></div>';
  }

  // Two pairs of lists, each pair under one hairline. A list with no rows is left out, and a pair
  // with neither is left out whole, so a letter that stored no projects draws no empty heading
  function listsHtml(lists) {
    return (lists || []).map(function (pair) {
      var cols = (pair || []).filter(function (li) { return li && li.rows && li.rows.length; });
      if (!cols.length) return '';
      return '<div class="lt-rule"></div><div class="lt-cols">' + cols.map(function (li) {
        return '<div><div class="lt-label">' + esc(li.label) + '</div><div class="lt-rows">'
          + li.rows.map(rowHtml).join('') + '</div></div>';
      }).join('') + '</div>';
    }).join('');
  }

  // --- the page --------------------------------------------------------------------------------
  // Which side of the switch to draw: the one the reader last chose, where this week has it
  function unitOf(m) { return saved.unit === 'usd' && m.units && m.units.usd ? 'usd' : 'tok'; }

  function unitHtml(m, unit) {
    var u = m.units[unit];
    return whenHtml(m, u.when, unit) + listsHtml(u.lists);
  }

  function draw(m) {
    var sheet = el('ltSheet'); if (!sheet || !m) return;
    shown = m;
    var h = headHtml(m) + sumHtml(m.sum);
    // a week with no tokens on this PC: one sentence from the host instead of the blocks
    if (m.blank) h += '<div class="lt-rule"></div><p class="lt-note">' + esc(m.blank) + '</p>';
    else if (m.units && m.units.tok) h += '<div id="ltUnit">' + unitHtml(m, unitOf(m)) + '</div>';
    sheet.innerHTML = h;
  }

  // NO WEEK HAS ENDED YET, which is every install's first seven days. The sentence is the host's
  // (recap.emptyPage): a page that wrote its own would be deciding what to say about a record it
  // cannot see
  function drawEmpty(m) {
    var sheet = el('ltSheet'); if (!sheet) return;
    shown = null;
    sheet.innerHTML = '<p class="lt-empty">' + esc(m && m.text) + '</p>';
  }

  // THE SWITCH REDRAWS ONLY WHAT IT CHANGES, from the message already in hand: both units arrived
  // together, so a press is no round trip. The block under the summary is replaced, which replaces
  // the switch too, so the focus is put back on the button that was pressed
  function setUnit(unit) {
    if (!shown || !shown.units || !shown.units[unit]) return;
    saved.unit = unit;
    vscode.setState(saved);
    var box = el('ltUnit'); if (!box) return;
    box.innerHTML = unitHtml(shown, unit);
    var b = box.querySelector('button[data-unit="' + unit + '"]');
    if (b && b.focus) b.focus();
  }

  window.addEventListener('message', function (e) {
    var m = e.data; if (!m) return;
    if (m.type === 'letter') draw(m);
    else if (m.type === 'empty') drawEmpty(m);
  });

  // One delegated listener on the sheet, because the sheet's contents are replaced on every draw
  var root = el('ltSheet');
  if (root) {
    root.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target : null;
      var u = t ? t.closest('button[data-unit]') : null;
      if (u) { setUnit(u.getAttribute('data-unit')); return; }
      var b = t ? t.closest('button[data-letter]') : null;
      if (b) vscode.postMessage({ type: 'openLetter', id: Number(b.getAttribute('data-letter')) });
    });
  }

  // The page asks for its own contents the moment it loads, which is also what it does after being
  // hidden: this panel is not kept alive while it is in the background (extension.js says why), so
  // coming back to the tab is a fresh load, and the host remembers which week was open
  vscode.postMessage({ type: 'ready' });
})();
