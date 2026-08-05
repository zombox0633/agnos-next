import dayjs from "dayjs";
import { z } from "zod";
import { DIAL_CODE_RE, E164_MAX_DIGITS } from "@/lib/phone";
import {
  bloodGroupType,
  genderType,
  preferredLanguageType,
  religionType,
} from "@/lib/types/patient";

const required = (message: string) => z.string().trim().min(1, message).max(50);

// ชื่อ: ตัวอักษรทุกภาษา (รวม CJK — ฟอร์มรองรับคนไข้ต่างชาติ) เว้นวรรค และ . ' - เท่านั้น
// \p{M} คือสระ/วรรณยุกต์แบบ combining เช่น  ี  ่ ของไทย
const NAME_RE = /^[\p{L}\p{M} .'-]+$/u;
/** ใช้กรองระหว่างพิมพ์ฝั่ง input — ตัวที่ไม่อนุญาตถูกตัดทิ้งทันที */
export const NAME_STRIP_RE = /[^\p{L}\p{M} .'-]/gu;
const name = (message: string) =>
  required(message).regex(NAME_RE, "ชื่อใช้ได้เฉพาะตัวอักษร เว้นวรรค และเครื่องหมาย . ' -");

// ฐานของ submit/patch — ใช้ภายในไฟล์นี้เท่านั้น
const patientFieldsSchema = z.object({
  phoneCountry: z
    .string()
    .regex(DIAL_CODE_RE, "รหัสประเทศไม่ถูกต้อง (+ ตามด้วยตัวเลข 1-3 หลัก เช่น +66)"),
  phone: z.string().regex(/^\d{4,14}$/, "เบอร์โทรไม่ถูกต้อง"),
  firstName: name("กรุณากรอกชื่อ"),
  middleName: name("").optional(), // optional — ค่าว่างถูกแปลงเป็น undefined ก่อนถึง schema
  lastName: name("กรุณากรอกนามสกุล"),
  dateOfBirth: z.iso
    .date("รูปแบบวันเกิดไม่ถูกต้อง")
    .refine((v) => !dayjs(v).isAfter(dayjs(), "day"), "วันเกิดต้องไม่เป็นวันในอนาคต"),
  gender: z.enum(genderType, "กรุณาเลือกเพศ"),
  email: z.email("อีเมลไม่ถูกต้อง"),
  address: z.string().trim().min(1, "กรุณากรอกที่อยู่").max(500),
  preferredLanguage: z.enum(preferredLanguageType, "กรุณาเลือกภาษาที่ใช้สื่อสาร"),
  nationality: required("กรุณากรอกสัญชาติ"),
  ethnicity: required("กรุณากรอกเชื้อชาติ"),
  bloodGroup: z.enum(bloodGroupType, "กรุณาเลือกกรุ๊ปเลือด"),
  emergencyContactName: z.string().trim().max(50).optional(),
  emergencyContactRelation: z.string().trim().max(50).optional(),
  religion: z.enum(religionType).optional(),
  symptoms: z.string().trim().max(500).optional(),
});

export const patientSubmitSchema = patientFieldsSchema
  .refine((d) => d.phoneCountry !== "+66" || /^[689]\d{8}$/.test(d.phone), {
    path: ["phone"],
    error:
      "เบอร์มือถือไทยไม่ถูกต้อง — ใส่ 0 นำหน้าต้องมี 10 หลัก ไม่ใส่มี 9 หลัก และขึ้นต้นด้วย 06, 08 หรือ 09 (เช่น 0812345678)",
  })
  .refine((d) => d.phoneCountry.length - 1 + d.phone.length <= E164_MAX_DIGITS, {
    path: ["phone"],
    error: "เบอร์รวมรหัสประเทศต้องไม่เกิน 15 หลัก (มาตรฐาน E.164)",
  })
  .refine((d) => !d.emergencyContactName === !d.emergencyContactRelation, {
    path: ["emergencyContactRelation"],
    error: "กรุณากรอกทั้งชื่อและความสัมพันธ์ของผู้ติดต่อฉุกเฉิน",
  });

// ตอนพิมพ์ส่งเฉพาะ field ที่เปลี่ยน — ฝั่ง server ใช้ตัวนี้ validate ก่อน merge
export const patientPatchSchema = patientFieldsSchema.partial();
