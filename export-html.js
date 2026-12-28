/**
 * Pure HTML report builder for offline export.
 * Browser: global AppTrackerExportHtml. Node: module.exports.
 * Markup mirrors extension/results.html (offline title, empty state, footer).
 * Job links and logos are filtered here, before anything is written into the file.
 */
(function (root) {
  'use strict';

  if (typeof module !== 'undefined' && module.exports && !root.AppTrackerUrlAllow) {
    require('./url-allow.js');
  }

  function escapeJsonForScript(snapshot) {
    return JSON.stringify(snapshot == null ? null : snapshot).replace(/</g, '\\u003c');
  }

  function todayYmd(d) {
    var x = d || new Date();
    var y = x.getFullYear();
    var m = String(x.getMonth() + 1).padStart(2, '0');
    var day = String(x.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function filenameForDate(d) {
    return 'application-report-' + todayYmd(d) + '.html';
  }

  var SHELL = "\n<div id=\"boot-empty\" class=\"empty-boot\">\n  <p class=\"empty-title\">No applications in this report</p>\n  <p>The report shows the applications saved during a scan.</p>\n</div>\n<div class=\"wrap panel-hidden\" id=\"app\">\n  <header class=\"hero\">\n    <div class=\"hero-top\">\n      <div>\n        <p class=\"kicker\">LinkedIn application log <span class=\"dot\" aria-hidden=\"true\"></span> <span id=\"kicker-range\">—</span> <span class=\"dot\" aria-hidden=\"true\"></span> <span id=\"kicker-scraped\">—</span></p>\n        <h1><span class=\"hero-num\" id=\"hero-total\">0</span> applications sent</h1>\n        <p class=\"lede\"><strong id=\"hero-companies\">0</strong> companies. <strong id=\"hero-viewed\">0</strong> applications were viewed, <strong id=\"hero-cv\">0</strong> had your resume downloaded.</p>\n      </div>\n    </div>\n    <div class=\"hero-stats\">\n      <div class=\"unseen-box\">\n        <div class=\"lbl\">Never viewed</div>\n        <div class=\"num\" id=\"unseen-box-num\">0</div>\n        <div class=\"sub\" id=\"unseen-box-sub\">of 0 applications</div>\n      </div>\n      <div class=\"seal\">\n        <div class=\"lbl\">View rate</div>\n        <div class=\"num\" id=\"seal-rate\">0%</div>\n        <div class=\"sub\" id=\"seal-sub\">Resume downloads included</div>\n      </div>\n    </div>\n  </header>\n\n  <aside class=\"note\" aria-labelledby=\"note-title\">\n    <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 11v6M12 7.5v.1M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z\"/></svg>\n    <div>\n      <h2 id=\"note-title\">Don’t give up yet, LinkedIn doesn’t see everything</h2>\n      <p>These numbers only cover views and resume downloads on LinkedIn. Companies may use other hiring tools, reply to you by email, or download your resume without LinkedIn telling you.</p>\n    </div>\n  </aside>\n\n  <section class=\"panel\" aria-labelledby=\"summary-title\">\n    <div class=\"panel-head\">\n      <h2 id=\"summary-title\">Summary</h2>\n      <p>Applications, views and resume downloads.</p>\n    </div>\n    <div class=\"funnel\">\n      <article class=\"step\">\n        <div class=\"k\">Total applications</div>\n        <div class=\"n\" id=\"fn-total\">0</div>\n        <div class=\"track\"><div class=\"fill\" data-bar=\"total\"></div></div>\n        <div class=\"s\">all of them</div>\n      </article>\n      <article class=\"step viewed\">\n        <div class=\"k\">Viewed</div>\n        <div class=\"n\" id=\"fn-viewed\">0</div>\n        <div class=\"track\"><div class=\"fill\" data-bar=\"viewed\"></div></div>\n        <div class=\"s\" id=\"fn-viewed-p\">0%</div>\n        <p class=\"step-note\">Resume downloads included</p>\n      </article>\n      <article class=\"step cv\">\n        <div class=\"k\">Resume downloaded</div>\n        <div class=\"n\" id=\"fn-cv\">0</div>\n        <div class=\"track\"><div class=\"fill\" data-bar=\"cv\"></div></div>\n        <div class=\"s\" id=\"fn-cv-p\">0%</div>\n        <p class=\"step-note\">Out of the viewed ones</p>\n      </article>\n      <article class=\"step repost\">\n        <div class=\"k\">Reposted without a view</div>\n        <div class=\"n\" id=\"fn-repost\">0</div>\n        <div class=\"track\"><div class=\"fill\" data-bar=\"repost\"></div></div>\n        <div class=\"s\" id=\"fn-repost-p\">0%</div>\n        <p class=\"step-note\">Out of the ones not viewed</p>\n      </article>\n    </div>\n    <div class=\"mix-block\">\n      <h3 class=\"mix-title\" id=\"mix-title\">Workplace type</h3>\n      <div class=\"mix\" id=\"mix\"></div>\n    </div>\n  </section>\n\n  <section class=\"panel\" aria-labelledby=\"timeline-title\">\n    <div class=\"panel-head\">\n      <h2 id=\"timeline-title\">When you applied and how many were viewed</h2>\n      <p id=\"timeline-note\"></p>\n    </div>\n    <div id=\"timeline\"></div>\n  </section>\n\n  <section class=\"panel duo\" aria-label=\"How companies responded\">\n    <div>\n      <h2>Viewed you the most</h2>\n      <p class=\"duo-note\">Companies that viewed the most of your applications on LinkedIn.</p>\n      <div class=\"rank\" id=\"rank-seen\"></div>\n    </div>\n    <div>\n      <h2>Never viewed you</h2>\n      <p class=\"duo-note\">Two or more applications and none viewed on LinkedIn.</p>\n      <div class=\"rank\" id=\"rank-silent\"></div>\n    </div>\n  </section>\n\n  <section class=\"panel\" aria-labelledby=\"top-title\">\n    <div class=\"panel-head\">\n      <h2 id=\"top-title\">Companies you applied to most</h2>\n      <p>Click a card to open that company in the archive.</p>\n    </div>\n    <div class=\"tops\" id=\"tops\"></div>\n  </section>\n\n  <section class=\"panel\" id=\"archive\" aria-labelledby=\"archive-title\">\n    <div class=\"panel-head\">\n      <h2 id=\"archive-title\">Archive</h2>\n      <p>Grouped by company.</p>\n    </div>\n    <div class=\"tabs\" id=\"main-tabs\" role=\"tablist\" aria-label=\"Archive views\">\n      <button class=\"tab active\" id=\"tab-companies\" role=\"tab\" aria-selected=\"true\" aria-controls=\"view-companies\" data-view=\"companies\" type=\"button\" tabindex=\"0\">Companies</button>\n      <button class=\"tab\" id=\"tab-viewed\" role=\"tab\" aria-selected=\"false\" aria-controls=\"view-viewed\" data-view=\"viewed\" type=\"button\" tabindex=\"-1\">Viewed</button>\n      <button class=\"tab\" id=\"tab-cv\" role=\"tab\" aria-selected=\"false\" aria-controls=\"view-cv\" data-view=\"cv\" type=\"button\" tabindex=\"-1\">Resume downloaded</button>\n      <button class=\"tab\" id=\"tab-repost-nv\" role=\"tab\" aria-selected=\"false\" aria-controls=\"view-repost-nv\" data-view=\"repost-nv\" type=\"button\" tabindex=\"-1\">Reposted without a view</button>\n      <button class=\"tab\" id=\"tab-gallery\" role=\"tab\" aria-selected=\"false\" aria-controls=\"view-gallery\" data-view=\"gallery\" type=\"button\" tabindex=\"-1\">Logo view</button>\n    </div>\n    <div class=\"toolbar\" id=\"toolbar\">\n      <label class=\"visually-hidden\" for=\"q\">Search company or job title</label>\n      <input type=\"search\" id=\"q\" placeholder=\"Search company or job title…\" autocomplete=\"off\" aria-label=\"Search company or job title\" />\n      <select id=\"sort\" aria-label=\"Sort\">\n        <option value=\"count-desc\">Most applications</option>\n        <option value=\"newest\">Newest first</option>\n        <option value=\"oldest\">Oldest first</option>\n        <option value=\"name-asc\">Company A→Z</option>\n        <option value=\"viewed-first\">Viewed first</option>\n      </select>\n      <div class=\"chip-filters\">\n        <button type=\"button\" class=\"chip\" data-filter=\"viewed\" aria-pressed=\"false\">Viewed</button>\n        <button type=\"button\" class=\"chip\" data-filter=\"cv\" aria-pressed=\"false\">Resume downloaded</button>\n        <button type=\"button\" class=\"chip\" data-filter=\"repost\" aria-pressed=\"false\">Reposted</button>\n        <button type=\"button\" class=\"chip\" data-filter=\"repost-nv\" aria-pressed=\"false\">Reposted without a view</button>\n      </div>\n      <div class=\"meta-line\" id=\"result-meta\" aria-live=\"polite\">—</div>\n      <div class=\"toolbar-actions\">\n        <button type=\"button\" class=\"btn-json\" id=\"btn-json\">JSON</button>\n        <button type=\"button\" class=\"btn-json\" id=\"btn-html\">HTML report</button>\n        <button type=\"button\" class=\"btn-json\" id=\"btn-pdf\">Summary as PDF</button>\n      </div>\n    </div>\n    <div id=\"view-companies\" class=\"company-list\" role=\"tabpanel\" aria-labelledby=\"tab-companies\"></div>\n    <div id=\"view-viewed\" class=\"highlight-list panel-hidden\" role=\"tabpanel\" aria-labelledby=\"tab-viewed\"></div>\n    <div id=\"view-cv\" class=\"highlight-list panel-hidden\" role=\"tabpanel\" aria-labelledby=\"tab-cv\"></div>\n    <div id=\"view-repost-nv\" class=\"highlight-list panel-hidden\" role=\"tabpanel\" aria-labelledby=\"tab-repost-nv\"></div>\n    <div id=\"view-gallery\" class=\"gallery panel-hidden\" role=\"tabpanel\" aria-labelledby=\"tab-gallery\"></div>\n  </section>\n\n  <footer class=\"colophon\">\n    <div>Scanned: <span id=\"ft-scraped\">—</span></div>\n    <div><span id=\"ft-count\">0</span> applications · offline report</div>\n    <div class=\"credit-block\">\n      <div class=\"credit-name\">Open source, not affiliated with LinkedIn</div>\n      <div class=\"credit-links\">\n        __CREDIT_LINKS__\n      </div>\n    </div>\n  </footer>\n</div>\n<div id=\"print-root\" class=\"print-root\" hidden></div>\n";

  function blankAnchorHtml(href, label) {
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
  }

  function creditLinksHtml() {
    return blankAnchorHtml('https://github.com/boracomet/application-tracker-for-linkedin', 'Source code');
  }

  SHELL = SHELL.replace('__CREDIT_LINKS__', creditLinksHtml());

  function allowApi() {
    return root.AppTrackerUrlAllow || null;
  }

  function safeJobUrl(url) {
    var A = allowApi();
    var raw = typeof url === 'string' ? url.trim() : '';
    if (!raw || !A) return '';
    if (typeof A.safeJobUrl === 'function') {
      var out = A.safeJobUrl(raw);
      return typeof out === 'string' ? out.trim() : '';
    }
    if (typeof A.isAllowedJobUrl === 'function' && A.isAllowedJobUrl(raw)) return raw;
    return '';
  }

  function safeLogoUrl(url) {
    var A = allowApi();
    var raw = typeof url === 'string' ? url.trim() : '';
    if (!raw || !A) return '';
    if (typeof A.safeLogoUrl === 'function') {
      var out = A.safeLogoUrl(raw);
      return typeof out === 'string' ? out.trim() : '';
    }
    if (typeof A.isAllowedLogoUrl === 'function' && A.isAllowedLogoUrl(raw)) return raw;
    return '';
  }

  var JOB_URL_KEYS = { jobUrl: true };
  var LOGO_URL_KEYS = { companyLogoUrl: true };

  function scrubSnapshot(value, key) {
    if (Array.isArray(value)) {
      return value.map(function (item) {
        return scrubSnapshot(item, '');
      });
    }
    if (value && typeof value === 'object') {
      var out = {};
      for (var k in value) {
        if (!Object.prototype.hasOwnProperty.call(value, k)) continue;
        var next = scrubSnapshot(value[k], k);
        if (typeof next === 'undefined') continue;
        out[k] = next;
      }
      return out;
    }
    if (typeof value !== 'string') return value;
    if (JOB_URL_KEYS[key]) return safeJobUrl(value) || undefined;
    if (LOGO_URL_KEYS[key]) return safeLogoUrl(value) || undefined;
    return value;
  }

  // The saved report renders titles and logos itself. It must not ship the allowlist.
  function reportResultsJs(src) {
    var s = String(src || '');
    var from = s.indexOf('function allowedJobHref(');
    var to = s.indexOf('function logoEl(');
    if (from < 0 || to < from) return s;
    return (
      s.slice(0, from) +
      'function allowedJobHref(url) {\n' +
      "  return String(url || '').trim();\n" +
      '}\n' +
      'function allowedLogoSrc(url) {\n' +
      "  return String(url || '').trim();\n" +
      '}\n' +
      s.slice(to)
    );
  }

  function scriptBody(src) {
    return String(src || '').replace(/<\/(script)/gi, '<\\/$1');
  }

  function buildStandaloneHtml(opts) {
    opts = opts || {};
    var snapshot = scrubSnapshot(opts.snapshot || { applications: [] });
    var css = String(opts.css || '');
    var statusJs = String(opts.statusJs || '');
    var resultsJs = reportResultsJs(opts.resultsJs || '');
    var dataJson = escapeJsonForScript(snapshot);
    var assetsJson = escapeJsonForScript({
      css: css,
      statusJs: statusJs,
      resultsJs: resultsJs,
    });

    return (
      '<!DOCTYPE html>\n' +
      '<html lang="en">\n' +
      '<head>\n' +
      '<meta charset="UTF-8" />\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1" />\n' +
      '<meta name="color-scheme" content="light" />\n' +
      '<title>Application Tracker (offline report)</title>\n' +
      '<style>\n' +
      css +
      '\n</style>\n' +
      '</head>\n' +
      '<body data-embedded="1">\n' +
      SHELL +
      '<script>\n' +
      'window.__APP_TRACKER_SNAPSHOT__ = ' +
      dataJson +
      ';\n' +
      'window.__APP_TRACKER_ASSETS__ = ' +
      assetsJson +
      ';\n' +
      '</script>\n' +
      '<script>\n' +
      scriptBody(statusJs) +
      '\n</script>\n' +
      '<script>\n' +
      scriptBody(resultsJs) +
      '\n</script>\n' +
      '</body>\n' +
      '</html>\n'
    );
  }

  var api = {
    buildStandaloneHtml: buildStandaloneHtml,
    escapeJsonForScript: escapeJsonForScript,
    filenameForDate: filenameForDate,
    todayYmd: todayYmd,
  };

  root.AppTrackerExportHtml = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
