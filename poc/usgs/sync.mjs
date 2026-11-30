// Live run: node poc/usgs/sync.mjs
// (a) GET one real-time feed with If-Modified-Since, (b) GET one FDSN window (Japan box, M4.5+, last 7 days, includedeleted),
// then normalize + upsert into poc/usgs/data/store.json. Two sequential GETs per run; no retries in this POC.
import fs from 'node:fs';
import { Store, ingestCollection } from './lib.mjs';

const here = new URL('.', import.meta.url).pathname;
fs.mkdirSync(`${here}data`, { recursive: true });
const stateFile = `${here}data/state.json`;
const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
const store = new Store(`${here}data/store.json`);

const FEED = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson';
const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 19);
const FDSN = 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&jsonerror=true&includedeleted=true'
  + `&starttime=${since}&minmagnitude=4.5&minlatitude=24&maxlatitude=46&minlongitude=122&maxlongitude=150&orderby=time-asc`;

async function get(url, headers = {}) {
  const res = await fetch(url, { headers });
  const body = res.status === 200 ? await res.json() : await res.text();
  return { status: res.status, lastModified: res.headers.get('last-modified'), body };
}

const t0 = new Date().toISOString();
const feed = await get(FEED, state.feedLastModified ? { 'If-Modified-Since': state.feedLastModified } : {});
let feedCounts = 'not modified (304)';
if (feed.status === 200) { feedCounts = ingestCollection(store, feed.body); state.feedLastModified = feed.lastModified; }
console.log(`${t0} feed ${FEED} -> HTTP ${feed.status} last-modified=${feed.lastModified} counts=${JSON.stringify(feedCounts)}`);

await new Promise((r) => setTimeout(r, 1000)); // politeness gap
const t1 = new Date().toISOString();
const win = await get(FDSN);
if (win.status !== 200) throw new Error(`FDSN HTTP ${win.status}: ${String(win.body).slice(0, 200)}`);
const winCounts = ingestCollection(store, win.body); // throws on jsonerror body
console.log(`${t1} fdsn ${FDSN} -> HTTP ${win.status} features=${win.body.features.length} counts=${JSON.stringify(winCounts)}`);

store.save();
fs.writeFileSync(stateFile, JSON.stringify(state, null, 1));
const live = store.liveEvents();
console.log(`store: ${live.length} live events, ${Object.keys(store.data.events).length - live.length} deleted tombstones, `
  + `${Object.keys(store.data.aliases).length} alias ids, ${store.data.revisions.length} revision-log entries`);
const ex = live.find((e) => e.alias_ids.length > 1) ?? live[0];
if (ex) console.log('example record:', JSON.stringify(ex));
