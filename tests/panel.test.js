'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../scrape-panel-ui.js');
const U = globalThis.AppTrackerScrapePanelUi;

test('the progress line names the mode, the page and the count', () => {
  const say = (t, m) => U.formatPanelStatus(t, m).text;
  assert.equal(say('Fast scan · 20 / 683', { count: 20, total: 683, mode: 'api' }), 'Fast scan · 20 / 683');
  assert.equal(say('Fast scan · 20', { count: 20, mode: 'api' }), 'Fast scan · 20 applications read');
  assert.equal(say('Scanning page 2 · 1 application', { count: 1, total: null }), 'Page-by-page scan · page 2 · 1 application read');
  assert.equal(say('Scanning page 2 · 20 applications', { count: 20 }), 'Page-by-page scan · page 2 · 20 applications read');
  assert.equal(say('Scanning page 3 · 30 / 683 · on this page 4/10', { count: 30, totalExpected: 683 }), 'Page-by-page scan · page 3 · 30 / 683 · on this page 4/10');
  assert.equal(say('Rereading page 3 · 30 / 683', { count: 30, totalExpected: 683 }), 'Page-by-page scan · page 3 · 30 / 683');
});
