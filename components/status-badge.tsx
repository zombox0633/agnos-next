import { PatientStatus, type PatientSession } from "@/lib/types/patient";

/**
 * badge สถานะใบงาน — ขนาดเท่ากันทุกสถานะ ตัวอักษรตามธีม (text-foreground)
 * สีพื้นทึบสื่อความหมาย อ่านได้ทั้งธีมมืดและสว่าง:
 * เทา = ร่าง, เหลือง = ค้างไม่ขยับ, ฟ้า = ส่งแล้วรอรับ, ม่วง = กำลังตรวจ, เขียว = ปิดงานเรียบร้อย
 */
export const STATUS_OPTIONS = {
  draft: { label: "Draft", chip: "bg-zinc-600" },
  inactive: { label: "Inactive", chip: "bg-orange-500" },
  submitted: { label: "Submitted", chip: "bg-blue-600" },
  inProgress: { label: "In progress", chip: "bg-violet-500" },
  closed: { label: "Closed", chip: "bg-emerald-500" },
} as const;

export type StatusKey = keyof typeof STATUS_OPTIONS;

const IDLE_MS = 5000;

/** ฝั่ง staff: ใบ DRAFT เป็น draft ระหว่างพิมพ์ และกลายเป็น inactive เมื่อเงียบเกิน 5 วินาที */
export function staffStatusKey(session: PatientSession, now: number): StatusKey {
  if (session.status === PatientStatus.CLOSED) return "closed";
  if (session.status === PatientStatus.IN_PROGRESS) return "inProgress";
  if (session.status >= PatientStatus.OPEN) return "submitted";
  return now - session.updatedAt <= IDLE_MS ? "draft" : "inactive";
}

/** ฝั่งคนไข้: สถานะตรงตามใบ — ก่อนส่งเป็น draft เสมอ */
export function patientStatusKey(status: PatientStatus): StatusKey {
  if (status === PatientStatus.CLOSED) return "closed";
  if (status === PatientStatus.IN_PROGRESS) return "inProgress";
  if (status >= PatientStatus.OPEN) return "submitted";
  return "draft";
}

export function StatusBadge({ status }: { status: StatusKey }) {
  const o = STATUS_OPTIONS[status];
  return (
    <span
      className={`flex h-6 shrink-0 items-center justify-center gap-2 px-2 text-xs tracking-widest whitespace-nowrap text-white uppercase sm:w-32 sm:px-0 ${o.chip}`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {o.label}
    </span>
  );
}
