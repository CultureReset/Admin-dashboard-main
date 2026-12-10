import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normaliseList, humanizeKey, columnKeys, isTimeKey, sourceHealth, summaryRows, notDeployed, listQuery, transcriptLines,
} from '../src/modules/tracking/trackingLib.js';
import { toCsv, csvCell, parseCsv } from '../src/lib/csv.js';
import { isNotFoundError } from '../src/ui/notFound.js';
import { isPaperclipUnavailable } from '../src/modules/nextgent/paperclipState.js';
import { isGooglePlacesPhoto } from '../src/modules/directory/tabs/photoSource.js';

test('normaliseList accepts {rows,total}, bare arrays and junk', () => {
  assert.deepEqual(normaliseList({ rows: [{ a: 1 }], total: 9 }), { rows: [{ a: 1 }], total: 9 });
  assert.deepEqual(normaliseList([{ a: 1 }]), { rows: [{ a: 1 }], total: null });
  assert.deepEqual(normaliseList(null), { rows: [], total: null });
  assert.deepEqual(normaliseList('<html>'), { rows: [], total: null });
});

test('columns are built from row keys: time and name first, ids last', () => {
  const keys = columnKeys([{ id: 1, phone: 'x', created_at: 't', name: 'n' }, { extra: 1, user_id: 4 }]);
  assert.deepEqual(keys.slice(0, 3), ['created_at', 'name', 'phone']);
  assert.ok(keys.indexOf('id') > keys.indexOf('extra'));
  assert.deepEqual(columnKeys([]), []);
  assert.equal(humanizeKey('last_7d'), 'Last 7d');
  assert.equal(humanizeKey('createdAt'), 'Created At');
});

test('time keys', () => {
  assert.ok(isTimeKey('created_at', '2026-12-01T10:00:00Z'));
  assert.ok(!isTimeKey('name', '2026-12-01'));
  assert.ok(!isTimeKey('created_at', 'not a date'));
});

test('a source with nothing in 7 days is silent; an empty one is flagged empty', () => {
  assert.equal(sourceHealth({ total: 50, last_7d: 0, last_30d: 4 }).silent, true);
  assert.equal(sourceHealth({ total: 50, last_7d: 2, last_30d: 4 }).silent, false);
  assert.equal(sourceHealth({ total: 0, last_7d: 0 }).empty, true);
  assert.equal(sourceHealth({}).silent, true);
  const rows = summaryRows({ rows: [{ table: 'sms_log', total: '3', last_7d: '1' }, { table: 'waivers', total: 3, last_7d: 0 }] });
  assert.deepEqual(rows.map((r) => r.__silent), [false, true]);
});

test('404 and 405 mean not deployed; 500 does not', () => {
  assert.ok(notDeployed({ status: 404 }));
  assert.ok(notDeployed({ status: 405 }));
  assert.ok(!notDeployed({ status: 500 }));
  assert.ok(!notDeployed(null));
});

test('list query drops empty filters', () => {
  assert.deepEqual(listQuery({ limit: 50, offset: 0, q: '', from: '2026-01-01', to: '' }), { limit: 50, offset: 0, q: undefined, from: '2026-01-01', to: undefined });
});

test('transcript lines tolerate different message shapes', () => {
  const lines = transcriptLines({ messages: [{ role: 'user', content: 'hi', created_at: 't' }, { sender: 'bot', message: 'hello' }] });
  assert.equal(lines.length, 2);
  assert.equal(lines[1].text, 'hello');
  assert.deepEqual(transcriptLines(null), []);
});

test('CSV export quotes commas, quotes, newlines and objects, and round-trips', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell({ a: 1 }), '"{""a"":1}"');
  const rows = [{ name: 'A, B', note: 'line1\nline2', n: 3 }, { name: 'C', n: 4 }];
  const text = toCsv(rows);
  const back = parseCsv(text);
  assert.deepEqual(back.headers, ['name', 'note', 'n']);
  assert.equal(back.rows[0].name, 'A, B');
  assert.equal(back.rows[0].note, 'line1\nline2');
  assert.equal(back.rows[1].note, '');
  assert.equal(toCsv([], ['x']), 'x\r\n');
});

test('bad uuid and missing-record errors are "not found"; outages are not', () => {
  assert.ok(isNotFoundError({ status: 500, message: 'invalid input syntax for type uuid: "abc"' }));
  assert.ok(isNotFoundError({ status: 404, message: 'Automation not found' }));
  assert.ok(!isNotFoundError({ status: 404, message: 'Endpoint not found: /api/x' }));
  assert.ok(!isNotFoundError({ status: 500, message: 'boom' }));
  assert.ok(!isNotFoundError(null));
});

test('Paperclip 401/403 and proxy 5xx show the not-connected state', () => {
  for (const status of [401, 403, 502, 503, 504]) assert.ok(isPaperclipUnavailable({ status }), String(status));
  assert.ok(!isPaperclipUnavailable({ status: 500 }));
  assert.ok(!isPaperclipUnavailable({ status: 404 }));
  assert.ok(!isPaperclipUnavailable(null));
});

test('Google Places photo URLs are recognised', () => {
  assert.ok(isGooglePlacesPhoto('https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photoreference=abc'));
  assert.ok(!isGooglePlacesPhoto('https://x.supabase.co/storage/v1/object/public/entity-media/a.jpg'));
});
