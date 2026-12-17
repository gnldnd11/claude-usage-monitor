// THE PAGE THE WEEKLY LETTER IS READ ON: one editor tab, served by extension.js. The reader knows
// it as the Weekly Recap (1.54.0); in code it is still the letter the record is made of.
//
// recap.js writes a letter once a week and knows nothing about a screen; this file is the screen's
// markup, as html.js is the sidebar's. It is the product's FIRST editor-tab webview -- there were
// none before this (one registerWebviewViewProvider and no createWebviewPanel) -- so the decisions
// a sidebar view never has to make are made here and in extension.js, and written down.
//
// ONE TAB, AND THE DATE ROW REDRAWS IT. A letter per tab would put eight weeks in the tab strip
// and make closing them the reader's job; the row of dates at the head of the page asks the host
// for another letter and the same tab draws it. That is why this page is almost empty markup: the
// sheet is built by letterview.js from the message the host sends, exactly as the shop's screen is
// built in the sidebar, and for the same reason -- what is on it is DATA.
//
// WHY IT SERVES styles.js. Not for its rules, which are all about elements this page does not
// have, but for its TOKENS: the surface palette and its per-editor-theme overrides are declared
// there, and a panel theme overrides the same tokens under body[data-theme] (a scope that is in
// force on every screen, themes/registry.js). So the letter wears whatever the reader bought
// without a theme file changing by one line, and this file declares no colour of its own. The
// alternative was a second copy of nine token values, which is the drift the one copy prevents.
// letterstyles.js is served after it and is the letter's own.
//
// NO PICTURES AT ALL, which is why the Content-Security-Policy below has no img-src: default-src
// 'none' refuses images and there are none to refuse. A theme's frame, floor and badge are the
// three painted layers and all three are scoped to body.tab-usage; they are not on this page and
// should not be (they are composed against a 331px card's corners).
'use strict';
const CSS = require('./styles');
const LETTER_CSS = require('./letterstyles');
// the panel themes, by the same contract the sidebar keeps: this file learns no theme's name, takes
// one attribute value and one block of stylesheet
const themes = require('./themes/registry');

// The one shape a theme's id may have, which is themes/registry.js's own. Checked AGAIN here and
// not instead: this is the boundary where an id becomes an attribute value inside a string of HTML,
// and a value that reaches it unescaped is the one way a theme could write markup. html.js has the
// same line for the same reason
const THEME_RE = /^[a-z][a-z0-9-]{0,23}$/;

// The letter page. Every per-webview value is injected (the CSP source, the script's URI, the worn
// theme and the record of what is owned), so nothing here knows about vscode.
//
// `title` is the document's own title and not the tab's: a webview panel's tab text is the panel's
// `title` property and the host sets that (extension.js). This is written anyway, because a page
// whose <title> says nothing is a page whose title is the file name in every other context.
function renderLetter(vars) {
  const { csp, scriptUri, title, theme, themeOwned } = vars;
  const t = THEME_RE.test(theme || '') ? theme : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${csp} 'unsafe-inline'; script-src ${csp};">
<title>${String(title || 'Weekly Recap').replace(/[<&]/g, '')}</title>
<style>${CSS}${themes.css(themeOwned)}${LETTER_CSS}</style></head><body data-theme="${t}">
<!-- EMPTY ON THE FIRST PAINT, and the one thing that would be worse is a skeleton: this page draws
     one of two things (a letter, or the sentence that says no week has ended yet) and which one is
     the host's answer, arriving on the message letterview.js asks for the moment it loads. A
     placeholder week is the thing the whole design refuses. -->
<div class="lt-sheet" id="ltSheet"></div>
<script src="${scriptUri}"></script>
</body></html>`;
}

module.exports = { renderLetter };
