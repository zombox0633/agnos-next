import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_FILTER,
  filterFromQuery,
  filterQueue,
  filterToQuery,
  patientAge,
} from "./queue-filter";
import { PatientStatus, type PatientSession } from "./types/patient";

const NOW = new Date("2026-08-10T00:00:00Z").getTime();

const session = (over: Partial<PatientSession["form"]> & { status?: PatientStatus }) => {
  const { status = PatientStatus.OPEN, ...form } = over;
  return {
    id: String(form.firstName ?? Math.random()),
    form,
    status,
    updatedAt: NOW,
  } as PatientSession;
};

test("อายุคำนวณจากวันเกิด — ยังไม่ถึงวันเกิดปีนี้ต้องได้อายุปีก่อน", () => {
  assert.equal(patientAge("1990-08-09", NOW), 36); // วันเกิดผ่านแล้ว
  assert.equal(patientAge("1990-08-11", NOW), 35); // ยังไม่ถึงวันเกิด
  assert.equal(patientAge("2026-08-10", NOW), 0); // เกิดวันนี้
  assert.equal(patientAge(undefined, NOW), null);
  assert.equal(patientAge("ไม่ใช่วันที่", NOW), null);
});

test("ค้นชื่อไม่สนตัวพิมพ์ และหาเจอจากนามสกุลด้วย", () => {
  const rows = [
    session({ firstName: "สมชาย", lastName: "ใจดี" }),
    session({ firstName: "Somsri", lastName: "Meesuk" }),
  ];
  const find = (q: string) =>
    filterQueue(rows, { ...EMPTY_FILTER, q }, NOW).map((s) => s.form.firstName);

  assert.deepEqual(find("ใจดี"), ["สมชาย"]);
  assert.deepEqual(find("somsri"), ["Somsri"]);
  assert.deepEqual(find("MEESUK"), ["Somsri"]);
  assert.deepEqual(find("ไม่มีใครชื่อนี้"), []);
});

test("กรองอายุตามช่วง และใบที่ยังไม่กรอกวันเกิดถูกตัดออกเมื่อกรองอายุ", () => {
  const rows = [
    session({ firstName: "เด็ก", dateOfBirth: "2016-01-01" }), // 10
    session({ firstName: "ผู้ใหญ่", dateOfBirth: "1990-01-01" }), // 36
    session({ firstName: "ยังไม่กรอก" }),
  ];
  const names = (f: Partial<typeof EMPTY_FILTER>) =>
    filterQueue(rows, { ...EMPTY_FILTER, ...f }, NOW).map((s) => s.form.firstName);

  assert.deepEqual(names({ minAge: "18" }), ["ผู้ใหญ่"]);
  assert.deepEqual(names({ maxAge: "17" }), ["เด็ก"]);
  assert.deepEqual(names({ minAge: "10", maxAge: "36" }), ["เด็ก", "ผู้ใหญ่"]);
  assert.deepEqual(names({}), ["เด็ก", "ผู้ใหญ่", "ยังไม่กรอก"]); // ไม่กรองอายุ = เห็นครบ
});

test("กรองสถานะใช้สถานะที่ staff เห็นบนจอ — รวมใบที่ยังกรอกอยู่ (draft/inactive)", () => {
  const rows = [
    session({ firstName: "กำลังพิมพ์", status: PatientStatus.DRAFT }),
    {
      ...session({ firstName: "เงียบไปแล้ว", status: PatientStatus.DRAFT }),
      updatedAt: NOW - 60_000,
    },
    session({ firstName: "ส่งแล้ว", status: PatientStatus.OPEN }),
    session({ firstName: "ปิดแล้ว", status: PatientStatus.CLOSED }),
  ];
  const names = (status: string) =>
    filterQueue(rows, { ...EMPTY_FILTER, status } as never, NOW).map((s) => s.form.firstName);

  assert.deepEqual(names("draft"), ["กำลังพิมพ์"]);
  assert.deepEqual(names("inactive"), ["เงียบไปแล้ว"]);
  assert.deepEqual(names("submitted"), ["ส่งแล้ว"]);
  assert.deepEqual(names("closed"), ["ปิดแล้ว"]);
});

test("หลายเงื่อนไขพร้อมกันต้องเข้าทุกข้อ (AND ไม่ใช่ OR)", () => {
  const rows = [
    session({ firstName: "สมชาย", gender: 1, dateOfBirth: "1990-01-01" }),
    session({ firstName: "สมหญิง", gender: 2, dateOfBirth: "1990-01-01" }),
    session({ firstName: "สมศักดิ์", gender: 1, dateOfBirth: "2016-01-01" }),
  ];
  const got = filterQueue(rows, { ...EMPTY_FILTER, q: "สม", gender: "1", minAge: "18" }, NOW);
  assert.deepEqual(
    got.map((s) => s.form.firstName),
    ["สมชาย"],
  );
});

test("ตัวกรอง ↔ query string ไป-กลับได้ค่าเดิม และช่องว่างไม่ไปโผล่ใน URL", () => {
  const f = { ...EMPTY_FILTER, q: "สมชาย", status: "submitted" as const, minAge: "18" };
  const qs = filterToQuery(f);
  assert.equal(new URLSearchParams(qs).get("gender"), null); // ช่องว่างไม่ถูกใส่
  assert.deepEqual(filterFromQuery(qs), f);
  assert.equal(filterToQuery(EMPTY_FILTER), "");
});

test("ค่าจาก URL ที่ไม่รู้จักถูกทิ้ง — ไม่ทำให้คิวว่างแบบไม่มีสาเหตุ", () => {
  const bad = filterFromQuery("status=ไม่มีสถานะนี้&gender=99&minAge=-5&maxAge=abc");
  assert.deepEqual(bad, EMPTY_FILTER);

  const ok = filterFromQuery("status=closed&gender=2&minAge=0&maxAge=120");
  assert.deepEqual(ok, { q: "", status: "closed", gender: "2", minAge: "0", maxAge: "120" });
});

test("ช่องอายุที่พิมพ์ค้างเป็นค่าใช้ไม่ได้ ถือว่าไม่ได้กรอง ไม่ใช่กรองด้วย NaN", () => {
  const rows = [
    session({ firstName: "มีวันเกิด", dateOfBirth: "1990-01-01" }),
    session({ firstName: "ไม่มีวันเกิด" }),
  ];
  const names = (f: Partial<typeof EMPTY_FILTER>) =>
    filterQueue(rows, { ...EMPTY_FILTER, ...f }, NOW).map((s) => s.form.firstName);

  assert.deepEqual(names({ minAge: "-" }), ["มีวันเกิด", "ไม่มีวันเกิด"]);
  assert.deepEqual(names({ minAge: "  " }), ["มีวันเกิด", "ไม่มีวันเกิด"]);
  assert.deepEqual(names({ minAge: "1.5" }), ["มีวันเกิด", "ไม่มีวันเกิด"]);
});

test("ค้นหาตัดช่องว่างหัวท้าย และหาเจอจากชื่อกลางด้วย", () => {
  const rows = [session({ firstName: "สมชาย", middleName: "ก้องเกียรติ", lastName: "ใจดี" })];
  const find = (q: string) => filterQueue(rows, { ...EMPTY_FILTER, q }, NOW).length;

  assert.equal(find("   ใจดี   "), 1);
  assert.equal(find("ก้องเกียรติ"), 1);
  assert.equal(find("   "), 1); // ช่องว่างล้วน = ไม่ได้ค้น เห็นครบ
});
