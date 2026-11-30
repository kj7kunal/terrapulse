// TerraPulse USGS ComCat proof of concept: normalize, upsert with alias resolution, revision log.
// Dependency-free (Node built-ins only). Not production code.
import fs from 'node:fs';

export const SOURCE = 'usgs-comcat';
// Fields whose change creates a revision entry. `updated` alone does not.
export const MEANINGFUL = ['origin_time_utc', 'lat', 'lon', 'depth_km', 'mag', 'mag_type', 'place', 'status'];

const splitIds = (s) => (s || '').split(',').filter(Boolean);
const isoOrNull = (ms) => (ms == null ? null : new Date(ms).toISOString());

/** Normalize one GeoJSON Feature (feed, FDSN query, or FDSN detail) to the minimal record. */
export function normalize(feature) {
  const p = feature.properties || {};
  const [lon, lat, depth] = feature.geometry?.coordinates ?? [null, null, null];
  const id = feature.id;
  const aliases = splitIds(p.ids);
  if (!aliases.includes(id)) aliases.push(id);
  return {
    source: SOURCE,
    source_event_id: id,
    alias_ids: aliases.sort(),
    origin_time_utc: isoOrNull(p.time),
    lat, lon,
    depth_km: depth ?? null,
    mag: p.mag ?? null,
    mag_type: p.magType ?? null,
    place: p.place ?? null,
    status: p.status ?? null, // automatic | reviewed | deleted
    source_updated_at: isoOrNull(p.updated),
    url: p.url ?? null,
  };
}

/** JSON-file store. events keyed "source:preferredId"; aliases map every known id to that key. */
export class Store {
  constructor(file) {
    this.file = file;
    this.data = file && fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file, 'utf8'))
      : { events: {}, aliases: {}, revisions: [] };
  }
  save() { if (this.file) fs.writeFileSync(this.file, JSON.stringify(this.data, null, 1)); }
  key(id) { return `${SOURCE}:${id}`; }
  resolve(id) { return this.data.aliases[this.key(id)] ?? null; }
  get(id) { const k = this.resolve(id); return k ? this.data.events[k] : null; }
  liveEvents() { return Object.values(this.data.events).filter((e) => e.status !== 'deleted'); }
  log(entry) { this.data.revisions.push({ at: new Date().toISOString(), ...entry }); }

  /** Upsert one normalized record. Returns 'created' | 'updated' | 'merged' | 'deleted' | 'touched' | 'stale'. */
  upsert(rec, seenAt = new Date().toISOString()) {
    const newKey = this.key(rec.source_event_id);
    // 1. Find every stored event that shares any alias id with this record.
    const existingKeys = [...new Set(rec.alias_ids.map((a) => this.data.aliases[this.key(a)]).filter(Boolean))];
    let result;
    let prev = this.data.events[newKey] ?? null;
    let firstSeen = prev?.first_seen_at ?? seenAt;

    // 2. Out-of-order guard: an older snapshot must not split an event that USGS has since merged.
    const others = existingKeys.filter((k) => k !== newKey);
    const newestOther = others.map((k) => this.data.events[k]).filter(Boolean)
      .sort((a, b) => b.source_updated_at.localeCompare(a.source_updated_at))[0];
    if (newestOther && newestOther.source_updated_at >= rec.source_updated_at) {
      newestOther.last_seen_at = seenAt;
      return 'stale';
    }

    // 3. Merge: stored events under other keys are now aliases of this record's preferred id.
    for (const k of others) {
      const old = this.data.events[k];
      if (old && old.first_seen_at < firstSeen) firstSeen = old.first_seen_at;
      if (!prev || (old && old.source_updated_at > prev.source_updated_at)) prev = old ?? prev;
      delete this.data.events[k];
      this.log({ kind: 'merged', key: newKey, from_key: k, source_updated_at: rec.source_updated_at });
    }

    // 4. Stale or no-op: same key, not newer.
    if (!others.length && prev && rec.source_updated_at <= prev.source_updated_at) {
      prev.last_seen_at = seenAt;
      return 'stale';
    }

    const changes = {};
    if (prev) for (const f of MEANINGFUL) if (prev[f] !== rec[f]) changes[f] = [prev[f], rec[f]];

    const stored = { ...rec, first_seen_at: firstSeen, last_seen_at: seenAt };
    this.data.events[newKey] = stored;
    for (const a of rec.alias_ids) this.data.aliases[this.key(a)] = newKey;

    if (!prev) { result = 'created'; this.log({ kind: 'created', key: newKey, source_updated_at: rec.source_updated_at }); }
    else if (rec.status === 'deleted' && prev.status !== 'deleted') { result = 'deleted'; this.log({ kind: 'deleted', key: newKey, changes, source_updated_at: rec.source_updated_at }); }
    else if (Object.keys(changes).length) { result = others.length ? 'merged' : 'updated'; this.log({ kind: 'updated', key: newKey, changes, source_updated_at: rec.source_updated_at }); }
    else result = others.length ? 'merged' : 'touched'; // only `updated` moved (e.g. a ShakeMap/DYFI product update)
    return result;
  }

  /**
   * Events in [windowStartMs, now] that a complete window response did not return.
   * Absence alone is not deletion: the caller must resolve each one with an eventid lookup.
   */
  missingFromWindow(features, windowStartMs, minMag = -Infinity) {
    const returned = new Set();
    for (const f of features) for (const a of normalize(f).alias_ids) returned.add(this.key(a));
    return this.liveEvents().filter((e) => Date.parse(e.origin_time_utc) >= windowStartMs && (e.mag ?? -Infinity) >= minMag
      && !e.alias_ids.some((a) => returned.has(this.key(a))));
  }

  /**
   * Resolve one missing event. lookup(id) => { status: HTTP code, body }.
   * 409 = deleted at USGS; 200 with another id = merged into that id; 200 same id = still live.
   */
  async resolveMissing(event, lookup) {
    const r = await lookup(event.source_event_id);
    if (r.status === 409) {
      const rec = { ...event, status: 'deleted' };
      delete rec.first_seen_at; delete rec.last_seen_at;
      rec.source_updated_at = new Date().toISOString(); // USGS gave no timestamp on 409; use check time
      return this.upsert(rec);
    }
    if (r.status === 200) return this.upsert(normalize(r.body));
    return 'unresolved';
  }
}

/** Upsert every feature of a FeatureCollection. Rejects jsonerror bodies (HTTP 200 with metadata.status != 200). */
export function ingestCollection(store, fc) {
  if (fc?.type !== 'FeatureCollection' || (fc.metadata?.status ?? 200) !== 200) {
    throw new Error(`rejected payload: metadata.status=${fc?.metadata?.status} error=${fc?.metadata?.error}`);
  }
  const counts = {};
  for (const f of fc.features) { const r = store.upsert(normalize(f)); counts[r] = (counts[r] || 0) + 1; }
  return counts;
}
