import assert from "node:assert/strict";
import { test } from "node:test";
import { paginate } from "./pagination";

const items = Array.from({ length: 12 }, (_, i) => i + 1);

test("ตัดหน้าละ 10 — หน้าแรกได้ 10 หน้าสองได้เศษ พร้อม offset สำหรับเลขแถว", () => {
  const first = paginate(items, 0, 10);
  assert.deepEqual(first.rows, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(first.pages, 2);
  assert.equal(first.offset, 0);

  const second = paginate(items, 1, 10);
  assert.deepEqual(second.rows, [11, 12]);
  assert.equal(second.offset, 10);
});

test("รายการหดจนหน้าปัจจุบันหาย → ถอยมาหน้าสุดท้าย ไม่โชว์ว่าง", () => {
  const shrunk = paginate([1, 2, 3], 5, 10);
  assert.equal(shrunk.page, 0);
  assert.deepEqual(shrunk.rows, [1, 2, 3]);
});

test("ลิสต์ว่างยังมี 1 หน้า และหน้าติดลบถูกดันกลับเป็น 0", () => {
  assert.equal(paginate([], 0, 10).pages, 1);
  assert.deepEqual(paginate([], 0, 10).rows, []);
  assert.equal(paginate(items, -3, 10).page, 0);
});
