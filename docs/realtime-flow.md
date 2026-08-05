# Real-Time Synchronization Flow

เอกสารอธิบายการทำงานของระบบ patient form ↔ staff board ที่ sync กันแบบ real-time — เนื้อหาตรงกับโค้ดจริงใน `server.ts`, `app/patient/page.tsx` และ `app/staff/page.tsx`

## ภาพรวม

ทุกอย่างวิ่งผ่าน server ตัวเดียวที่เป็นเจ้าของข้อมูล (single source of truth) — คนไข้ไม่ได้คุยกับเจ้าหน้าที่โดยตรง

```mermaid
flowchart LR
  P["/patient<br/>(คนไข้)"] -- "emit ข้อมูลที่พิมพ์" --> S["server.ts<br/>Socket.IO + Map ในหน่วยความจำ"]
  S -- "session:sync<br/>(เฉพาะเจ้าของใบ)" --> P
  S -- "queue:sync<br/>(broadcast ห้อง staff)" --> F["/staff<br/>(เจ้าหน้าที่)"]
```

**ทำไม WebSocket** — โจทย์ต้องการให้เจ้าหน้าที่เห็นข้อมูล "ทันทีที่คนไข้พิมพ์" ซึ่ง HTTP ปกติทำไม่ได้เพราะ server ส่งข้อมูลหา client เองไม่ได้ ต้องรอให้ client ถาม (polling = ช้า + เปลือง) ส่วน WebSocket คือท่อที่เปิดค้างไว้สองทาง server จึง push หาเจ้าหน้าที่ได้ทันทีที่มีอะไรเปลี่ยน

**ทำไมไม่มีฐานข้อมูล** — ข้อมูลที่ต้องแชร์คือ state ระหว่างที่คนไข้กำลังกรอก ซึ่งมีอายุสั้น เก็บใน `Map` ในหน่วยความจำของ server ก็เพียงพอตามขอบเขตโจทย์ (แลกกับข้อจำกัดท้ายเอกสาร)

## State ที่ server ถือ

```ts
const patients = new Map<string, PatientSession>(); // key = sessionId (uuid ที่ server ออกให้)

type PatientSession = {
  id: string;
  form: SessionForm; // ข้อมูลฟอร์มเท่าที่กรอกมาแล้ว (enum เป็นตัวเลข)
  status: PatientStatus; // OPEN | SUBMITTED
  updatedAt: number; // เวลาแตะล่าสุด — ใช้คำนวณ Filling/Inactive ฝั่ง staff
};
```

ฝั่งคนไข้เก็บแค่ `sessionId` ใน `localStorage` (key: `agnos-session-id`) — เปรียบเหมือน "กุญแจ" ไว้เปิดใบเดิม ส่วนข้อมูลจริงอยู่ที่ server ทั้งหมด

## Event ทั้งหมด

### client → server

| event            | payload                   | ใครส่ง / เมื่อไหร่                                     |
| ---------------- | ------------------------- | ------------------------------------------------------ |
| `patient:join`   | `{ sessionId? }`          | คนไข้ ตอนเปิดหน้า / reconnect / ขอใบใหม่               |
| `patient:update` | patch เฉพาะช่องที่เปลี่ยน | คนไข้ ตอนยืนยันเบอร์ และทุกการพิมพ์ (debounce 300ms)   |
| `patient:submit` | ฟอร์มทั้งก้อน             | คนไข้ ตอนกด Submit                                     |
| `patient:cancel` | —                         | คนไข้ ตอนกด Change number (ก่อน submit เท่านั้น)       |
| `staff:join`     | —                         | เจ้าหน้าที่ ตอนเปิดหน้า / reconnect (เข้าห้อง `staff`) |

### server → client

| event          | payload            | ส่งถึงใคร                          |
| -------------- | ------------------ | ---------------------------------- |
| `session:sync` | `PatientSession`   | เฉพาะ socket ของคนไข้เจ้าของใบนั้น |
| `queue:sync`   | `PatientSession[]` | ทุก socket ในห้อง `staff`          |

## เส้นทางชีวิตของใบหนึ่งใบ (ละเอียดทีละขั้น)

### 1) เปิดหน้า `/patient` — ขอหรือกู้ session

1. หน้าเว็บอ่าน `sessionId` จาก `localStorage` แล้ว emit `patient:join { sessionId }` (ถ้าไม่เคยมีก็ส่งค่าว่าง)
2. server เช็คใน `Map`:
   - **เจอ** → ผูก socket นี้กับใบเดิม แล้วส่ง `session:sync` คืนข้อมูลที่กรอกค้างทั้งหมด → หน้าเว็บเติมฟอร์มกลับ รวมถึงสถานะ (ยืนยันเบอร์แล้วหรือยัง / ส่งแล้วหรือยัง) — **นี่คือเหตุผลที่รีเฟรชแล้วข้อมูลไม่หาย**
   - **ไม่เจอ** → ออก uuid ใหม่ส่งกลับไปเก็บใน `localStorage` โดย**ยังไม่บันทึกอะไรลง `Map`** — กันไม่ให้มีแถวว่างเปล่าโผล่บนกระดานเจ้าหน้าที่ทุกครั้งที่มีคนแค่เปิดหน้าแล้วปิดหนี
3. ฝั่ง `/staff` ที่เปิดอยู่: emit `staff:join` → เข้าห้อง `staff` → ได้ `queue:sync` snapshot คิวทั้งหมดทันที (เจ้าหน้าที่มาทีหลังก็เห็นครบ)

### 2) ยืนยันเบอร์โทร — แถวเกิดบนกระดาน

ฟอร์มส่วนอื่นถูกล็อกไว้จนกว่าจะยืนยันเบอร์ (UX gate ฝั่ง client ล้วน ๆ ไม่มี event)

เมื่อกด **Confirm**: ระบบ normalize เบอร์ (เบอร์ไทยตัด 0 นำหน้า เช่น `0812345678` → `812345678`) แล้ว emit `patient:update { phoneCountry, phone }` — **นี่คือข้อมูลก้อนแรกที่เข้าระบบ** server จึงเพิ่งสร้าง session ลง `Map` ตอนนี้ แล้ว broadcast → แถวใหม่เด้งขึ้นบนกระดานเจ้าหน้าที่พร้อมเบอร์โทร

### 3) พิมพ์แต่ละช่อง — ไหลถึงเจ้าหน้าที่ใน ~300ms

ทุกครั้งที่พิมพ์:

1. **client รวบแล้วค่อยส่ง (debounce)** — เก็บช่องที่เปลี่ยนลง buffer แล้วรอ 300ms ก่อน emit ก้อนเดียว พิมพ์รัว ๆ ก็ไม่ spam server แต่เจ้าหน้าที่ยังรู้สึกว่า "เห็นตามทันที"
2. **แปลงก่อนส่ง** — ค่าจาก input เป็น string ล้วน ถูกแปลงเป็น payload (enum เป็นตัวเลข, ค่าว่างถูกตัดทิ้งเพราะ schema ไม่รับ)
3. **server ไม่เชื่อใคร** — ทุก patch ต้องผ่าน `patientPatchSchema.safeParse` ก่อน ไม่ผ่านก็ทิ้งเงียบ ๆ และ merge เฉพาะ `parsed.data` (Zod ตัด key แปลกปลอมทิ้งอัตโนมัติ) — กันทั้งข้อมูลขยะ, ค่าผิดชนิด และการปลอม `status`/`updatedAt` จาก client
4. **merge + ประทับเวลา** — รวม patch เข้า `session.form`, อัปเดต `updatedAt = Date.now()`
5. **broadcast** — ส่ง `queue:sync` (คิวทั้งกระดาน) ให้ห้อง `staff` → ค่าใหม่ไหลเข้าฟอร์มสดของเจ้าหน้าที่ทีละช่อง

### 4) Indicator 3 สถานะ — เจ้าหน้าที่คำนวณเอง server ไม่มี timer

หน้า staff เดิน `setInterval` ทุก 1 วินาที เทียบเวลาปัจจุบันกับ `updatedAt` ของแต่ละใบ:

| Indicator     | เงื่อนไข                                  |
| ------------- | ----------------------------------------- |
| **Submitted** | `status = SUBMITTED`                      |
| **Filling**   | `status = OPEN` และหยุดพิมพ์มา ≤ 5 วินาที |
| **Inactive**  | `status = OPEN` และหยุดพิมพ์มา > 5 วินาที |

วิธีนี้ทำให้ server ไม่ต้องตั้ง timer ต่อคนไข้เลยแม้แต่ตัวเดียว — คนไข้ปิดแท็บ/เน็ตหลุด server ก็ไม่ต้องรู้ เพราะ `updatedAt` ที่ค้างอยู่จะทำให้ indicator กลายเป็น Inactive เองบนจอเจ้าหน้าที่

### 5) Submit

1. client ตรวจทั้งฟอร์มด้วย `patientSubmitSchema` ก่อน — ไม่ผ่านโชว์ error เป็น toast จบที่ client
2. ผ่านแล้ว emit `patient:submit` พร้อมฟอร์มทั้งก้อน → **server ตรวจซ้ำทั้งก้อนอีกรอบ** (ไม่เชื่อผลจาก client) → ตั้ง `status = SUBMITTED`
3. server ส่ง `session:sync` กลับคนไข้ (ยืนยันสถานะ) + `queue:sync` ให้เจ้าหน้าที่ → ชิปในคิวเปลี่ยนเป็น **Submitted**
4. ฝั่งคนไข้: ฟอร์มล็อกทั้งใบ ปุ่ม Change number ถูกปิด และปุ่ม **New form** โผล่ที่ header

### 6) เริ่มใหม่มี 2 ทาง — ต่างกันที่ชะตากรรมของใบเดิม

| ปุ่ม                                | ใช้ตอนไหน    | ใบเดิมบน server              | เหตุผล                                                           |
| ----------------------------------- | ------------ | ---------------------------- | ---------------------------------------------------------------- |
| **Change number** (ก่อน submit)     | กรอกเบอร์ผิด | **ถูกลบ** (`patient:cancel`) | ข้อมูลยังไม่สมบูรณ์และคนไข้แสดงเจตนายกเลิก — ไม่มีเหตุผลต้องเก็บ |
| **New form** (หลัง submit เท่านั้น) | เริ่มใบถัดไป | **คงอยู่** เป็น Submitted    | ใบที่ส่งแล้วเป็นข้อมูลของเจ้าหน้าที่แล้ว ห้ามหายไปจากกระดาน      |

ทั้งสองปุ่มจบเหมือนกัน: ลบ `sessionId` เก่าจาก `localStorage` → ล้างฟอร์ม → `patient:join {}` ขอ id ใหม่

### 7) เหตุการณ์ขอบที่ระบบรองรับ

- **รีเฟรช/ปิดเปิดเบราว์เซอร์** — กู้คืนได้เสมอ (ขั้นตอนที่ 1) ตราบใดที่ server ยังรันอยู่
- **เน็ตหลุด/reconnect** — Socket.IO ต่อใหม่ให้อัตโนมัติ และทั้งสองหน้า emit join ซ้ำทุกครั้งที่ `connect` (server จำ socket เดิมไม่ได้หลังหลุด)
- **server restart** — `Map` ถูกล้างทั้งหมด: กระดานเจ้าหน้าที่ว่าง ส่วนคนไข้ join ด้วยกุญแจเก่าไม่เจอใบ → ได้ใบใหม่อัตโนมัติ ไม่มี error

## Sequence diagram รวม

```mermaid
sequenceDiagram
  participant P as Patient (/patient)
  participant S as Server (server.ts)
  participant F as Staff (/staff)

  Note over F: เปิดกระดาน
  F->>S: staff:join
  S-->>F: queue:sync (snapshot คิวทั้งหมด)

  Note over P: เปิดหน้า
  P->>S: patient:join { sessionId? }
  S-->>P: session:sync (ข้อมูลเดิม หรือ id ใหม่)

  Note over P: กด Confirm เบอร์
  P->>S: patient:update { phoneCountry, phone }
  S->>S: สร้าง session ลง Map
  S-->>F: queue:sync (แถวใหม่เด้งขึ้น)

  loop พิมพ์แต่ละช่อง (debounce 300ms)
    P->>S: patient:update { ช่องที่เปลี่ยน }
    S->>S: validate (Zod) → merge → stamp updatedAt
    S-->>F: queue:sync (ค่าไหลเข้าฟอร์มสด)
  end

  Note over F: ticker 1 วิ คำนวณ Filling/Inactive จาก updatedAt

  Note over P: กด Submit
  P->>S: patient:submit (ฟอร์มทั้งก้อน)
  S->>S: validate ซ้ำทั้งก้อน → status = SUBMITTED
  S-->>P: session:sync (ยืนยันสถานะ)
  S-->>F: queue:sync (ชิป Submitted)
```

## เหตุผลการออกแบบ (Design decisions)

### 1. `sessionId` เป็น key — ไม่ใช่เบอร์โทร

ถ้าใช้เบอร์เป็น key: คนไข้สองคนพิมพ์เบอร์ชนกัน (พิมพ์ผิด) จะแยกใบไม่ได้เลยในระบบที่ไม่มี login และใครพิมพ์เบอร์คนอื่นก็ดึงข้อมูลเขามาได้ทั้งก้อน — ใช้ uuid ที่ server ออกให้ ปัญหาทั้งสองหายไป: ใบแยกกันเสมอ และไม่มีทางเดา id ของคนอื่นได้

### 2. Session เกิดตอนมีข้อมูลแรก — ไม่ใช่ตอนเปิดหน้า

`patient:join` แค่แจกกุญแจ ยังไม่เขียนลง `Map` — ใบเกิดจริงตอน `patient:update` ก้อนแรก (= ตอนยืนยันเบอร์) กระดานเจ้าหน้าที่จึงไม่มีแถวว่างจากคนที่เปิดหน้าเล่นแล้วปิดหนี

### 3. Filling/Inactive คำนวณฝั่ง staff — server ไม่มี timer

server แค่ประทับ `updatedAt` ทุกครั้งที่มีข้อมูลเข้า ที่เหลือเป็นเรื่องของหน้า staff — ต่อให้มีคนไข้พันคน server ก็มี timer เป็นศูนย์ และไม่ต้องดักจับ disconnect ให้ยุ่ง

### 4. Validate ก่อน merge เสมอ — และ merge เฉพาะ `parsed.data`

client validate เพื่อ UX (แจ้ง error เร็ว) แต่ server validate เพื่อความถูกต้อง — ทุก patch และทุก submit ผ่าน Zod ฝั่ง server เสมอ และการ merge ใช้ `parsed.data` (ที่ Zod ตัด key แปลกปลอมทิ้งแล้ว) ไม่ใช่ payload ดิบ

### 5. Cancel = ลบทิ้ง / New form = เก็บไว้

ใบที่ถูกยกเลิกก่อนส่งคือข้อมูลไม่สมบูรณ์ที่เจ้าของถอนความยินยอมแล้ว — ลบทันที ส่วนใบที่ส่งแล้วเป็นข้อมูลฝั่งเจ้าหน้าที่ — การเริ่มใบใหม่ห้ามกระทบมัน

## ข้อจำกัดที่รู้ตัว

- **State อยู่ในหน่วยความจำ** — server restart/redeploy = กระดานถูกล้าง ยอมรับได้เพราะเป็นข้อมูลอายุสั้นตามขอบเขตโจทย์ ถ้าต้องเก็บถาวรต้องเพิ่มฐานข้อมูล
- **Instance เดียว** — `Map` ผูกกับ process ถ้า scale หลายเครื่องต้องใช้ Socket.IO adapter (เช่น Redis)
- **`/staff` ไม่มีระบบยืนยันตัวตน** — อยู่นอกขอบเขตโจทย์
- **ค่าที่ถูกลบจนว่างไม่ propagate** — patch ค่าว่างถูกตัดทิ้ง (schema ไม่รับ) เจ้าหน้าที่จะเห็นค่าล่าสุดที่ valid ค้างไว้จนกว่าจะพิมพ์ค่าใหม่
