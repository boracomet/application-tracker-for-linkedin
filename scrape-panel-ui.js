/**
 * Scan-panel presentation helpers. DOM wiring stays in scrape.js;
 * colors and Inter Tight mirror tokens.css. The panel lives in a shadow root,
 * so font files are loaded with chrome.runtime.getURL (see manifest
 * web_accessible_resources). The panel stays light even on a dark LinkedIn page.
 * It is docked to the right edge, under LinkedIn's top menu, and cannot be moved.
 */
(function (root) {
  'use strict';

  function shouldShowGoToResults(state) {
    var s = state || {};
    if (s.scanning) return false;
    if (s.failed && !s.hasSnapshot) return false;
    return !!s.hasSnapshot;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /**
   * Internal end reasons must never reach the status line.
   * Returns a Turkish phrase only for codes we explicitly translate;
   * unknown codes (including reached_total) become an empty string.
   */
  function humanEndReason(code) {
    if (code == null || code === '') return '';
    var known = {
      reached_total: '',
      done: '',
      no_next_button: '',
      no_matches: '',
      outside_range: '',
      max_pages: '',
      no_rows: '',
      no_new_rows: '',
      next_disabled: '',
      next_click_failed: '',
      list_unchanged: '',
      initial_blob: '',
      replay_error: '',
      no_capture: '',
      low_yield: '',
    };
    var key = String(code);
    if (Object.prototype.hasOwnProperty.call(known, key)) return known[key];
    if (/^[a-z0-9_]+$/i.test(key)) return '';
    return '';
  }

  function shouldCollapseOnMount(_opts) {
    // In-page launcher pill is retired. Reopen only from the toolbar popup.
    return false;
  }

  function phaseLabel(phase) {
    if (phase === 'scanning') return 'Scanning';
    if (phase === 'done') return 'Done';
    if (phase === 'stopped') return 'Stopped';
    if (phase === 'error') return 'Problem';
    return 'Ready';
  }

  function channel(c) {
    c = Number(c) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function parseRgb(str) {
    var m = String(str || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
  }

  function isDarkRgb(rgb) {
    if (!rgb || rgb.a === 0) return null;
    var L = 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
    return L < 0.45;
  }

  function readHostTheme(doc) {
    if (!doc || !doc.documentElement) return 'light';
    var cls =
      String(doc.documentElement.className || '') +
      ' ' +
      String((doc.body && doc.body.className) || '');
    var view = doc.defaultView;
    if (view && typeof view.getComputedStyle === 'function') {
      var nodes = [doc.body, doc.documentElement];
      var i;
      for (i = 0; i < nodes.length; i++) {
        if (!nodes[i]) continue;
        var dark = isDarkRgb(parseRgb(view.getComputedStyle(nodes[i]).backgroundColor));
        if (dark === true) return 'dark';
        if (dark === false) return 'light';
      }
    }
    if (/theme--dark|theme-dark|\bdark-theme\b/i.test(cls)) return 'dark';
    try {
      if (view && view.matchMedia && view.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch (_) {}
    return 'light';
  }

  // LinkedIn sets box model, padding and white-space on the light-DOM host.
  // Those author !important rules beat :host, so the lock has to be inline.
  function setImp(el, prop, value) {
    if (!el || !el.style || typeof el.style.setProperty !== 'function') return;
    el.style.setProperty(prop, value, 'important');
  }

  function lockHostBox(panel) {
    if (!panel || !panel.style || typeof panel.style.setProperty !== 'function') return;
    // LinkedIn author !important rules beat :host. Inline important keeps the
    // panel fixed and above the jobs-tracker scaffold.
    setImp(panel, 'position', 'fixed');
    setImp(panel, 'z-index', '2147483646');
    setImp(panel, 'display', 'flex');
    setImp(panel, 'box-sizing', 'border-box');
    setImp(panel, 'margin', '0');
    setImp(panel, 'padding', '0');
    setImp(panel, 'min-width', '0');
    setImp(panel, 'white-space', 'normal');
  }

  function watchHostTheme(panel, doc) {
    if (!panel) return;
    lockHostBox(panel);
    function apply() {
      panel.removeAttribute('data-theme');
    }
    apply();
    installPanel(panel, doc);
    if (panel.__btThemeWatch || typeof MutationObserver === 'undefined' || !doc) return;
    panel.__btThemeWatch = true;
    var obs = new MutationObserver(apply);
    obs.observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (doc.body) obs.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
  }

  var PANEL_WIDTH = 336;
  var NAV_SELECTORS = [
    'header.global-nav',
    '#global-nav',
    '.global-nav',
    'header[role="banner"]',
    '[data-apt-topnav]',
  ];

  function formatRunningLabel(text) {
    var t = String(text || '').trim();
    if (/^Working(?:\.{2,}|…)$/.test(t)) return 'Scanning…';
    return t;
  }

  /** Positive finite totals are known. null, undefined, 0, NaN and "null" are not. */
  function parseKnownTotal(total) {
    if (total == null) return null;
    if (typeof total === 'string') {
      var token = total.trim().toLowerCase();
      if (!token || token === 'null' || token === 'undefined' || token === 'nan') return null;
      total = Number(token);
    }
    var n = Number(total);
    if (!isFinite(n) || n <= 0) return null;
    return Math.floor(n);
  }

  function readTotalField(obj) {
    if (!obj || typeof obj !== 'object') return { provided: false, value: undefined };
    if ('total' in obj) return { provided: true, value: obj.total };
    if ('totalExpected' in obj) return { provided: true, value: obj.totalExpected };
    return { provided: false, value: undefined };
  }

  var MODE_PREFIX_RE = /(?:Page-by-page scan|Fast scan)\s*·\s*/gi;

  function readText(n) {
    return n + (Number(n) === 1 ? ' application read' : ' applications read');
  }

  function cleanJoins(text) {
    return String(text || '')
      .replace(/\s*·\s*·\s*/g, ' · ')
      .replace(/^\s*·\s*/, '')
      .replace(/\s*·\s*$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function explicitScanMode(obj) {
    if (!obj || typeof obj !== 'object') return '';
    if (obj.mode === 'api' || obj.mode === 'page') return obj.mode;
    return '';
  }

  function detectScanMode(text, meta) {
    var explicit = explicitScanMode(meta);
    if (explicit) return explicit;
    var raw = String(text || '');
    if (/^\s*Fast scan\b/i.test(raw)) return 'api';
    if (/^\s*Page-by-page scan\b/i.test(raw) || /\bpage\s+\d+/i.test(raw)) return 'page';
    return '';
  }

  /** Explicit api|page on the message wins, then the second argument. Anything else is ignored. */
  function modeSource(raw, meta) {
    if (explicitScanMode(raw)) return raw;
    if (explicitScanMode(meta)) return meta;
    if (meta && typeof meta === 'object') return meta;
    if (raw && typeof raw === 'object') return raw;
    return null;
  }

  /**
   * Progress line keeps the scan mode in plain language.
   * API: "Fast scan · 20 applications read"
   * Page: "Page-by-page scan · page 2 · 20 applications read"
   * "/ N" only when the total is a finite number greater than 0.
   * raw may be a string or { text, count, total, mode }.
   * mode is used only when it is exactly 'api' or 'page'.
   * Any other value, including 'dom', falls back to the text
   * ("Fast scan" / "Page-by-page scan" / "page N").
   */
  function formatPanelStatus(raw, meta) {
    var text = '';
    var count = null;
    var totalInfo = { provided: false, value: undefined };
    if (raw && typeof raw === 'object') {
      text = String(raw.text != null ? raw.text : raw.message != null ? raw.message : raw.status != null ? raw.status : '');
      if (raw.count != null && raw.count !== '') count = Number(raw.count);
      totalInfo = readTotalField(raw);
    } else {
      text = String(raw == null ? '' : raw);
    }
    if (meta && typeof meta === 'object') {
      if (meta.count != null && meta.count !== '') count = Number(meta.count);
      var fromMeta = readTotalField(meta);
      if (fromMeta.provided) totalInfo = fromMeta;
    }
    var scanMode = detectScanMode(text, modeSource(raw, meta));
    text = text.replace(/\s+/g, ' ').trim();
    text = text.replace(MODE_PREFIX_RE, '');
    text = cleanJoins(text);

    var pageNum = '';
    if (scanMode !== 'api') {
      var pageMatch = text.match(/(?:(?:scanning|rereading)\s+)?\bpage\s+(\d+)/i);
      if (pageMatch) {
        pageNum = pageMatch[1];
        text = cleanJoins(text.replace(pageMatch[0], ''));
        if (!scanMode) scanMode = 'page';
      }
    }

    var slash = text.match(/(\d+)\s*\/\s*(null|undefined|nan|\d+)/i);
    if ((count == null || !isFinite(count)) && slash) count = parseInt(slash[1], 10);
    if (count != null && isFinite(count)) count = Math.max(0, Math.floor(count));
    else count = null;

    var known = totalInfo.provided ? parseKnownTotal(totalInfo.value) : slash ? parseKnownTotal(slash[2]) : null;
    if (known != null && count != null && known < count) known = null;

    if (known != null) {
      var shown = count != null ? count : known;
      var label = shown + ' / ' + known;
      if (slash) text = text.replace(slash[0], label);
      else if (!new RegExp('(?:^|\\s)' + shown + '\\s*/\\s*' + known + '(?:\\s|$)').test(text)) {
        text = text ? text + ' · ' + label : label;
      }
    } else {
      if (slash && count != null) text = text.replace(slash[0], readText(count));
      else if (count != null && /^\d+$/.test(text)) text = readText(count);
      else text = text.replace(/(\d+)\s+applications?\b(?!\s+read)/gi, function (_, n) { return readText(n); });
      if (count != null && count > 0 && !/applications? read/.test(text)) {
        text = text ? text + ' · ' + readText(count) : readText(count);
      }
    }
    text = cleanJoins(text);

    var parts = [];
    if (scanMode === 'api') parts.push('Fast scan');
    else if (scanMode === 'page') parts.push('Page-by-page scan');
    if (scanMode === 'page' && pageNum) parts.push('page ' + pageNum);
    if (text) parts.push(text);
    return {
      text: parts.join(' · '),
      knownTotal: known != null,
      scanMode: scanMode,
    };
  }

  function formatMiniStatus(text) {
    var full = String(text || '').trim();
    var short = full.replace(/^(?:Fast scan|Page-by-page scan)\s*·\s*/i, '').trim();
    return short || full;
  }

  function rememberScanMode(panel, mode) {
    if (!panel) return;
    if (mode === 'api' || mode === 'page') panel.setAttribute('data-scan-mode', mode);
    else panel.removeAttribute('data-scan-mode');
  }

  function externalLinkRel() {
    return 'noopener noreferrer';
  }

  function statusFromElement(el) {
    if (!el) return formatPanelStatus('');
    if (el.hasAttribute('data-total')) {
      var raw = el.getAttribute('data-total');
      var total = raw == null || raw === '' || raw === 'null' || raw === 'undefined' ? null : raw;
      return formatPanelStatus(el.textContent, { total: total });
    }
    return formatPanelStatus(el.textContent);
  }

  function shadowQuery(panel, sel) {
    if (!panel) return null;
    var root = panel.shadowRoot || panel;
    return root.querySelector(sel);
  }

  function measureNavBottom(doc, view) {
    var vh = (view && view.innerHeight) || 800;
    var best = 0;
    var i;
    var j;
    for (i = 0; i < NAV_SELECTORS.length; i++) {
      var nodes = doc.querySelectorAll(NAV_SELECTORS[i]);
      for (j = 0; j < nodes.length; j++) {
        var r = nodes[j].getBoundingClientRect();
        if (r.height < 20 || r.bottom <= 0 || r.top > 80) continue;
        if (r.bottom > best && r.bottom < vh * 0.5) best = r.bottom;
      }
    }
    return best || 52;
  }

  /** Dock to the right edge. Minimized, it is a small box in the same corner. */
  function layoutPanel(panel) {
    if (!panel || !panel.ownerDocument) return;
    var doc = panel.ownerDocument;
    var view = doc.defaultView || root;
    setImp(panel, 'top', Math.round(measureNavBottom(doc, view)) + 'px');
    setImp(panel, 'right', '0');
    setImp(panel, 'left', 'auto');
    setImp(panel, 'bottom', panel.classList.contains('apt-min') ? 'auto' : '0');
    setImp(panel, 'width', PANEL_WIDTH + 'px');
    setImp(panel, 'max-width', '100vw');
    setImp(panel, 'height', 'auto');
    setImp(panel, 'max-height', 'none');
  }

  function setMinimized(panel, on) {
    if (!panel) return;
    panel.classList.toggle('apt-min', !!on);
    var expanded = !on;
    var buttons = [];
    var a = shadowQuery(panel, '#app-tracker-scrape-min');
    var b = shadowQuery(panel, '#app-tracker-scrape-expand');
    if (a) buttons.push(a);
    if (b) buttons.push(b);
    var i;
    for (i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-expanded', expanded ? 'true' : 'false');
      buttons[i].setAttribute('aria-label', expanded ? 'Minimize' : 'Expand');
    }
    layoutPanel(panel);
  }

  function bindRewriter(el, format, emphasize) {
    if (!el || typeof MutationObserver === 'undefined') {
      if (el) {
        var once = format(el.textContent);
        if (once !== el.textContent) el.textContent = once;
        if (emphasize) paintCounts(el);
      }
      return;
    }
    var lock = false;
    function paint() {
      if (lock) return;
      var next = format(el.textContent);
      lock = true;
      if (next !== el.textContent) el.textContent = next;
      if (emphasize) paintCounts(el);
      lock = false;
    }
    paint();
    var mo = new MutationObserver(paint);
    mo.observe(el, { characterData: true, subtree: true, childList: true });
  }

  function syncMini(panel) {
    var phase = shadowQuery(panel, '#app-tracker-scrape-phase');
    var phaseMini = shadowQuery(panel, '#app-tracker-scrape-phase-mini');
    if (phase && phaseMini && phaseMini.textContent !== phase.textContent) phaseMini.textContent = phase.textContent;
    var status = shadowQuery(panel, '#app-tracker-scrape-status');
    var statusMini = shadowQuery(panel, '#app-tracker-scrape-status-mini');
    if (status && statusMini) {
      var mini = formatMiniStatus(status.textContent);
      if (statusMini.textContent !== mini) statusMini.textContent = mini;
      paintCounts(statusMini);
    }
    var bar = shadowQuery(panel, '#app-tracker-scrape-bar');
    var barMini = shadowQuery(panel, '#app-tracker-scrape-bar-mini');
    if (bar && barMini && barMini.style.width !== bar.style.width) barMini.style.width = bar.style.width;
    var prog = shadowQuery(panel, '#app-tracker-scrape-progress');
    var progMini = shadowQuery(panel, '#app-tracker-scrape-progress-mini');
    if (prog && progMini) {
      progMini.classList.toggle('is-indeterminate', prog.classList.contains('is-indeterminate'));
    }
  }

  function applyProgressMode(panel) {
    var statusEl = shadowQuery(panel, '#app-tracker-scrape-status');
    var prog = shadowQuery(panel, '#app-tracker-scrape-progress');
    var rootEl = shadowQuery(panel, '.apt-root');
    if (!statusEl || !prog) return;
    var formatted = statusFromElement(statusEl);
    rememberScanMode(panel, formatted.scanMode);
    var phase = rootEl ? rootEl.getAttribute('data-phase') : '';
    var scanning = phase === 'scanning' || /scanning/i.test(formatted.text);
    var indeterminate = scanning && !formatted.knownTotal;
    prog.classList.toggle('is-indeterminate', indeterminate);
    if (indeterminate) prog.removeAttribute('aria-valuenow');
    syncMini(panel);
  }

  function festive() {
    var F = globalThis.AppTrackerFestive;
    return F && F.active() ? F : null;
  }

  function festiveHtml() {
    var F = festive();
    return F ? '<div class="apt-fest">' + F.scene() + '<p>May every application get a reply next year.</p></div>' : '';
  }

  /** Shown one at a time while a scan runs. */
  var JOKES = [
    'Sorting out the companies that never got back to you…',
    'Looking up “we’ll be in touch shortly” on the calendar…',
    'Counting the ones who took your resume and went quiet…',
    'Calculating the exact value of “we value your application”…',
    'Making a note of junior roles that want five years of experience…',
    'Counting job ads that say “competitive salary” and skip the number…',
    'Saying hi to everyone posting the same job for the fourth time…',
    'Converting “fast-paced environment” into overtime hours…',
    'Asking the “we’re a family here” companies about the inheritance…',
    'Measuring the emotion in automated rejection emails… Result: zero.',
    'Lining up everyone who left you on read…',
    'Remembering who made you upload a resume and then type it all again…',
    'Checking which way the “flexible hours” actually flex…',
    'Looking for roles that were put on hold and left in the freezer…',
    'Checking whether interview round eight has a final boss…',
    'Weighing the three-week project they called “a quick case study”…',
    'Flagging offices with free fruit and no raises…',
    'Finding the “remote” jobs that want you in five days a week…',
    'Translating “your application is still under review”… It says: ghosted.',
    'Counting these by hand would have made your fingers resign…',
    'Grab a coffee, we’ve got this part. You have filled in enough forms…',
    'Feeling a little sorry for the companies that missed out on you…',
  ];
  var JOKE_MS = 6000;

  /** Start on "scanning", stop on every other phase. Shuffled, so each scan reads differently. */
  function setJokes(panel, on) {
    var box = shadowQuery(panel, '#app-tracker-scrape-joke');
    if (!panel || !box) return;
    if (!on) {
      clearInterval(panel.__btJokeTimer);
      panel.__btJokeTimer = null;
      return;
    }
    if (panel.__btJokeTimer) return;
    var F = festive();
    var order = JOKES.concat(F ? F.JOKES : []).map(function (text) { return { text: text, k: Math.random() }; })
      .sort(function (a, b) { return a.k - b.k; });
    var i = 0;
    function next() {
      if (!panel.isConnected) return setJokes(panel, false);
      var line = document.createElement('span');
      line.textContent = order[i++ % order.length].text;
      box.replaceChildren(line);
    }
    next();
    panel.__btJokeTimer = setInterval(next, JOKE_MS);
  }

  function fixBlankLinks(panel) {
    var scope = panel.shadowRoot || panel;
    var links = scope.querySelectorAll('a[target="_blank"]');
    var i;
    for (i = 0; i < links.length; i++) links[i].setAttribute('rel', externalLinkRel());
  }

  function installPanel(panel, doc) {
    if (!panel) return;
    if (panel.__btPanelInstalled) return;
    panel.__btPanelInstalled = true;
    doc = doc || panel.ownerDocument;
    panel.setAttribute('lang', 'en');
    panel.setAttribute('aria-label', 'Application Tracker');
    fixBlankLinks(panel);
    var minBtn = shadowQuery(panel, '#app-tracker-scrape-min');
    var expBtn = shadowQuery(panel, '#app-tracker-scrape-expand');
    function toggleMin() {
      setMinimized(panel, !panel.classList.contains('apt-min'));
    }
    if (minBtn) minBtn.addEventListener('click', toggleMin);
    if (expBtn) expBtn.addEventListener('click', toggleMin);
    ensureDocumentFonts(doc);
    bindRewriter(shadowQuery(panel, '#app-tracker-scrape-status'), function () {
      return statusFromElement(shadowQuery(panel, '#app-tracker-scrape-status')).text;
    }, true);
    bindRewriter(shadowQuery(panel, '#app-tracker-scrape-start'), formatRunningLabel);
    var statusEl = shadowQuery(panel, '#app-tracker-scrape-status');
    if (statusEl && typeof MutationObserver !== 'undefined') {
      var statusMo = new MutationObserver(function () {
        applyProgressMode(panel);
        syncMini(panel);
      });
      statusMo.observe(statusEl, { characterData: true, subtree: true, childList: true });
    }
    var phaseEl = shadowQuery(panel, '#app-tracker-scrape-phase');
    if (phaseEl && typeof MutationObserver !== 'undefined') {
      var phaseMo = new MutationObserver(function () {
        syncMini(panel);
        applyProgressMode(panel);
      });
      phaseMo.observe(phaseEl, { characterData: true, subtree: true, childList: true });
    }
    var bar = shadowQuery(panel, '#app-tracker-scrape-bar');
    if (bar && typeof MutationObserver !== 'undefined') {
      var barMo = new MutationObserver(function () {
        syncMini(panel);
      });
      barMo.observe(bar, { attributes: true, attributeFilter: ['style'] });
    }
    applyProgressMode(panel);
    syncMini(panel);
    if (typeof MutationObserver !== 'undefined') {
      var classMo = new MutationObserver(function () {
        if (panel.classList.contains('apt-collapsed')) panel.__btWasCollapsed = true;
        else if (panel.__btWasCollapsed) {
          panel.__btWasCollapsed = false;
          if (panel.classList.contains('apt-min')) panel.classList.remove('apt-min');
          setMinimized(panel, false);
        }
        layoutPanel(panel);
      });
      classMo.observe(panel, { attributes: true, attributeFilter: ['class'] });
    }
    var view = doc && doc.defaultView;
    if (view) view.addEventListener('resize', function () { layoutPanel(panel); });
    layoutPanel(panel);
  }

  function iconButton(id, label, expanded, glyph) {
    return (
      '<button type="button" class="apt-icon" id="' +
      id +
      '" aria-label="' +
      label +
      '"' +
      (expanded == null ? '' : ' aria-expanded="' + (expanded ? 'true' : 'false') + '"') +
      '><span aria-hidden="true">' +
      glyph +
      '</span></button>'
    );
  }

  function panelInnerHtml(opts) {
    opts = opts || {};
    return (
      '<div class="apt-mini">' +
      '<div class="apt-mini-top">' +
      '<div class="apt-title">Application Tracker</div>' +
      '<span class="apt-phase" id="app-tracker-scrape-phase-mini">Ready</span>' +
      iconButton('app-tracker-scrape-expand', 'Expand', false, '▢') +
      '</div>' +
      '<div class="apt-mini-status" id="app-tracker-scrape-status-mini"></div>' +
      '<div class="apt-bar apt-bar-mini" id="app-tracker-scrape-progress-mini" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Scan progress"><div id="app-tracker-scrape-bar-mini" class="apt-bar-fill"></div></div>' +
      '<button id="app-tracker-scrape-stop-mini" type="button" class="apt-stop" hidden>Stop</button>' +
      '</div>' +
      '<div class="apt-body">' +
      '<div class="apt-head">' +
      '<div class="apt-title" id="app-tracker-scrape-title">Application Tracker</div>' +
      '<span class="apt-phase" id="app-tracker-scrape-phase">Ready</span>' +
      iconButton('app-tracker-scrape-min', 'Minimize', true, '–') +
      iconButton('app-tracker-scrape-close', 'Close', null, '×') +
      '</div>' +
      '<div class="apt-field">' +
      '<label class="apt-range-label" for="app-tracker-scrape-range">Time range</label>' +
      '<select id="app-tracker-scrape-range" class="apt-range">' +
      (opts.rangeOptionsHtml || '') +
      '</select>' +
      '</div>' +
      '<div class="apt-hero">' +
      '<div id="app-tracker-scrape-pct" class="apt-pct" aria-hidden="true">0%</div>' +
      '<div class="apt-bar" id="app-tracker-scrape-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Scan progress"><div id="app-tracker-scrape-bar" class="apt-bar-fill"></div></div>' +
      '<div id="app-tracker-scrape-status" class="apt-status" role="status" aria-live="polite"></div>' +
      '<div id="app-tracker-scrape-joke" class="apt-joke" aria-hidden="true"></div>' +
      festiveHtml() +
      '</div>' +
      '<div id="app-tracker-scrape-keepopen" class="apt-keepopen" hidden></div>' +
      '<div class="apt-actions">' +
      '<button id="app-tracker-scrape-stop" type="button" class="apt-stop" hidden>Stop</button>' +
      '<button id="app-tracker-scrape-results" type="button" class="apt-results" hidden>My results</button>' +
      '<button id="app-tracker-scrape-start" type="button" class="apt-start">Start</button>' +
      '</div>' +
      (opts.creditHtml || '') +
      '</div>'
    );
  }

  var FONT_LATIN_EXT =
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
  var FONT_LATIN =
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

  function fontFileUrl(name) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('fonts/' + name);
      }
    } catch (e) {}
    return 'fonts/' + name;
  }

  function fontFaceCss() {
    var weights = [400, 500, 600, 700];
    var css = '';
    var i;
    for (i = 0; i < weights.length; i++) {
      var w = weights[i];
      css +=
        '@font-face{font-family:"Inter Tight";font-style:normal;font-weight:' +
        w +
        ';font-display:swap;src:url("' +
        fontFileUrl('inter-tight-latin-ext-' + w + '.woff2') +
        '") format("woff2");unicode-range:' +
        FONT_LATIN_EXT +
        '}';
      css +=
        '@font-face{font-family:"Inter Tight";font-style:normal;font-weight:' +
        w +
        ';font-display:swap;src:url("' +
        fontFileUrl('inter-tight-latin-' + w + '.woff2') +
        '") format("woff2");unicode-range:' +
        FONT_LATIN +
        '}';
    }
    return css;
  }

  function ensureDocumentFonts(doc) {
    if (!doc || !doc.head || doc.getElementById('bt-inter-tight')) return;
    var style = doc.createElement('style');
    style.id = 'bt-inter-tight';
    style.textContent = fontFaceCss();
    doc.head.appendChild(style);
  }

  function countsLookPainted(el, text) {
    if (el.__btCountText !== text) return false;
    if (!/\d/.test(text)) return true;
    return !!el.querySelector('b.stat');
  }

  function paintCounts(el) {
    if (!el) return;
    var text = el.textContent;
    if (countsLookPainted(el, text)) return;
    el.__btCountText = text;
    var html = escapeHtml(text).replace(/(%?\d[\d.,]*)/g, '<b class="stat">$1</b>');
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  function panelCss() {
    return (
      fontFaceCss() +
      ':host{color-scheme:light;--font:\"Inter Tight\",Inter,\"Segoe UI\",sans-serif;' +
      '--paper:#ffffff;--card:#ffffff;--sand:#f3f8fc;--ink:#1d2226;--muted:#3d4c5c;--line:#d6e0e8;' +
      '--focus:#0a66c2;--accent:#0a66c2;--accent-pressed:#004182;--accent-disabled:#8eb4d8;--on-accent:#fff;' +
      '--accent-text:#0a66c2;--ok:#1f6b3a;--danger:#9f2b2b;--danger-soft:#fdecec;' +
      'position:fixed;top:52px;right:0;bottom:0;z-index:1000;width:336px;max-width:100vw;' +
      'display:flex;flex-direction:column;overflow:hidden;margin:0 !important;padding:0 !important;' +
      'box-sizing:border-box !important;min-width:0 !important;white-space:normal !important;' +
      'background:var(--card);color:var(--ink);border:0;border-left:1px solid var(--line);border-radius:0;' +
      'box-shadow:-6px 0 20px rgba(16,42,67,.10);font:400 13px/1.45 var(--font);}' +
      ':host(.apt-collapsed){display:none !important}' +
      ':host(.apt-min){height:auto;border-bottom:1px solid var(--line);border-bottom-left-radius:12px}' +
      '*,*::before,*::after{box-sizing:border-box;min-width:0;max-width:100%}' +
      '.apt-root{display:flex;flex-direction:column;min-width:0;min-height:0;max-width:100%;flex:1 1 auto;overflow:hidden;white-space:normal;overflow-wrap:anywhere}' +
      ':host(.apt-min) .apt-body{display:none}' +
      ':host(.apt-min) .apt-mini{display:flex}' +
      '.apt-mini{display:none;flex-direction:column;gap:2px;padding:4px 16px 6px;min-width:0;max-width:100%}' +
      '.apt-mini-top{display:flex;align-items:center;gap:8px;min-width:0;min-height:32px}' +
      '.apt-mini-status{font:500 12px/1.2 var(--font);color:var(--ink);overflow-wrap:anywhere;min-width:0;max-width:100%}' +
      '.apt-body{display:flex;flex-direction:column;gap:12px;padding:16px;min-width:0;min-height:0;max-width:100%;flex:1 1 auto;overflow:hidden}' +
      '.apt-head,.apt-field,.apt-actions,.apt-hero,.apt-credit{min-width:0;max-width:100%}' +
      '.apt-head{user-select:none;-webkit-user-select:none;display:flex;align-items:center;gap:2px;margin:0}' +
      '.apt-title{font:600 16px/1.25 var(--font);letter-spacing:-.02em;flex:1 1 auto;min-width:0;overflow-wrap:anywhere}' +
      '.apt-head .apt-title{flex:1 1 auto;min-width:0;overflow-wrap:normal;word-break:normal}' +
      '.apt-phase{flex:0 1 auto;max-width:46%;font:600 12px/1.2 var(--font);padding:4px 8px;border-radius:999px;border:1px solid var(--line);color:var(--ink);background:var(--sand);overflow-wrap:anywhere}' +
      '.apt-head .apt-phase{flex-shrink:0;max-width:none;white-space:nowrap;overflow-wrap:normal;word-break:normal}' +
      '.apt-head .apt-icon{width:26px;height:26px}' +
      '.apt-root[data-phase="scanning"] .apt-phase{border-color:var(--accent-text);color:var(--accent-text)}' +
      '.apt-root[data-phase="done"] .apt-phase{border-color:var(--ok);color:var(--ok)}' +
      '.apt-root[data-phase="stopped"] .apt-phase{border-color:var(--muted);color:var(--ink)}' +
      '.apt-root[data-phase="error"] .apt-phase{border-color:var(--danger);color:var(--danger);background:var(--danger-soft)}' +
      '.apt-icon{flex:none;width:32px;height:32px;padding:0;border-radius:8px;border:1px solid transparent;background:transparent;' +
      'color:var(--ink);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font:600 18px/1 var(--font);overflow:hidden}' +
      '.apt-icon:hover{background:var(--sand)}' +
      '.apt-field{display:flex;flex-direction:column;gap:4px}' +
      '.apt-hero{flex:1 1 auto;display:flex;flex-direction:column;gap:12px;padding-top:12px;overflow-y:auto}' +
      '.apt-pct{font:600 48px/1 var(--font);letter-spacing:-.03em;font-variant-numeric:tabular-nums;color:var(--accent)}' +
      '.apt-joke{margin-top:12px;font:500 17px/1.45 var(--font);letter-spacing:-.01em;color:var(--ink);text-wrap:pretty}' +
      '.apt-joke span{display:block;animation:apt-joke .5s ease both}' +
      '.apt-fest{flex:none;margin-top:auto;border-radius:12px;overflow:hidden;border:1px solid var(--line)}' +
      '.apt-fest svg{display:block;width:100%;height:auto;background:linear-gradient(#00264a,#0a5cb0)}.apt-fest p{margin:0;padding:4px 12px 12px;text-align:center;font:600 13px/1.4 var(--font);color:var(--ink)}' +
      '@media (max-height:680px){.apt-fest{display:none}}' +
      '@keyframes apt-joke{from{opacity:0;transform:translateY(8px)}}' +
      '.apt-root:not([data-phase="scanning"]) .apt-joke,.apt-root:not([data-phase="scanning"]):not([data-phase="done"]) .apt-pct,' +
      '.apt-root[data-phase="idle"] .apt-hero .apt-bar{display:none}' +
      '.apt-range-label{display:block;margin:0;font:500 12px/1.45 var(--font);color:var(--muted);overflow-wrap:anywhere}' +
      '.apt-range{display:block;width:100%;max-width:100%;min-width:0;margin:0;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card);font:500 13px/1.2 var(--font);color:var(--ink)}' +
      '.apt-status{margin:0;font:500 13.5px/1.45 var(--font);color:var(--ink);overflow-wrap:anywhere;white-space:normal;min-width:0;max-width:100%}' +
      '.apt-root[data-phase="error"] .apt-status{color:var(--danger)}' +
      '.apt-bar{flex:none;height:12px;width:100%;border-radius:999px;background:var(--sand);border:1px solid var(--line);overflow:hidden;margin:0;max-width:100%}' +
      '.apt-bar-mini{height:4px}' +
      '.apt-bar-fill{height:100%;width:0%;max-width:100%;background:var(--accent);transition:width .35s ease}' +
      '.apt-bar.is-indeterminate .apt-bar-fill{width:100%;opacity:.9;background:repeating-linear-gradient(90deg,var(--accent) 0 12px,transparent 12px 20px);animation:apt-indet 1s linear infinite}' +
      '@keyframes apt-indet{to{transform:translateX(20px)}}' +
      '.apt-keepopen{margin:0;font:400 12px/1.4 var(--font);color:var(--ink);background:var(--sand);border:1px solid var(--line);border-radius:8px;padding:7px 10px;overflow-wrap:anywhere}' +
      '.apt-keepopen[hidden],.apt-results[hidden],.apt-stop[hidden]{display:none !important}' +
      '.apt-actions{display:flex;flex-direction:column;gap:8px;flex:none}' +
      '.apt-stop{font:600 13px/1 var(--font);padding:11px 18px;border:1px solid var(--danger);border-radius:10px;background:var(--danger-soft);color:var(--danger);cursor:pointer;width:100%;max-width:100%;min-width:0}' +
      '.apt-stop:hover{background:var(--danger);color:var(--on-accent)}' +
      '.apt-stop:disabled{opacity:.7;cursor:progress}' +
      '.apt-mini .apt-stop{margin-top:4px;padding:8px 12px}' +
      '.apt-results,.apt-start{font:600 13px/1 var(--font);padding:11px 18px;border:0;border-radius:10px;color:var(--on-accent);cursor:pointer;width:100%;max-width:100%;min-width:0}' +
      '.apt-results{background:var(--accent)}' +
      '.apt-results:hover{background:var(--accent-pressed)}' +
      'b.stat{font-weight:700;font-variant-numeric:tabular-nums}' +
      '.apt-start{background:var(--accent)}' +
      '.apt-start:hover{background:var(--accent-pressed)}' +
      '.apt-start:disabled{background:var(--accent-disabled);color:var(--on-accent);cursor:progress;box-shadow:none}' +
      '.apt-credit{text-align:start;margin:0;padding-top:12px;border-top:1px solid var(--line);font-size:12px;line-height:1.45;overflow-wrap:anywhere}' +
      '.apt-credit .credit-name,.apt-credit .credit-links{font:500 12px/1.45 var(--font);color:var(--muted);overflow-wrap:anywhere;white-space:normal;max-width:100%}' +
      '.apt-credit a{color:var(--accent-text);text-decoration:underline;text-underline-offset:2px;white-space:normal;overflow-wrap:anywhere;word-break:break-word;max-width:100%}' +
      '.apt-credit .credit-sep{margin:0 5px;color:var(--muted)}' +
      'button:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid var(--focus);outline-offset:2px}' +
      '@media (prefers-reduced-motion:reduce){:host,.apt-body,.apt-mini,.apt-bar-fill{transition:none !important}' +
      '.apt-bar.is-indeterminate .apt-bar-fill{animation:none}.apt-joke span{animation:none}}'
    );
  }

  var api = {
    shouldShowGoToResults: shouldShowGoToResults,
    escapeHtml: escapeHtml,
    humanEndReason: humanEndReason,
    shouldCollapseOnMount: shouldCollapseOnMount,
    phaseLabel: phaseLabel,
    readHostTheme: readHostTheme,
    watchHostTheme: watchHostTheme,
    panelInnerHtml: panelInnerHtml,
    panelCss: panelCss,
    formatPanelStatus: formatPanelStatus,
    formatMiniStatus: formatMiniStatus,
    rememberScanMode: rememberScanMode,
    externalLinkRel: externalLinkRel,
    parseKnownTotal: parseKnownTotal,
    formatRunningLabel: formatRunningLabel,
    setJokes: setJokes,
    JOKES: JOKES,
    layoutPanel: layoutPanel,
    installPanel: installPanel,
  };

  root.AppTrackerScrapePanelUi = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
