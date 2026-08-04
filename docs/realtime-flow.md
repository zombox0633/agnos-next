# Real-Time Synchronization Flow

เอกสารอธิบายการทำงานของระบบ patient form ↔ staff view ที่ sync กันแบบ real-time

## ภาพรวม

ระบบมี 2 หน้าจอที่คุยกันผ่าน WebSocket โดยมี Node server เป็นตัวกลาง

```
/patient (คนไข้)  ──emit──►  server (socket.io)  ──broadcast──►  /staff (เจ้าหน้าที่)
                          ▲ ถือ state ใน memory
```

คนไข้ไม่ได้คุยกับ staff โดยตรง — ทุกอย่างวิ่งผ่าน server ที่เป็นเจ้าของข้อมูล (single source of truth)

**ทำไม WebSocket:** ต้องการ push จาก server หา staff ทันทีที่คนไข้พิมพ์ ซึ่ง HTTP request/response ทำไม่ได้ ต้องมาคู่กับการ poll ที่เปลืองและมีดีเลย์

**ทำไมไม่มี DB:** โจทย์ไม่ได้ขอ persistence และข้อมูลที่ต้องแชร์คือ state ระหว่างที่คนไข้กำลังกรอก ซึ่งมีอายุสั้น เก็บใน memory ของ server พอ (ดู [ข้อจำกัด](#ข้อจำกัดที่รู้ตัว))

## State ที่ server ถือ

```ts
const patients = new Map<string, PatientSession>(); // key = sessionId

type PatientSession = {
  sessionId: string;
  form: Partial<PatientForm>;
  status: PatientStatus; // OPEN | SUBMITTED | IN_PROGRESS | CLOSED
  note?: string; // ข้อความจาก staff ถึงคนไข้
  updatedAt: number; // แตะล่าสุดเมื่อไหร่ — ใช้คำนวณ active/inactive
};
```

`sessionId` เป็น uuid ที่ server ออกให้ ฝั่งคนไข้เก็บไว้ใน `localStorage` เพื่อ resume ตอนรีเฟรช

## Event Contract

### client → server

| event            | payload                      | ใคร่ส่ง                                 |
| ---------------- | ---------------------------- | --------------------------------------- |
| `patient:join`   | `{ sessionId? }`             | คนไข้ ตอนเปิดหน้า                       |
| `patient:update` | patch เฉพาะ field ที่เปลี่ยน | คนไข้ ตอนพิมพ์ (debounce 300ms)         |
| `patient:submit` | form ทั้งก้อน                | คนไข้ ตอนกดส่ง                          |
| `patient:cancel` | —                            | คนไข้ ตอนกดยกเลิก                       |
| `staff:join`     | —                            | staff ตอนเปิดหน้า (เข้า room `"staff"`) |
| `staff:status`   | `{ sessionId, status }`      | staff ตอนกดรับเรื่อง / จบงาน            |
| `staff:note`     | `{ sessionId, text }`        | staff ตอนส่งข้อความหาคนไข้              |

### server → client

| event          | payload                                        | ส่งถึงใคร                          |
| -------------- | ---------------------------------------------- | ---------------------------------- |
| `session:sync` | `{ sessionId, form, status, note, updatedAt }` | เฉพาะ socket ของคนไข้เจ้าของใบนั้น |
| `queue:sync`   | `PatientSession[]`                             | ทุก socket ใน room `"staff"`       |

`staff:accept` กับ `staff:complete` ถูกยุบเป็น `staff:status` ตัวเดียว — logic เหมือนกันหมดต่างแค่ค่า status เพิ่มสถานะใหม่ทีหลังไม่ต้องแตะ server

## Flow

```
PATIENT /patient                  SERVER                          STAFF /staff
─────────────                  ──────                          ────────────
① เปิดหน้า                                                     emit staff:join
  อ่าน sessionId               ├─ เจอ ───► session:sync         เข้า room "staff"
  จาก localStorage             │           (คืนค่าที่กรอกค้าง)      ◄── queue:sync (snapshot)
  emit patient:join ─────────► └─ ไม่เจอ ► ออก uuid ใหม่
        { sessionId? }                     (ยังไม่สร้างใน Map)     setInterval 1 วิ เดินอยู่
  ทุกช่องปิด ยกเว้นเบอร์

② กรอกเบอร์ครบ 10 หลัก
  ปลดล็อกช่องที่เหลือ            ← UI gate ล้วน ๆ ไม่มี event

③ พิมพ์ (debounce 300ms)
  emit patient:update ───────► safeParse(patientPatchSchema)
        (เฉพาะช่องที่เปลี่ยน)        ├─ ไม่ผ่าน ► ทิ้งเงียบ ๆ
                                 └─ ผ่าน ──► สร้าง/merge parsed.data
                                             updatedAt = Date.now()
                                 queue:sync ─────────────────────► ค่าไหลตามทีละตัว
                                                                  ไฮไลต์ช่องที่เปลี่ยน

④ หยุดพิมพ์ / ปิดแท็บ / เน็ตหลุด   server ไม่ทำอะไรเลย
                                 updatedAt ค้างอยู่ที่เดิม           ⏱ ทุก 1 วิ client เช็คเอง
                                 ไม่มี timer ไม่มี event             now - updatedAt > 5000
                                                                  ─► 🔘 หยุดไป 12 วิ

⑤ รีเฟรช / กลับมาใหม่
  emit patient:join ─────────► เจอ sessionId ใน Map
        { sessionId }
     ◄────── session:sync       queue:sync ─────────────────────► 🟡 กลับมากรอกต่อ
  ฟอร์มเติมกลับครบ

⑥                                                             staff พิมพ์โน้ต
                                 ◄──── staff:note ──────────────── { sessionId, text }
                                 เก็บ note ลง session
     ◄────── session:sync       queue:sync
  แถบเตือนบนฟอร์ม
  (รีเฟรชแล้วยังอยู่ เพราะเก็บที่ server)

⑦ กด Submit
  safeParse ฝั่ง client ผ่าน
  emit patient:submit ───────► safeParse อีกรอบ ← ไม่เชื่อ client
        (form ทั้งก้อน)             status = SUBMITTED
     ◄────── session:sync       queue:sync ─────────────────────► 🟢 รอดำเนินการ

⑧                                                             staff กดรับเรื่อง
                                 ◄──── staff:status ───────────── { sessionId, IN_PROGRESS }
     ◄────── session:sync       queue:sync ─────────────────────► 🔵 กำลังตรวจสอบ
  "เจ้าหน้าที่รับเรื่องแล้ว"

⑨                                                             staff กดจบงาน
                                 ◄──── staff:status ───────────── { sessionId, CLOSED }
     ◄────── session:sync       queue:sync ─────────────────────► ✅ จบงาน แถวจางลง
  "ดำเนินการเสร็จสิ้น"

⑩ กดยกเลิก
  emit patient:cancel ───────► patients.delete(sessionId)
  ล้าง localStorage              ข้อมูลหายทันที
  เริ่มใบใหม่ที่ ①               queue:sync ─────────────────────► แถวหายจากตาราง
                                                                  (client fade out พร้อมป้าย
                                                                   "คนไข้ยกเลิก" 1 วิ)
```

## Design decisions

### 1. `sessionId` เป็น key ไม่ใช่เบอร์โทร

เบอร์โทรเป็นทั้ง key และช่องกรอก = ถ้าคนไข้แก้เบอร์ทีหลัง key กับข้อมูลจะหลุดจากกัน และถ้าคนไข้ 2 คนพิมพ์เบอร์ชนกัน (พิมพ์ผิด) จะไม่มีทางแยกใบออกจากกันได้เลยในระบบที่ไม่มี login

ใช้ uuid เป็น key แล้วเคสพวกนี้หายไปเอง — เบอร์กลายเป็น field ธรรมดาที่แก้ได้โดยไม่กระทบอะไร ส่วนการ "กรอกเบอร์ครบก่อนถึงปลดล็อกช่องอื่น" ยังอยู่ แต่เป็น UX gate ฝั่ง client เท่านั้น

**ผลข้างเคียงที่ตั้งใจ:** ใครที่ไม่มี `sessionId` ใน `localStorage` จะดึงข้อมูลของใครไม่ได้เลย เพราะไม่มีทางเดา uuid — ต่างจาก key ที่เป็นเบอร์โทรซึ่งพิมพ์เบอร์คนอื่นก็ได้ข้อมูลเขามาทั้งก้อน

### 2. สร้าง session ตอน `patient:update` ครั้งแรก ไม่ใช่ตอน join

`patient:join` แค่ออก uuid ให้ ยังไม่เขียนลง Map — เข้า Map ตอนมีข้อมูลจริงส่งมาครั้งแรก

ทำให้หน้า staff ไม่มีแถวว่างเปล่าโผล่มาทุกครั้งที่มีคนเปิดหน้าแล้วปิดหนี และไม่ต้องเขียน filter กรองแถวว่างทิ้ง

### 3. active/inactive คำนวณที่ client ไม่ใช่ที่ server

server แค่ stamp `updatedAt` ทุกครั้งที่มีการเปลี่ยนแปลง ส่วนหน้า staff `setInterval` 1 วิเพื่อเทียบ `now - updatedAt` เอง

|                    | server ตั้ง timer      | client คำนวณเอง                   |
| ------------------ | ---------------------- | --------------------------------- |
| คนไข้ N คน         | N timers ค้างใน server | **0 timers**                      |
| ปิดแท็บ / เน็ตหลุด | ต้องดักจับ disconnect  | ไม่ต้องรู้เลย `updatedAt` ค้างเอง |
| ข้อมูลที่แสดงได้   | active/inactive        | **"หยุดไป 12 วินาที"**            |

### 4. validate ทุก payload ก่อน merge

```ts
const parsed = patientPatchSchema.safeParse(raw);
if (!parsed.success) return;
session.form = { ...session.form, ...parsed.data }; // merge parsed.data ไม่ใช่ raw
```

`z.object()` ตัด key ที่ไม่รู้จักทิ้งอัตโนมัติ ดังนั้น `parsed.data` มีแค่ field ที่ schema ประกาศไว้ ป้องกันทั้งการยัด key ขยะเข้ามาโผล่หน้า staff, การส่ง `status`/`updatedAt` ปลอมมาทับ metadata ของ server, ค่าผิดชนิดที่ทำหน้า staff render แตก และ payload ขนาดยักษ์

`patient:submit` validate ซ้ำอีกรอบด้วย schema เต็ม — ไม่เชื่อผลที่ client กรองมาแล้ว

### 5. ยกเลิก = ลบทิ้ง ไม่ใช่ตั้งสถานะ

ข้อมูลของใบที่ถูกยกเลิกคือข้อมูลที่กรอกไม่เสร็จ เอาไปใช้อะไรไม่ได้ และคนไข้แสดงเจตนาชัดเจนว่าไม่ต้องการให้เก็บ — เก็บไว้มีแต่ความเสี่ยง ต่างจาก `CLOSED` ที่ข้อมูลครบและผ่านกระบวนการแล้ว

จึงไม่มีสถานะ `CANCELLED` — `patients.delete(sessionId)` ไปเลย ส่วน `sessionId` เดิมใน `localStorage` ที่ชี้ไปยังใบที่ถูกลบ flow เดิมรองรับอยู่แล้ว (join แล้วหาไม่เจอ → ออก uuid ใหม่)

## สถานะที่แสดงบนหน้า staff

โจทย์กำหนดให้แสดง 3 สถานะ ซึ่ง map มาจากข้อมูล 2 ตัว (`status` + `updatedAt`) ดังนี้

| สถานะตามโจทย์        | เงื่อนไข                                     |
| -------------------- | -------------------------------------------- |
| **actively filling** | `status = OPEN` และ `now - updatedAt ≤ 5000` |
| **inactive**         | `status = OPEN` และ `now - updatedAt > 5000` |
| **submitted**        | `status ≥ SUBMITTED`                         |

`IN_PROGRESS` / `CLOSED` เป็นสถานะฝั่งการทำงานของ staff ที่ต่อยอดจากโจทย์ (bonus)

## ข้อจำกัดที่รู้ตัว

- **state อยู่ใน memory** — server restart หรือ deploy ใหม่ = ข้อมูลทั้งหมดหาย ยอมรับได้เพราะเป็น state ระยะสั้นระหว่างกรอกฟอร์ม ถ้าต้องเก็บจริงต้องมี DB
- **ไม่มีตัวเก็บกวาด session** — ใบที่ถูกทิ้งไว้ (เปิดแล้วหนี ไม่ได้กดยกเลิก) จะค้างใน Map จนกว่า server restart ตั้งใจไม่ทำในรอบนี้
- **`/staff` ไม่มี authentication** — ใครเข้า URL ก็เห็นคิวทั้งหมด อยู่นอกขอบเขตโจทย์
- **รันได้ instance เดียว** — `Map` ผูกกับ process ถ้า scale ออกหลาย instance ต้องใช้ socket.io adapter (Redis) ให้ broadcast ข้ามเครื่องได้
- **deploy บน Vercel ไม่ได้** — ใช้ custom server (`server.ts`) ที่ต้องรัน Node ค้างไว้ ต้อง deploy บน Render / Railway / Heroku
