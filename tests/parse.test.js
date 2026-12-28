'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../status.js');
const P = require('../tracker-parse.js');
const H = require('../tracker-hydrate.js');
const R = require('../tracker-rsc.js');
const A = require('../tracker-api.js');

const applied = (t) => P.parseTrackerRowText(t).appliedAt;

test('the application date is read from full and short wording', () => {
  assert.equal(applied('Developer Acme Applied 2 weeks ago'), 'Applied 2 weeks ago');
  assert.equal(applied('Developer Acme Applied 2w ago'), 'Applied 2 weeks ago');
  assert.equal(applied('Developer Acme Applied 5m ago'), 'Applied 5 minutes ago');
  assert.equal(applied('Developer Acme Applied 5mo ago'), 'Applied 5 months ago');
  assert.equal(applied('Developer Acme Applied an hour ago'), 'Applied 1 hour ago');
  assert.equal(applied('Developer Acme Applied yesterday'), 'Applied 1 day ago');
});

test('LinkedIn in Turkish gives the same English result', () => {
  assert.equal(applied('Yazılımcı Acme 2 hafta önce başvurdu'), 'Applied 2 weeks ago');
  assert.equal(applied('Yazılımcı Acme 2 hf. önce başvurdu'), 'Applied 2 weeks ago');
  assert.equal(applied('Yazılımcı Acme dün başvurdu'), 'Applied 1 day ago');
  const row = P.parseTrackerRowText('Yazılımcı Acme 3 ay önce başvurdu (1 hafta önce yeniden yayınladı) Artık başvuru kabul etmiyor');
  assert.equal(row.publishedAt, 'Reposted 1 week ago');
  assert.equal(row.postingStatus, 'No longer accepting applications');
  assert.equal(S.applicationStatus(row).id, 'repostUnseen');
  assert.equal(S.applicationStatus(P.parseTrackerRowText('2 hafta önce başvurdu · Başvurunuz görüntülendi')).id, 'viewed');
  assert.equal(S.applicationStatus(P.parseTrackerRowText('2 hafta önce başvurdu · Özgeçmişiniz indirildi')).id, 'cv');
  assert.equal(S.applicationStatus(P.parseTrackerRowText("2 hafta önce başvurdu · CV'yi göster")).id, 'unseen');
});

test('normalizing twice changes nothing', () => {
  for (const t of ['Posted 3 days ago Applied 2w ago', 'Reposted 1d ago', '3 gün önce yayınladı 2 hafta önce başvurdu', 'Application viewed 3 days ago']) {
    const once = S.canonicalText(t);
    assert.equal(S.canonicalText(once), once);
  }
});

test('the posting date is never taken for the application date', () => {
  assert.equal(applied('Dev Posted 3 days ago Applied 2w ago'), 'Applied 2 weeks ago');
  assert.equal(applied('Posted 3 days ago'), null);
  assert.equal(applied('Application viewed 3 days ago'), null);
  assert.equal(applied('3 gün önce yayınladı'), null);
  const row = P.parseTrackerRowText('Dev Applied 2w ago Reposted 3d ago');
  assert.equal(row.publishedAt, 'Reposted 3 days ago');
  assert.equal(S.applicationStatus(row).id, 'repostUnseen');
});

test('only an employer view or download changes the status', () => {
  const id = (t) => S.applicationStatus(P.parseTrackerRowText(t)).id;
  assert.equal(id('Applied 2w ago · View resume'), 'unseen');
  assert.equal(id('Applied 2w ago · Viewed'), 'unseen');
  assert.equal(id('Applied 2w ago · Application viewed'), 'viewed');
  assert.equal(id('Applied 2w ago · Application viewed · Resume downloaded'), 'cv');
});

test('the range filter drops older applications', () => {
  const now = new Date('2026-12-28T12:00:00');
  assert.equal(P.isWithinCutoff('Applied 5mo ago', '2026-11-28', now), false);
  assert.equal(P.isWithinCutoff('Applied 2w ago', '2026-11-28', now), true);
});

test('the total is read with thousands separators and a date is not a total', () => {
  const n = H.parseAppliedCountFromChipText;
  assert.equal(n('Applied · 683'), 683);
  assert.equal(n('Applied (683)'), 683);
  assert.equal(n('Applied · 1,234'), 1234);
  assert.equal(n('Başvuruldu · 1.234'), 1234);
  assert.equal(n('Applied 2w ago'), null);
  assert.equal(n('Applied 2 weeks ago'), null);
  assert.equal(n('Applied'), null);
});

test('a row from the page data is read', () => {
  const row = R.rowFromContent('4000000001', R.collectRowContent([
    ['$', 'p', null, { children: 'Backend Developer' }],
    ['$', 'p', null, { children: 'Acme · Berlin (Remote)' }],
    ['$', 'p', null, { children: 'Applied 2w ago' }],
    ['$', 'p', null, { children: 'Application viewed' }],
  ]));
  assert.equal(row.jobTitle, 'Backend Developer');
  assert.equal(row.company, 'Acme');
  assert.equal(row.appliedAt, 'Applied 2 weeks ago');
  assert.equal(row.statusId, 'viewed');
});

test('listedAt does not replace the application date in JSON rows', () => {
  const now = Date.parse('2026-12-28T12:00:00Z');
  const parse = (extra) => A.parseTrackerApiResponse({ elements: [{
    entityUrn: 'urn:li:fsd_jobPosting:4000000001', title: 'Dev', companyName: 'Acme', listedAt: now - 60 * 864e5, ...extra,
  }] }, { now }).rows[0].appliedAt;
  assert.equal(parse({ insight: 'Applied 3 days ago' }), 'Applied 3 days ago');
  assert.equal(parse({ appliedAt: now - 3 * 864e5 }), 'Applied 3 days ago');
});
