/**
 * ค้นที่อยู่ไทยจากรหัสไปรษณีย์ — แนวเดียวกับ jquery.Thailand.js แต่ใช้ข้อมูลเปล่า ๆ ไม่เอา jQuery
 * ข้อมูล: lib/data/thai-address.json (generate จาก thailand-geography-json, MIT)
 * เก็บแบบ compact: ชื่อจังหวัด/อำเภอเก็บครั้งเดียว แถวตำบลอ้างด้วย index → ~315KB (gzip ~60KB)
 * โหลดผ่าน dynamic import — ผู้ใช้ /staff ไม่ต้องแบกข้อมูลนี้ และหน้า /patient โหลดเมื่อถูกเรียกครั้งแรก
 */

type ThaiAddressDb = {
  provinces: string[];
  districts: string[];
  rows: [postalCode: number, provinceIdx: number, districtIdx: number, subdistrict: string][];
};

export type ZipMatch = {
  subdistrict: string;
  district: string;
  province: string;
};

let db: ThaiAddressDb | null = null;

export async function lookupZipcode(zip: string): Promise<ZipMatch[]> {
  if (!/^\d{5}$/.test(zip)) return [];
  db ??= (await import("./data/thai-address.json")).default as ThaiAddressDb;
  const z = Number(zip);
  const { provinces, districts, rows } = db;
  return rows
    .filter((r) => r[0] === z)
    .map(([, p, d, subdistrict]) => ({
      subdistrict,
      district: districts[d],
      province: provinces[p],
    }));
}
