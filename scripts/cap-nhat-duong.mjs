// Tải hình dạng đường phố từ OpenStreetMap (Overpass) và lưu lên Supabase Storage (bucket map-data).
// Chạy bởi GitHub Actions mỗi tuần, hoặc chạy tay: SB_URL=... SB_SERVICE_KEY=... node scripts/cap-nhat-duong.mjs
import fs from 'node:fs';

const SB_URL = process.env.SB_URL;
const KEY = process.env.SB_SERVICE_KEY;
if (!SB_URL || !KEY) { console.error('Thiếu SB_URL hoặc SB_SERVICE_KEY'); process.exit(1); }

const BBOX = '10.795,106.655,10.845,106.705';
const BBOX_C = '10.745,106.650,10.815,106.735';
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const streets = JSON.parse(fs.readFileSync('data/streets.json', 'utf8'));

function queries() {
  const parts = [];
  for (let i = 0; i < streets.length; i += 50) parts.push(streets.slice(i, i + 50));
  return parts.map((p, i) =>
    '[out:json][timeout:60];(' +
    p.map(s => `way["highway"]["name"~"^(Đường )?${s.name.replace('Đường ', '')}$"](${s.bboxW || (s.grp === 'c' ? BBOX_C : BBOX)});`).join('') +
    (i === parts.length - 1 ? `nwr["name"~"Đại học Công nghiệp|Công viên Gia Định|Chợ Gò Vấp|Quân y 175"](${BBOX});` : '') +
    ');out geom;');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function runOne(q) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = MIRRORS[attempt % MIRRORS.length];
    try {
      const r = await fetch(url, {
        method: 'POST',
        body: 'data=' + encodeURIComponent(q),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(90000),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      console.warn(`Lần ${attempt + 1} lỗi: ${e.message}`);
      await sleep(5000 * (attempt + 1));
    }
  }
  throw new Error('Overpass không phản hồi sau nhiều lần thử');
}

const qs = queries();
const seen = new Set();
const elements = [];
for (let k = 0; k < qs.length; k++) {
  console.log(`Phần ${k + 1}/${qs.length}`);
  const d = await runOne(qs[k]);
  for (const e of d.elements || []) {
    const key = e.type + e.id;
    if (!seen.has(key)) { seen.add(key); elements.push(e); }
  }
  await sleep(1500);
}

const body = JSON.stringify({ elements });
const r = await fetch(`${SB_URL}/storage/v1/object/map-data/duong-pho.json`, {
  method: 'POST',
  headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'x-upsert': 'true', 'Content-Type': 'application/json' },
  body,
});
if (!r.ok) { console.error('Lưu thất bại:', r.status, await r.text()); process.exit(1); }
console.log(`Xong: ${elements.length} đoạn đường đã lưu.`);
