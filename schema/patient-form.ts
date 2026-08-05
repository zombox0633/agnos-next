import dayjs from "dayjs";
import { z } from "zod";
import { DIAL_CODE_RE, E164_MAX_DIGITS } from "@/lib/phone";
import { genderType, preferredLanguageType, religionType } from "@/lib/types/patient";

const required = (message: string) => z.string().trim().min(1, message).max(50);

// ฐานของ submit/patch — ใช้ภายในไฟล์นี้เท่านั้น
const patientFieldsSchema = z.object({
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

// ตอนพิมพ์ส่งเฉพาะ field ที่เปลี่ยน — ฝั่ง server ใช้ตัวนี้ validate ก่อน merge
export const patientPatchSchema = patientFieldsSchema.partial();
