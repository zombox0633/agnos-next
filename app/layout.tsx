import type { Metadata } from "next";
import { Anuphan } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { Navbar } from "@/components/navbar";
import { Toaster } from "@/components/toast";

const anuphan = Anuphan({
  variable: "--font-anuphan",
  subsets: ["latin", "thai"],
});

export const metadata: Metadata = {
  title: {
    default: "agnos.",
    template: "%s — agnos.",
  },
  description:
    "ระบบฟอร์มข้อมูลผู้ป่วยและกระดานติดตามฝั่งเจ้าหน้าที่ sync กันแบบ real-time ผ่าน WebSocket",
  openGraph: {
    title: "agnos.",
    description:
      "ระบบฟอร์มข้อมูลผู้ป่วยและกระดานติดตามฝั่งเจ้าหน้าที่ sync กันแบบ real-time ผ่าน WebSocket",
    type: "website",
    locale: "th_TH",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" suppressHydrationWarning className={`${anuphan.variable} antialiased`}>
      <body className="flex min-h-full w-screen flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:border focus:border-grid-line focus:bg-background focus:px-4 focus:py-2 focus:text-sm"
          >
            ข้ามไปยังเนื้อหา
          </a>
          <Navbar />
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
