import dayjs from "dayjs";
import { AddressFields } from "@/components/address-fields";
import { Cell, CellGrid, SectionRule } from "@/components/chart";
import { inputCls, Req, type FieldsProps } from "@/components/form-ui";
import { calcBmi } from "@/lib/vitals";
import {
  BLOOD_GROUP_OPTIONS,
  GENDER_OPTIONS,
  LANGUAGE_OPTIONS,
  RELATION_OPTIONS,
  RELIGION_OPTIONS,
} from "@/lib/types/patient";
import { cn } from "@/lib/utils";

/**
 * ส่วนชื่อ — gate ของฟอร์ม: /patient ให้กรอกและยืนยันก่อนจึงปลดล็อกส่วนอื่น,
 * /staff ใช้โชว์หัวใบแบบอ่านอย่างเดียว
 */
export function NameFields({ value, onField, readOnly = false }: FieldsProps) {
  const ph = (text: string) => (readOnly ? "" : text);

  return (
    <section className="flex flex-col gap-4">
      <SectionRule title="ชื่อผู้ป่วย / Name" />
      <CellGrid className="sm:grid-cols-3">
        <Cell
          htmlFor="firstName"
          label={
            <>
              ชื่อ / First name
              <Req />
            </>
          }
        >
          <input
            id="firstName"
            value={value.firstName}
            onChange={onField?.("firstName")}
            required={!readOnly}
            readOnly={readOnly}
            autoComplete="given-name"
            placeholder={ph("กรอกชื่อจริง")}
            className={inputCls}
          />
        </Cell>
        <Cell htmlFor="middleName" label="ชื่อกลาง / Middle name">
          <input
            id="middleName"
            value={value.middleName}
            onChange={onField?.("middleName")}
            readOnly={readOnly}
            autoComplete="additional-name"
            placeholder={ph("กรอกชื่อกลาง (ถ้ามี)")}
            className={inputCls}
          />
        </Cell>
        <Cell
          htmlFor="lastName"
          label={
            <>
              นามสกุล / Last name
              <Req />
            </>
          }
        >
          <input
            id="lastName"
            value={value.lastName}
            onChange={onField?.("lastName")}
            required={!readOnly}
            readOnly={readOnly}
            autoComplete="family-name"
            placeholder={ph("กรอกนามสกุล")}
            className={inputCls}
          />
        </Cell>
      </CellGrid>
    </section>
  );
}

/**
 * ช่องกรอกส่วนที่เหลือ ใช้ร่วมกันสองหน้า — /patient ส่ง onField มาแก้ค่าได้,
 * /staff ไม่ส่ง onField + readOnly เพื่อโชว์ฟอร์มหน้าตาเดียวกันแบบแก้ไม่ได้
 * ทุกช่องผูก label ↔ input ด้วย htmlFor/id (a11y)
 */
export function PatientFields({ value, onField, onPatch, readOnly = false }: FieldsProps) {
  // read-only ไม่ต้องมี placeholder ชวนกรอก — ช่องว่างคือว่างจริง
  const ph = (text: string) => (readOnly ? "" : text);
  const bmi = calcBmi(value.height, value.weight);

  return (
    <>
      {/* ข้อมูลทางการแพทย์มาก่อนข้อมูลทั่วไป — ประวัติแพ้ยาเป็นข้อมูลความปลอดภัย
          staff ต้องเห็นทันทีที่เปิดใบ ไม่ใช่ต้องเลื่อนลงไปหาท้ายฟอร์ม */}
      <section className="flex flex-col gap-4">
        <SectionRule title="ข้อมูลทางการแพทย์ / Medical" />
        <CellGrid>
          <Cell htmlFor="symptoms" label="อาการที่มาพบแพทย์ / Chief complaint">
            <textarea
              id="symptoms"
              rows={1}
              value={value.symptoms}
              onChange={onField?.("symptoms")}
              readOnly={readOnly}
              placeholder={ph("อธิบายอาการเบื้องต้น")}
              className={cn(inputCls, "resize-none")}
            />
          </Cell>
          <Cell htmlFor="drugAllergies" label="ประวัติแพ้ยา / Drug allergies">
            <textarea
              id="drugAllergies"
              rows={1}
              value={value.drugAllergies}
              onChange={onField?.("drugAllergies")}
              readOnly={readOnly}
              placeholder={ph("เช่น เพนิซิลลิน ซัลฟา — ถ้าไม่มีให้ระบุว่า ไม่มี")}
              className={cn(inputCls, "resize-none")}
            />
          </Cell>
          <Cell htmlFor="chronicConditions" label="โรคประจำตัว / Chronic conditions">
            <textarea
              id="chronicConditions"
              rows={1}
              value={value.chronicConditions}
              onChange={onField?.("chronicConditions")}
              readOnly={readOnly}
              placeholder={ph("เช่น เบาหวาน ความดันโลหิตสูง — ถ้าไม่มีให้ระบุว่า ไม่มี")}
              className={cn(inputCls, "resize-none")}
            />
          </Cell>
        </CellGrid>
      </section>

      {/* ข้อมูลผู้ป่วย */}
      <section className="flex flex-col gap-4">
        <SectionRule title="ข้อมูลผู้ป่วย / Patient" />
        <CellGrid className="sm:grid-cols-3">
          <Cell
            htmlFor="dateOfBirth"
            label={
              <>
                วันเกิด / Date of birth
                <Req />
              </>
            }
          >
            <input
              id="dateOfBirth"
              type="date"
              value={value.dateOfBirth}
              onChange={onField?.("dateOfBirth")}
              required={!readOnly}
              readOnly={readOnly}
              suppressHydrationWarning
              max={dayjs().format("YYYY-MM-DD")}
              className={cn(inputCls, "tabular-nums")}
            />
          </Cell>
          <Cell
            htmlFor="gender"
            label={
              <>
                เพศ / Gender
                <Req />
              </>
            }
          >
            <select
              id="gender"
              value={value.gender}
              onChange={onField?.("gender")}
              required={!readOnly}
              disabled={readOnly}
              className={inputCls}
            >
              <option value="">{readOnly ? "—" : "— เลือก —"}</option>
              {GENDER_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Cell>
          <Cell
            htmlFor="bloodGroup"
            label={
              <>
                กรุ๊ปเลือด / Blood group
                <Req />
              </>
            }
          >
            <select
              id="bloodGroup"
              value={value.bloodGroup}
              onChange={onField?.("bloodGroup")}
              required={!readOnly}
              disabled={readOnly}
              className={inputCls}
            >
              <option value="">{readOnly ? "—" : "— เลือก —"}</option>
              {BLOOD_GROUP_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Cell>
          {/* แถวสัญญาณชีพ — หน่วยวัดอยู่ใน placeholder เพราะ label ยาวเกินความกว้าง Cell */}
          <Cell
            htmlFor="height"
            label={
              <>
                ส่วนสูง / Height
                <Req />
              </>
            }
          >
            <input
              id="height"
              type="number"
              inputMode="numeric"
              min={30}
              max={250}
              value={value.height}
              onChange={onField?.("height")}
              required={!readOnly}
              readOnly={readOnly}
              placeholder={ph("ซม. / cm")}
              className={cn(inputCls, "tabular-nums")}
            />
          </Cell>
          <Cell
            htmlFor="weight"
            label={
              <>
                น้ำหนัก / Weight
                <Req />
              </>
            }
          >
            <input
              id="weight"
              type="number"
              inputMode="decimal"
              step="0.1"
              min={1}
              max={400}
              value={value.weight}
              onChange={onField?.("weight")}
              required={!readOnly}
              readOnly={readOnly}
              placeholder={ph("กก. / kg")}
              className={cn(inputCls, "tabular-nums")}
            />
          </Cell>
          {/* BMI ไม่ใช่ช่องกรอก — คำนวณจากส่วนสูง/น้ำหนักที่กรอกไปแล้ว (เหตุผลเดียวกับอายุ) */}
          <Cell htmlFor="bmi" label="ดัชนีมวลกาย / BMI">
            <input
              id="bmi"
              readOnly
              value={bmi === null ? "" : String(bmi)}
              placeholder={ph("คำนวณให้อัตโนมัติ")}
              className={cn(inputCls, "tabular-nums")}
            />
          </Cell>
          {/* ความดันกินแถวเต็ม — สองช่องคู่กันเบียดเกินไปถ้าอยู่ในคอลัมน์เดียว */}
          <Cell
            className="sm:col-span-3"
            htmlFor="systolic"
            label={
              <>
                ความดัน / Blood pressure
                <Req />
              </>
            }
          >
            <div className="flex items-baseline gap-3">
              <input
                id="systolic"
                type="number"
                inputMode="numeric"
                min={50}
                max={300}
                value={value.systolic}
                onChange={onField?.("systolic")}
                required={!readOnly}
                readOnly={readOnly}
                aria-label="ความดันตัวบน (systolic) หน่วย mmHg"
                placeholder={ph("บน 120")}
                className={cn(inputCls, "max-w-28 tabular-nums")}
              />
              <span aria-hidden className="text-muted-foreground">
                /
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={30}
                max={200}
                value={value.diastolic}
                onChange={onField?.("diastolic")}
                required={!readOnly}
                readOnly={readOnly}
                aria-label="ความดันตัวล่าง (diastolic) หน่วย mmHg"
                placeholder={ph("ล่าง 80")}
                className={cn(inputCls, "max-w-28 tabular-nums")}
              />
              {/* หน่วยเป็น suffix นอกช่อง — ยังเห็นอยู่หลังกรอกแล้ว ต่างจาก placeholder ที่หายไป */}
              <span aria-hidden className="shrink-0 text-xs text-muted-foreground">
                mmHg
              </span>
            </div>
          </Cell>
        </CellGrid>
      </section>

      {/* ข้อมูลประชากร — แยกจากข้อมูลผู้ป่วยเพราะเป็นภูมิหลัง ไม่ใช่สภาพร่างกาย
          วางก่อน Contact เพื่อไม่ให้ไปคั่นบล็อก "ช่องทางติดต่อ" (Contact → Address → Emergency) */}
      <section className="flex flex-col gap-4">
        <SectionRule title="ข้อมูลประชากร / Demographics" />
        <CellGrid className="sm:grid-cols-3">
          <Cell
            htmlFor="nationality"
            label={
              <>
                สัญชาติ / Nationality
                <Req />
              </>
            }
          >
            <input
              id="nationality"
              value={value.nationality}
              onChange={onField?.("nationality")}
              required={!readOnly}
              readOnly={readOnly}
              placeholder={ph("เช่น ไทย")}
              className={inputCls}
            />
          </Cell>
          <Cell
            htmlFor="ethnicity"
            label={
              <>
                เชื้อชาติ / Ethnicity
                <Req />
              </>
            }
          >
            <input
              id="ethnicity"
              value={value.ethnicity}
              onChange={onField?.("ethnicity")}
              required={!readOnly}
              readOnly={readOnly}
              placeholder={ph("เช่น ไทย")}
              className={inputCls}
            />
          </Cell>
          <Cell htmlFor="religion" label="ศาสนา / Religion">
            <select
              id="religion"
              value={value.religion}
              onChange={onField?.("religion")}
              disabled={readOnly}
              className={inputCls}
            >
              <option value="">{readOnly ? "—" : "— ไม่ระบุ —"}</option>
              {RELIGION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Cell>
        </CellGrid>
      </section>

      {/* การติดต่อ */}
      <section className="flex flex-col gap-4">
        <SectionRule title="การติดต่อ / Contact" />
        <CellGrid className="sm:grid-cols-2">
          <Cell
            className="sm:col-span-2"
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
                value={value.phoneCountry}
                onChange={onField?.("phoneCountry")}
                readOnly={readOnly}
                aria-label="รหัสประเทศ (+ ตามด้วยตัวเลข 1-3 หลัก)"
                placeholder={ph("+66")}
                className="w-16 border-b border-border bg-transparent pb-1.5 tracking-widest tabular-nums transition-colors focus:border-foreground focus:outline-none"
              />
              <input
                id="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={value.phone}
                onChange={onField?.("phone")}
                placeholder={ph(value.phoneCountry === "+66" ? "812345678" : "หมายเลขโทรศัพท์")}
                required={!readOnly}
                // เบราว์เซอร์เตือนตรงช่องเลยถ้าหลักไม่ครบ — ก่อนถึง toast ของ schema
                minLength={
                  !readOnly && value.phoneCountry === "+66"
                    ? value.phone.startsWith("0")
                      ? 10
                      : 9
                    : undefined
                }
                readOnly={readOnly}
                className={cn(inputCls, "min-w-40 flex-1 tracking-[0.3em] tabular-nums")}
              />
            </div>
            {!readOnly && (
              <p className="text-xs text-muted-foreground">
                เบอร์ไทยใส่ 0 นำหน้าได้ (ใส่ 0 = 10 หลัก, ไม่ใส่ = 9 หลัก) ระบบตัด 0 ให้ตอนส่งฟอร์ม
              </p>
            )}
          </Cell>
          <Cell
            htmlFor="email"
            label={
              <>
                อีเมล / Email
                <Req />
              </>
            }
          >
            <input
              id="email"
              type="email"
              value={value.email}
              onChange={onField?.("email")}
              required={!readOnly}
              readOnly={readOnly}
              autoComplete="email"
              placeholder={ph("example@email.com")}
              className={inputCls}
            />
          </Cell>
          <Cell
            htmlFor="preferredLanguage"
            label={
              <>
                ภาษาที่สื่อสารได้ / Spoken language
                <Req />
              </>
            }
          >
            <select
              id="preferredLanguage"
              value={value.preferredLanguage}
              onChange={onField?.("preferredLanguage")}
              required={!readOnly}
              disabled={readOnly}
              className={inputCls}
            >
              <option value="">{readOnly ? "—" : "— เลือกภาษาที่สื่อสารได้ —"}</option>
              {LANGUAGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Cell>
        </CellGrid>
      </section>

      <AddressFields value={value} onField={onField} onPatch={onPatch} readOnly={readOnly} />

      <section className="flex flex-col gap-4">
        <SectionRule title="ผู้ติดต่อฉุกเฉิน / Emergency contact" />
        <CellGrid className="sm:grid-cols-2">
          <Cell
            className="sm:col-span-2"
            htmlFor="emergencyContactPhone"
            label="เบอร์โทรศัพท์ผู้ติดต่อ / Phone no."
          >
            <div className="flex flex-wrap items-baseline gap-3 sm:gap-4">
              <input
                type="text"
                inputMode="tel"
                value={value.emergencyContactPhoneCountry}
                onChange={onField?.("emergencyContactPhoneCountry")}
                readOnly={readOnly}
                aria-label="รหัสประเทศผู้ติดต่อฉุกเฉิน (+ ตามด้วยตัวเลข 1-3 หลัก)"
                placeholder={ph("+66")}
                className="w-16 border-b border-border bg-transparent pb-1.5 tracking-widest tabular-nums transition-colors focus:border-foreground focus:outline-none"
              />
              <input
                id="emergencyContactPhone"
                type="tel"
                inputMode="numeric"
                value={value.emergencyContactPhone}
                onChange={onField?.("emergencyContactPhone")}
                readOnly={readOnly}
                placeholder={ph(
                  value.emergencyContactPhoneCountry === "+66" ? "812345678" : "หมายเลขโทรศัพท์",
                )}
                className={cn(inputCls, "min-w-40 flex-1 tracking-[0.3em] tabular-nums")}
              />
            </div>
          </Cell>
          <Cell htmlFor="emergencyContactName" label="ชื่อผู้ติดต่อ / Contact name">
            <input
              id="emergencyContactName"
              value={value.emergencyContactName}
              onChange={onField?.("emergencyContactName")}
              readOnly={readOnly}
              placeholder={ph("กรอกชื่อผู้ติดต่อ (ถ้ามี)")}
              className={inputCls}
            />
          </Cell>
          <Cell htmlFor="emergencyContactRelation" label="ความสัมพันธ์ / Relationship">
            <select
              id="emergencyContactRelation"
              value={value.emergencyContactRelation}
              onChange={onField?.("emergencyContactRelation")}
              disabled={readOnly}
              className={inputCls}
            >
              <option value="">{readOnly ? "—" : "— เลือก —"}</option>
              {RELATION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Cell>
        </CellGrid>
      </section>
    </>
  );
}
