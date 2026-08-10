import assert from "node:assert/strict";
import { test } from "node:test";
import { calcBmi } from "./vitals";

test("BMI คำนวณจากส่วนสูง(ซม.)กับน้ำหนัก(กก.) ปัดทศนิยม 1 ตำแหน่ง", () => {
  assert.equal(calcBmi(170, 62.5), 21.6); // 62.5 / 1.7² = 21.626…
  assert.equal(calcBmi("180", "81"), 25); // ลงตัวพอดี
  assert.equal(calcBmi(150, 45), 20);
});

test("ค่าที่ยังกรอกไม่ครบหรือเป็นไปไม่ได้ ต้องคืน null ไม่ใช่ NaN/Infinity", () => {
  assert.equal(calcBmi("", "62"), null); // ยังไม่กรอกส่วนสูง
  assert.equal(calcBmi("170", ""), null);
  assert.equal(calcBmi(undefined, undefined), null);
  assert.equal(calcBmi(0, 62), null); // หารด้วยศูนย์
  assert.equal(calcBmi(170, 0), null);
  assert.equal(calcBmi("สูงมาก", "62"), null);
});
