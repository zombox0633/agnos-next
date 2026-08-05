// มาตรฐาน ITU-T E.164: รหัสประเทศ = + ตามด้วยตัวเลข 1-3 หลัก, เลขทั้งเบอร์ (รวมรหัสประเทศ) ไม่เกิน 15 หลัก
export const DIAL_CODE_RE = /^\+[1-9]\d{0,2}$/;
export const E164_MAX_DIGITS = 15;

/** บังคับรูป "+ตัวเลข" เสมอ: "66" → "+66", "+8566" → "+856" */
export function normalizeDialCode(raw: string) {
  return "+" + raw.replace(/\D/g, "").replace(/^0+/, "").slice(0, 3);
}

export function isDialCodeValid(dialCode: string) {
  return DIAL_CODE_RE.test(dialCode);
}

/** กรองระหว่างพิมพ์: เอาเฉพาะตัวเลข "ไม่ตัด" 0 นำหน้า — ให้พิมพ์แบบที่คุ้นมือ แค่คุมความยาว */
export function sanitizePhoneInput(raw: string, dialCode: string) {
  const digits = raw.replace(/\D/g, "");
  if (dialCode === "+66") return digits.slice(0, digits.startsWith("0") ? 10 : 9);
  return digits.slice(0, E164_MAX_DIGITS - Math.max(dialCode.length - 1, 1));
}

/** normalize ตอนกดยืนยัน: +66 ตัด 0 นำหน้าทิ้ง (0812345678 → 812345678) */
export function normalizePhone(raw: string, dialCode: string) {
  const digits = raw.replace(/\D/g, "");
  if (dialCode === "+66") return digits.replace(/^0+/, "").slice(0, 9);
  return digits.slice(0, E164_MAX_DIGITS - Math.max(dialCode.length - 1, 1));
}

/** เช็คก่อนยืนยัน — +66 รับทั้งมีและไม่มี 0 นำหน้า */
export function isPhoneValid(phone: string, dialCode: string) {
  if (!isDialCodeValid(dialCode)) return false;
  if (dialCode === "+66") return /^0?[689]\d{8}$/.test(phone);
  // ความยาวเบอร์แต่ละประเทศไม่เท่ากัน — คุมแค่กรอบ E.164: อย่างน้อย 4 หลัก รวมรหัสประเทศไม่เกิน 15
  return /^\d{4,}$/.test(phone) && dialCode.length - 1 + phone.length <= E164_MAX_DIGITS;
}
