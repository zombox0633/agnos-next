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
  addressLine1: "",
  addressLine2: "",
  subdistrict: "",
  district: "",
  province: "",
  postalCode: "",
  preferredLanguage: "",
  nationality: "",
  ethnicity: "",
  bloodGroup: "",
  height: "",
  weight: "",
  systolic: "",
  diastolic: "",
  emergencyContactName: "",
  emergencyContactRelation: "",
  emergencyContactPhoneCountry: "+66",
  emergencyContactPhone: "",
  religion: "",
  symptoms: "",
  chronicConditions: "",
  drugAllergies: "",
};

export type Draft = typeof EMPTY_DRAFT;

/** field ย่อยของที่อยู่ใน draft — บน wire ถูกประกอบใน key `address` */
export const ADDRESS_FIELDS = [
  "addressLine1",
  "addressLine2",
  "subdistrict",
  "district",
  "province",
  "postalCode",
] as const;

/** address จาก draft — เอาเฉพาะช่องที่มีค่า (ช่องว่างไม่ส่ง เหมือน field อื่น) */
function buildAddress(d: Draft) {
  const address: Record<string, string> = {};
  for (const key of ADDRESS_FIELDS) if (d[key]) address[key] = d[key];
  return address;
}

/** แปลง draft เป็น payload: enum เป็นตัวเลข, optional ที่ว่างเป็น undefined */
export function toPatientPayload(d: Draft) {
  const { addressLine1, addressLine2, subdistrict, district, province, postalCode, ...rest } = d;
  return {
    ...rest,
    address: {
      addressLine1,
      addressLine2: addressLine2.trim() || undefined,
      subdistrict,
      district,
      province,
      postalCode,
    },
    // ไม่มี step ยืนยันเบอร์แล้ว — ตัด 0 นำหน้า (+66) ตรงนี้ก่อนเข้า schema
    phone: normalizePhone(d.phone, d.phoneCountry),
    gender: d.gender ? Number(d.gender) : undefined,
    preferredLanguage: d.preferredLanguage ? Number(d.preferredLanguage) : undefined,
    religion: d.religion ? Number(d.religion) : undefined,
    bloodGroup: d.bloodGroup ? Number(d.bloodGroup) : undefined,
    height: d.height ? Number(d.height) : undefined,
    weight: d.weight ? Number(d.weight) : undefined,
    systolic: d.systolic ? Number(d.systolic) : undefined,
    diastolic: d.diastolic ? Number(d.diastolic) : undefined,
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
    chronicConditions: d.chronicConditions.trim() || undefined,
    drugAllergies: d.drugAllergies.trim() || undefined,
  };
}

/** ช่องที่ draft เก็บเป็น string แต่ payload ต้องเป็นตัวเลข (enum + สัญญาณชีพ) */
const NUMBER_FIELDS = [
  "gender",
  "preferredLanguage",
  "religion",
  "bloodGroup",
  "emergencyContactRelation",
  "height",
  "weight",
  "systolic",
  "diastolic",
];

/**
 * แปลง patch ระหว่างพิมพ์ — ponytail: ค่าว่างไม่ส่ง (schema ไม่รับ "") staff จะเห็นค่าล่าสุดที่ valid
 * field ที่อยู่ถูกยกออกจาก patch แล้วส่งเป็นก้อน `address` เต็มจาก draft ล่าสุดแทน —
 * server ทับทั้งก้อน จึงต้องส่งครบทุกช่องที่มีค่า ไม่ใช่เฉพาะช่องที่เพิ่งเปลี่ยน
 */
export function toPatientPatch(patch: Partial<Draft>, draft: Draft) {
  const out: Record<string, unknown> = {};
  let addressTouched = false;
  for (const [key, value] of Object.entries(patch)) {
    if ((ADDRESS_FIELDS as readonly string[]).includes(key)) {
      addressTouched = true;
      continue;
    }
    if (value === "") continue;
    out[key] = NUMBER_FIELDS.includes(key) ? Number(value) : value;
  }
  if (addressTouched) {
    const address = buildAddress(draft);
    if (Object.keys(address).length > 0) out.address = address;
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
    addressLine1: form.address?.addressLine1 ?? "",
    addressLine2: form.address?.addressLine2 ?? "",
    subdistrict: form.address?.subdistrict ?? "",
    district: form.address?.district ?? "",
    province: form.address?.province ?? "",
    postalCode: form.address?.postalCode ?? "",
    preferredLanguage: form.preferredLanguage ? String(form.preferredLanguage) : "",
    nationality: form.nationality ?? "",
    ethnicity: form.ethnicity ?? "",
    bloodGroup: form.bloodGroup ? String(form.bloodGroup) : "",
    height: form.height ? String(form.height) : "",
    weight: form.weight ? String(form.weight) : "",
    systolic: form.systolic ? String(form.systolic) : "",
    diastolic: form.diastolic ? String(form.diastolic) : "",
    emergencyContactName: form.emergencyContactName ?? "",
    emergencyContactRelation: form.emergencyContactRelation
      ? String(form.emergencyContactRelation)
      : "",
    emergencyContactPhoneCountry: form.emergencyContactPhoneCountry ?? "+66",
    emergencyContactPhone: form.emergencyContactPhone ?? "",
    religion: form.religion ? String(form.religion) : "",
    symptoms: form.symptoms ?? "",
    chronicConditions: form.chronicConditions ?? "",
    drugAllergies: form.drugAllergies ?? "",
  };
}
