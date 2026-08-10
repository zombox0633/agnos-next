import dayjs from "dayjs";
import { staffStatusKey, STATUS_OPTIONS, type StatusKey } from "@/components/status-badge";
import { GENDER_OPTIONS, type PatientSession } from "@/lib/types/patient";

/**
 * อายุคำนวณจาก dateOfBirth ทุกครั้งที่ใช้ — ไม่เก็บลง form
 * เพราะอายุเป็นค่าที่เปลี่ยนเองตามเวลา เก็บไว้เมื่อไหร่ก็เก่าเมื่อนั้น (และคนไข้ก็ไม่ต้องกรอกซ้ำ)
 * dayjs().diff(dob, "year") ปัดลงให้อยู่แล้ว — ยังไม่ถึงวันเกิดปีนี้จะได้อายุปีก่อน ถูกต้องตามที่คนเข้าใจ
 */
export function patientAge(dateOfBirth: string | undefined | null, now: number): number | null {
  if (!dateOfBirth) return null;
  const dob = dayjs(dateOfBirth);
  if (!dob.isValid()) return null;
  const age = dayjs(now).diff(dob, "year");
  return age >= 0 ? age : null;
}

export type QueueFilter = {
  q: string; // ค้นชื่อ-นามสกุล
  status: StatusKey | "";
  gender: string; // ค่า genderType เป็น string จาก <select>
  minAge: string;
  maxAge: string;
};

export const EMPTY_FILTER: QueueFilter = { q: "", status: "", gender: "", minAge: "", maxAge: "" };

export const hasActiveFilter = (f: QueueFilter) => Object.values(f).some((v) => v !== "");

/** อายุที่ใช้กรองได้ต้องเป็นจำนวนเต็มไม่ติดลบ — นอกนั้นถือว่าไม่ได้กรอง */
const ageBound = (raw: string): number | null => {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** ตัวกรอง → query string — ใส่เฉพาะช่องที่มีค่า URL จะได้ไม่รก */
export function filterToQuery(f: QueueFilter): string {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(f)) if (value !== "") p.set(key, value);
  return p.toString();
}

/**
 * query string → ตัวกรอง — ค่าที่ไม่รู้จักถูกทิ้ง ไม่ใช่ยกมาทั้งดุ้น
 * (?status=xxx ที่ไม่มีจริงต้องเท่ากับไม่กรอง ไม่ใช่กรองจนคิวว่างโดยไม่มีใครเข้าใจว่าทำไม)
 */
export function filterFromQuery(search: string): QueueFilter {
  const p = new URLSearchParams(search);
  const status = p.get("status") ?? "";
  const gender = p.get("gender") ?? "";
  const age = (key: string) => {
    const raw = p.get(key) ?? "";
    return ageBound(raw) === null ? "" : raw.trim();
  };
  return {
    q: (p.get("q") ?? "").slice(0, 100), // กัน URL ยาวผิดปกติ
    status: status in STATUS_OPTIONS ? (status as StatusKey) : "",
    gender: GENDER_OPTIONS.some((o) => String(o.value) === gender) ? gender : "",
    minAge: age("minAge"),
    maxAge: age("maxAge"),
  };
}

/**
 * กรองคิวตามเงื่อนไขที่ staff เลือก — ค้นได้ทุกสถานะรวมใบที่ยังกรอกอยู่ (DRAFT)
 * ใบที่ยังไม่มีข้อมูลในช่องที่ถูกกรอง (เช่นยังไม่กรอกวันเกิด) จะไม่เข้าเงื่อนไขนั้น —
 * ตั้งใจให้เป็นแบบนี้ ถ้าอยากเห็นครบให้ล้างตัวกรอง หรือเลือกกรองด้วยสถานะแทน
 */
export function filterQueue(
  sessions: PatientSession[],
  f: QueueFilter,
  now: number,
): PatientSession[] {
  const q = f.q.trim().toLowerCase();
  // ค่าที่ไม่ใช่ตัวเลข (เช่นพิมพ์ "-" ค้างไว้ในช่อง number) ถือว่าไม่ได้กรองด้านนั้น ไม่ใช่กรองด้วย NaN
  const min = ageBound(f.minAge);
  const max = ageBound(f.maxAge);

  return sessions.filter((s) => {
    if (f.status && staffStatusKey(s, now) !== f.status) return false;

    if (q) {
      const name = [s.form.firstName, s.form.middleName, s.form.lastName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!name.includes(q)) return false;
    }

    if (f.gender && String(s.form.gender ?? "") !== f.gender) return false;

    if (min !== null || max !== null) {
      const age = patientAge(s.form.dateOfBirth, now);
      if (age === null) return false;
      if (min !== null && age < min) return false;
      if (max !== null && age > max) return false;
    }

    return true;
  });
}
