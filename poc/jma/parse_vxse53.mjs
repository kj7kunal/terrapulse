// Dependency-free parser for one JMA VXSE53 (震源・震度に関する情報) message.
// Usage: node poc/jma/parse_vxse53.mjs <file.xml> [more.xml ...]
// Audit POC only. Uses regex extraction, not a full XML parser.
import { readFileSync } from 'node:fs';

const text = (xml, tag) => {
  const m = xml.match(new RegExp(`<(?:[\\w]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w]+:)?${tag}>`));
  return m ? m[1].trim() : null;
};
const element = (xml, tag) => {
  // Returns { attrs, body } for the first element; handles self-closing elements.
  const m = xml.match(new RegExp(`<(?:[\\w]+:)?${tag}((?:\\s[^>]*?)?)(?:/>|>([\\s\\S]*?)</(?:[\\w]+:)?${tag}>)`));
  if (!m) return null;
  const attrs = {};
  for (const a of (m[1] || '').matchAll(/([\w:]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
  return { attrs, body: m[2] === undefined ? null : m[2].trim() };
};

// ISO 6709 string from JMA: "+32.1+130.0-10000/" (depth in metres, negative = below surface).
// Documented exceptions (解説資料 Ⅱ.33-2): "+0" = ごく浅い, "-700000" = 700km以上, no depth = 深さ不明, empty = 震源要素不明.
export function parseCoordinate(el) {
  if (!el || !el.body) return { lat: null, lon: null, depth_km: null, depth_flag: 'hypocenter_unknown' };
  const m = el.body.match(/^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)([+-]\d+)?\/$/);
  if (!m) throw new Error(`Unexpected coordinate: ${el.body}`);
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (m[3] === undefined) return { lat, lon, depth_km: null, depth_flag: 'depth_unknown' };
  const depthM = -Number(m[3]);
  if (depthM === 0) return { lat, lon, depth_km: 0, depth_flag: 'very_shallow' }; // < 5 km
  if (depthM >= 700000) return { lat, lon, depth_km: 700, depth_flag: 'ge_700km' };
  return { lat, lon, depth_km: depthM / 1000, depth_flag: null };
}

// Magnitude: NaN + @condition="不明" means unknown, or "M8を超える巨大地震" (see @description).
export function parseMagnitude(el) {
  if (!el) return { mag: null, mag_type: null, mag_flag: 'absent' };
  const type = el.attrs.type ?? null;
  if (el.attrs.condition === '不明' || el.body === 'NaN') {
    const over8 = /８を超える|8を超える/.test(el.attrs.description ?? '');
    return { mag: null, mag_type: type, mag_flag: over8 ? 'over_8' : 'unknown' };
  }
  return { mag: Number(el.body), mag_type: type, mag_flag: null };
}

export function parseVxse53(xml) {
  const control = text(xml, 'Control');
  const head = text(xml, 'Head');
  const eq = text(xml, 'Earthquake'); // absent when InfoType is 取消
  const obs = text(xml, 'Observation');
  const origin = eq ? text(eq, 'OriginTime') : null;
  const coord = parseCoordinate(eq ? element(eq, 'Coordinate') : null);
  const mag = parseMagnitude(eq ? element(eq, 'Magnitude') : null);
  const serial = text(head, 'Serial');
  return {
    event_id: text(head, 'EventID'),
    origin_time_utc: origin ? new Date(origin).toISOString() : null,
    origin_time_precision: 'minute', // observed: seconds are always :00 in VXSE52/53
    lat: coord.lat, lon: coord.lon, depth_km: coord.depth_km, depth_flag: coord.depth_flag,
    mag: mag.mag, mag_type: mag.mag_type, mag_flag: mag.mag_flag,
    max_int: obs ? text(obs, 'MaxInt') : null, // JMA Shindo class, a string: "1".."4","5-","5+","6-","6+","7"
    info_type: text(head, 'InfoType'),
    serial: serial === '' || serial === null ? null : Number(serial),
    report_time: new Date(text(head, 'ReportDateTime')).toISOString(),
    control_datetime: text(control, 'DateTime'),
    status: text(control, 'Status'),
    title: text(head, 'Title'),
    hypocenter_source: eq ? text(eq, 'Source') : null, // e.g. ＰＴＷＣ for distant events
  };
}

// Self-check against the documented examples in 地震火山関連_解説資料 Ⅱ.33-2 / Ⅱ.33-3.
function selfCheck() {
  const c = (body) => parseCoordinate({ attrs: {}, body });
  const checks = [
    [c('+39.0+140.9-10000/'), { lat: 39, lon: 140.9, depth_km: 10, depth_flag: null }],
    [c('-17.2+178.6-570000/'), { lat: -17.2, lon: 178.6, depth_km: 570, depth_flag: null }],
    [c('+37.5+138.6+0/'), { lat: 37.5, lon: 138.6, depth_km: 0, depth_flag: 'very_shallow' }],
    [c('+37.5+138.6-700000/'), { lat: 37.5, lon: 138.6, depth_km: 700, depth_flag: 'ge_700km' }],
    [c('+37.5+138.6/'), { lat: 37.5, lon: 138.6, depth_km: null, depth_flag: 'depth_unknown' }],
    [parseCoordinate({ attrs: { description: '震源要素不明' }, body: null }), { lat: null, lon: null, depth_km: null, depth_flag: 'hypocenter_unknown' }],
    [parseMagnitude({ attrs: { type: 'Mj', condition: '不明', description: 'Ｍ不明' }, body: 'NaN' }), { mag: null, mag_type: 'Mj', mag_flag: 'unknown' }],
    [parseMagnitude({ attrs: { type: 'Mj', condition: '不明', description: 'Ｍ８を超える巨大地震' }, body: 'NaN' }), { mag: null, mag_type: 'Mj', mag_flag: 'over_8' }],
  ];
  const failed = checks.filter(([got, want]) => JSON.stringify(got) !== JSON.stringify(want));
  console.log(`self-check: ${checks.length - failed.length}/${checks.length} passed`);
  if (failed.length) { console.log(failed); process.exitCode = 1; }
}

selfCheck();
for (const f of process.argv.slice(2)) {
  console.log(JSON.stringify(parseVxse53(readFileSync(f, 'utf8')), null, 2));
}
