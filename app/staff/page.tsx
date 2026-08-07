"use client";

import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Cell, CellGrid, SectionRule } from "@/components/chart";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Pagination, usePagination } from "@/components/pagination";
import { NameFields, PatientFields } from "@/components/patient-fields";
import { StatusBadge, staffStatusKey } from "@/components/status-badge";
import { payloadToDraft } from "@/app/patient/service";
import { getSocket } from "@/lib/socket";
import { PatientStatus, type PatientSession } from "@/lib/types/patient";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

export default function StaffPage() {
  const [sessions, setSessions] = useState<PatientSession[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [closingId, setClosingId] = useState<string | null>(null);

  // เข้า room staff แล้วรับคิวทั้งกระดาน — server broadcast ใหม่ทุกครั้งที่มีอะไรเปลี่ยน
  useEffect(() => {
    const socket = getSocket();
    const join = () => socket.emit("staff:join");
    const onQueue = (list: PatientSession[]) => setSessions(list);
    socket.on("queue:sync", onQueue);
    if (socket.connected) join();
    socket.on("connect", join);
    return () => {
      socket.off("queue:sync", onQueue);
      socket.off("connect", join);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const selected = sessions.find((s) => s.id === selectedId) ?? null;

  // ยิงคำสั่งเฉย ๆ — server เป็นคนตัดสิน transition แล้ว broadcast คิวใหม่กลับมาเอง
  const setStatus = (id: string, status: PatientStatus) =>
    getSocket().emit("staff:status", { id, status });

  // ponytail: แบ่งหน้าฝั่ง client — server ยังส่งคิวเต็ม (สเกลโจทย์ยังเล็ก) แค่จอไม่ยาวเป็นหางว่าว
  const { rows: pageRows, page, pages, offset, setPage } = usePagination(sessions, PAGE_SIZE);

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto w-full px-4 py-10 outline-none sm:px-6 sm:py-14 lg:max-w-6xl"
    >
      <div className="border border-grid-line">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-grid-line p-5 sm:p-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl sm:text-3xl">กระดานติดตามผู้ป่วย</h1>
            <p className="text-sm tracking-[0.3em] text-muted-foreground uppercase">
              Real-time Monitor
            </p>
          </div>
        </header>

        <div className="grid min-h-110 gap-8 p-5 sm:p-6 lg:grid-cols-[minmax(300px,380px)_1fr]">
          {/* คิวซ้าย — min-w-0 กัน grid item ถูกเนื้อหา nowrap ดันจนล้นจอเล็ก */}
          <section className="flex min-w-0 flex-col gap-10">
            <SectionRule no="01" title={`คิวผู้ป่วย / Queue (${sessions.length})`} />
            {sessions.length === 0 ? (
              <CellGrid className="flex-1">
                <Cell className="items-center justify-center gap-2 text-center">
                  <p className="text-sm text-muted-foreground">ยังไม่มีผู้ป่วยกำลังกรอกฟอร์ม</p>
                </Cell>
              </CellGrid>
            ) : (
              <>
                <CellGrid>
                  {pageRows.map((s, i) => {
                    const name =
                      [s.form.firstName, s.form.lastName].filter(Boolean).join(" ") ||
                      "ยังไม่ระบุชื่อ";
                    return (
                      <Cell key={s.id} flush>
                        <button
                          type="button"
                          onClick={() => setSelectedId(s.id)}
                          aria-pressed={selectedId === s.id}
                          className={cn(
                            "flex w-full flex-col gap-2 p-4 text-left transition-colors hover:bg-foreground/5",
                            selectedId === s.id && "bg-foreground/5",
                          )}
                        >
                          <span className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-baseline gap-2">
                              {/* เลขติดใบเดิมตลอด: ใบเก่าสุด = 01 อยู่ล่างสุด ใบใหม่ได้เลขมากสุดแทรกขึ้นบน — ไม่มีการ renumber */}
                              <span className="text-xs text-muted-foreground tabular-nums">
                                {String(sessions.length - (offset + i)).padStart(2, "0")}
                              </span>
                              <span className="truncate text-sm font-bold sm:text-base">
                                {name}
                              </span>
                            </span>
                            <StatusBadge status={staffStatusKey(s, now)} />
                          </span>
                          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums sm:text-sm">
                            <span>
                              {s.form.phone
                                ? `${s.form.phoneCountry ?? "+66"} ${s.form.phone}`
                                : "—"}
                            </span>
                            <span suppressHydrationWarning className="text-xs">
                              อัปเดต {dayjs(s.updatedAt).format("HH:mm:ss")}
                            </span>
                          </span>
                        </button>
                      </Cell>
                    );
                  })}
                </CellGrid>
                <Pagination
                  page={page}
                  pages={pages}
                  onChange={setPage}
                  label="เปลี่ยนหน้าคิวผู้ป่วย"
                />
              </>
            )}
          </section>

          {/* รายละเอียดขวา — ฟอร์มหน้าตาเดียวกับฝั่งคนไข้ แต่แก้ไม่ได้ */}
          <section className="flex min-w-0 flex-col gap-10">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <SectionRule no="02" title="รายละเอียด / Live Form" />
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      suppressHydrationWarning
                      className="text-xs text-muted-foreground tabular-nums"
                    >
                      อัปเดตล่าสุด {dayjs(selected.updatedAt).format("HH:mm:ss")}
                    </span>
                    {selected.status === PatientStatus.OPEN && (
                      <button
                        type="button"
                        onClick={() => setStatus(selected.id, PatientStatus.IN_PROGRESS)}
                        className="bg-foreground px-4 py-1.5 text-xs tracking-widest text-background uppercase transition-colors hover:bg-foreground/80"
                      >
                        In progress
                      </button>
                    )}
                    {selected.status === PatientStatus.IN_PROGRESS && (
                      <button
                        type="button"
                        onClick={() => setClosingId(selected.id)}
                        className="border border-border px-4 py-1.5 text-xs tracking-widest text-muted-foreground uppercase transition-colors hover:border-destructive hover:text-destructive"
                      >
                        Close
                      </button>
                    )}
                  </div>
                </div>
                <fieldset disabled className="flex flex-col gap-10">
                  <NameFields value={payloadToDraft(selected.form)} readOnly />
                  <PatientFields value={payloadToDraft(selected.form)} readOnly />
                </fieldset>
              </>
            ) : (
              <>
                <SectionRule no="02" title="รายละเอียด / Live Form" />
                <CellGrid className="flex-1">
                  <Cell className="items-center justify-center text-center">
                    <p className="text-sm text-muted-foreground">
                      เลือกผู้ป่วยจากคิวด้านซ้ายเพื่อดูฟอร์ม
                    </p>
                  </Cell>
                </CellGrid>
              </>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={closingId !== null}
        title="ปิดใบงานนี้?"
        description="ใบจะขึ้นสถานะ Closed บนกระดาน — ปิดแล้วเปลี่ยนสถานะกลับไม่ได้"
        confirmLabel="Close"
        onConfirm={() => {
          if (closingId) setStatus(closingId, PatientStatus.CLOSED);
          setClosingId(null);
        }}
        onCancel={() => setClosingId(null)}
      />
    </main>
  );
}
