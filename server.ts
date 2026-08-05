import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { loadEnvConfig } from "@next/env";
import next from "next";
import { Server } from "socket.io";
import { type SessionForm } from "./app/patient/service";
import { PatientStatus } from "./lib/types/patient";
import { patientPatchSchema, patientSubmitSchema } from "./schema/patient-form";

const dev = process.env.NODE_ENV !== "production";
loadEnvConfig(process.cwd(), dev);

const port = Number(process.env.PORT) || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();

type PatientSession = {
  id: string;
  form: SessionForm;
  status: PatientStatus;
  updatedAt: number;
};

// ponytail: state ทั้งหมดอยู่ใน memory — restart แล้วหาย ตามที่ตกลง (ไม่มี DB)
const patients = new Map<string, PatientSession>();

app.prepare().then(() => {
  const server = createServer((req, res) => handle(req, res));
  const io = new Server(server);

  const broadcastQueue = () => io.to("staff").emit("queue:sync", [...patients.values()]);

  io.on("connection", (socket) => {
    // ---- ฝั่งคนไข้ ----
    socket.on("patient:join", (raw: { sessionId?: string } | undefined) => {
      const existing = raw?.sessionId ? patients.get(raw.sessionId) : undefined;
      if (existing) {
        socket.data.sessionId = existing.id;
        socket.emit("session:sync", existing);
        return;
      }
      const id = randomUUID();
      socket.data.sessionId = id;
      // ยังไม่ลง Map — session เกิดจริงตอนมีข้อมูลแรก กันแถวว่างบนจอ staff
      socket.emit("session:sync", {
        id,
        form: {},
        status: PatientStatus.OPEN,
        updatedAt: Date.now(),
      });
    });

    socket.on("patient:update", (raw: unknown) => {
      const id = socket.data.sessionId as string | undefined;
      if (!id) return;

      const parsed = patientPatchSchema.safeParse(raw);
      if (!parsed.success) return; // ทิ้งเงียบ — client กรองมาชั้นหนึ่งแล้ว

      const session = patients.get(id) ?? {
        id,
        form: {},
        status: PatientStatus.OPEN,
        updatedAt: 0,
      };
      session.form = { ...session.form, ...parsed.data };
      session.updatedAt = Date.now();
      patients.set(id, session);
      broadcastQueue();
    });

    socket.on("patient:submit", (raw: unknown) => {
      const id = socket.data.sessionId as string | undefined;
      if (!id) return;
      // ไม่เชื่อ client — validate ซ้ำทั้งก้อนก่อนเปลี่ยนสถานะ
      const parsed = patientSubmitSchema.safeParse(raw);
      if (!parsed.success) return;
      const session: PatientSession = {
        id,
        form: parsed.data,
        status: PatientStatus.SUBMITTED,
        updatedAt: Date.now(),
      };
      patients.set(id, session);
      socket.emit("session:sync", session);
      broadcastQueue();
    });

    socket.on("patient:cancel", () => {
      const id = socket.data.sessionId as string | undefined;
      if (!id) return;
      // ยกเลิก = ลบทิ้ง — ข้อมูลไม่สมบูรณ์ ไม่เก็บ ตามที่ตกลง
      patients.delete(id);
      broadcastQueue();
    });

    // ---- ฝั่ง staff (ดูอย่างเดียว) ----
    socket.on("staff:join", () => {
      socket.join("staff");
      socket.emit("queue:sync", [...patients.values()]);
    });
  });

  server.listen(port, () => {
    console.log(`> ready on http://localhost:${port}`);
  });
});
