import { normalizePhone } from "@/lib/phone";
import type { SessionForm } from "@/lib/types/patient";

// draft ฝั่ง UI เก็บเป็น string ล้วนตามที่ input คืนมา — แปลงผ่าน toPatientPayload/toPatientPatch ก่อนส่ง
export const EMPTY_DRAFT = {
  phoneCountry: "+66",
  phone: "",
  firstName: "",
  middleName: "",
  lastName: "",
  dateOfBirth: "",
  gender: "",
  email: "",
  address: "",
  preferredLanguage: "",
  nationality: "",
  ethnicity: "",
  bloodGroup: "",
  emergencyContactName: "",
  emergencyContactRelation: "",
  emergencyContactPhoneCountry: "+66",
  emergencyContactPhone: "",
  religion: "",
  symptoms: "",
};

export type Draft = typeof EMPTY_DRAFT;

/** แปลง draft ทั้งก้อนเป็น payload: enum เป็นตัวเลข, optional ที่ว่างเป็น undefined */
export function toPatientPayload(d: Draft) {
  return {
    ...d,
    // ไม่มี step ยืนยันเบอร์แล้ว — ตัด 0 นำหน้า (+66) ตรงนี้ก่อนเข้า schema
    phone: normalizePhone(d.phone, d.phoneCountry),
    gender: d.gender ? Number(d.gender) : undefined,
    preferredLanguage: d.preferredLanguage ? Number(d.preferredLanguage) : undefined,
    religion: d.religion ? Number(d.religion) : undefined,
    bloodGroup: d.bloodGroup ? Number(d.bloodGroup) : undefined,
    middleName: d.middleName.trim() || undefined,
    emergencyContactName: d.emergencyContactName.trim() || undefined,
    emergencyContactRelation: d.emergencyContactRelation
      ? Number(d.emergencyContactRelation)
      : undefined,
    // เบอร์ฉุกเฉินใช้กติกาเดียวกับเบอร์คนไข้ — +66 ตัด 0 นำหน้าตอนส่ง และไม่ส่งรหัสประเทศถ้าไม่มีเบอร์
    emergencyContactPhoneCountry: d.emergencyContactPhone.trim()
      ? d.emergencyContactPhoneCountry
      : undefined,
    emergencyContactPhone: d.emergencyContactPhone.trim()
      ? normalizePhone(d.emergencyContactPhone, d.emergencyContactPhoneCountry)
      : undefined,
    symptoms: d.symptoms.trim() || undefined,
  };
}

const ENUM_FIELDS = [
  "gender",
  "preferredLanguage",
  "religion",
  "bloodGroup",
  "emergencyContactRelation",
];

/** แปลง patch ระหว่างพิมพ์ — ponytail: ค่าว่างไม่ส่ง (schema ไม่รับ "") staff จะเห็นค่าล่าสุดที่ valid */
export function toPatientPatch(patch: Partial<Draft>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === "") continue;
    out[key] = ENUM_FIELDS.includes(key) ? Number(value) : value;
  }
  return out;
}

/** แปลง form จาก server กลับเป็น draft (string ล้วน) สำหรับแสดงใน PatientFields */
export function payloadToDraft(form: SessionForm): Draft {
  return {
    ...EMPTY_DRAFT,
    phoneCountry: form.phoneCountry ?? "+66",
    phone: form.phone ?? "",
    firstName: form.firstName ?? "",
    middleName: form.middleName ?? "",
    lastName: form.lastName ?? "",
    dateOfBirth: form.dateOfBirth ?? "",
    gender: form.gender ? String(form.gender) : "",
    email: form.email ?? "",
    address: form.address ?? "",
    preferredLanguage: form.preferredLanguage ? String(form.preferredLanguage) : "",
    nationality: form.nationality ?? "",
    ethnicity: form.ethnicity ?? "",
    bloodGroup: form.bloodGroup ? String(form.bloodGroup) : "",
    emergencyContactName: form.emergencyContactName ?? "",
    emergencyContactRelation: form.emergencyContactRelation
      ? String(form.emergencyContactRelation)
      : "",
    emergencyContactPhoneCountry: form.emergencyContactPhoneCountry ?? "+66",
    emergencyContactPhone: form.emergencyContactPhone ?? "",
    religion: form.religion ? String(form.religion) : "",
    symptoms: form.symptoms ?? "",
  };
}
