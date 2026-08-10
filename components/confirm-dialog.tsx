"use client";

import { useEffect, useRef, type ReactNode } from "react";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * กล่องยืนยันกลางจอแทน window.confirm — ใช้ <dialog> ของเบราว์เซอร์
 * showModal() จัดการ backdrop + focus trap + ปุ่ม ESC ให้เองทั้งหมด
 * focus เริ่มที่ Cancel (ปุ่มแรกใน DOM) — เผลอกด Enter ซ้ำแล้วแค่ยกเลิก ไม่ยืนยันพลาด
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={onCancel} // ESC
      // คลิกนอกกล่อง (backdrop) = ยกเลิก — padding อยู่ที่ div ข้างใน คลิกในกล่องจึงไม่โดน
      onClick={(e) => e.target === ref.current && onCancel()}
      className="m-auto w-[calc(100vw-2rem)] max-w-sm border border-grid-line bg-background p-0 text-foreground backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 className="text-lg">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="border border-border px-4 py-2 text-xs tracking-widest text-muted-foreground uppercase transition-colors hover:border-foreground hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="bg-foreground px-5 py-2 text-xs tracking-widest text-background uppercase transition-colors hover:bg-foreground/80"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
