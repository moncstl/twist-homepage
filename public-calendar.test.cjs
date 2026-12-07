const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { setImmediate } = require('node:timers/promises');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, 'public-calendar.js'), 'utf8');
const now = Date.parse('2026-12-07T00:00:00Z');
const paths = ['data/us-economic-calendar.json', 'data/us-economic-calendar-bls.json'];
const urls = {
  BEA: 'https://www.bea.gov/news/schedule',
  BLS: 'https://www.bls.gov/schedule/news_release/cpi.htm'
};

function event(source, title, scheduled_at_utc, url = urls[source]) {
  return { source, title, scheduled_at_utc, url, status: 'upcoming' };
}

function feed(source, items, retrieved_at_utc = '2026-12-06T12:00:00Z') {
  return {
    schema: 'studio_us_economic_calendar/v1',
    scope: 'partial_us_' + source.toLowerCase() + '_only',
    retrieved_at_utc,
    items
  };
}

async function render(bea, bls) {
  const rows = [], status = {}, requests = [], notifications = [], window = {};
  const panel = { querySelector: selector => selector === 'ul' ? { append: row => rows.push(row) } : status };
  const document = {
    querySelector: selector => selector === '#public-us-calendar' ? panel : null,
    createElement: () => ({ append(...children) { this.children = children; } }),
    dispatchEvent: notification => notifications.push(notification.type)
  };
  runInNewContext(script, {
    document, window, URL, Event,
    Date: class extends Date { static now() { return now; } },
    fetch: async (path, options) => {
      requests.push([path, options.cache]);
      assert.ok(paths.includes(path));
      const payload = path === paths[0] ? bea : bls;
      if (payload instanceof Error) throw payload;
      return { ok: payload !== undefined, json: async () => payload };
    }
  });
  await setImmediate();
  return { rows: rows.map(row => row.children), status: status.textContent, requests, notifications,
    context: window.V3OfficialCalendar && { ...window.V3OfficialCalendar } };
}

test('merges both official feeds chronologically and publishes the next event in KST layout', async () => {
  const later = event('BEA', 'GDP', '2026-12-09T13:30:00Z');
  const earlier = event('BEA', 'Trade', '2026-12-08T13:30:00Z');
  const first = event('BLS', 'CPI', '2026-12-07T13:30:00Z');
  const view = await render(feed('BEA', [later, earlier], '2026-12-06T13:00:00.123456+00:00'), feed('BLS', [first]));
  assert.deepEqual(view.requests, paths.map(path => [path, 'no-cache']));
  assert.deepEqual(view.rows.map(row => row[2].textContent), ['CPI', 'Trade', 'GDP']);
  assert.equal(view.rows[0][0].dateTime, first.scheduled_at_utc);
  assert.match(view.rows[0][0].textContent, /22:30/);
  assert.equal(view.rows[0][2].href, urls.BLS);
  assert.equal(view.rows[1][2].href, urls.BEA);
  assert.match(view.status, /BEA.*한국시간\(KST\).*BLS.*한국시간\(KST\)/);
  assert.deepEqual(view.context, { status: 'upcoming', retrieved: '2026-12-06T12:00:00Z',
    nextAt: first.scheduled_at_utc, nextTitle: 'CPI', nextSource: 'BLS' });
  assert.deepEqual(view.notifications, ['v3:context']);
});

test('rejects normalized dates, wrong sources and untrusted URLs', async () => {
  const date = '2026-12-08T13:30:00Z';
  const invalid = [
    event('BLS', 'Impossible day', '2027-02-29T13:30:00Z'),
    event('BLS', 'Midnight rollover', '2026-12-08T24:00:00Z'),
    event('BLS', 'Date only', '2026-12-08'),
    event('BEA', 'Wrong source', date),
    ...['https://www.bls.gov.example.com/', 'https://www.bls.gov@elsewhere.example/',
      'https://user@www.bls.gov/', 'http://www.bls.gov/', 'https://www.bls.gov:8443/',
      'https://www.bls.gov/\\elsewhere.example', urls.BEA]
      .map(url => event('BLS', 'Untrusted', date, url))
  ];
  const view = await render(feed('BEA', [event('BEA', 'Wrong link', date, urls.BLS)]),
    feed('BLS', [...invalid, event('BLS', 'CPI', date)]));
  assert.deepEqual(view.rows.map(row => row[2].textContent), ['CPI']);
});

test('keeps BEA sort and context when BLS is missing, invalid or fails to load', async () => {
  const first = event('BEA', 'Trade', '2026-12-08T13:30:00Z');
  const second = event('BEA', 'GDP', '2026-12-09T13:30:00Z');
  const bea = feed('BEA', [second, first], '2026-12-04T12:00:00Z');
  for (const bls of [undefined, new Error('offline'), feed('BEA', []),
    feed('BLS', [], '2026-11-31T12:00:00Z')]) {
    const view = await render(bea, bls);
    assert.deepEqual(view.rows.map(row => row[2].textContent), ['Trade', 'GDP']);
    assert.match(view.status, /BEA.*갱신 지연 \/ BLS 일정 자료를 확인할 수 없습니다/);
    assert.deepEqual(view.context, { status: 'upcoming', retrieved: '2026-12-04T12:00:00Z',
      nextAt: first.scheduled_at_utc, nextTitle: 'Trade', nextSource: 'BEA' });
  }
});

test('distinguishes an empty stale BLS feed from an unavailable source', async () => {
  const view = await render(undefined, feed('BLS', [], '2026-12-04T12:00:00Z'));
  assert.match(view.status, /BEA 일정 자료를 확인할 수 없습니다.*BLS.*갱신 지연.*남은 예정 항목이 없습니다/);
  assert.deepEqual(view.context, { status: 'no_upcoming', retrieved: '2026-12-04T12:00:00Z',
    nextAt: null, nextTitle: '', nextSource: '' });
  const unavailable = await render(undefined, undefined);
  assert.match(unavailable.status, /BEA 일정 자료를 확인할 수 없습니다.*BLS 일정 자료를 확인할 수 없습니다/);
  assert.deepEqual(unavailable.rows, []);
  assert.deepEqual(unavailable.notifications, []);
  assert.equal(unavailable.context, undefined);
});
