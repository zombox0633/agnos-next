import type { Metadata } from "next";
import { Anuphan } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { ThemeToggle } from "@/components/theme-toggle";

const anuphan = Anuphan({
  variable: "--font-geist-sans",
  subsets: ["latin", "thai"],
});

export const metadata: Metadata = {
  title: "agnoshealth",
  description: "agnoshealth test",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${anuphan.variable} antialiased`}>
      <body className="flex min-h-full w-screen flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <div className="fixed top-4 right-4 z-50">
            <ThemeToggle />
          </div>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
