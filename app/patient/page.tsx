"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import "dayjs/locale/th";
import buddhistEra from "dayjs/plugin/buddhistEra";
import { NameFields, PatientFields } from "@/components/patient-fields";
import { toast } from "@/components/toast";
import { normalizeDialCode, sanitizePhoneInput } from "@/lib/phone";
import { getSocket } from "@/lib/socket";
import { PatientStatus } from "@/lib/types/patient";
import { cn } from "@/lib/utils";
import { NAME_STRIP_RE, patientSubmitSchema } from "@/schema/patient-form";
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

  const nameValid = draft.firstName.trim() !== "" && draft.lastName.trim() !== "";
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
        setConfirmed(Boolean(session.form.firstName));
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

  // gate ชื่อ: แก้ค่าในเครื่องอย่างเดียว ไม่ stream — แถวฝั่ง staff เกิดตอนกด Confirm
  // กรองอักขระที่ไม่ใช่ตัวอักษรทิ้งตั้งแต่ตอนพิมพ์ (schema กันซ้ำอีกชั้นตอน submit)
  const setGateField =
    (name: keyof Draft) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setDraft((d) => ({ ...d, [name]: e.target.value.replace(NAME_STRIP_RE, "") }));

  // ช่องทั่วไป stream ผ่าน debounce — เบอร์โทรผ่าน sanitize ก่อน (ต้องใช้รหัสประเทศประกอบ)
  const setField =
    (name: keyof Draft) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      let patch: Partial<Draft>;
      if (name === "phoneCountry") {
        const phoneCountry = normalizeDialCode(e.target.value);
        patch = { phoneCountry, phone: sanitizePhoneInput(draft.phone, phoneCountry) };
      } else if (name === "phone") {
        patch = { phone: sanitizePhoneInput(e.target.value, draft.phoneCountry) };
      } else {
        patch = { [name]: e.target.value };
      }
      setDraft((d) => ({ ...d, ...patch }));
      emitPatch(patch);
    };

  // ยืนยันชื่อ = ข้อมูลก้อนแรกเข้าระบบ — แถวเกิดบนจอ staff
  const onConfirmName = () => {
    setConfirmed(true);
    getSocket().emit(
      "patient:update",
      toPatientPatch({
        firstName: draft.firstName,
        middleName: draft.middleName,
        lastName: draft.lastName,
      }),
    );
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = patientSubmitSchema.safeParse(toPatientPayload(draft));
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง");
      return;
    }
    clearTimeout(debounceTimer.current);
    // ขึ้นสำเร็จเมื่อ server ยืนยัน (ack) เท่านั้น — สายหลุด/ตรวจไม่ผ่านต้องรู้ ไม่ใช่เงียบหาย
    getSocket()
      .timeout(5000)
      .emit("patient:submit", parsed.data, (err: Error | null, ok?: boolean) => {
        if (err || !ok) {
          toast.error(
            "ส่งไม่สำเร็จ — เชื่อมต่อเซิร์ฟเวอร์ไม่ได้หรือข้อมูลไม่ผ่านการตรวจ ลองอีกครั้ง",
          );
          return;
        }
        setSubmitted(true);
        toast.success("ส่งข้อมูลเรียบร้อย — เจ้าหน้าที่ได้รับแล้ว");
      });
  };

  // เริ่มใบใหม่หลังส่งแล้ว — ใบเดิมต้องคงอยู่บนจอ staff แค่ปลด session ในเครื่องแล้วขอ id ใหม่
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
          <NameFields value={draft} onField={setGateField} readOnly={confirmed || submitted} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {submitted
                ? "ส่งข้อมูลเรียบร้อยแล้ว — กด New form มุมขวาบนเพื่อเริ่มบันทึกใบใหม่"
                : confirmed
                  ? `ยืนยันชื่อ ${draft.firstName} ${draft.lastName} แล้ว — กด Edit name หากต้องการแก้ไข`
                  : "กรอกชื่อและนามสกุล แล้วกด Confirm เพื่อเริ่มกรอกส่วนที่เหลือ"}
            </p>
            {!confirmed ? (
              <button
                type="button"
                onClick={onConfirmName}
                disabled={!nameValid || submitted}
                className="bg-foreground px-5 py-2 text-xs tracking-widest text-background uppercase transition-opacity disabled:opacity-30"
              >
                Confirm
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmed(false)}
                disabled={submitted}
                className="border border-border px-5 py-2 text-xs tracking-widest text-muted-foreground uppercase transition-colors hover:border-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
              >
                Edit name
              </button>
            )}
          </div>

          {locked && (
            <p className="border border-dashed border-grid-line p-3 text-center text-sm text-muted-foreground">
              กรุณายืนยันชื่อ-นามสกุลก่อนจะเริ่มกรอกข้อมูลส่วนที่เหลือ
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
