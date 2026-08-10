"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import "dayjs/locale/th";
import buddhistEra from "dayjs/plugin/buddhistEra";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { NameFields, PatientFields } from "@/components/patient-fields";
import { patientStatusKey, StatusBadge } from "@/components/status-badge";
import { toast } from "@/components/toast";
import { normalizeDialCode, sanitizePhoneInput } from "@/lib/phone";
import { getSocket } from "@/lib/socket";
import { PatientStatus, type PatientSession } from "@/lib/types/patient";
import { cn } from "@/lib/utils";
import { NAME_STRIP_RE, patientSubmitSchema } from "@/schema/patient-form";
import {
  EMPTY_DRAFT,
  payloadToDraft,
  toPatientPatch,
  toPatientPayload,
  type Draft,
} from "./service";

dayjs.extend(buddhistEra);
dayjs.locale("th");

const SESSION_KEY = "agnos-session-id";
const DEBOUNCE_MS = 300;

export default function PatientPage() {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [confirmed, setConfirmed] = useState(false);
  const [formStatus, setFormStatus] = useState<PatientStatus>(PatientStatus.DRAFT);
  const [askSubmit, setAskSubmit] = useState(false);
  const [askNewForm, setAskNewForm] = useState(false);
  // เปิดเมื่อกดส่งแล้วไม่ผ่าน — ช่องที่ยังไม่ถูกต้องขึ้นเส้นแดงผ่าน CSS :invalid (.show-errors)
  const [showErrors, setShowErrors] = useState(false);

  const submitted = formStatus >= PatientStatus.OPEN;
  const nameValid = draft.firstName.trim() !== "" && draft.lastName.trim() !== "";
  const locked = !confirmed;

  const pendingPatch = useRef<Partial<Draft>>({});
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // เชื่อม socket + ขอ/กู้ session — รีเฟรชแล้วข้อมูลที่กรอกค้างกลับมา
  useEffect(() => {
    const socket = getSocket();
    const join = () =>
      socket.emit("patient:join", { sessionId: localStorage.getItem(SESSION_KEY) ?? undefined });
    const onSession = (session: PatientSession) => {
      localStorage.setItem(SESSION_KEY, session.id);
      if (Object.keys(session.form).length > 0) {
        setDraft(payloadToDraft(session.form));
        setConfirmed(Boolean(session.form.firstName));
        setFormStatus(session.status);
      }
    };
    // reconnect แล้ว join ใหม่ทุกครั้ง (server จำ socket เดิมไม่ได้)
    // ทิ้ง patch ที่ socket.io ค้างคิวไว้ระหว่างหลุดก่อน — server อาจ restart แล้ว session เปลี่ยน id
    // ถ้าปล่อยให้ยิงซ้ำ patch เก่าจะไปเปิดใบใหม่บนกระดาน staff เองทั้งที่ user ไม่ได้ทำอะไร
    const rejoin = () => {
      socket.sendBuffer = [];
      join();
    };
    socket.on("session:sync", onSession);
    if (socket.connected) join();
    socket.on("connect", rejoin);
    return () => {
      socket.off("session:sync", onSession);
      socket.off("connect", rejoin);
      clearTimeout(debounceTimer.current);
    };
  }, []);

  // draft ล่าสุดสำหรับตอน debounce ยิงจริง — address ต้องประกอบเป็นก้อนเต็มจากค่าปัจจุบัน ไม่ใช่ค่าค้างใน closure
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });

  const emitPatch = (patch: Partial<Draft>) => {
    Object.assign(pendingPatch.current, patch);
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      getSocket().emit("patient:update", toPatientPatch(pendingPatch.current, draftRef.current));
      pendingPatch.current = {};
    }, DEBOUNCE_MS);
  };

  // ให้ AddressFields เติมหลายช่องพร้อมกัน (ตำบล/อำเภอ/จังหวัดจากรหัสไปรษณีย์) ผ่านทางเดียวกับการพิมพ์
  const applyPatch = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    emitPatch(patch);
  };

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
      } else if (name === "emergencyContactName") {
        // ชื่อผู้ติดต่อใช้กติกาตัวอักษรเดียวกับชื่อผู้ป่วย (ความสัมพันธ์เป็น select ไม่ต้องกรอง)
        patch = { emergencyContactName: e.target.value.replace(NAME_STRIP_RE, "") };
      } else if (name === "emergencyContactPhoneCountry") {
        // เบอร์ฉุกเฉินใช้ตัวกรองชุดเดียวกับเบอร์คนไข้
        const dial = normalizeDialCode(e.target.value);
        patch = {
          emergencyContactPhoneCountry: dial,
          emergencyContactPhone: sanitizePhoneInput(draft.emergencyContactPhone, dial),
        };
      } else if (name === "emergencyContactPhone") {
        patch = {
          emergencyContactPhone: sanitizePhoneInput(
            e.target.value,
            draft.emergencyContactPhoneCountry,
          ),
        };
      } else if (name === "postalCode") {
        patch = { postalCode: e.target.value.replace(/\D/g, "").slice(0, 5) };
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
      toPatientPatch(
        { firstName: draft.firstName, middleName: draft.middleName, lastName: draft.lastName },
        draft,
      ),
    );
  };

  // กด Submit = ตรวจข้อมูลก่อน — ครบแล้วค่อยเปิดกล่องยืนยันกลางจอ ส่งจริงเมื่อยืนยัน
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = patientSubmitSchema.safeParse(toPatientPayload(draft));
    if (!parsed.success) {
      setShowErrors(true);
      // พาไปช่องแรกที่ยังไม่ถูกต้อง — เส้นแดงบอกตำแหน่ง toast บอกเหตุผล
      e.currentTarget.querySelector<HTMLElement>(":invalid")?.focus();
      toast.error(parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง");
      return;
    }
    setShowErrors(false);
    setAskSubmit(true);
  };

  const confirmSubmit = () => {
    setAskSubmit(false);
    const parsed = patientSubmitSchema.safeParse(toPatientPayload(draft));
    if (!parsed.success) return; // เพิ่งผ่านตอนเปิดกล่อง — กันไว้เฉย ๆ
    clearTimeout(debounceTimer.current);
    // ขึ้นสำเร็จเมื่อ server ยืนยัน (ack) เท่านั้น — สายหลุด/ตรวจไม่ผ่านต้องรู้ ไม่ใช่เงียบหาย
    getSocket()
      .timeout(5000)
      .emit("patient:submit", parsed.data, (err: Error | null, ok?: boolean) => {
        if (err || !ok) {
          toast.error("ส่งไม่สำเร็จ");
          return;
        }
        setFormStatus(PatientStatus.OPEN);
        toast.success("ส่งข้อมูลเรียบร้อย");
      });
  };

  const onNewForm = () => {
    setAskNewForm(false);
    const socket = getSocket();
    clearTimeout(debounceTimer.current);
    pendingPatch.current = {};
    localStorage.removeItem(SESSION_KEY);
    setDraft(EMPTY_DRAFT);
    setConfirmed(false);
    setFormStatus(PatientStatus.DRAFT);
    setShowErrors(false);
    socket.emit("patient:join", {});
  };

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto w-full max-w-3xl px-4 py-10 outline-none sm:px-6 sm:py-14"
    >
      {/* noValidate = ปิด popup เตือนของเบราว์เซอร์ — Zod เป็นคนตัดสิน แล้วโชว์เส้นแดงผ่าน .show-errors แทน */}
      <form
        onSubmit={onSubmit}
        noValidate
        className={cn("relative border border-grid-line", showErrors && "show-errors")}
      >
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
                  onClick={() => setAskNewForm(true)}
                  className="flex h-6 items-center bg-foreground px-4 text-xs tracking-widest text-background uppercase transition-colors hover:bg-foreground/80"
                >
                  New form
                </button>
              )}
              <StatusBadge status={patientStatusKey(formStatus)} />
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
            <PatientFields value={draft} onField={setField} onPatch={applyPatch} />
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

      <ConfirmDialog
        open={askSubmit}
        title="ยืนยันการส่งข้อมูล"
        description={`ส่งใบบันทึกของ ${draft.firstName} ${draft.lastName} ให้เจ้าหน้าที่ — ส่งแล้วใบนี้จะถูกล็อก แก้ไขไม่ได้อีก`}
        confirmLabel="Submit"
        onConfirm={confirmSubmit}
        onCancel={() => setAskSubmit(false)}
      />

      <ConfirmDialog
        open={askNewForm}
        title="เริ่มบันทึกใบใหม่?"
        description="ฟอร์มบนหน้าจอจะถูกล้างเพื่อเริ่มใบใหม่ — ใบที่ส่งไปแล้วยังอยู่กับเจ้าหน้าที่ตามเดิม"
        confirmLabel="New form"
        onConfirm={onNewForm}
        onCancel={() => setAskNewForm(false)}
      />
    </main>
  );
}
