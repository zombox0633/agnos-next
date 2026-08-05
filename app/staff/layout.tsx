import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Staff Monitor",
  description: "กระดานติดตามผู้ป่วยพร้อมสถานะรายละเอียด",
};

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return children;
}
