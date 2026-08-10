"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * ตัดหน้าแบบ pure — แยกจาก hook เพื่อเทสได้ตรง ๆ
 * clamp หน้าไว้เสมอ: รายการหดจนหน้าปัจจุบันหาย (เช่นใบถูกกรอง/ปิด) ต้องถอยมาหน้าสุดท้าย ไม่ใช่โชว์ว่าง
 */
export function paginate<T>(items: T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const safePage = Math.min(Math.max(page, 0), pages - 1);
  return {
    pages,
    page: safePage,
    rows: items.slice(safePage * size, (safePage + 1) * size),
    offset: safePage * size, // เลขลำดับแถวต่อเนื่องข้ามหน้า
  };
}

/** state + การตัดหน้าในตัวเดียว — หน้าไหนอยากแบ่งหน้าก็เรียกอันนี้ */
export function usePagination<T>(items: T[], size: number) {
  const [page, setPage] = useState(0);
  return { ...paginate(items, page, size), setPage };
}

type PaginationProps = {
  page: number; // 0-based
  pages: number;
  onChange: (page: number) => void;
  className?: string;
  label?: string;
};

/** แถบเปลี่ยนหน้า — ซ่อนตัวเองเมื่อมีหน้าเดียว ผู้เรียกไม่ต้องเช็ค */
export function Pagination({
  page,
  pages,
  onChange,
  className,
  label = "เปลี่ยนหน้า",
}: PaginationProps) {
  if (pages <= 1) return null;

  const btn =
    "border border-border px-3 py-1.5 tracking-widest uppercase transition-colors hover:border-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-30";

  return (
    <nav
      aria-label={label}
      className={cn(
        "flex items-center justify-between gap-3 text-xs text-muted-foreground",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page === 0}
        className={btn}
      >
        ← Prev
      </button>
      <span className="tabular-nums">
        หน้า {page + 1}/{pages}
      </span>
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page === pages - 1}
        className={btn}
      >
        Next →
      </button>
    </nav>
  );
}
