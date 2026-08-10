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
  status: PatientStatus; // วงจรเดินหน้าอย่างเดียว: DRAFT → OPEN → IN_PROGRESS → CLOSED
  updatedAt: number; // เวลาแตะล่าสุด — ใช้คำนวณ Draft/Inactive ฝั่ง staff
};
```

ฝั่งคนไข้เก็บแค่ `sessionId` ใน `localStorage` (key: `agnos-session-id`) — เปรียบเหมือน "กุญแจ" ไว้เปิดใบเดิม ส่วนข้อมูลจริงอยู่ที่ server ทั้งหมด

## Event ทั้งหมด

### client → server

| event            | payload                   | ใครส่ง / เมื่อไหร่                                                                                                      |
| ---------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `patient:join`   | `{ sessionId? }`          | คนไข้ ตอนเปิดหน้า / reconnect / ขอใบใหม่                                                                                |
| `patient:update` | patch เฉพาะช่องที่เปลี่ยน | คนไข้ ตอนยืนยันชื่อ และทุกการพิมพ์ (debounce 300ms)                                                                     |
| `patient:submit` | ฟอร์มทั้งก้อน             | คนไข้ ตอนกด Submit                                                                                                      |
| `staff:join`     | —                         | เจ้าหน้าที่ ตอนเปิดหน้า / reconnect (เข้าห้อง `staff`)                                                                  |
| `staff:status`   | `{ id, status }`          | เจ้าหน้าที่ กดรับเรื่อง (OPEN → IN_PROGRESS) หรือปิดงานหลังตรวจแล้ว (IN_PROGRESS → CLOSED) — เปลี่ยนแค่สถานะ ใบไม่ถูกลบ |

### server → client

| event          | payload            | ส่งถึงใคร                                                                  |
| -------------- | ------------------ | -------------------------------------------------------------------------- |
| `session:sync` | `PatientSession`   | room ของใบนั้น (ทุกแท็บของเจ้าของใบ) — ตอน join / submit / staff ขยับสถานะ |
| `queue:sync`   | `PatientSession[]` | ทุก socket ในห้อง `staff`                                                  |

## เส้นทางชีวิตของใบหนึ่งใบ (ละเอียดทีละขั้น)

### 1) เปิดหน้า `/patient` — ขอหรือกู้ session

1. หน้าเว็บอ่าน `sessionId` จาก `localStorage` แล้ว emit `patient:join { sessionId }` (ถ้าไม่เคยมีก็ส่งค่าว่าง)
2. server เช็คใน `Map`:
   - **เจอ** → ผูก socket นี้กับใบเดิม แล้วส่ง `session:sync` คืนข้อมูลที่กรอกค้างทั้งหมด → หน้าเว็บเติมฟอร์มกลับ รวมถึงสถานะ (ยืนยันชื่อแล้วหรือยัง / ส่งแล้วหรือยัง) — **นี่คือเหตุผลที่รีเฟรชแล้วข้อมูลไม่หาย**
   - **ไม่เจอ** → ออก uuid ใหม่ส่งกลับไปเก็บใน `localStorage` โดย**ยังไม่บันทึกอะไรลง `Map`** — กันไม่ให้มีแถวว่างเปล่าโผล่บนกระดานเจ้าหน้าที่ทุกครั้งที่มีคนแค่เปิดหน้าแล้วปิดหนี
3. ฝั่ง `/staff` ที่เปิดอยู่: emit `staff:join` → เข้าห้อง `staff` → ได้ `queue:sync` snapshot คิวทั้งหมดทันที (เจ้าหน้าที่มาทีหลังก็เห็นครบ)

### 2) ยืนยันชื่อ-นามสกุล — แถวเกิดบนกระดาน

ฟอร์มส่วนอื่นถูกล็อกไว้จนกว่าจะยืนยันชื่อ (UX gate ฝั่ง client ล้วน ๆ ไม่มี event) — ระหว่างพิมพ์ชื่อยังไม่ stream อะไรออกไป

เมื่อกด **Confirm**: emit `patient:update { firstName, middleName?, lastName }` — **นี่คือข้อมูลก้อนแรกที่เข้าระบบ** server จึงเพิ่งสร้าง session ลง `Map` ตอนนี้ แล้ว broadcast → แถวใหม่เด้งขึ้นบนกระดานเจ้าหน้าที่พร้อมชื่อ (ส่วนเบอร์โทรเป็นช่องปกติในหมวดการติดต่อ — เบอร์ไทยที่ใส่ 0 นำหน้าถูกตัดตอน submit)

### 3) พิมพ์แต่ละช่อง — ไหลถึงเจ้าหน้าที่ใน ~300ms

ทุกครั้งที่พิมพ์:

1. **client รวบแล้วค่อยส่ง (debounce)** — เก็บช่องที่เปลี่ยนลง buffer แล้วรอ 300ms ก่อน emit ก้อนเดียว พิมพ์รัว ๆ ก็ไม่ spam server แต่เจ้าหน้าที่ยังรู้สึกว่า "เห็นตามทันที"
2. **แปลงก่อนส่ง** — ค่าจาก input เป็น string ล้วน ถูกแปลงเป็น payload (enum เป็นตัวเลข, ค่าว่างถูกตัดทิ้งเพราะ schema ไม่รับ)
3. **server ไม่เชื่อใคร** — ทุก patch ถูกตรวจด้วย `patientPatchSchema` **ทีละช่อง**: ช่องที่ผ่านถูก merge ช่องที่ไม่ผ่านถูกทิ้งเงียบ ๆ (ช่องที่พิมพ์ค้าง เช่น email ไม่ครบรูป จะไม่ลากช่องดีใน batch เดียวกันหายไปด้วย) — Zod ตัด key แปลกปลอมทิ้ง กันทั้งข้อมูลขยะ ค่าผิดชนิด และการปลอม `status`/`updatedAt` จาก client
4. **merge + ประทับเวลา** — รวม patch เข้า `session.form`, อัปเดต `updatedAt = Date.now()`
5. **broadcast** — ส่ง `queue:sync` (คิวทั้งกระดาน) ให้ห้อง `staff` → ค่าใหม่ไหลเข้าฟอร์มสดของเจ้าหน้าที่ทีละช่อง

### 4) Indicator 3 สถานะ — เจ้าหน้าที่คำนวณเอง server ไม่มี timer

หน้า staff เดิน `setInterval` ทุก 1 วินาที เทียบเวลาปัจจุบันกับ `updatedAt` ของแต่ละใบ:

| Indicator       | เงื่อนไข                                   |
| --------------- | ------------------------------------------ |
| **Closed**      | `status = CLOSED`                          |
| **In progress** | `status = IN_PROGRESS`                     |
| **Submitted**   | `status = OPEN`                            |
| **Draft**       | `status = DRAFT` และหยุดพิมพ์มา ≤ 5 วินาที |
| **Inactive**    | `status = DRAFT` และหยุดพิมพ์มา > 5 วินาที |

วิธีนี้ทำให้ server ไม่ต้องตั้ง timer ต่อคนไข้เลยแม้แต่ตัวเดียว — คนไข้ปิดแท็บ/เน็ตหลุด server ก็ไม่ต้องรู้ เพราะ `updatedAt` ที่ค้างอยู่จะทำให้ indicator กลายเป็น Inactive เองบนจอเจ้าหน้าที่

### 5) Submit

1. client ตรวจทั้งฟอร์มด้วย `patientSubmitSchema` ก่อน — ไม่ผ่านโชว์ error เป็น toast จบที่ client
2. ผ่านแล้วมีกล่องยืนยันกลางจอกันส่งพลาด — ยืนยันแล้วจึง emit `patient:submit` พร้อมฟอร์มทั้งก้อน → **server ตรวจซ้ำทั้งก้อนอีกรอบ** (ไม่เชื่อผลจาก client; เบอร์ไทยติด 0 ถูกตัดที่ตัว schema เอง) → ตั้ง `status = OPEN` แล้วตอบ **ack** กลับ
3. client ขึ้น "ส่งเรียบร้อย" เมื่อได้ ack เท่านั้น (timeout 5 วิ = ขึ้น error ให้ลองใหม่ ไม่เงียบหาย) จากนั้น server ส่ง `session:sync` กลับคนไข้ + `queue:sync` ให้เจ้าหน้าที่ → ชิปในคิวเปลี่ยนเป็น **Submitted**
4. ฝั่งคนไข้: ฟอร์มล็อกทั้งใบ ปุ่ม Edit name ถูกปิด และปุ่ม **New form** โผล่ที่ header
5. ฝั่งเจ้าหน้าที่: ใบที่ส่งแล้วมีปุ่ม **In progress** (รับเรื่อง) และเมื่อรับแล้วจึงมีปุ่ม **Close** (ปิดงาน — ต้องผ่านการตรวจก่อนถึงปิดได้ server เป็นคนคุมกติกา) ทุกครั้งที่กด server ยิง `session:sync` เข้า room ของใบ → หน้าจอคนไข้เห็นสถานะขยับทันทีโดยไม่ต้องรีเฟรช

### 6) แก้ชื่อ / เริ่มใบใหม่

| ปุ่ม                                | ใช้ตอนไหน    | ใบบน server                                                                                               |
| ----------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------- |
| **Edit name** (ก่อน submit)         | พิมพ์ชื่อผิด | **ไม่กระทบ** — ไม่มี event แค่ปลดล็อกช่องชื่อฝั่ง client ให้แก้แล้ว Confirm ใหม่ในใบเดิม                  |
| **New form** (หลัง submit เท่านั้น) | เริ่มใบถัดไป | **คงอยู่** เป็น Submitted — ลบ `sessionId` จาก `localStorage` ล้างฟอร์ม แล้ว `patient:join {}` ขอ id ใหม่ |

### 7) เหตุการณ์ขอบที่ระบบรองรับ

- **server ถูกสั่งหยุด (restart ตอน dev / redeploy)** — `SIGTERM`/`SIGINT` ปิด Socket.IO ก่อนเสมอ เพราะ WebSocket เปิดค้างตลอด ถ้าเรียกแค่ `server.close()` มันจะรอ connection ที่ไม่มีวันปิดเอง process เลยไม่ตายแล้วโดน force kill ทิ้ง orphan คาพอร์ต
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

  Note over P: กด Confirm ชื่อ
  P->>S: patient:update { firstName, middleName?, lastName }
  S->>S: สร้าง session ลง Map
  S-->>F: queue:sync (แถวใหม่เด้งขึ้น)

  loop พิมพ์แต่ละช่อง (debounce 300ms)
    P->>S: patient:update { ช่องที่เปลี่ยน }
    S->>S: validate (Zod) → merge → stamp updatedAt
    S-->>F: queue:sync (ค่าไหลเข้าฟอร์มสด)
  end

  Note over F: ticker 1 วิ คำนวณ Draft/Inactive จาก updatedAt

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

`patient:join` แค่แจกกุญแจ ยังไม่เขียนลง `Map` — ใบเกิดจริงตอน `patient:update` ก้อนแรก (= ตอนยืนยันชื่อ) กระดานเจ้าหน้าที่จึงไม่มีแถวว่างจากคนที่เปิดหน้าเล่นแล้วปิดหนี

### 3. Draft/Inactive คำนวณฝั่ง staff — server ไม่มี timer

server แค่ประทับ `updatedAt` ทุกครั้งที่มีข้อมูลเข้า ที่เหลือเป็นเรื่องของหน้า staff — ต่อให้มีคนไข้พันคน server ก็มี timer เป็นศูนย์ และไม่ต้องดักจับ disconnect ให้ยุ่ง

### 4. Validate ก่อน merge เสมอ — และ merge เฉพาะ `parsed.data`

client validate เพื่อ UX (แจ้ง error เร็ว) แต่ server validate เพื่อความถูกต้อง — ทุก patch และทุก submit ผ่าน Zod ฝั่ง server เสมอ และการ merge ใช้ `parsed.data` (ที่ Zod ตัด key แปลกปลอมทิ้งแล้ว) ไม่ใช่ payload ดิบ

## ข้อจำกัดที่รู้ตัว

- **State อยู่ในหน่วยความจำ** — server restart/redeploy = กระดานถูกล้าง ยอมรับได้เพราะเป็นข้อมูลอายุสั้นตามขอบเขตโจทย์ ถ้าต้องเก็บถาวรต้องเพิ่มฐานข้อมูล
- **Instance เดียว** — `Map` ผูกกับ process ถ้า scale หลายเครื่องต้องใช้ Socket.IO adapter (เช่น Redis)
- **`/staff` ไม่มีระบบยืนยันตัวตน** — อยู่นอกขอบเขตโจทย์
- **ค่าที่ถูกลบจนว่างไม่ propagate** — patch ค่าว่างถูกตัดทิ้ง (schema ไม่รับ) เจ้าหน้าที่จะเห็นค่าล่าสุดที่ valid ค้างไว้จนกว่าจะพิมพ์ค่าใหม่
- **ใบงานไม่มีการลบ** — ทุกสถานะรวมทั้ง Closed ค้างใน `Map` จนกว่า server จะ restart คิวจึงยาวขึ้นเรื่อย ๆ ระหว่างวัน (pagination ช่วยฝั่งจอ แต่ payload broadcast โตตามจำนวนใบ) และปิดงานแล้วเปลี่ยนสถานะกลับไม่ได้ (ไม่มีปุ่ม reopen มีแค่กล่องยืนยันกันมือลั่น)
