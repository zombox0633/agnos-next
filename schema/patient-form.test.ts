import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_DRAFT, toPatientPayload } from "@/app/patient/service";
import {
  isDialCodeValid,
  isPhoneValid,
  normalizeDialCode,
  normalizePhone,
  sanitizePhoneInput,
} from "@/lib/phone";
import { patientSubmitSchema } from "./patient-form";

const validDraft = {
  ...EMPTY_DRAFT,
  phone: "812345678",
  firstName: "สมชาย",
  lastName: "ใจดี",
  dateOfBirth: "1990-05-02",
  gender: "1",
  email: "somchai@example.com",
  address: "123 ถนนสุขุมวิท กรุงเทพฯ",
  preferredLanguage: "2",
  nationality: "ไทย",
};

test("+66 ตัด 0 นำหน้าและจำกัด 9 หลัก", () => {
  assert.equal(normalizePhone("0812345678", "+66"), "812345678");
  assert.equal(normalizePhone("081-234-5678", "+66"), "812345678");
  assert.equal(normalizePhone("0812345678", "+1"), "0812345678");
});

test("เบอร์ไทยต้องขึ้นต้น 6/8/9 และครบ 9 หลัก — รับทั้งมีและไม่มี 0 นำหน้า", () => {
  assert.equal(isPhoneValid("812345678", "+66"), true);
  assert.equal(isPhoneValid("0812345678", "+66"), true);
  assert.equal(isPhoneValid("12345678", "+66"), false);
  assert.equal(isPhoneValid("123456", "+1"), true);
});

test("ระหว่างพิมพ์ไม่ตัด 0 นำหน้า แค่คุมความยาว (ตัดจริงตอน Confirm)", () => {
  assert.equal(sanitizePhoneInput("0812345678", "+66"), "0812345678");
  assert.equal(sanitizePhoneInput("08123456789", "+66"), "0812345678"); // ขึ้นต้น 0 ให้ 10 หลัก
  assert.equal(sanitizePhoneInput("8123456789", "+66"), "812345678"); // ไม่มี 0 ให้ 9 หลัก
});

test("รหัสประเทศตาม E.164: + ตามด้วยตัวเลข 1-3 หลัก", () => {
  assert.equal(isDialCodeValid("+66"), true);
  assert.equal(isDialCodeValid("+1"), true);
  assert.equal(isDialCodeValid("+856"), true);
  assert.equal(isDialCodeValid("+1234"), false);
  assert.equal(isDialCodeValid("66"), false);
  assert.equal(isDialCodeValid("+0"), false);
  assert.equal(normalizeDialCode("66"), "+66");
  assert.equal(normalizeDialCode("+8566"), "+856");
});

test("เลขรวมรหัสประเทศต้องไม่เกิน 15 หลัก (E.164)", () => {
  assert.equal(isPhoneValid("12345678901234", "+1"), true); // 1+14 = 15 พอดี
  assert.equal(isPhoneValid("1234567890123", "+856"), false); // 3+13 = 16 เกิน
  assert.equal(normalizePhone("123456789012345678", "+1").length, 14); // ตัดให้เหลือตามเพดาน
  const over = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, phoneCountry: "+856", phone: "1234567890123" }),
  );
  assert.equal(over.success, false);
});

test("draft ที่ครบผ่าน submit schema และ enum ถูกแปลงเป็นตัวเลข", () => {
  const result = patientSubmitSchema.safeParse(toPatientPayload(validDraft));
  assert.equal(result.success, true);
  assert.equal(result.data?.gender, 1);
  assert.equal(result.data?.religion, undefined);
});

test("เบอร์ +66 ที่ผิดรูปถูกปัดตก", () => {
  const result = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, phone: "12345678" }),
  );
  assert.equal(result.success, false);
});

test("วันเกิดอนาคตถูกปัดตก", () => {
  const result = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, dateOfBirth: "2999-01-01" }),
  );
  assert.equal(result.success, false);
});

test("emergency contact ต้องครบคู่หรือเว้นทั้งคู่", () => {
  const half = toPatientPayload({ ...validDraft, emergencyContactName: "สมหญิง" });
  assert.equal(patientSubmitSchema.safeParse(half).success, false);
  const both = toPatientPayload({
    ...validDraft,
    emergencyContactName: "สมหญิง",
    emergencyContactRelation: "พี่สาว",
  });
  assert.equal(patientSubmitSchema.safeParse(both).success, true);
});
