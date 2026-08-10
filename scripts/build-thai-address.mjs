/**
 * สร้าง lib/data/thai-address.json ใหม่จากต้นทาง thailand-geography-json (MIT)
 * run: node scripts/build-thai-address.mjs
 *
 * run ตแนอยากดึงข้อมูลใหม่เท่านั้น
 */
import { writeFileSync } from "node:fs";

const BASE =
  "https://raw.githubusercontent.com/thailand-geography-data/thailand-geography-json/main/src";

const fetchJson = async (name) => {
  const res = await fetch(`${BASE}/${name}.json`);
  if (!res.ok) throw new Error(`โหลด ${name}.json ไม่สำเร็จ: HTTP ${res.status}`);
  return res.json();
};

const [provincesRaw, districtsRaw, subdistrictsRaw] = await Promise.all(
  ["provinces", "districts", "subdistricts"].map(fetchJson),
);

const provinces = provincesRaw.map((p) => p.provinceNameTh);
const provIdx = new Map(provincesRaw.map((p, i) => [p.provinceCode, i]));
const districts = districtsRaw.map((d) => d.districtNameTh);
const distIdx = new Map(districtsRaw.map((d, i) => [d.districtCode, i]));

const rows = subdistrictsRaw.map((s) => [
  s.postalCode,
  provIdx.get(s.provinceCode),
  distIdx.get(s.districtCode),
  s.subdistrictNameTh,
]);

// กันข้อมูลต้นทางเพี้ยน: โครงต้องตรงเขตการปกครองจริง และทุกแถว join จังหวัด/อำเภอได้
if (provinces.length !== 77) throw new Error(`จังหวัดต้องมี 77 ได้ ${provinces.length}`);
if (rows.some((r) => r[1] === undefined || r[2] === undefined))
  throw new Error("มีตำบลที่ join จังหวัด/อำเภอไม่ได้");
if (rows.some((r) => !/^\d{5}$/.test(String(r[0]))))
  throw new Error("มีรหัสไปรษณีย์ที่ไม่ใช่ตัวเลข 5 หลัก");

const out = { provinces, districts, rows };
writeFileSync("lib/data/thai-address.json", JSON.stringify(out));
console.log(
  `เขียน lib/data/thai-address.json: ${provinces.length} จังหวัด / ${districts.length} อำเภอ / ${rows.length} ตำบล`,
);
