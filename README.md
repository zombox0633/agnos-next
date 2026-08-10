# agnos. — Real-time Patient Intake

ระบบฟอร์มข้อมูลผู้ป่วยแบบ real-time: คนไข้กรอกฟอร์มหน้าเดียว เจ้าหน้าที่เห็นข้อมูลไหลเข้ากระดานสด ๆ ทีละช่องผ่าน WebSocket พร้อม indicator สถานะรายคน (**Draft / Inactive / Submitted / In progress / Closed**)

**Live demo:** _(จะเพิ่มหลัง deploy)_

## ฟีเจอร์

- **ฟอร์มผู้ป่วย (`/patient`)** — เริ่มจากกรอกและยืนยันชื่อ-นามสกุลก่อน จึงจะปลดล็อกส่วนที่เหลือของฟอร์ม ส่วนเบอร์โทรอยู่ในหมวดการติดต่อ (รองรับรหัสประเทศตามมาตรฐาน E.164, เบอร์ไทยใส่ 0 นำหน้าได้ ระบบตัดให้ตอนส่งฟอร์ม) มี validation ฝั่ง client ด้วย Zod, toast แจ้งผล, สถานะใบที่ header และ UI สไตล์ใบเวชระเบียน
- **ที่อยู่แบบเติมอัตโนมัติ** — กรอกบ้านเลขที่ + รหัสไปรษณีย์ครบ 5 หลัก ระบบเติมจังหวัด/อำเภอและตัวเลือกตำบลให้เอง (แนวเดียวกับ jquery.Thailand.js — ใช้ข้อมูลจาก [thailand-geography-json](https://github.com/thailand-geography-data/thailand-geography-json) (MIT) เก็บแบบ compact ~315KB โหลด lazy เฉพาะหน้ากรอก)
- **กระดานเจ้าหน้าที่ (`/staff`)** — คิวรวมแบ่งหน้า (10 ใบ/หน้า) แต่ละแถวแสดงชื่อ เบอร์โทร และ indicator แบบ real-time: **Draft** (กำลังกรอก) / **Inactive** (หยุดพิมพ์) / **Submitted** (ส่งแล้ว) / **In progress** (รับเรื่องแล้ว) / **Closed** (ปิดงาน) คลิกแถวเพื่อดูฟอร์มเต็มแบบอ่านอย่างเดียว ใบที่ส่งแล้วกด **In progress** เพื่อรับเรื่อง และเมื่อตรวจแล้วจึงกด **Close** ได้ — สถานะขยับไปโชว์บนหน้าฟอร์มของคนไข้ทันที
- **Real-time sync** — การพิมพ์ถูก debounce (300ms) แล้วส่งเป็น patch เฉพาะช่องที่เปลี่ยน server ตรวจด้วย Zod ก่อน merge ลง session ในหน่วยความจำ แล้ว broadcast ให้เจ้าหน้าที่ทุกคนทันทีผ่าน Socket.IO
- **Resume session** — `sessionId` ที่ server ออกให้ถูกเก็บใน `localStorage` รีเฟรชหรือปิดเปิดใหม่ ข้อมูลที่กรอกค้างไว้กลับมาครบ และหลังส่งแล้วกด **New form** เพื่อเริ่มใบใหม่ได้ โดยใบเดิมยังคงอยู่บนกระดานเจ้าหน้าที่
- Responsive (มือถือ → เดสก์ท็อป), ธีมสว่าง/มืด, label ไทย/อังกฤษ

## Tech stack

| Package                          | หน้าที่                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `next` 16 / `react` 19           | Framework หลัก (App Router) + UI                                                |
| `tailwindcss` 4                  | จัดการสไตล์ — design tokens อยู่ใน `app/globals.css`                            |
| `socket.io` / `socket.io-client` | WebSocket สำหรับ sync แบบ real-time (server ↔ patient ↔ staff)                  |
| `zod` 4                          | Validation — ใช้ร่วมกันทั้ง client (ตอน submit) และ server (ทุก patch + submit) |
| `dayjs`                          | จัดรูปแบบวันที่ (locale ไทย) และกฎวันเกิด                                       |
| `next-themes`                    | สลับธีมสว่าง/มืด                                                                |
| `clsx`                           | รวม class แบบมีเงื่อนไข (`cn`)                                                  |
| `tsx`                            | รัน custom server ที่เป็น TypeScript (`server.ts`) ทั้ง dev และ production      |

เครื่องมือฝั่ง dev: TypeScript, ESLint 9, Prettier (+ Tailwind plugin), Husky + lint-staged, `node:test` สำหรับ unit test

## เริ่มต้นใช้งาน

ต้องใช้ Node.js 20 ขึ้นไป

```bash
npm install
npm run dev     # Next.js + Socket.IO ที่ http://localhost:3000
```

เปิด <http://localhost:3000/patient> หนึ่งหน้าต่าง และ <http://localhost:3000/staff> อีกหน้าต่าง (เช่น incognito) เพื่อดูการ sync แบบ real-time

เปลี่ยน port ได้ที่ไฟล์ `.env` (`PORT=3000`)

### Production

```bash
npm run build
npm start
```

> โปรเจกต์นี้ใช้ custom Node server (`server.ts`) เพื่อให้ Socket.IO ใช้ HTTP server ตัวเดียวกับ Next.js — ต้อง deploy บนแพลตฟอร์มที่รัน Node process ค้างไว้ได้ (Render / Railway / Heroku) ส่วนแพลตฟอร์ม serverless อย่าง Vercel **ใช้ไม่ได้** เพราะเปิด WebSocket ค้างและถือ state ในหน่วยความจำไม่ได้

### Deploy (Render)

ค่าที่ตั้งบน Render — ตรงกับไฟล์ [`render.yaml`](render.yaml):

| ช่อง          | ค่า                                          |
| ------------- | -------------------------------------------- |
| Runtime       | Node                                         |
| Region        | Singapore                                    |
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `npm start`                                  |

ไม่ต้องตั้ง Environment Variables เพิ่ม — Render ส่ง `PORT` มาให้เอง และ `server.ts` อ่านค่านั้นอยู่แล้ว

> **ต้องมี `--include=dev` ใน Build Command** เพราะ Render ตั้ง `NODE_ENV=production` ให้อัตโนมัติ ซึ่งทำให้ `npm install` ข้าม devDependencies ทั้งหมด แต่ `next build` ต้องใช้ `typescript` และ `@tailwindcss/postcss` ที่อยู่ในนั้น — ถ้าไม่ใส่ build จะพังและเว็บจะขึ้น "Not Found"

## Scripts

| Script                    | ทำอะไร                                              |
| ------------------------- | --------------------------------------------------- |
| `npm run dev`             | Dev server พร้อม hot reload (`tsx watch server.ts`) |
| `npm run build`           | Build สำหรับ production (`next build`)              |
| `npm start`               | รัน production server                               |
| `npm test`                | Unit test (กฎเบอร์โทร + schema ของฟอร์ม)            |
| `npm run lint` / `format` | ESLint / Prettier                                   |

## โครงสร้างโปรเจกต์

```
server.ts                 Custom Node server: Next.js handler + Socket.IO + Map เก็บ session ในหน่วยความจำ
schema/patient-form.ts    Zod schema (submit + patch รายช่อง) — ใช้ร่วมกัน client/server
app/
  patient/page.tsx        ฟอร์มผู้ป่วย (ยืนยันชื่อ → ปลดล็อกส่วนที่เหลือ)
  patient/service.ts      โครง draft + ตัวแปลงข้อมูล (string ฝั่ง UI ↔ payload ฝั่ง server)
  staff/page.tsx          กระดานเจ้าหน้าที่ (คิว + ฟอร์มสดแบบอ่านอย่างเดียว)
components/
  patient-fields.tsx      ช่องกรอกส่วนกลาง — แก้ไขได้ที่ /patient, อ่านอย่างเดียวที่ /staff
  chart.tsx               UI พื้นฐานสไตล์ใบเวชระเบียน (CellGrid / Cell / SectionRule)
  navbar.tsx, toast.tsx   ส่วนประกอบของแอป
lib/
  phone.ts                กฎรหัสประเทศ E.164 + normalize เบอร์โทร
  thai-address.ts         ค้นตำบล/อำเภอ/จังหวัดจากรหัสไปรษณีย์ (โหลดข้อมูล lazy)
  data/thai-address.json  ชุดข้อมูลที่อยู่ไทยแบบ compact — refresh ด้วย node scripts/build-thai-address.mjs
  socket.ts               Socket.IO client (singleton)
  types/patient.ts        Type และ enum ของโดเมน
docs/realtime-flow.md     Event contract, flow ละเอียด และเหตุผลการออกแบบ
```

## การทำงานแบบ real-time (สรุปย่อ)

Socket.IO server ตัวเดียวถือ state ทั้งหมดใน `Map<sessionId, session>` ในหน่วยความจำ:

1. หน้า patient เชื่อมต่อพร้อม `sessionId` ที่เก็บไว้ (หรือรับ id ใหม่จาก server)
2. การยืนยันชื่อ-นามสกุลคือ `patient:update` ก้อนแรก — แถวโผล่บนกระดานเจ้าหน้าที่ทันที ณ จุดนั้น
3. ทุกการพิมพ์ถูก debounce แล้วส่งเป็น patch — server ตรวจด้วย Zod ก่อน merge, ประทับเวลา `updatedAt` แล้ว broadcast คิวให้ห้อง `staff`
4. ฝั่งเจ้าหน้าที่คำนวณ indicator **Draft / Inactive** เองจาก `updatedAt` ของแต่ละ session — server ไม่ต้องตั้ง timer เลย

Flow ละเอียดพร้อมแผนภาพและเหตุผลการออกแบบ: [`docs/realtime-flow.md`](docs/realtime-flow.md)

## ข้อจำกัดที่ตั้งใจ (by design)

- Session อยู่ในหน่วยความจำของ server — restart/redeploy แล้วกระดานถูกล้าง (ไม่มีฐานข้อมูล ตามขอบเขตโจทย์)
- ใบงานไม่มีการลบ — ทุกสถานะรวม Closed ค้างในหน่วยความจำจน restart คิวจึงยาวขึ้นเรื่อย ๆ ระหว่างวัน (pagination ช่วยฝั่งจอ) และปิดงานแล้วย้อนสถานะกลับไม่ได้
