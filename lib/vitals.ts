/**
 * BMI = น้ำหนัก(กก.) ÷ ส่วนสูง(ม.)² — คำนวณทุกครั้งที่แสดง ไม่เก็บลงฟอร์ม
 * เหตุผลเดียวกับอายุ: เป็นค่าที่ derive ได้จากข้อมูลที่มีอยู่แล้ว
 * เก็บไว้เมื่อไหร่ก็เก่าเมื่อนั้นทันทีที่น้ำหนักเปลี่ยน และคนไข้ก็ไม่ต้องกรอกซ้ำ
 */
export function calcBmi(
  heightCm: string | number | undefined | null,
  weightKg: string | number | undefined | null,
): number | null {
  const meters = Number(heightCm) / 100;
  const kg = Number(weightKg);
  if (!Number.isFinite(meters) || !Number.isFinite(kg) || meters <= 0 || kg <= 0) return null;
  return Math.round((kg / (meters * meters)) * 10) / 10; // ทศนิยม 1 ตำแหน่งตามที่เวชระเบียนใช้
}
