// Run: node poc/usgs/test.mjs   (offline; uses saved fixtures only)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { Store, normalize, ingestCollection } from './lib.mjs';

const here = new URL('.', import.meta.url).pathname;
const fx = (f) => JSON.parse(fs.readFileSync(`${here}fixtures/${f}`, 'utf8'));
const fxText = (f) => fs.readFileSync(`${here}fixtures/${f}`, 'utf8');
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

await test('normalize maps a real feed feature to the minimal record', () => {
  const r = normalize(fx('feed_4.5_day_t0.json').features.find((f) => f.id === 'us6000uef8'));
  assert.deepEqual(Object.keys(r), ['source', 'source_event_id', 'alias_ids', 'origin_time_utc', 'lat', 'lon', 'depth_km', 'mag', 'mag_type', 'place', 'status', 'source_updated_at', 'url']);
  assert.deepEqual(r.alias_ids, ['aka2026xrlxje', 'us6000uef8']);
  assert.equal(r.origin_time_utc, '2026-11-30T05:18:25.936Z');
});

await test('dedup via alias ids: two live events merge into one (real 06:12Z -> 06:24Z snapshots)', () => {
  const s = new Store(null);
  ingestCollection(s, fx('feed_4.5_day_t0.json'));
  assert.ok(s.get('attpauwe') && s.get('aka2026xrmanq'));
  assert.notEqual(s.resolve('attpauwe'), s.resolve('aka2026xrmanq')); // two markers before merge
  const before = s.liveEvents().length;
  const counts = ingestCollection(s, fx('fdsn_aleutian_t2_after_merge.json'));
  assert.equal(s.resolve('attpauwe'), 'usgs-comcat:us6000uefc');
  assert.equal(s.resolve('aka2026xrmanq'), 'usgs-comcat:us6000uefc');
  assert.equal(s.liveEvents().length, before - 1); // 2 old markers -> 1 merged marker
  assert.equal(s.get('attpauwe').mag, 5.3);
  assert.equal(s.data.revisions.filter((r) => r.kind === 'merged').length, 2);
  console.log('   counts:', JSON.stringify(counts));
});

await test('out-of-order: re-ingesting the older snapshot does not split the merged event', () => {
  const s = new Store(null);
  ingestCollection(s, fx('feed_4.5_day_t0.json'));
  ingestCollection(s, fx('fdsn_aleutian_t2_after_merge.json'));
  const n = s.liveEvents().length;
  const counts = ingestCollection(s, fx('fdsn_aleutian_t1_before_merge.json'));
  assert.equal(s.liveEvents().length, n);
  assert.equal(s.resolve('attpauwe'), 'usgs-comcat:us6000uefc');
  assert.equal(s.get('us6000uefc').mag, 5.3);
  console.log('   counts:', JSON.stringify(counts));
});

await test('revision: M8.0 -> M8.8 (us6000qw60 origins) logs field changes; older copy is ignored', () => {
  const s = new Store(null);
  assert.equal(ingestCollection(s, fx('revision_us6000qw60_before.json')).created, 1);
  assert.equal(ingestCollection(s, fx('revision_us6000qw60_after.json')).updated, 1);
  const rev = s.data.revisions.find((r) => r.kind === 'updated');
  assert.deepEqual(rev.changes.mag, [8, 8.8]);
  assert.deepEqual(rev.changes.depth_km, [19.263, 35]);
  assert.ok(rev.changes.origin_time_utc);
  assert.ok(s.get('pt25210002')); // aliases from the new ids list resolve
  assert.equal(ingestCollection(s, fx('revision_us6000qw60_before.json')).stale, 1);
  assert.equal(s.get('us6000qw60').mag, 8.8);
  console.log('   changes:', JSON.stringify(rev.changes));
});

await test('touch: `updated` moved but no meaningful field changed -> no revision entry (real feed 06:13Z vs 06:14Z)', () => {
  const s = new Store(null);
  ingestCollection(s, fx('feed_touch_t1.json'));
  assert.equal(ingestCollection(s, fx('feed_touch_t2.json')).touched, 1);
  assert.equal(s.data.revisions.filter((r) => r.kind !== 'created').length, 0);
  assert.equal(s.get('aka2026xrmanq').source_updated_at, '2026-11-30T06:13:05.523Z');
});

await test('deleted via status=deleted (includedeleted response) -> tombstone, hidden from map', () => {
  const s = new Store(null);
  ingestCollection(s, fx('deleted_pt26297050_before_SYNTHETIC.json'));
  assert.equal(s.liveEvents().length, 1);
  assert.equal(ingestCollection(s, fx('deleted_pt26297050_after.json')).deleted, 1);
  assert.equal(s.liveEvents().length, 0);
  assert.equal(s.get('pt26297050').status, 'deleted'); // record kept for provenance
});

await test('absence from a window is not deletion: resolve by eventid (409 -> deleted, 200 other id -> merged)', async () => {
  const s = new Store(null);
  ingestCollection(s, fx('deleted_pt26297050_before_SYNTHETIC.json'));
  ingestCollection(s, fx('feed_4.5_day_t0.json'));
  const empty = { type: 'FeatureCollection', metadata: { status: 200 }, features: [] };
  const missing = s.missingFromWindow(empty.features, Date.parse('2026-10-01T00:00:00Z'));
  assert.ok(missing.some((e) => e.source_event_id === 'pt26297050'));
  const lookup = async (id) => {
    if (id === 'pt26297050') return { status: 409, body: fxText('eventid_pt26297050_409.txt') };
    if (id === 'attpauwe' || id === 'aka2026xrmanq') return { status: 200, body: fx('detail_attpauwe_after_merge.json') };
    return { status: 503, body: null };
  };
  assert.equal(await s.resolveMissing(s.get('pt26297050'), lookup), 'deleted');
  assert.equal(await s.resolveMissing(s.get('attpauwe'), lookup), 'merged');
  assert.equal(s.resolve('aka2026xrmanq'), 'usgs-comcat:us6000uefc'); // detail ids list also absorbed the ak event
  assert.ok(!s.liveEvents().some((e) => ['attpauwe', 'aka2026xrmanq', 'pt26297050'].includes(e.source_event_id)));
});

await test('jsonerror payload (HTTP 200, metadata.status 400) is rejected, not ingested', () => {
  const s = new Store(null);
  const err = JSON.parse(fs.readFileSync(`${here}../../docs/audit/samples/usgs/fdsn_error_over_limit_jsonerror.json`, 'utf8'));
  assert.throws(() => ingestCollection(s, err), /metadata.status=400/);
  assert.equal(s.liveEvents().length, 0);
});

console.log(`\n${passed} tests passed`);
