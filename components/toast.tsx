"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type ToastVariant = "info" | "success" | "error";
type ToastItem = { id: number; message: string; variant: ToastVariant };

let listeners: Array<(t: ToastItem) => void> = [];
let nextId = 1;

export function toast(message: string, variant: ToastVariant = "info") {
  listeners.forEach((l) => l({ id: nextId++, message, variant }));
}
toast.error = (message: string) => toast(message, "error");
toast.success = (message: string) => toast(message, "success");

const DURATION_MS = 4000;

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const push = (t: ToastItem) => {
      setItems((xs) => [...xs.slice(-2), t]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), DURATION_MS);
    };
    listeners.push(push);
    return () => {
      listeners = listeners.filter((l) => l !== push);
    };
  }, []);

  return (
    // aria-live ต้องอยู่บน container ที่ mount ค้างไว้ ไม่ใช่บน item ที่เพิ่งโผล่ — ไม่งั้น screen reader ไม่อ่าน
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 sm:right-6 sm:bottom-6"
    >
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))}
          className={cn(
            "toast-in pointer-events-auto border border-grid-line bg-background px-4 py-3 text-left text-sm text-foreground shadow-lg",
            t.variant === "error" && "border-l-4 border-l-destructive",
            t.variant === "success" && "border-l-4 border-l-foreground",
          )}
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}
