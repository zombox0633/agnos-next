import Link from "next/link";

export default function Home() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex min-h-screen w-full flex-col items-center justify-center overflow-hidden outline-none"
    >
      <div className="flex flex-col items-center gap-y-8 px-6 text-center">
        <h1 className="text-5xl font-normal tracking-tight uppercase sm:text-7xl">
          agnos<span className="text-7xl text-lime-500">.</span>
        </h1>
        <p className="mt-4 max-w-lg text-lg font-normal tracking-tight text-foreground/50 sm:text-xl">
          ระบบฟอร์มกรอกข้อมูลคนไข้และ หน้าจอฝั่ง staff ที่ sync กันแบบ real-time ผ่าน WebSocket
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/patient"
            className="flex h-12 w-28 items-center justify-center bg-foreground text-background transition-colors hover:bg-foreground/80"
          >
            Patient
          </Link>
          <Link
            href="/staff"
            className="flex h-12 w-28 items-center justify-center border border-border bg-background transition-colors hover:bg-foreground/5"
          >
            Staff
          </Link>
        </div>

        <p className="max-w-lg border border-dashed border-grid-line px-4 py-3 text-sm text-muted-foreground">
          หากเปิดครั้งแรกแล้วโหลดช้า กรุณารอสักครู่ — เซิร์ฟเวอร์ (Render free tier)
          กำลังตื่นจากโหมดพัก ใช้เวลาประมาณ 30–60 วินาที
        </p>
      </div>
    </main>
  );
}
