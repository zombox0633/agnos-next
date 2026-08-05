import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Patient Intake",
  description: "ใบบันทึกข้อมูลผู้ป่วย — กรอกข้อมูลส่วนตัว",
};

export default function PatientLayout({ children }: LayoutProps<"/patient">) {
  return children;
}
