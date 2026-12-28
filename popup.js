'use strict';

/**
 * Encoding: UTF-8. Non-ASCII UI via \\uXXXX.
 * Popup opens the LinkedIn scan panel. Range and start stay on that panel.
 */

const STORAGE_SNAPSHOT = 'appTrackerSnapshot';

const T = {
  lede:
    'Reads the “Applied” list of the LinkedIn account you are signed in to. Your data stays on your computer and is never sent anywhere.',
  hint:
    'On a LinkedIn tab, press “Open the scanner”. If you are not on your Applied page, the extension takes you there. You pick the range and start the scan in the panel.',
  start: 'Open the scanner',
  opening: 'Opening…',
  results: 'Open my results',
  report: 'Report from your last scan',
  needLinkedIn: 'This only works on a LinkedIn tab. Open linkedin.com and try again.',
  navigating: 'Going to your Applied page… The scan panel opens there.',
  noTab: 'No active tab found.',
  noSaved: 'No saved scan yet. Run a scan first.',
  savedPrefix: 'Last scan: ',
  error: 'Something went wrong. Reload the page and try again.',
};

const ledeEl = document.getElementById('lede');
const hintEl = document.getElementById('hint');
const btn = document.getElementById('btn-start');
const btnResults = document.getElementById('btn-results');
const reportLabelEl = document.getElementById('report-label');
const statusEl = document.getElementById('status');
let interactionLocked = false;

ledeEl.textContent = T.lede;
hintEl.textContent = T.hint;
btn.textContent = T.start;
btnResults.textContent = T.results;
reportLabelEl.textContent = T.report;

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

function setStatus(msg, kind) {
  statusEl.hidden = !msg;
  statusEl.textContent = msg || '';
  statusEl.classList.remove('warn', 'error', 'ok');
  if (kind) statusEl.classList.add(kind);
  if (reportLabelEl && (kind === 'error' || kind === 'warn')) reportLabelEl.hidden = true;
}

function isLinkedInUrl(url) {
  try {
    const u = new URL(url || '');
    return /(^|\.)linkedin\.com$/i.test(u.hostname);
  } catch (_) {
    return false;
  }
}

function hasSavedReport(snap) {
  if (!snap || typeof snap !== 'object') return false;
  if (snap.count) return true;
  return Array.isArray(snap.applications) && snap.applications.length > 0;
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

async function refreshSavedHint() {
  const data = await chrome.storage.local.get(STORAGE_SNAPSHOT);
  // A click can set status before this first read finishes. Do not wipe it.
  if (interactionLocked) return;
  if (statusEl.classList.contains('error') || statusEl.classList.contains('warn')) return;
  const snap = data[STORAGE_SNAPSHOT];
  if (!hasSavedReport(snap)) {
    reportLabelEl.hidden = true;
    btnResults.hidden = true;
    setStatus('');
    return;
  }
  reportLabelEl.hidden = false;
  btnResults.hidden = false;
  const when = snap.scrapedAtDisplay || snap.scrapedAt || '';
  const range = snap.rangeLabel || snap.range || '';
  setStatus('', 'ok');
  statusEl.hidden = false;
  statusEl.innerHTML =
    escapeHtml(T.savedPrefix) +
    '<span class="stat">' +
    escapeHtml(String(snap.count || 0)) +
    (snap.count === 1 ? '</span> application' : '</span> applications') +
    (range ? ' · ' + escapeHtml(range) : '') +
    (when ? '\n' + escapeHtml(when) : '');
}

btnResults.addEventListener('click', async () => {
  const data = await chrome.storage.local.get(STORAGE_SNAPSHOT);
  if (!data[STORAGE_SNAPSHOT] || !(data[STORAGE_SNAPSHOT].applications || []).length) {
    setStatus(T.noSaved, 'warn');
    return;
  }
  const tab = await getActiveTab();
  await chrome.runtime.sendMessage({ type: 'app-tracker-open-results', tabId: tab && tab.id });
  window.close();
});

// The scan notes here why the fast mode could not be used (the values of cookies and tokens are removed).
const btnDiag = document.getElementById('btn-diag');
chrome.storage.local.get('aptApiSample').then((d) => {
  btnDiag.hidden = !(d.aptApiSample && d.aptApiSample.sample);
});
btnDiag.addEventListener('click', async () => {
  const d = await chrome.storage.local.get('aptApiSample');
  await navigator.clipboard.writeText(String((d.aptApiSample && d.aptApiSample.sample) || ''));
  btnDiag.textContent = 'Copied';
});

btn.addEventListener('click', async () => {
  if (btn.disabled) return;
  interactionLocked = true;
  btn.disabled = true;
  btn.textContent = T.opening;
  let started = false;

  try {
    const tab = await getActiveTab();
    if (!tab || !tab.id) {
      setStatus(T.noTab, 'error');
      return;
    }
    if (tab.url && !isLinkedInUrl(tab.url)) {
      setStatus(T.needLinkedIn, 'error');
      return;
    }

    const res = await chrome.runtime.sendMessage({
      type: 'app-tracker-open-panel-request',
      tabId: tab.id,
    });
    if (!res || !res.ok) {
      if (res && res.code === 'need-linkedin') setStatus(T.needLinkedIn, 'error');
      else if (res && res.code === 'no-tab') setStatus(T.noTab, 'error');
      else {
        const detail = res && res.error ? res.error : '';
        setStatus(T.error + (detail ? ' (details: ' + detail + ')' : ''), 'error');
      }
      return;
    }
    if (res.navigating) setStatus(T.navigating);
    started = true;
  } catch (err) {
    const detail = String(err && err.message ? err.message : err);
    setStatus(T.error + (detail ? ' (details: ' + detail + ')' : ''), 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = T.start;
    if (!started) interactionLocked = false;
  }
  // Background has already delivered the panel message or the tab navigation.
  if (started) window.close();
});

refreshSavedHint();
