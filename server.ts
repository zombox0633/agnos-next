import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { loadEnvConfig } from "@next/env";
import next from "next";
import { Server } from "socket.io";
import { PatientStatus, type PatientSession, type SessionForm } from "./lib/types/patient";
import { patientPatchSchema, patientSubmitSchema } from "./schema/patient-form";

const dev = process.env.NODE_ENV !== "production";
loadEnvConfig(process.cwd(), dev);

const port = Number(process.env.PORT) || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();

const patients = new Map<string, PatientSession>();

// ใบใหม่สุดขึ้นบน — Map เรียงตามลำดับที่ใส่ (เก่า→ใหม่) และ set() ทับ key เดิมไม่ย้ายตำแหน่ง
// reverse จึงได้ "เรียงตามเวลาเปิดใบ จากใหม่ไปเก่า" โดยแถวไม่สลับที่ตอนคนไข้พิมพ์
// (ถ้าเรียงด้วย updatedAt แถวจะเด้งขึ้นบนทุก 300ms ที่มีคนพิมพ์ — staff อ่านไม่ทัน)
const queueSnapshot = () => [...patients.values()].reverse();

app.prepare().then(() => {
  const server = createServer((req, res) => handle(req, res));
  const io = new Server(server);

  const broadcastQueue = () => io.to("staff").emit("queue:sync", queueSnapshot());

  io.on("connection", (socket) => {
    // ---- ฝั่งคนไข้ ----
    socket.on("patient:join", (raw: { sessionId?: string } | undefined) => {
      const prev = socket.data.sessionId as string | undefined;
      if (prev) socket.leave(prev);

      const existing = raw?.sessionId ? patients.get(raw.sessionId) : undefined;
      const id = existing?.id ?? randomUUID();
      socket.data.sessionId = id;
      socket.join(id); // room ต่อใบ — staff ขยับสถานะแล้ว server ยิงบอกเจ้าของใบได้ตรงตัว
      // ใบใหม่ยังไม่ลง Map — session เกิดจริงตอนมีข้อมูลแรก กันแถวว่างบนจอ staff
      socket.emit(
        "session:sync",
        existing ?? { id, form: {}, status: PatientStatus.DRAFT, updatedAt: Date.now() },
      );
    });

    socket.on("patient:update", (raw: unknown) => {
      const id = socket.data.sessionId as string | undefined;
      if (!id || typeof raw !== "object" || raw === null) return;

      const patch: Partial<SessionForm> = {};
      for (const [key, value] of Object.entries(raw)) {
        const one = patientPatchSchema.safeParse({ [key]: value });
        if (one.success) Object.assign(patch, one.data);
      }
      if (Object.keys(patch).length === 0) return;

      const session = patients.get(id) ?? {
        id,
        form: {},
        status: PatientStatus.DRAFT,
        updatedAt: 0,
      };
      session.form = { ...session.form, ...patch };
      session.updatedAt = Date.now();
      patients.set(id, session);
      broadcastQueue();
    });

    socket.on("patient:submit", (raw: unknown, ack?: (ok: boolean) => void) => {
      const id = socket.data.sessionId as string | undefined;
      if (!id) return ack?.(false);

      // ส่งได้เฉพาะใบที่ยังเป็น DRAFT — กัน client เถื่อนยิงซ้ำแล้วดึงใบที่ staff รับ/ปิดแล้วถอยกลับเป็น OPEN
      const existing = patients.get(id);
      if (existing && existing.status !== PatientStatus.DRAFT) return ack?.(false);

      const parsed = patientSubmitSchema.safeParse(raw);
      if (!parsed.success) return ack?.(false);
      const session: PatientSession = {
        id,
        form: parsed.data,
        status: PatientStatus.OPEN,
        updatedAt: Date.now(),
      };
      patients.set(id, session);
      io.to(id).emit("session:sync", session); // ยิงเข้า room — เปิดหลายแท็บก็เห็นตรงกัน
      broadcastQueue();
      ack?.(true);
    });

    // ---- ฝั่ง staff ----
    socket.on("staff:join", () => {
      socket.join("staff");
      socket.emit("queue:sync", queueSnapshot());
    });

    // staff ขยับสถานะใบงาน — เดินหน้าอย่างเดียวทีละขั้น: OPEN → IN_PROGRESS → CLOSED
    socket.on("staff:status", (raw: unknown) => {
      // เฉพาะ socket ที่ join ห้อง staff แล้ว — join ยังเปิดอยู่ก็จริง (ไม่มี auth ตามขอบเขตโจทย์) แต่เจตนาชัด
      if (!socket.rooms.has("staff")) return;
      const { id, status } = (raw ?? {}) as { id?: unknown; status?: unknown };
      if (typeof id !== "string") return;
      const session = patients.get(id);
      if (!session) return;

      // รับเรื่องได้เฉพาะใบที่ส่งแล้ว และปิดได้เฉพาะใบที่ตรวจอยู่ — ใบ DRAFT ยังเป็นของคนไข้ staff ห้ามแตะ
      if (status === PatientStatus.IN_PROGRESS && session.status === PatientStatus.OPEN)
        session.status = PatientStatus.IN_PROGRESS;
      else if (status === PatientStatus.CLOSED && session.status === PatientStatus.IN_PROGRESS)
        session.status = PatientStatus.CLOSED;
      else return;

      session.updatedAt = Date.now();
      io.to(id).emit("session:sync", session); // เจ้าของใบเห็นสถานะขยับทันที ไม่ต้องรีเฟรช
      broadcastQueue();
    });
  });

  // ปิดให้เรียบร้อยเมื่อถูกสั่งหยุด (tsx watch ตอน restart, Render ตอน redeploy)
  // ต้องปิด io ก่อน — WebSocket เปิดค้างตลอดเวลา ถ้าเรียกแค่ server.close() มันจะรอ connection
  // ที่ไม่มีวันปิดเอง → process ไม่ตาย → โดน force kill แล้วเหลือ orphan คาพอร์ต 3000
  let closing = false;
  const shutdown = () => {
    if (closing) return; // กดซ้ำ/สัญญาณซ้ำไม่ต้องทำใหม่
    closing = true;
    io.close(() => app.close().then(() => process.exit(0)));
    server.closeAllConnections(); // ตัด keep-alive/HMR ที่ยังค้าง
    // ponytail: กันค้าง — ยอมตายใน 3 วิเสมอ ไม่ต้องรอ callback ที่อาจไม่มา
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  server.listen(port, () => {
    console.log(`> ready on http://localhost:${port}`);
  });
});
