import Link from "next/link";
import { Cell, CellGrid, SectionRule } from "@/components/chart";
import { ENTRIES, NOTES } from "@/constraints";

export default function Home() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto w-full max-w-3xl px-4 py-10 outline-none sm:px-6 sm:py-14"
    >
      {/* ใบเดียวกันกับ /patient และ /staff — หน้าแรกจะได้ไม่หลุดจากภาษาของทั้งแอป */}
      <div className="border border-grid-line">
        <header className="flex flex-col gap-2 border-b border-grid-line p-5 sm:p-6">
          <h1 className="text-4xl tracking-tight uppercase sm:text-5xl">
            agnos<span className="text-lime-500">.</span>
          </h1>
          <p className="text-xs tracking-[0.3em] text-muted-foreground uppercase">
            Real-time Patient Intake
          </p>
        </header>

        <div className="flex flex-col gap-10 p-5 sm:p-6">
          <p className="max-w-prose text-muted-foreground">
            คนไข้กรอกฟอร์มที่เครื่องหนึ่ง เจ้าหน้าที่เห็นข้อมูลไหลเข้าอีกเครื่องทีละช่องทันที ผ่าน
            WebSocket
          </p>

          <section className="flex flex-col gap-4">
            <SectionRule no="01" title="มุมมอง / Views" />
            <CellGrid className="sm:grid-cols-2">
              {ENTRIES.map((e) => (
                <Cell key={e.href} flush>
                  <Link
                    href={e.href}
                    className="flex h-full flex-col gap-2 p-4 transition-colors hover:bg-foreground/5 sm:p-5"
                  >
                    <span className="text-xs tracking-widest text-muted-foreground uppercase">
                      {e.label}
                    </span>
                    <span className="flex items-center justify-between gap-3 font-bold">
                      {e.title}
                      <span aria-hidden>→</span>
                    </span>
                    <span className="text-sm text-muted-foreground">{e.desc}</span>
                  </Link>
                </Cell>
              ))}
            </CellGrid>
          </section>

          <section className="flex flex-col gap-4">
            <SectionRule no="02" title="ข้อควรรู้ / Notes" />
            <CellGrid className="sm:grid-cols-3">
              {NOTES.map((n) => (
                <Cell key={n.label} label={n.label}>
                  <p className="text-sm text-muted-foreground">{n.body}</p>
                </Cell>
              ))}
            </CellGrid>
          </section>
        </div>
      </div>
    </main>
  );
}
