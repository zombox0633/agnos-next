import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_DRAFT, toPatientPatch, toPatientPayload } from "@/app/patient/service";
import { normalizeDialCode, normalizePhone, sanitizePhoneInput } from "@/lib/phone";
import { patientSubmitSchema } from "./patient-form";

const validDraft = {
  ...EMPTY_DRAFT,
  phone: "812345678",
  firstName: "สมชาย",
  lastName: "ใจดี",
  dateOfBirth: "1990-05-02",
  gender: "1",
  email: "somchai@example.com",
  addressLine1: "99/1 หมู่ 2 ถนนสุขุมวิท",
  subdistrict: "พระบรมมหาราชวัง",
  district: "พระนคร",
  province: "กรุงเทพมหานคร",
  postalCode: "10200",
  preferredLanguage: "2",
  nationality: "ไทย",
  ethnicity: "ไทย",
  bloodGroup: "4",
  height: "170",
  weight: "62.5",
  systolic: "120",
  diastolic: "80",
};

test("+66 ตัด 0 นำหน้าและจำกัด 9 หลัก", () => {
  assert.equal(normalizePhone("0812345678", "+66"), "812345678");
  assert.equal(normalizePhone("081-234-5678", "+66"), "812345678");
  assert.equal(normalizePhone("0812345678", "+1"), "0812345678");
});

test("เบอร์ไทยใส่ 0 นำหน้าได้ — payload ตัดให้ก่อนเข้า schema ตอนส่ง", () => {
  const result = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, phone: "0812345678" }),
  );
  assert.equal(result.success, true);
  assert.equal(result.data?.phone, "812345678");
});

test("ระหว่างพิมพ์ไม่ตัด 0 นำหน้า แค่คุมความยาว (ตัดจริงตอนส่ง)", () => {
  assert.equal(sanitizePhoneInput("0812345678", "+66"), "0812345678");
  assert.equal(sanitizePhoneInput("08123456789", "+66"), "0812345678"); // ขึ้นต้น 0 ให้ 10 หลัก
  assert.equal(sanitizePhoneInput("8123456789", "+66"), "812345678"); // ไม่มี 0 ให้ 9 หลัก
});

test("รหัสประเทศตาม E.164: + ตามด้วยตัวเลข 1-3 หลัก", () => {
  assert.equal(normalizeDialCode("66"), "+66");
  assert.equal(normalizeDialCode("+8566"), "+856");
  const bad = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, phoneCountry: "+0" }),
  );
  assert.equal(bad.success, false);
});

test("เลขรวมรหัสประเทศต้องไม่เกิน 15 หลัก (E.164)", () => {
  assert.equal(normalizePhone("123456789012345678", "+1").length, 14); // ตัดให้เหลือตามเพดาน
  // ยิงตรงที่ schema (ข้าม normalize ฝั่ง client) — จำลอง payload ดิบที่ server ต้องกันเอง
  const over = patientSubmitSchema.safeParse({
    ...toPatientPayload(validDraft),
    phoneCountry: "+856",
    phone: "1234567890123", // 3 + 13 = 16 หลัก
  });
  assert.equal(over.success, false);
});

test("draft ที่ครบผ่าน submit schema และ enum ถูกแปลงเป็นตัวเลข", () => {
  const result = patientSubmitSchema.safeParse(toPatientPayload(validDraft));
  assert.equal(result.success, true);
  assert.equal(result.data?.gender, 1);
  assert.equal(result.data?.religion, undefined);
  assert.equal(result.data?.bloodGroup, 4);
});

test("ชื่อรับเฉพาะตัวอักษร — ตัวเลข/อักษรพิเศษถูกปัดตก", () => {
  for (const bad of ["สมชาย123", "สมชาย@", "<script>", "สม_ชาย"]) {
    const r = patientSubmitSchema.safeParse(toPatientPayload({ ...validDraft, firstName: bad }));
    assert.equal(r.success, false, `ควรปัดตก: ${bad}`);
  }
  // ชื่อจริงที่มีเครื่องหมายสากลต้องผ่าน: ยัติภังค์ apostrophe จุดย่อ และ CJK
  for (const ok of ["Mary-Jane", "O'Brien", "St. John", "田中"]) {
    const r = patientSubmitSchema.safeParse(toPatientPayload({ ...validDraft, lastName: ok }));
    assert.equal(r.success, true, `ควรผ่าน: ${ok}`);
  }
});

test("email แบบ plus-addressing ถูกต้องตามมาตรฐาน — ต้องผ่าน", () => {
  const r = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, email: "somchai+clinic@example.com" }),
  );
  assert.equal(r.success, true);
});

test("เชื้อชาติและกรุ๊ปเลือดเป็นช่องบังคับ", () => {
  const noEthnicity = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, ethnicity: "" }),
  );
  assert.equal(noEthnicity.success, false);
  const noBloodGroup = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, bloodGroup: "" }),
  );
  assert.equal(noBloodGroup.success, false);
});

test("เบอร์เช็คแบบหลวม — สั้นกว่า 4 หลักเท่านั้นที่ตก เบอร์บ้าน 02 ผ่านได้", () => {
  const short = patientSubmitSchema.safeParse(toPatientPayload({ ...validDraft, phone: "081" }));
  assert.equal(short.success, false);
  const landline = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, phone: "0212345678" }),
  );
  assert.equal(landline.success, true);
  assert.equal(landline.data?.phone, "212345678");
});

test("payload ดิบที่ยังติด 0 (จาก client รุ่นเก่า) ถูกตัดที่ตัว schema เอง", () => {
  const r = patientSubmitSchema.safeParse({
    ...toPatientPayload(validDraft),
    phone: "0812345678",
  });
  assert.equal(r.success, true);
  assert.equal(r.data?.phone, "812345678");
});

test("วันเกิดอนาคตถูกปัดตก", () => {
  const result = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, dateOfBirth: "2999-01-01" }),
  );
  assert.equal(result.success, false);
});

test("emergency contact ต้องครบทั้งชื่อ ความสัมพันธ์ เบอร์ — หรือเว้นว่างทั้งหมด", () => {
  const half = toPatientPayload({
    ...validDraft,
    emergencyContactName: "สมหญิง",
    emergencyContactRelation: "1",
  });
  assert.equal(patientSubmitSchema.safeParse(half).success, false);
  const full = toPatientPayload({
    ...validDraft,
    emergencyContactName: "สมหญิง",
    emergencyContactRelation: "1",
    emergencyContactPhone: "0812345679",
  });
  assert.equal(patientSubmitSchema.safeParse(full).success, true);
});

test("emergency contact คุมชนิดข้อมูล — ชื่อห้ามมีตัวเลข ความสัมพันธ์ต้องอยู่ในตัวเลือก เบอร์ต้องเป็นตัวเลข", () => {
  const full = {
    ...validDraft,
    emergencyContactName: "สมหญิง",
    emergencyContactRelation: "1",
    emergencyContactPhone: "0812345679",
  };
  const bad = (patch: Partial<typeof full>) =>
    patientSubmitSchema.safeParse(toPatientPayload({ ...full, ...patch })).success;

  assert.equal(bad({}), true); // ชุดครบถูกต้องผ่านก่อน กันเทสหลอก
  assert.equal(bad({ emergencyContactName: "สมหญิง123" }), false);
  assert.equal(bad({ emergencyContactRelation: "99" }), false); // นอกตัวเลือก RelationType
  assert.equal(bad({ emergencyContactPhone: "โทรหาแม่" }), false);
});

test("address: รหัสไปรษณีย์ต้องครบ 5 หลัก และต้องมีตำบลก่อนส่ง", () => {
  const shortZip = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, postalCode: "1020" }),
  );
  assert.equal(shortZip.success, false);
  const noSubdistrict = patientSubmitSchema.safeParse(
    toPatientPayload({ ...validDraft, subdistrict: "" }),
  );
  assert.equal(noSubdistrict.success, false);
});

test("patch ช่องที่อยู่ถูกส่งเป็นก้อน address เต็มจาก draft ล่าสุด — ไม่ใช่เฉพาะช่องที่เปลี่ยน", () => {
  const draft = { ...validDraft, addressLine2: "ตึก A" };
  assert.deepEqual(toPatientPatch({ postalCode: "10200" }, draft), {
    address: {
      addressLine1: "99/1 หมู่ 2 ถนนสุขุมวิท",
      addressLine2: "ตึก A",
      subdistrict: "พระบรมมหาราชวัง",
      district: "พระนคร",
      province: "กรุงเทพมหานคร",
      postalCode: "10200",
    },
  });
  // field นอกหมวดที่อยู่ไม่พ่วงก้อน address มาด้วย
  assert.deepEqual(toPatientPatch({ nationality: "ไทย" }, draft), { nationality: "ไทย" });
});

test("สัญญาณชีพเป็นช่องบังคับทั้งสี่ค่า — ขาดค่าใดค่าหนึ่งส่งไม่ได้", () => {
  const ok = patientSubmitSchema.safeParse(toPatientPayload(validDraft));
  assert.equal(ok.success, true);
  assert.equal(ok.data?.height, 170);
  assert.equal(ok.data?.weight, 62.5);

  for (const field of ["height", "weight", "systolic", "diastolic"] as const) {
    const r = patientSubmitSchema.safeParse(toPatientPayload({ ...validDraft, [field]: "" }));
    assert.equal(r.success, false, `เว้น ${field} ต้องส่งไม่ได้`);
  }
});

test("ส่วนสูง/น้ำหนักกันเฉพาะค่าที่เป็นไปไม่ได้ — น้ำหนักทศนิยมผ่านได้", () => {
  const ok = (patch: Record<string, string>) =>
    patientSubmitSchema.safeParse(toPatientPayload({ ...validDraft, ...patch })).success;

  assert.equal(ok({ height: "170", weight: "62.5" }), true);
  assert.equal(ok({ height: "10" }), false); // เป็นไปไม่ได้
  assert.equal(ok({ height: "300" }), false);
  assert.equal(ok({ weight: "0" }), false);
  assert.equal(ok({ weight: "500" }), false);
});

test("ความดันต้องครบคู่ และตัวบนต้องมากกว่าตัวล่าง", () => {
  const parse = (patch: Record<string, string>) =>
    patientSubmitSchema.safeParse(toPatientPayload({ ...validDraft, ...patch }));

  assert.equal(parse({ systolic: "120", diastolic: "80" }).success, true);
  assert.equal(parse({ systolic: "120", diastolic: "" }).success, false); // ขาดตัวล่าง
  assert.equal(parse({ systolic: "", diastolic: "80" }).success, false); // ขาดตัวบน
  assert.equal(parse({ systolic: "80", diastolic: "120" }).success, false); // สลับกัน
  assert.equal(parse({ systolic: "90", diastolic: "90" }).success, false); // เท่ากันก็ไม่ได้
  // ความดันสูงผิดปกติต้องผ่าน — schema กันค่าที่เป็นไปไม่ได้ ไม่ใช่กันคนไข้ที่ป่วยจริง
  assert.equal(parse({ systolic: "210", diastolic: "130" }).success, true);
});
