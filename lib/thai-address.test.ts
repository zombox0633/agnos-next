import assert from "node:assert/strict";
import { test } from "node:test";
import rawDb from "./data/thai-address.json";
import { lookupZipcode } from "./thai-address";

const db = rawDb as {
  provinces: string[];
  districts: string[];
  rows: [number, number, number, string][];
};

// โครงข้อมูลต้องตรงเขตการปกครองจริงของไทย: 77 จังหวัด, 928 อำเภอ+เขต (878+50), ~7.4 พันตำบล
// ถ้า refresh ข้อมูล (scripts/build-thai-address.mjs) แล้วตัวเลขขยับ ให้ตรวจกับประกาศทางการก่อนอัปเดตเลขตรงนี้
test("โครงข้อมูลตรงเขตการปกครองจริง และทุกแถวอ้างจังหวัด/อำเภอได้", () => {
  assert.equal(db.provinces.length, 77);
  assert.equal(db.districts.length, 928);
  assert.equal(db.rows.length, 7436);
  assert.ok(db.rows.every(([zip]) => zip >= 10000 && zip <= 99999));
  assert.ok(db.rows.every(([, p, d, sub]) => db.provinces[p] && db.districts[d] && sub));
});

test("รหัส 10200 ได้เขตพระนคร กรุงเทพมหานคร และมีตำบลพระบรมมหาราชวัง", async () => {
  const rows = await lookupZipcode("10200");
  assert.ok(rows.length > 0);
  assert.ok(rows.every((r) => r.province === "กรุงเทพมหานคร"));
  assert.ok(rows.some((r) => r.subdistrict === "พระบรมมหาราชวัง" && r.district === "พระนคร"));
});

test("รหัสที่คร่อมหลายอำเภอคืนหลายตัวเลือก และรหัสมั่ว/รูปแบบผิดคืนว่าง", async () => {
  const minburi = await lookupZipcode("10510"); // มีนบุรี + คลองสามวา
  assert.ok(new Set(minburi.map((r) => r.district)).size > 1);
  assert.deepEqual(await lookupZipcode("99999"), []);
  assert.deepEqual(await lookupZipcode("1020"), []);
  assert.deepEqual(await lookupZipcode("abcde"), []);
});
