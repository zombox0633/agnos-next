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
        status: PatientStatus.OPEN,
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

      const parsed = patientSubmitSchema.safeParse(raw);
      if (!parsed.success) return ack?.(false);
      const session: PatientSession = {
        id,
        form: parsed.data,
        status: PatientStatus.SUBMITTED,
        updatedAt: Date.now(),
      };
      patients.set(id, session);
      socket.emit("session:sync", session);
      broadcastQueue();
      ack?.(true);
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
