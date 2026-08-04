import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center overflow-hidden">
      <div className="flex flex-col items-center gap-y-8 px-6 text-center">
        <h1 className="text-5xl font-normal tracking-tight uppercase sm:text-7xl">agnoshealth</h1>
        <p className="mt-4 max-w-lg text-lg font-normal tracking-tight text-foreground/50 sm:text-xl">
          ระบบฟอร์มกรอกข้อมูลคนไข้และ หน้าจอฝั่ง staff ที่ sync กันแบบ real-time ผ่าน WebSocket
        </p>

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/patient"
            className="flex h-12 items-center bg-foreground px-8 text-background transition-colors hover:bg-foreground/80"
          >
            Patient
          </Link>
          <Link
            href="/staff"
            className="flex h-12 items-center border border-border bg-background px-8 transition-colors hover:bg-foreground/5"
          >
            Staff
          </Link>
        </div>
      </div>
    </main>
  );
}
