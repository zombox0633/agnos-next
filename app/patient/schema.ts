import dayjs from "dayjs";
import { z } from "zod";
import {
  genderType,
  preferredLanguageType,
  religionType,
  type PatientForm,
} from "@/lib/types/patient";

// มาตรฐาน ITU-T E.164: รหัสประเทศ = + ตามด้วยตัวเลข 1-3 หลัก, เลขทั้งเบอร์ (รวมรหัสประเทศ) ไม่เกิน 15 หลัก
const DIAL_CODE_RE = /^\+[1-9]\d{0,2}$/;
const E164_MAX_DIGITS = 15;

/** บังคับรูป "+ตัวเลข" เสมอ: "66" → "+66", "+8566" → "+856" */
export function normalizeDialCode(raw: string) {
  return "+" + raw.replace(/\D/g, "").replace(/^0+/, "").slice(0, 3);
}

export function isDialCodeValid(dialCode: string) {
  return DIAL_CODE_RE.test(dialCode);
}

export function normalizePhone(raw: string, dialCode: string) {
  const digits = raw.replace(/\D/g, "");
  if (dialCode === "+66") return digits.replace(/^0+/, "").slice(0, 9);
  const max = E164_MAX_DIGITS - Math.max(dialCode.length - 1, 1);
  return digits.slice(0, max);
}

export function isPhoneValid(phone: string, dialCode: string) {
  if (!isDialCodeValid(dialCode)) return false;
  if (dialCode === "+66") return /^[689]\d{8}$/.test(phone);
  return /^\d{4,}$/.test(phone) && dialCode.length - 1 + phone.length <= E164_MAX_DIGITS;
}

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
  emergencyContactName: "",
  emergencyContactRelation: "",
  religion: "",
};

export type Draft = typeof EMPTY_DRAFT;

const required = (message: string) => z.string().trim().min(1, message).max(50);

export const patientFieldsSchema = z.object({
  phoneCountry: z
    .string()
    .regex(DIAL_CODE_RE, "รหัสประเทศไม่ถูกต้อง (+ ตามด้วยตัวเลข 1-3 หลัก เช่น +66)"),
  phone: z.string().regex(/^\d{4,14}$/, "เบอร์โทรไม่ถูกต้อง"),
  firstName: required("กรุณากรอกชื่อ"),
  middleName: z.string().trim().max(50).optional(),
  lastName: required("กรุณากรอกนามสกุล"),
  dateOfBirth: z.iso
    .date("รูปแบบวันเกิดไม่ถูกต้อง")
    .refine((v) => !dayjs(v).isAfter(dayjs(), "day"), "วันเกิดต้องไม่เป็นวันในอนาคต"),
  gender: z.enum(genderType, "กรุณาเลือกเพศ"),
  email: z.email("อีเมลไม่ถูกต้อง"),
  address: z.string().trim().min(1, "กรุณากรอกที่อยู่").max(500),
  preferredLanguage: z.enum(preferredLanguageType, "กรุณาเลือกภาษาที่ใช้สื่อสาร"),
  nationality: required("กรุณากรอกสัญชาติ"),
  emergencyContactName: z.string().trim().max(200).optional(),
  emergencyContactRelation: z.string().trim().max(200).optional(),
  religion: z.enum(religionType).optional(),
});

export const patientSubmitSchema = patientFieldsSchema
  .refine((d) => d.phoneCountry !== "+66" || /^[689]\d{8}$/.test(d.phone), {
    path: ["phone"],
    error: "เบอร์มือถือไทยต้องมี 9 หลักหลังตัด 0 และขึ้นต้นด้วย 6, 8 หรือ 9",
  })
  .refine((d) => d.phoneCountry.length - 1 + d.phone.length <= E164_MAX_DIGITS, {
    path: ["phone"],
    error: "เบอร์รวมรหัสประเทศต้องไม่เกิน 15 หลัก (มาตรฐาน E.164)",
  })
  .refine((d) => !d.emergencyContactName === !d.emergencyContactRelation, {
    path: ["emergencyContactRelation"],
    error: "กรุณากรอกทั้งชื่อและความสัมพันธ์ของผู้ติดต่อฉุกเฉิน",
  });

// ตอนพิมพ์ส่งเฉพาะ field ที่เปลี่ยน — ฝั่ง server ใช้ตัวนี้ validate ก่อน merge (จะถูกใช้ตอน wire socket)
export const patientPatchSchema = patientFieldsSchema.partial();

/** แปลง draft (string ล้วน) เป็น payload: enum เป็นตัวเลข, optional ที่ว่างเป็น undefined */
export function toPatientPayload(d: Draft) {
  return {
    ...d,
    gender: d.gender ? Number(d.gender) : undefined,
    preferredLanguage: d.preferredLanguage ? Number(d.preferredLanguage) : undefined,
    religion: d.religion ? Number(d.religion) : undefined,
    middleName: d.middleName.trim() || undefined,
    emergencyContactName: d.emergencyContactName.trim() || undefined,
    emergencyContactRelation: d.emergencyContactRelation.trim() || undefined,
  };
}

const ENUM_FIELDS = ["gender", "preferredLanguage", "religion"];

/** แปลง patch ระหว่างพิมพ์เป็น payload — ponytail: ค่าว่างไม่ส่ง (schema ไม่รับ "") staff จะเห็นค่าล่าสุดที่ valid */
export function toPatientPatch(patch: Partial<Draft>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === "") continue;
    out[key] = ENUM_FIELDS.includes(key) ? Number(value) : value;
  }
  return out;
}

/** form ที่ server ถือ (payload shape: enum เป็นตัวเลข) */
export type SessionForm = Partial<PatientForm> & { phoneCountry?: string };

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
    emergencyContactName: form.emergencyContactName ?? "",
    emergencyContactRelation: form.emergencyContactRelation ?? "",
    religion: form.religion ? String(form.religion) : "",
  };
}
