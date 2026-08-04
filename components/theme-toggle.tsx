"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

function Contrast({ half }: { half: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="size-4">
      <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {half && <path d="M8 1a7 7 0 0 1 0 14Z" fill="currentColor" />}
    </svg>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  const isDark = resolvedTheme === "dark";

  if (!mounted) {
    return (
      <span className="flex size-9 items-center justify-center text-foreground/60">
        <Contrast half={false} />
      </span>
    );
  }

  return (
    <button
      className="flex size-9 items-center justify-center text-foreground/60 transition-colors hover:bg-foreground/5 hover:text-foreground"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
    >
      <Contrast half={isDark} />
    </button>
  );
}
