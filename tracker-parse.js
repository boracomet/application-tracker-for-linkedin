/**
 * Pure tracker-row text parsing + dedupe keys (no DOM).
 * Used by scrape.js and node tests.
 */
(function (root) {
  'use strict';

  var CLOSED_PHRASE = 'No longer accepting applications';
  var REL_ONCE = '\\d+\\s+(?:minute|hour|day|week|month|year)s?\\s+ago';
  var REPOST_RE = /\breposted\b/i;
  var UNKNOWN_COMPANY = 'Unknown company';
  var uniqKeep = 0;

  var COUNTRY =
    '(?:Türkiye|Turkey|Turkiye|Germany|Deutschland|United Kingdom|UK|USA|United States|Netherlands|Nederland|Poland|Polska|Canada|France|Spain|Espa\u00f1a|Italy|Italia|European Union|EMEA|Europe|Avrupa)';
  var COUNTRY_ONLY_RE = new RegExp('^' + COUNTRY + '(?:\\s*\\([^)]*\\))?$', 'i');
  var ENDS_WITH_COUNTRY_RE = new RegExp(',\\s*' + COUNTRY + '(?:\\s*\\([^)]*\\))?$', 'i');
  var LEGAL_SUFFIX_RE =
    /,\s*(?:Inc|Ltd|LLC|L\.L\.C|GmbH|AG|S\.A|A\.Ş|A\.S|Ltd\.?\s*Şti|Corp|Co|PLC|BV|B\.V|SRL|S\.R\.L|Oy|AB|AS|SE)\.?\b/i;

  /**
   * Location / work-type strings that must never be used as company names.
   * A company name that merely contains a country word ("Randstad Germany",
   * "Octet Turkey") is still a company.
   */
  function isLocationLike(text) {
    var s = String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s || s.length < 2) return false;
    if (COUNTRY_ONLY_RE.test(s)) return true;
    if (/\((?:Uzaktan|Hybrid|Hibrit|İş yerinde|Remote|On-?site)\)/i.test(s)) return true;
    if (/^(?:Uzaktan|Hybrid|Hibrit|İş yerinde|Remote|On-?site)$/i.test(s)) return true;
    if (LEGAL_SUFFIX_RE.test(s)) return false;
    if (ENDS_WITH_COUNTRY_RE.test(s)) return true;
    // "Istanbul, Turkey" / "Berlin, Germany" / "Berlin (On-site)"
    if (/^[A-ZÇĞİÖŞÜÂÂa-zçğıöşüââ\s\-']+,\s*[A-ZÇĞİÖŞÜ]/u.test(s)) {
      return true;
    }
    if (/\([^)]*(?:Uzaktan|Hybrid|Hibrit|İş yerinde|Remote|On-?site)[^)]*\)/i.test(s) && s.length < 80) {
      return true;
    }
    return false;
  }

  /**
   * Resolve company vs location when LinkedIn shows "Berlin · (Remote)" without a company.
   * @returns {{company:string|null,location:string|null,workType:string|null}}
   */
  function resolveCompanyAndLocation(opts) {
    opts = opts || {};
    var company = opts.company != null ? String(opts.company).replace(/\s+/g, ' ').trim() : '';
    var location = opts.location != null ? String(opts.location).replace(/\s+/g, ' ').trim() : '';
    var workType = opts.workType != null ? String(opts.workType).replace(/\s+/g, ' ').trim() : '';
    var logoCompany = opts.logoCompany != null ? String(opts.logoCompany).replace(/\s+/g, ' ').trim() : '';
    var ariaCompany = opts.ariaCompany != null ? String(opts.ariaCompany).replace(/\s+/g, ' ').trim() : '';

    if (company && isLocationLike(company)) {
      // Mis-parsed: location (and maybe work type) sat in the company slot
      if (!location) location = company;
      else if (!workType && /\((?:Uzaktan|Hybrid|Hibrit|İş yerinde|Remote)/i.test(location)) {
        workType = location;
        location = company;
      } else if (!workType) {
        location = company + (location ? ' · ' + location : '');
      }
      company = '';
    }

    if (location && !workType) {
      var wt = location.match(/\(([^)]*(?:Uzaktan|Hybrid|Hibrit|İş yerinde|Remote|On-?site)[^)]*)\)/i);
      if (wt) {
        workType = wt[1].trim();
        location = location.replace(wt[0], '').replace(/\s*[·•]\s*$/, '').trim();
      }
    }

    if (!company) {
      if (logoCompany && !isLocationLike(logoCompany)) company = logoCompany;
      else if (ariaCompany && !isLocationLike(ariaCompany)) company = ariaCompany;
    }

    if (!company) company = UNKNOWN_COMPANY;

    return {
      company: company || null,
      location: location || null,
      workType: workType || null,
    };
  }

  function canonicalText(text) {
    var S = root.AppTrackerStatus;
    return S && S.canonicalText ? S.canonicalText(text) : String(text == null ? '' : text);
  }

  /**
   * The age that belongs to the application. A row also carries posting and "viewed" ages,
   * so an explicit "Applied" wins and posting ages are never used.
   */
  function pickAppliedAge(text) {
    var s = canonicalText(text).replace(/\s+/g, ' ');
    var m =
      s.match(new RegExp('\\b(applied\\s+' + REL_ONCE + ')', 'i')) ||
      s.match(new RegExp('(?<!\\b(?:posted|reposted|viewed|downloaded)\\s)\\b(' + REL_ONCE + ')(?!\\s+(?:viewed|downloaded))', 'i'));
    return m ? m[1].trim() : null;
  }

  function detectCv(blob) {
    if (root.AppTrackerStatus && root.AppTrackerStatus.detectCvDownloaded) {
      return root.AppTrackerStatus.detectCvDownloaded(blob);
    }
    return /(?:resume|cv)\s+downloaded/i.test(String(blob || ''));
  }

  function detectViewed(blob) {
    if (root.AppTrackerStatus && root.AppTrackerStatus.detectApplicationViewed) {
      return root.AppTrackerStatus.detectApplicationViewed(blob);
    }
    return /application\s+viewed/i.test(String(blob || '')) && !/without a view/i.test(String(blob || ''));
  }

  /**
   * Parse applied / publish / closed / viewed / cv from a single row's text blob.
   */
  function parseTrackerRowText(blob) {
    var text = canonicalText(blob).replace(/\s+/g, ' ').trim();
    var appliedAt = pickAppliedAge(text);

    var closed =
      text.indexOf(CLOSED_PHRASE) !== -1 ||
      /no longer (accepting|taking) applications/i.test(text);

    var publishedAt = null;
    var repostPhrase = false;
    var repTimed = text.match(new RegExp('\\breposted\\s+' + REL_ONCE, 'i'));
    var pubTimed = text.match(new RegExp('\\bposted\\s+' + REL_ONCE, 'i'));
    if (REPOST_RE.test(text)) {
      repostPhrase = true;
      publishedAt = repTimed ? repTimed[0] : pubTimed ? pubTimed[0] : 'Reposted';
    } else if (pubTimed) {
      publishedAt = pubTimed[0];
    }

    var postingStatus = null;
    if (closed) postingStatus = CLOSED_PHRASE;
    else if (publishedAt) postingStatus = publishedAt;

    return {
      appliedAt: appliedAt,
      publishedAt: publishedAt,
      postingStatus: postingStatus,
      repostPhrase: repostPhrase,
      closed: closed,
      applicationViewed: detectViewed(text),
      cvDownloaded: detectCv(text),
      rawStatus: text || null,
    };
  }

  function rowDedupeKey(row) {
    if (!row) return 'keep:' + ++uniqKeep;
    var applied = row.appliedAt ? String(row.appliedAt).replace(/\s+/g, ' ').trim() : '';
    if (row.jobId) {
      // Same job may appear twice with different applied times — keep both.
      return applied ? 'id:' + String(row.jobId) + '|' + applied : 'id:' + String(row.jobId);
    }
    var url = row.jobUrl ? String(row.jobUrl) : '';
    if (url) {
      var m = url.match(/\/jobs\/view\/(\d+)/);
      if (m) {
        return applied ? 'id:' + m[1] + '|' + applied : 'id:' + m[1];
      }
      return applied ? 'url:' + url + '|' + applied : 'url:' + url;
    }
    // Deleted / no-link rows: stable synthetic key (include page when known)
    var syn =
      'syn:' +
      (row.company || '') +
      '|' +
      (row.jobTitle || '') +
      '|' +
      applied +
      '|' +
      (row._pageIndex != null ? String(row._pageIndex) : '');
    if (syn !== 'syn:|||') return syn;
    return 'keep:' + ++uniqKeep;
  }

  function resetDedupeCounter() {
    uniqKeep = 0;
  }

  var AGE_STOP_CONSECUTIVE = 5;
  var AGE_STOP_FULL_PAGE_MIN_PARSED = 3;

  function ymd(date) {
    if (!date) return '';
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1);
    var day = String(date.getDate());
    if (m.length < 2) m = '0' + m;
    if (day.length < 2) day = '0' + day;
    return y + '-' + m + '-' + day;
  }

  /**
   * Parse "Applied X days/weeks/months/years ago" into a Date.
   */
  function parseRelativeToDate(appliedAt, now) {
    if (!appliedAt) return null;
    now = now || new Date();
    var s = canonicalText(appliedAt).toLowerCase();
    var m = s.match(/(\d+)\s*(minute|hour|day|week|month|year)/i);
    if (!m) return null;
    var n = parseInt(m[1], 10);
    if (!isFinite(n)) return null;
    var unit = m[2];
    var d = new Date(now.getTime());
    if (unit === 'minute') d.setMinutes(d.getMinutes() - n);
    else if (unit === 'hour') d.setHours(d.getHours() - n);
    else if (unit === 'day') d.setDate(d.getDate() - n);
    else if (unit === 'week') d.setDate(d.getDate() - n * 7);
    else if (unit === 'month') d.setMonth(d.getMonth() - n);
    else if (unit === 'year') d.setFullYear(d.getFullYear() - n);
    else return null;
    return d;
  }

  function isWithinCutoff(appliedAt, cutoff, now) {
    if (!cutoff) return true;
    var d = parseRelativeToDate(appliedAt, now);
    if (!d) return true;
    return ymd(d) >= cutoff;
  }

  /**
   * Confident signal that remaining pages are outside the selected applied-at range.
   * Does not stop on a single posted-date-sorted stray.
   * Range "All" (cutoff null) never stops.
   *
   * Stop when:
   *  - N consecutive parsed out-of-range rows on the same page (N=5), or
   *  - every parsed appliedAt on the page is outside and at least 3 were parsed.
   * In-range rows on the stopping page are still returned in inRangeRows.
   *
   * @param {Array<{appliedAt?: string}>} pageRows
   * @param {string|null} cutoff YYYY-MM-DD or null
   * @param {Date} [now]
   * @param {{consecutiveN?: number, fullPageMinParsed?: number}} [opts]
   */
  function pageAgeStopDecision(pageRows, cutoff, now, opts) {
    now = now || new Date();
    opts = opts || {};
    var consecutiveN = opts.consecutiveN != null ? opts.consecutiveN : AGE_STOP_CONSECUTIVE;
    var fullPageMin =
      opts.fullPageMinParsed != null ? opts.fullPageMinParsed : AGE_STOP_FULL_PAGE_MIN_PARSED;
    var rows = pageRows || [];
    var inRangeRows = [];
    var i;

    if (!cutoff) {
      for (i = 0; i < rows.length; i++) inRangeRows.push(rows[i]);
      return {
        stop: false,
        reason: null,
        inRangeCount: inRangeRows.length,
        outsideCount: 0,
        parsedCount: 0,
        consecutiveOutside: 0,
        inRangeRows: inRangeRows,
      };
    }

    var parsedCount = 0;
    var parsedInside = 0;
    var outsideCount = 0;
    var consecutive = 0;
    var maxConsecutive = 0;

    for (i = 0; i < rows.length; i++) {
      var row = rows[i] || {};
      var applied = row.appliedAt;
      var parsed = parseRelativeToDate(applied, now);
      var within = isWithinCutoff(applied, cutoff, now);
      if (within) {
        inRangeRows.push(row);
      } else {
        outsideCount += 1;
      }
      if (parsed) {
        parsedCount += 1;
        if (within) {
          parsedInside += 1;
          consecutive = 0;
        } else {
          consecutive += 1;
          if (consecutive > maxConsecutive) maxConsecutive = consecutive;
        }
      } else {
        consecutive = 0;
      }
    }

    var reason = null;
    if (maxConsecutive >= consecutiveN) {
      reason = 'consecutive_outside';
    } else if (parsedCount >= fullPageMin && parsedInside === 0) {
      reason = 'page_all_outside';
    }

    return {
      stop: !!reason,
      reason: reason,
      inRangeCount: inRangeRows.length,
      outsideCount: outsideCount,
      parsedCount: parsedCount,
      consecutiveOutside: maxConsecutive,
      inRangeRows: inRangeRows,
    };
  }

  var api = {
    CLOSED_PHRASE: CLOSED_PHRASE,
    UNKNOWN_COMPANY: UNKNOWN_COMPANY,
    AGE_STOP_CONSECUTIVE: AGE_STOP_CONSECUTIVE,
    AGE_STOP_FULL_PAGE_MIN_PARSED: AGE_STOP_FULL_PAGE_MIN_PARSED,
    canonicalText: canonicalText,
    pickAppliedAge: pickAppliedAge,
    parseTrackerRowText: parseTrackerRowText,
    rowDedupeKey: rowDedupeKey,
    resetDedupeCounter: resetDedupeCounter,
    isLocationLike: isLocationLike,
    resolveCompanyAndLocation: resolveCompanyAndLocation,
    parseRelativeToDate: parseRelativeToDate,
    isWithinCutoff: isWithinCutoff,
    pageAgeStopDecision: pageAgeStopDecision,
    ymd: ymd,
  };

  root.AppTrackerParse = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
