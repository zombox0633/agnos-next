import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** ตารางเส้นบรรทัดแบบใบเวชระเบียน — เส้นคั่นเกิดจาก gap-px บนพื้น grid-line */
export function CellGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-px border border-grid-line bg-grid-line", className)}>
      {children}
    </div>
  );
}

/**
 * ช่องหนึ่งช่องในตาราง — label คือหัวข้อตัวเล็กแบบฟอร์มกระดาษ ส่ง htmlFor เพื่อผูกกับ input (a11y)
 * flush = ตัด padding ของ Cell (เช่นช่องที่ยัดปุ่มเต็มพื้นที่) — อย่า override ด้วย p-0 ทาง className
 * เพราะ cn เป็นแค่ clsx ไม่ได้ merge class ที่ชนกัน (p-4 ของ base จะชนะตามลำดับ CSS)
 */
export function Cell({
  label,
  htmlFor,
  children,
  className,
  flush = false,
}: {
  label?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  const labelCls = "text-xs tracking-widest text-muted-foreground uppercase";
  return (
    <div className={cn("flex flex-col gap-2 bg-background", !flush && "p-4 sm:p-5", className)}>
      {label &&
        (htmlFor ? (
          <label htmlFor={htmlFor} className={labelCls}>
            {label}
          </label>
        ) : (
          <span className={labelCls}>{label}</span>
        ))}
      {children}
    </div>
  );
}

/** หัวหมวดแบบ editorial: "── ข้อมูลผู้ป่วย" (ใส่ no ได้ถ้าต้องการเลขนำหน้า) */
export function SectionRule({ no, title }: { no?: string; title: string }) {
  return (
    <div className="flex items-center gap-4 text-muted-foreground">
      {no && <span className="text-sm tabular-nums">{no}</span>}
      <span aria-hidden className="h-px w-10 bg-grid-line" />
      <h2 className="text-sm font-normal tracking-widest uppercase">{title}</h2>
    </div>
  );
}
