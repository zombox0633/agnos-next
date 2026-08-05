"use client";

import { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Cell, CellGrid, SectionRule } from "@/components/chart";
import { NameFields, PatientFields } from "@/components/patient-fields";
import { payloadToDraft, type SessionForm } from "@/app/patient/service";
import { getSocket } from "@/lib/socket";
import { PatientStatus } from "@/lib/types/patient";
import { cn } from "@/lib/utils";

const IDLE_MS = 5000;

type PatientSession = {
  id: string;
  form: SessionForm;
  status: PatientStatus;
  updatedAt: number;
};

// indicator 3 สถานะตามโจทย์: submitted / actively filling / inactive
function indicatorOf(session: PatientSession, now: number) {
  if (session.status >= PatientStatus.SUBMITTED)
    return {
      key: "submitted",
      label: "Submitted",
      chip: "bg-foreground text-background",
      dot: "bg-background",
    };
  if (now - session.updatedAt <= IDLE_MS)
    return {
      key: "filling",
      label: "Filling",
      chip: "border border-border text-foreground",
      dot: "animate-pulse bg-foreground",
    };
  return {
    key: "inactive",
    label: "Inactive",
    chip: "border border-border text-muted-foreground",
    dot: "border border-muted-foreground/60 bg-transparent",
  };
}

export default function StaffPage() {
  const [sessions, setSessions] = useState<PatientSession[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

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
          {/* คิวซ้าย */}
          <section className="flex flex-col gap-10">
            <SectionRule no="01" title={`คิวผู้ป่วย / Queue (${sessions.length})`} />
            {sessions.length === 0 ? (
              <CellGrid className="flex-1">
                <Cell className="items-center justify-center gap-2 text-center">
                  <p className="text-sm text-muted-foreground">ยังไม่มีผู้ป่วยกำลังกรอกฟอร์ม</p>
                  <p className="text-xs text-muted-foreground">
                    แถวจะเด้งขึ้นทันทีที่คนไข้ยืนยันชื่อและเริ่มพิมพ์
                  </p>
                </Cell>
              </CellGrid>
            ) : (
              <CellGrid>
                {sessions.map((s, i) => {
                  const ind = indicatorOf(s, now);
                  const name =
                    [s.form.firstName, s.form.lastName].filter(Boolean).join(" ") ||
                    "ยังไม่ระบุชื่อ";
                  return (
                    <Cell key={s.id} className="p-0 sm:p-0">
                      <button
                        type="button"
                        onClick={() => setSelectedId(s.id)}
                        aria-pressed={selectedId === s.id}
                        className={cn(
                          "flex w-full flex-col gap-2 p-4 text-left transition-colors hover:bg-foreground/5 sm:p-5",
                          selectedId === s.id && "bg-foreground/5",
                        )}
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="flex min-w-0 items-baseline gap-2">
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            <span className="truncate font-bold">{name}</span>
                          </span>
                          <span
                            className={cn(
                              "flex shrink-0 items-center gap-2 px-2 py-0.5 text-xs tracking-widest uppercase",
                              ind.chip,
                            )}
                          >
                            <span aria-hidden className={cn("size-1.5 rounded-full", ind.dot)} />
                            {ind.label}
                          </span>
                        </span>
                        <span className="flex items-center justify-between gap-3 text-sm text-muted-foreground tabular-nums">
                          <span>
                            {s.form.phone ? `${s.form.phoneCountry ?? "+66"} ${s.form.phone}` : "—"}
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
            )}
          </section>

          {/* รายละเอียดขวา — ฟอร์มหน้าตาเดียวกับฝั่งคนไข้ แต่แก้ไม่ได้ */}
          <section className="flex flex-col gap-10">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <SectionRule no="02" title="รายละเอียด / Live Form" />
                  <span
                    suppressHydrationWarning
                    className="text-xs text-muted-foreground tabular-nums"
                  >
                    อัปเดตล่าสุด {dayjs(selected.updatedAt).format("HH:mm:ss")}
                  </span>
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
    </main>
  );
}
