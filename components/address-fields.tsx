"use client";

import { useEffect, useRef, useState } from "react";
import { Cell, CellGrid, SectionRule } from "@/components/chart";
import { inputCls, Req, type FieldsProps } from "@/components/form-ui";
import { lookupZipcode, type ZipMatch } from "@/lib/thai-address";
import { cn } from "@/lib/utils";

/**
 * ที่อยู่ — กรอกรหัสไปรษณีย์ครบ 5 หลักแล้วระบบเติมให้: จังหวัด/อำเภออัตโนมัติ
 * ตำบลเป็นตัวเลือกของรหัสนั้น (รหัสเดียวมีตำบลเดียวก็เลือกให้เลย) — แนวเดียวกับ jquery.Thailand.js
 * แต่ใช้ข้อมูลผ่าน lookupZipcode ที่โหลด lazy เฉพาะฝั่งกรอก — /staff (readOnly) ไม่โหลดฐานข้อมูล
 */
export function AddressFields({ value, onField, onPatch, readOnly = false }: FieldsProps) {
  const ph = (text: string) => (readOnly ? "" : text);
  // ผลค้นผูกกับรหัสที่ค้น — รหัสเปลี่ยนเมื่อไหร่ตัวเลือกชุดเก่าใช้ไม่ได้ทันทีโดยไม่ต้องเคลียร์ state
  const [result, setResult] = useState<{ zip: string; rows: ZipMatch[] } | null>(null);
  // เก็บของล่าสุดไว้ใน ref — effect ผูกกับรหัสไปรษณีย์อย่างเดียว ไม่ต้อง refire ตามทุกตัวอักษรที่พิมพ์
  const onPatchRef = useRef(onPatch);
  const valueRef = useRef(value);
  useEffect(() => {
    onPatchRef.current = onPatch;
    valueRef.current = value;
  });

  useEffect(() => {
    if (readOnly || !/^\d{5}$/.test(value.postalCode)) return;
    const zip = value.postalCode;
    let live = true;
    lookupZipcode(zip).then((rows) => {
      if (!live) return;
      setResult({ zip, rows });
      const cur = valueRef.current;
      if (rows.length === 0) {
        // รหัสไม่พบ — เคลียร์ค่าที่เคยเติมไว้ กันข้อมูลชุดเก่าติดไปกับรหัสใหม่
        onPatchRef.current?.({ subdistrict: "", district: "", province: "" });
      } else if (rows.length === 1) {
        const r = rows[0];
        onPatchRef.current?.({
          subdistrict: r.subdistrict,
          district: r.district,
          province: r.province,
        });
      } else {
        // หลายตำบล — เติมจังหวัดให้ก่อน คงตำบลเดิมไว้ถ้ายังอยู่ในรหัสนี้ (เช่นตอน restore draft)
        const keep = rows.some(
          (r) => r.subdistrict === cur.subdistrict && r.district === cur.district,
        );
        onPatchRef.current?.(
          keep
            ? { province: rows[0].province }
            : { subdistrict: "", district: "", province: rows[0].province },
        );
      }
    });
    return () => {
      live = false;
    };
  }, [value.postalCode, readOnly]);

  const candidates = result && result.zip === value.postalCode ? result.rows : [];
  const selectedIdx = candidates.findIndex(
    (c) => c.subdistrict === value.subdistrict && c.district === value.district,
  );
  const manyDistricts = new Set(candidates.map((c) => c.district)).size > 1;

  return (
    <section className="flex flex-col gap-4">
      <SectionRule title="ที่อยู่ / Address" />
      <CellGrid className="sm:grid-cols-2">
        <Cell
          className="sm:col-span-2"
          htmlFor="addressLine1"
          label={
            <>
              ที่อยู่ (บ้านเลขที่ หมู่ ถนน) / Address line 1
              <Req />
            </>
          }
        >
          <textarea
            id="addressLine1"
            rows={1}
            value={value.addressLine1}
            onChange={onField?.("addressLine1")}
            required={!readOnly}
            readOnly={readOnly}
            autoComplete="address-line1"
            placeholder={ph("เช่น 99/1 หมู่ 2 ถนนสุขุมวิท")}
            className={cn(inputCls, "resize-none")}
          />
        </Cell>
        <Cell
          className="sm:col-span-2"
          htmlFor="addressLine2"
          label="อาคาร/สถานที่ใกล้เคียง / Address line 2"
        >
          <input
            id="addressLine2"
            value={value.addressLine2}
            onChange={onField?.("addressLine2")}
            readOnly={readOnly}
            autoComplete="address-line2"
            placeholder={ph("กรอกเพิ่มเติม (ถ้ามี)")}
            className={inputCls}
          />
        </Cell>
        <Cell
          htmlFor="postalCode"
          label={
            <>
              รหัสไปรษณีย์ / Postal code
              <Req />
            </>
          }
        >
          <input
            id="postalCode"
            inputMode="numeric"
            pattern="\d{5}"
            autoComplete="postal-code"
            value={value.postalCode}
            onChange={onField?.("postalCode")}
            required={!readOnly}
            readOnly={readOnly}
            placeholder={ph("เช่น 10200")}
            className={cn(inputCls, "tracking-[0.3em] tabular-nums")}
          />
          {!readOnly && (
            <p className="text-xs text-muted-foreground">
              กรอกครบ 5 หลัก ระบบเติมจังหวัด/อำเภอ และตัวเลือกตำบลให้อัตโนมัติ
            </p>
          )}
        </Cell>
        <Cell
          htmlFor="subdistrict"
          label={
            <>
              ตำบล/แขวง / Subdistrict
              <Req />
            </>
          }
        >
          {readOnly ? (
            <input id="subdistrict" value={value.subdistrict} readOnly className={inputCls} />
          ) : (
            <select
              id="subdistrict"
              value={selectedIdx === -1 ? "" : String(selectedIdx)}
              onChange={(e) => {
                const c = candidates[Number(e.target.value)];
                if (c)
                  onPatch?.({
                    subdistrict: c.subdistrict,
                    district: c.district,
                    province: c.province,
                  });
              }}
              required
              disabled={candidates.length === 0}
              className={inputCls}
            >
              <option value="">
                {candidates.length === 0 ? "— กรอกรหัสไปรษณีย์ก่อน —" : "— เลือกตำบล/แขวง —"}
              </option>
              {candidates.map((c, i) => (
                <option key={`${c.subdistrict}-${c.district}`} value={i}>
                  {manyDistricts ? `${c.subdistrict} (${c.district})` : c.subdistrict}
                </option>
              ))}
            </select>
          )}
        </Cell>
        <Cell htmlFor="district" label="อำเภอ/เขต / District">
          <input
            id="district"
            value={value.district}
            readOnly
            placeholder={ph("เติมอัตโนมัติจากรหัสไปรษณีย์")}
            className={inputCls}
          />
        </Cell>
        <Cell htmlFor="province" label="จังหวัด / Province">
          <input
            id="province"
            value={value.province}
            readOnly
            placeholder={ph("เติมอัตโนมัติจากรหัสไปรษณีย์")}
            className={inputCls}
          />
        </Cell>
      </CellGrid>
    </section>
  );
}
