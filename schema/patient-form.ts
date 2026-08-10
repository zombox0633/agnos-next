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

// ที่อยู่ทั้งก้อน — ตำบล/อำเภอ/จังหวัดถูกเติมจากรหัสไปรษณีย์ฝั่ง client (ไม่ตรวจกับฐานข้อมูลซ้ำฝั่ง server)
const addressSchema = z.object({
  addressLine1: z.string().trim().min(1, "กรุณากรอกที่อยู่").max(200),
  addressLine2: z.string().trim().max(200).optional(),
  subdistrict: z.string().trim().min(1, "กรุณาเลือกตำบล/แขวง").max(100),
  district: z.string().trim().min(1, "กรุณากรอกอำเภอ/เขต").max(100),
  province: z.string().trim().min(1, "กรุณากรอกจังหวัด").max(100),
  postalCode: z.string().regex(/^\d{5}$/, "รหัสไปรษณีย์ไม่ถูกต้อง (ตัวเลข 5 หลัก)"),
});

// ฐานของ submit/patch — ใช้ภายในไฟล์นี้เท่านั้น
const patientFieldsSchema = z.object({
  firstName: name("กรุณากรอกชื่อ"),
  middleName: name("").optional(), // optional — ค่าว่างถูกแปลงเป็น undefined ก่อนถึง schema
  lastName: name("กรุณากรอกนามสกุล"),
  dateOfBirth: z.iso
    .date("กรุณากรอกวันเกิด")
    .refine((v) => !dayjs(v).isAfter(dayjs(), "day"), "วันเกิดต้องไม่เป็นวันในอนาคต"),
  gender: z.enum(genderType, "กรุณาเลือกเพศ"),
  bloodGroup: z.enum(bloodGroupType, "กรุณาเลือกกรุ๊ปเลือด"),
  // สัญญาณชีพ — ช่วงกว้างแค่กันค่าที่เป็นไปไม่ได้ ไม่ใช่กันค่าผิดปกติ (คนไข้ผิดปกติจริงก็มี)
  height: z.number("กรุณากรอกส่วนสูง").min(30, "ส่วนสูงไม่ถูกต้อง").max(250, "ส่วนสูงไม่ถูกต้อง"),
  weight: z.number("กรุณากรอกน้ำหนัก").min(1, "น้ำหนักไม่ถูกต้อง").max(400, "น้ำหนักไม่ถูกต้อง"),
  systolic: z
    .number("กรุณากรอกความดันตัวบน")
    .int()
    .min(50, "ความดันบนไม่ถูกต้อง")
    .max(300, "ความดันบนไม่ถูกต้อง"),
  diastolic: z
    .number("กรุณากรอกความดันตัวล่าง")
    .int()
    .min(30, "ความดันล่างไม่ถูกต้อง")
    .max(200, "ความดันล่างไม่ถูกต้อง"),
  nationality: required("กรุณากรอกสัญชาติ"),
  ethnicity: required("กรุณากรอกเชื้อชาติ"),

  phoneCountry: z
    .string()
    .regex(DIAL_CODE_RE, "รหัสประเทศไม่ถูกต้อง (+ ตามด้วยตัวเลข 1-3 หลัก เช่น +66)"),
  phone: z.string().regex(/^\d{4,14}$/, "เบอร์โทรไม่ถูกต้อง"),
  email: z.email("อีเมลไม่ถูกต้อง"),
  preferredLanguage: z.enum(preferredLanguageType, "กรุณาเลือกภาษาที่ใช้สื่อสาร"),

  address: addressSchema,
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
  chronicConditions: z.string().trim().max(500).optional(),
  drugAllergies: z.string().trim().max(500).optional(),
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
    error: "เบอร์รวมรหัสประเทศต้องไม่ถูกต้อง",
  })
  .refine(
    (d) =>
      !d.emergencyContactPhone ||
      (d.emergencyContactPhoneCountry ?? "+66").length - 1 + d.emergencyContactPhone.length <=
        E164_MAX_DIGITS,
    {
      path: ["emergencyContactPhone"],
      error: "เบอร์รวมรหัสประเทศต้องไม่ถูกต้อง",
    },
  )
  // ทั้งคู่เป็นช่องบังคับแล้ว จึงไม่ต้องเช็ค "ครบคู่" ซ้ำ เหลือแค่ลำดับค่าที่ต้องสมเหตุสมผล
  .refine((d) => d.systolic > d.diastolic, {
    path: ["systolic"],
    error: "ความดันบนต้องมากกว่าความดันล่าง",
  })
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

// patch ระหว่างพิมพ์: address ยังไม่ครบทุกช่องได้ (เข้มเต็มก้อนเฉพาะตอน submit)
export const patientPatchSchema = patientFieldsSchema
  .partial()
  .extend({ address: addressSchema.partial().optional() });
