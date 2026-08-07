import dayjs from "dayjs";
import { z } from "zod";
import { DIAL_CODE_RE, E164_MAX_DIGITS } from "@/lib/phone";
import {
  bloodGroupType,
  genderType,
  preferredLanguageType,
  RelationType,
  religionType,
} from "@/lib/types/patient";

const required = (message: string) => z.string().trim().min(1, message).max(50);

// \p{M} คือสระ/วรรณยุกต์แบบ combining เช่น  ี  ่ ของไทย
const NAME_RE = /^[\p{L}\p{M} .'-]+$/u;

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
  emergencyContactName: name("").optional(), // กติกาตัวอักษรเดียวกับชื่อผู้ป่วย
  emergencyContactRelation: z.enum(RelationType).optional(),
  // เบอร์ฉุกเฉินหน้าตา/กติกาเดียวกับเบอร์คนไข้ (รหัสประเทศแยกช่อง)
  emergencyContactPhoneCountry: z.string().regex(DIAL_CODE_RE, "รหัสประเทศไม่ถูกต้อง").optional(),
  emergencyContactPhone: z
    .string()
    .regex(/^\d{4,14}$/, "เบอร์ผู้ติดต่อฉุกเฉินไม่ถูกต้อง")
    .optional(),
  religion: z.enum(religionType).optional(),
  symptoms: z.string().trim().max(500).optional(),
});

const stripThaiLeadingZero = (raw: unknown) => {
  const d = raw as { phoneCountry?: unknown; phone?: unknown } | null;
  if (d && d.phoneCountry === "+66" && typeof d.phone === "string" && d.phone.startsWith("0"))
    return { ...d, phone: d.phone.replace(/^0+/, "") };
  return raw;
};

const submitRules = patientFieldsSchema
  .refine((d) => d.phoneCountry.length - 1 + d.phone.length <= E164_MAX_DIGITS, {
    path: ["phone"],
    error: "เบอร์รวมรหัสประเทศต้องไม่เกิน 15 หลัก (มาตรฐาน E.164)",
  })
  .refine(
    (d) =>
      !d.emergencyContactPhone ||
      (d.emergencyContactPhoneCountry ?? "+66").length - 1 + d.emergencyContactPhone.length <=
        E164_MAX_DIGITS,
    {
      path: ["emergencyContactPhone"],
      error: "เบอร์รวมรหัสประเทศต้องไม่เกิน 15 หลัก (มาตรฐาน E.164)",
    },
  )
  .refine(
    // ชุดผู้ติดต่อฉุกเฉิน: กรอกต้องครบทั้งชื่อ ความสัมพันธ์ เบอร์ — หรือเว้นว่างทั้งหมด
    (d) => {
      const filled = [
        d.emergencyContactName,
        d.emergencyContactRelation,
        d.emergencyContactPhone,
      ].filter((v) => v !== undefined).length;
      return filled === 0 || filled === 3;
    },
    {
      path: ["emergencyContactRelation"],
      error: "ผู้ติดต่อฉุกเฉินต้องกรอกชื่อ ความสัมพันธ์ และเบอร์โทรให้ครบ หรือเว้นว่างทั้งหมด",
    },
  );

export const patientSubmitSchema = z.preprocess(stripThaiLeadingZero, submitRules);

export const patientPatchSchema = patientFieldsSchema.partial();
