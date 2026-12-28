'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../tracker-paginate.js');

test('row menus are not page buttons', () => {
  for (const l of ['More options', 'Show more options: Backend Developer', 'Delete', 'Archive', 'Change stage', 'Yes', 'No', 'Add note', 'Daha fazla seçenek', 'Sil', 'Arşivle']) {
    assert.equal(P.isPaginationCandidate(l, '', ''), false, l);
  }
});

test('next, page and load more buttons are recognized in English and Turkish', () => {
  for (const l of ['Next', 'Go to next page', 'View next page', 'İleri', 'Sonraki sayfa']) assert.equal(P.isNextLabel(l, ''), true, l);
  for (const l of ['Show more results', 'Load more', 'Daha fazla göster']) assert.equal(P.isLoadMoreLabel(l, ''), true, l);
  assert.equal(P.isPaginationCandidate('Page 12', '12', ''), true);
});

test('load more is not picked while a page button is expected', () => {
  const c = [{ label: 'Load more', text: '' }];
  assert.equal(P.pickPaginationAction(c, { currentPage: 1, allowLoadMore: false }), null);
  assert.equal(P.pickPaginationAction(c, { currentPage: 1, allowLoadMore: true }).type, 'loadMore');
});
