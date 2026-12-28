/**
 * Shared application status — single source of truth for results, scrape, and job badges.
 * Classic script (global AppTrackerStatus) + CommonJS for node tests.
 */
(function (root) {
  'use strict';

  var CLOSED_PHRASE = 'No longer accepting applications';
  var REPOST_RE = /\breposted\b/i;
  var REL_UNIT = 'minute|hour|day|week|month|year';

  var STATUS = {
    CV: 'cv',
    VIEWED: 'viewed',
    REPOST_UNSEEN: 'repostUnseen',
    UNSEEN: 'unseen',
  };

  /*
   * Short labels. The keys (cv, viewed, repostUnseen, unseen) are fixed.
   * A closed posting is a flag, not a status, so it never changes these labels.
   * The badge wording lives in badges-core.js.
   */
  var LABELS = {
    cv: 'Resume downloaded',
    viewed: 'Viewed',
    repostUnseen: 'Reposted without a view',
    unseen: 'Not viewed yet',
  };

  var CSS_CLASS = {
    cv: 'cv',
    viewed: 'viewed',
    repostUnseen: 'repost-nv',
    unseen: 'unseen',
  };

  /**
   * LinkedIn writes the same row in several ways ("Applied 2w ago", "Applied 2 weeks ago") and
   * translates it for members who use the site in Turkish. This is the only place that knows
   * about either: everything else reads "<Applied|Posted|Reposted> <n> <unit>s ago" and the
   * English status phrases below. Running it twice gives the same text.
   */
  var UNITS = [
    [/^(?:minutes?|mins?|m|dakika|dak|dk)$/i, 'minute'],
    [/^(?:hours?|hrs?|h|saat|sa)$/i, 'hour'],
    [/^(?:days?|d|gün|gn|g)$/i, 'day'],
    [/^(?:weeks?|wks?|w|hafta|hft|hf)$/i, 'week'],
    [/^(?:months?|mos?|ay)$/i, 'month'],
    [/^(?:years?|yrs?|y|yıl|yl)$/i, 'year'],
  ];
  var EN_AGE_RE =
    /(?:\b(applied|submitted|reposted|posted)\s*:?\s*(?:on\s+linkedin\s+)?)?\b(\d+|an?|one)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|wks?|w|months?|mos?|years?|yrs?|y)\.?\s+ago\b/gi;
  var EN_WORD_RE = /\b(applied|submitted|reposted|posted)\s+(just now|today|yesterday)\b/gi;

  // Turkish LinkedIn: "2 hafta önce başvurdu" = "Applied 2 weeks ago".
  var TR_VERB = 'başvurdu|yeniden\\s+(?:yayınladı|yayınlandı|paylaştı|paylaşıldı)|yayınladı|yayınlandı|paylaştı';
  var TR_AGE_RE = new RegExp(
    '(\\d+)\\s*(dakika|dak|dk|saat|sa|gün|gn|g|hafta|hft|hf|ay|yıl|yl)\\.?\\s+önce(?:\\s+(' + TR_VERB + '))?', 'gi');
  var TR_WORD_RE = new RegExp('(az önce|bugün|dün)\\s+(' + TR_VERB + ')', 'gi');
  var TR_PHRASES = [
    [/artık başvuru kabul etmiyor/gi, CLOSED_PHRASE],
    [/yeniden\s+(?:yayın|paylaş)[a-zçğıöşü]*/gi, 'Reposted'],
    [/görüntülenmeden|bakılmadan/gi, 'without a view'],
    [/başvuru(?:nuz)?\s+görüntülendi(?!\w)/gi, 'Application viewed'],
    [/başvuru(?:nuz)?\s+gönderildi/gi, 'Application sent'],
    [/(?:özgeçmiş(?:iniz)?|cv(?:[’'‘`]?(?:niz|nız|iniz|yi|yı))?)\s+indirildi/gi, 'Resume downloaded'],
    [/(?:özgeçmiş(?:i|inizi)?|cv(?:[’'‘`]?(?:yi|yı|nizi))?)\s+(?:göster|görüntüle)(?!\w)/gi, 'View resume'],
    [/görüntülendi(?!\w)/gi, 'viewed'],
    [/\(uzaktan\)/gi, '(Remote)'],
    [/\(hibrit\)/gi, '(Hybrid)'],
    [/\((?:iş yerinde|ofiste)\)/gi, '(On-site)'],
  ];

  function unitOf(unit) {
    for (var i = 0; i < UNITS.length; i++) if (UNITS[i][0].test(unit)) return UNITS[i][1];
    return unit;
  }

  function verbOf(verb) {
    var v = String(verb || '').toLowerCase();
    if (!v) return '';
    if (v === 'applied' || v === 'submitted' || v === 'başvurdu') return 'Applied ';
    if (v === 'reposted' || v.indexOf('yeniden') === 0) return 'Reposted ';
    return 'Posted ';
  }

  /** "Applied 2 weeks ago", "1 day ago". */
  function ageText(n, unit, verb) {
    var count = /^\d+$/.test(String(n)) ? Number(n) : 1;
    return verbOf(verb) + count + ' ' + unit + (count === 1 ? '' : 's') + ' ago';
  }

  function canonicalText(text) {
    var s = String(text == null ? '' : text)
      .replace(TR_AGE_RE, function (_, n, unit, verb) { return ageText(n, unitOf(unit), verb); })
      .replace(TR_WORD_RE, function (_, word, verb) {
        var w = word.toLowerCase();
        return ageText(1, w === 'dün' ? 'day' : w === 'bugün' ? 'hour' : 'minute', verb);
      });
    for (var i = 0; i < TR_PHRASES.length; i++) s = s.replace(TR_PHRASES[i][0], TR_PHRASES[i][1]);
    return s
      .replace(EN_AGE_RE, function (_, verb, n, unit) { return ageText(n, unitOf(unit), verb); })
      .replace(EN_WORD_RE, function (_, verb, word) {
        var w = word.toLowerCase();
        return ageText(1, w === 'yesterday' ? 'day' : w === 'today' ? 'hour' : 'minute', verb);
      });
  }

  /** "1 application", "4 applications". */
  function count(n, one, many) {
    return n + ' ' + (Number(n) === 1 ? one : many || one + 's');
  }

  function ageHours(text) {
    if (!text) return 1e12;
    var s = canonicalText(text).toLowerCase();
    var m = s.match(new RegExp('(\\d+)\\s*(' + REL_UNIT + ')', 'i'));
    if (!m) return 1e9;
    var n = parseInt(m[1], 10);
    var unit = m[2];
    if (unit === 'minute') return n / 60;
    if (unit === 'hour') return n;
    if (unit === 'day') return n * 24;
    if (unit === 'week') return n * 24 * 7;
    if (unit === 'month') return n * 24 * 30;
    if (unit === 'year') return n * 24 * 365;
    return 1e9;
  }

  // Matched per segment, so a neighbouring row in the same text cannot turn "View resume" into a hit.
  function anySegment(blob, test) {
    var s = canonicalText(blob);
    return s.split(/\n+|\s*[|·•]\s*/).some(test) || test(s);
  }

  function detectCvDownloaded(blob) {
    return anySegment(blob, phraseIsCvDownloaded);
  }

  /** True only when the employer downloaded it; never for the member's own "View resume" link. */
  function phraseIsCvDownloaded(raw) {
    return /\b(?:resume|cv)\s+downloaded\b/i.test(canonicalText(raw).replace(/\s+/g, ' '));
  }

  /** The employer viewed the application. A lone "Viewed" is the member's own view of the job card. */
  function detectApplicationViewed(blob) {
    if (/without a view/i.test(canonicalText(blob))) return false;
    return anySegment(blob, phraseIsApplicationViewed);
  }

  function phraseIsApplicationViewed(raw) {
    var s = canonicalText(raw).replace(/\s+/g, ' ');
    return !/without a view/i.test(s) && /application\s+viewed/i.test(s);
  }

  function detectClosed(blob) {
    var s = canonicalText(blob);
    return s.indexOf(CLOSED_PHRASE) !== -1 || /no longer (accepting|taking) applications/i.test(s);
  }

  function detectRepostPhrase(blob) {
    return REPOST_RE.test(canonicalText(blob));
  }

  function hay(app) {
    return [
      app.rawStatus || '',
      app.publishedAt || '',
      app.postingStatus || '',
      app.rawBlob || '',
      app.trackerText || '',
    ].join(' ');
  }

  /** Prefer publishedAt; else parse relative publish/repost from postingStatus. */
  function resolvePublishedAt(app) {
    if (app.publishedAt) return String(app.publishedAt);
    var ps = canonicalText(app.postingStatus);
    var m = ps.match(new RegExp('\\b(?:re)?posted\\s+\\d+\\s+(?:' + REL_UNIT + ')s?\\s+ago', 'i'));
    if (m) return m[0];
    if (/\b(?:re)?posted\b/i.test(ps)) return ps;
    return '';
  }

  /**
   * Publish/repost is STRICTLY newer than apply (smaller age in hours).
   * Equal ages (e.g. both "1 week ago") are NOT after-apply.
   */
  function isRepublishedAfterApply(app) {
    var appliedAt = app.appliedAt || '';
    var publishedAt = resolvePublishedAt(app);
    if (!appliedAt || !publishedAt) return false;
    var pubH = ageHours(publishedAt);
    var appH = ageHours(appliedAt);
    if (!(pubH < 1e9 && appH < 1e9)) return false;
    return pubH < appH;
  }

  function hasCv(app) {
    // Prefer rawStatus when present so corrections recompute without trusting stale booleans.
    if (app.rawStatus != null && String(app.rawStatus).length) {
      return detectCvDownloaded(app.rawStatus);
    }
    if (app.cvDownloaded === true) return true;
    return detectCvDownloaded(hay(app));
  }

  function hasViewed(app) {
    if (app.rawStatus != null && String(app.rawStatus).length) {
      return detectApplicationViewed(app.rawStatus);
    }
    var h = hay(app);
    if (/without a view/i.test(canonicalText(h))) return false;
    if (app.applicationViewed === true) return true;
    return detectApplicationViewed(h);
  }

  function isClosedApp(app) {
    if (app.closed === true) return true;
    return detectClosed(hay(app)) || detectClosed(app.postingStatus || '');
  }

  /**
   * Exactly ONE primary status, priority: cv > viewed > repostUnseen > unseen.
   * Closed is a separate secondary flag.
   */
  function applicationStatus(app) {
    var a = app || {};
    var closed = isClosedApp(a);
    var id;
    if (hasCv(a)) id = STATUS.CV;
    else if (hasViewed(a)) id = STATUS.VIEWED;
    else if (isRepublishedAfterApply(a)) id = STATUS.REPOST_UNSEEN;
    else id = STATUS.UNSEEN;

    return {
      id: id,
      label: LABELS[id],
      cssClass: CSS_CLASS[id],
      closed: closed,
      seen: id === STATUS.CV || id === STATUS.VIEWED,
      repostUnseen: id === STATUS.REPOST_UNSEEN,
    };
  }

  /**
   * LinkedIn renders a verified posting's title twice, with a hidden
   * "(Verified job)" note in between. Keep the title once.
   */
  function cleanJobTitle(title) {
    var t = String(title == null ? '' : title).replace(/\s+/g, ' ').trim();
    var m = t.match(/^(.*?)\s*\((?:doğrulanmış(?: iş)? ilanı?|verified(?: job)?(?: post(?:ing)?)?)\)\s*(.*)$/i);
    return m ? m[1] || m[2] : t;
  }

  function enrichApplication(app) {
    var next = Object.assign({}, app);
    if (next.jobTitle) next.jobTitle = cleanJobTitle(next.jobTitle);
    // When rawStatus exists, refresh booleans from it before status pick.
    if (next.rawStatus != null && String(next.rawStatus).length) {
      next.cvDownloaded = detectCvDownloaded(next.rawStatus);
      next.applicationViewed = detectApplicationViewed(next.rawStatus);
    }
    var st = applicationStatus(next);
    next.statusId = st.id;
    next.statusLabel = st.label;
    next.repostedWithoutView = st.id === STATUS.REPOST_UNSEEN;
    next.closed = st.closed;
    if (st.id === STATUS.CV) next.cvDownloaded = true;
    if (st.id === STATUS.VIEWED) next.applicationViewed = true;
    if (st.id === STATUS.UNSEEN || st.id === STATUS.REPOST_UNSEEN) {
      if (next.rawStatus != null && String(next.rawStatus).length) {
        next.cvDownloaded = detectCvDownloaded(next.rawStatus);
        next.applicationViewed = detectApplicationViewed(next.rawStatus);
      }
    }
    return next;
  }

  function summarizeStatuses(apps) {
    var counts = { cv: 0, viewed: 0, repostUnseen: 0, unseen: 0 };
    var closed = 0;
    var list = apps || [];
    for (var i = 0; i < list.length; i++) {
      var st = applicationStatus(list[i]);
      counts[st.id] += 1;
      if (st.closed) closed += 1;
    }
    return {
      counts: counts,
      closed: closed,
      total: list.length,
      seen: counts.cv + counts.viewed,
      notSeen: counts.unseen + counts.repostUnseen,
      anyRepostUnseen: counts.repostUnseen > 0,
      majorityUnseen: list.length > 0 && counts.unseen + counts.repostUnseen > list.length / 2,
    };
  }

  /** Job-search card overlay flags for a company. */
  function companyOverlayFlags(apps) {
    var sum = summarizeStatuses(apps);
    return {
      anyRepostUnseen: sum.anyRepostUnseen,
      majorityUnseen: sum.majorityUnseen,
      summary: sum,
    };
  }

  var api = {
    STATUS: STATUS,
    LABELS: LABELS,
    CSS_CLASS: CSS_CLASS,
    CLOSED_PHRASE: CLOSED_PHRASE,
    REPOST_RE: REPOST_RE,
    canonicalText: canonicalText,
    ageText: ageText,
    count: count,
    ageHours: ageHours,
    detectCvDownloaded: detectCvDownloaded,
    detectApplicationViewed: detectApplicationViewed,
    phraseIsCvDownloaded: phraseIsCvDownloaded,
    phraseIsApplicationViewed: phraseIsApplicationViewed,
    detectClosed: detectClosed,
    detectRepostPhrase: detectRepostPhrase,
    resolvePublishedAt: resolvePublishedAt,
    isRepublishedAfterApply: isRepublishedAfterApply,
    applicationStatus: applicationStatus,
    cleanJobTitle: cleanJobTitle,
    enrichApplication: enrichApplication,
    summarizeStatuses: summarizeStatuses,
    companyOverlayFlags: companyOverlayFlags,
    isClosed: isClosedApp,
  };

  root.AppTrackerStatus = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
