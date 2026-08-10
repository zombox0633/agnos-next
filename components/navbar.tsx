"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/patient", label: "Patient" },
  { href: "/staff", label: "Staff" },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-grid-line bg-background">
      <nav className="mx-auto flex h-12 w-full items-center justify-between px-4 sm:px-6">
        <Link href="/" className="text-sm font-bold tracking-[0.3em] uppercase">
          agnos<span className="text-xl text-teal-500">.</span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-2">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex w-20 items-center justify-center py-1.5 text-xs tracking-widest uppercase transition-colors",
                pathname.startsWith(link.href)
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
              )}
            >
              {link.label}
            </Link>
          ))}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
