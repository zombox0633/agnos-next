"use client";

import { Cell, CellGrid, SectionRule } from "@/components/chart";
import { inputCls } from "@/components/form-ui";
import { STATUS_OPTIONS } from "@/components/status-badge";
import { hasActiveFilter, type QueueFilter } from "@/lib/queue-filter";
import { GENDER_OPTIONS } from "@/lib/types/patient";
import { cn } from "@/lib/utils";

type Props = {
  /** ค่าที่กำลังพิมพ์ (draft) — ยังไม่ถูกใช้กรองจนกว่าจะ submit */
  value: QueueFilter;
  onChange: (patch: Partial<QueueFilter>) => void;
  /** เรียกตอนกดค้นหา/กด Enter เท่านั้น — ไม่กรองสดระหว่างพิมพ์ */
  onApply: () => void;
  onClear: () => void;
};

export function QueueFilterBar({ value, onChange, onApply, onClear }: Props) {
  const draft = value;
  const set = onChange;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onApply();
      }}
      className="flex flex-col gap-4 border-b border-grid-line p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionRule title="ค้นหาและกรอง / Search & filter" />
        <div className="flex items-center gap-2 text-xs">
          {hasActiveFilter(draft) && (
            <button
              type="button"
              onClick={onClear}
              className="border border-border px-3 py-1.5 tracking-widest text-muted-foreground uppercase transition-colors hover:border-foreground hover:text-foreground"
            >
              ล้างตัวกรอง
            </button>
          )}
          <button
            type="submit"
            className="bg-foreground px-4 py-1.5 tracking-widest text-background uppercase transition-colors hover:bg-foreground/80"
          >
            ค้นหา
          </button>
        </div>
      </div>

      <CellGrid className="sm:grid-cols-2 lg:grid-cols-4">
        <Cell htmlFor="filter-q" label="ชื่อ-นามสกุล / Name">
          <input
            id="filter-q"
            type="search"
            value={draft.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="พิมพ์ชื่อหรือนามสกุล"
            className={inputCls}
          />
        </Cell>

        <Cell htmlFor="filter-status" label="สถานะ / Status">
          <select
            id="filter-status"
            value={draft.status}
            onChange={(e) => set({ status: e.target.value as QueueFilter["status"] })}
            className={inputCls}
          >
            <option value="">— ทุกสถานะ —</option>
            {Object.entries(STATUS_OPTIONS).map(([key, o]) => (
              <option key={key} value={key}>
                {o.label}
              </option>
            ))}
          </select>
        </Cell>

        <Cell htmlFor="filter-gender" label="เพศ / Gender">
          <select
            id="filter-gender"
            value={draft.gender}
            onChange={(e) => set({ gender: e.target.value })}
            className={inputCls}
          >
            <option value="">— ทุกเพศ —</option>
            {GENDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Cell>

        {/* อายุคำนวณจากวันเกิด ไม่ได้เก็บเป็นข้อมูล — ว่างช่องไหนคือไม่จำกัดด้านนั้น */}
        <Cell htmlFor="filter-min-age" label="อายุ / Age">
          <div className="flex items-baseline gap-3">
            <input
              id="filter-min-age"
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.minAge}
              onChange={(e) => set({ minAge: e.target.value })}
              placeholder="จาก"
              className={cn(inputCls, "tabular-nums")}
            />
            <span aria-hidden className="text-muted-foreground">
              –
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.maxAge}
              onChange={(e) => set({ maxAge: e.target.value })}
              aria-label="อายุถึง"
              placeholder="ถึง"
              className={cn(inputCls, "tabular-nums")}
            />
          </div>
        </Cell>
      </CellGrid>
    </form>
  );
}
