import type { ChangeEventHandler } from "react";
import type { Draft } from "@/app/patient/service";

/** ของกลางที่ทุกกลุ่ม field ในฟอร์มใช้ร่วมกัน (patient-fields / address-fields) */

export const inputCls =
  "w-full border-b border-border bg-transparent pb-1.5 transition-colors placeholder:text-muted-foreground/50 focus:border-foreground focus:outline-none";

/** ดอกจันช่องบังคับ — aria-hidden เพราะ required บน input สื่อกับ screen reader อยู่แล้ว */
export function Req() {
  return (
    <span aria-hidden className="text-destructive">
      {" "}
      *
    </span>
  );
}

export type FieldHandler = (
  name: keyof Draft,
) => ChangeEventHandler<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

export type FieldsProps = {
  value: Draft;
  onField?: FieldHandler;
  /** เติมหลายช่องพร้อมกัน (auto-fill จากรหัสไปรษณีย์) — เดินทางเดียวกับการพิมพ์ปกติ */
  onPatch?: (patch: Partial<Draft>) => void;
  readOnly?: boolean;
};
