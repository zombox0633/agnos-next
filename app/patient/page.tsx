"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import "dayjs/locale/th";
import buddhistEra from "dayjs/plugin/buddhistEra";
import { Cell, CellGrid, SectionRule } from "@/components/chart";
import { PatientFields, Req, inputCls } from "@/components/patient-fields";
import { toast } from "@/components/toast";
import { isPhoneValid, normalizeDialCode, normalizePhone, sanitizePhoneInput } from "@/lib/phone";
import { getSocket } from "@/lib/socket";
import { PatientStatus } from "@/lib/types/patient";
import { cn } from "@/lib/utils";
import { patientSubmitSchema } from "@/schema/patient-form";
import {
  EMPTY_DRAFT,
  payloadToDraft,
  toPatientPatch,
  toPatientPayload,
  type Draft,
  type SessionForm,
} from "./service";

dayjs.extend(buddhistEra);
dayjs.locale("th");

const SESSION_KEY = "agnos-session-id";
const DEBOUNCE_MS = 300;

export default function PatientPage() {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [confirmed, setConfirmed] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const phoneValid = isPhoneValid(draft.phone, draft.phoneCountry);
  const locked = !confirmed;

  const pendingPatch = useRef<Partial<Draft>>({});
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // เชื่อม socket + ขอ/กู้ session — รีเฟรชแล้วข้อมูลที่กรอกค้างกลับมา
  useEffect(() => {
    const socket = getSocket();
    const join = () =>
      socket.emit("patient:join", { sessionId: localStorage.getItem(SESSION_KEY) ?? undefined });
    const onSession = (session: { id: string; form: SessionForm; status: PatientStatus }) => {
      localStorage.setItem(SESSION_KEY, session.id);
      if (Object.keys(session.form).length > 0) {
        setDraft(payloadToDraft(session.form));
        setConfirmed(Boolean(session.form.phone));
        setSubmitted(session.status >= PatientStatus.SUBMITTED);
      }
    };
    socket.on("session:sync", onSession);
    if (socket.connected) join();
    socket.on("connect", join); // reconnect แล้ว join ใหม่ทุกครั้ง (server จำ socket เดิมไม่ได้)
    return () => {
      socket.off("session:sync", onSession);
      socket.off("connect", join);
      clearTimeout(debounceTimer.current);
    };
  }, []);

  // รวม field ที่เปลี่ยนไว้ แล้วยิงเป็นก้อนเดียวทุก 300ms — staff เห็นตามแทบทันทีโดยไม่ spam server
  const emitPatch = (patch: Partial<Draft>) => {
    Object.assign(pendingPatch.current, patch);
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      getSocket().emit("patient:update", toPatientPatch(pendingPatch.current));
      pendingPatch.current = {};
    }, DEBOUNCE_MS);
  };

  const setField =
    (name: keyof Draft) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setDraft((d) => ({ ...d, [name]: value }));
      emitPatch({ [name]: value });
    };

  // ยืนยันเบอร์ = ตัด 0 นำหน้าตรงนี้ (ไม่ใช่ตอนพิมพ์) แล้วข้อมูลก้อนแรกเข้าระบบ — แถวเกิดบนจอ staff
  const onConfirmPhone = () => {
    const phone = normalizePhone(draft.phone, draft.phoneCountry);
    setDraft((d) => ({ ...d, phone }));
    setConfirmed(true);
    getSocket().emit("patient:update", toPatientPatch({ phoneCountry: draft.phoneCountry, phone }));
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = patientSubmitSchema.safeParse(toPatientPayload(draft));
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง");
      return;
    }
    clearTimeout(debounceTimer.current);
    getSocket().emit("patient:submit", parsed.data);
    setSubmitted(true);
    toast.success("ส่งข้อมูลเรียบร้อย — เจ้าหน้าที่ได้รับแล้ว");
  };

  // เปลี่ยนเบอร์ = ยกเลิกใบเดิม (server ลบทิ้ง) แล้วขอ session ใหม่
  const onChangePhone = () => {
    if (!confirm("เปลี่ยนเบอร์จะล้างข้อมูลที่กรอกทั้งหมดและเริ่มใหม่ ใช่ไหม?")) return;
    const socket = getSocket();
    clearTimeout(debounceTimer.current);
    pendingPatch.current = {};
    socket.emit("patient:cancel");
    localStorage.removeItem(SESSION_KEY);
    setDraft(EMPTY_DRAFT);
    setConfirmed(false);
    setSubmitted(false);
    socket.emit("patient:join", {});
  };

  // เริ่มใบใหม่หลังส่งแล้ว — ใบเดิม "ไม่ cancel" ต้องคงอยู่บนจอ staff แค่ปลด session ในเครื่องแล้วขอ id ใหม่
  const onNewForm = () => {
    const socket = getSocket();
    clearTimeout(debounceTimer.current);
    pendingPatch.current = {};
    localStorage.removeItem(SESSION_KEY);
    setDraft(EMPTY_DRAFT);
    setConfirmed(false);
    setSubmitted(false);
    socket.emit("patient:join", {});
  };

  const status = submitted
    ? { label: "Submitted", dot: "bg-foreground" }
    : confirmed
      ? { label: "Filling", dot: "animate-pulse bg-foreground" }
      : { label: "Draft", dot: "bg-muted-foreground/40" };

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto w-full max-w-3xl px-4 py-10 outline-none sm:px-6 sm:py-14"
    >
      <form onSubmit={onSubmit} className="relative border border-grid-line">
        <header className="flex flex-wrap justify-between gap-3 border-b border-grid-line p-5 sm:p-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl sm:text-3xl">ใบบันทึกข้อมูลผู้ป่วย</h1>
            <p className="text-xs tracking-[0.3em] text-muted-foreground uppercase">
              Patient Intake Record
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              {submitted && (
                <button
                  type="button"
                  onClick={onNewForm}
                  className="bg-foreground px-4 py-1 text-xs tracking-widest text-background uppercase transition-colors hover:bg-foreground/80"
                >
                  New form
                </button>
              )}
              <span className="flex items-center gap-2 border border-border px-3 py-1 text-xs tracking-widest uppercase">
                <span aria-hidden className={cn("size-1.5 rounded-full", status.dot)} />
                {status.label}
              </span>
            </div>
            <span suppressHydrationWarning className="text-xs text-muted-foreground tabular-nums">
              {dayjs().format("DD/MM/YYYY")}
            </span>
          </div>
        </header>

        <div className="flex flex-col gap-5 p-5 sm:p-6">
          <section className="flex flex-col gap-4">
            <SectionRule no="A" title="เบอร์โทรศัพท์ / Phone" />
            <CellGrid>
              <Cell
                htmlFor="phone"
                label={
                  <>
                    เบอร์โทรศัพท์ผู้ป่วย / Phone no.
                    <Req />
                  </>
                }
              >
                <div className="flex flex-wrap items-baseline gap-3 sm:gap-4">
                  <input
                    type="text"
                    inputMode="tel"
                    value={draft.phoneCountry}
                    onChange={(e) =>
                      setDraft((d) => {
                        const phoneCountry = normalizeDialCode(e.target.value);
                        return {
                          ...d,
                          phoneCountry,
                          phone: sanitizePhoneInput(d.phone, phoneCountry),
                        };
                      })
                    }
                    disabled={confirmed || submitted}
                    aria-label="รหัสประเทศ (+ ตามด้วยตัวเลข 1-3 หลัก)"
                    placeholder="+66"
                    className="w-20 border-b border-border bg-transparent pb-1.5 text-lg tracking-widest tabular-nums transition-colors focus:border-foreground focus:outline-none"
                  />
                  <input
                    id="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={draft.phone}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        phone: sanitizePhoneInput(e.target.value, d.phoneCountry),
                      }))
                    }
                    placeholder={draft.phoneCountry === "+66" ? "812345678" : "หมายเลขโทรศัพท์"}
                    required
                    disabled={confirmed || submitted}
                    className={cn(
                      inputCls,
                      "min-w-40 flex-1 text-lg tracking-[0.3em] tabular-nums",
                    )}
                  />
                  {draft.phoneCountry === "+66" && !confirmed && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {draft.phone.length}/{draft.phone.startsWith("0") ? 10 : 9}
                    </span>
                  )}
                  {!confirmed ? (
                    <button
                      type="button"
                      onClick={onConfirmPhone}
                      disabled={!phoneValid || submitted}
                      className="bg-foreground px-5 py-2 text-xs tracking-widest text-background uppercase transition-opacity disabled:opacity-30"
                    >
                      Confirm
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onChangePhone}
                      disabled={submitted}
                      className="border border-border px-5 py-2 text-xs tracking-widest text-muted-foreground uppercase transition-colors hover:border-destructive hover:text-destructive disabled:pointer-events-none disabled:opacity-30"
                    >
                      Change number
                    </button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {submitted
                    ? "ส่งข้อมูลเรียบร้อยแล้ว — กด New form มุมขวาบนเพื่อเริ่มบันทึกใบใหม่"
                    : confirmed
                      ? `ยืนยันเบอร์ ${draft.phoneCountry} ${draft.phone} แล้ว — กด Change number หากต้องการเปลี่ยน (ข้อมูลที่กรอกจะถูกล้างและเริ่มใหม่)`
                      : "กรอกรหัสประเทศ และเบอร์โทร แล้วกด Confirm • เบอร์ไทยใส่ 0 นำหน้าได้ ระบบจะตัดให้ตอนยืนยัน"}
                </p>
              </Cell>
            </CellGrid>
          </section>

          {locked && (
            <p className="border border-dashed border-grid-line p-3 text-center text-sm text-muted-foreground">
              กรุณายืนยันเบอร์โทรศัพท์ (ส่วน A) ก่อนจะเริ่มกรอกข้อมูลส่วนที่เหลือ
            </p>
          )}

          <fieldset
            disabled={locked || submitted}
            className={cn("flex flex-col gap-10 transition-opacity", locked && "opacity-40")}
          >
            <PatientFields value={draft} onField={setField} />
          </fieldset>

          <p className="text-xs text-muted-foreground">
            เครื่องหมาย <span className="text-destructive">*</span> จำเป็นต้องกรอก / Required
          </p>

          <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-grid-line pt-6">
            <Link
              href="/"
              className="border border-border px-5 py-2.5 text-sm tracking-widest text-muted-foreground uppercase transition-colors hover:border-foreground hover:text-foreground"
            >
              Back
            </Link>
            <button
              type="submit"
              disabled={locked || submitted}
              className="bg-foreground px-8 py-2.5 text-sm tracking-widest text-background uppercase transition-opacity disabled:opacity-30"
            >
              Submit
            </button>
          </footer>
        </div>
      </form>
    </main>
  );
}
