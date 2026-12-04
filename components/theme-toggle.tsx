"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "pdh-theme";

export function ThemeToggle({ className }: { className?: string }) {
  function toggleTheme() {
    const root = document.documentElement;
    const isDark = root.classList.toggle("dark");

    root.dataset.theme = isDark ? "oscuro" : "claro";
    try { window.localStorage.setItem(STORAGE_KEY, isDark ? "dark" : "light"); } catch { /* Theme still works without storage. */ }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Cambiar tema claro u oscuro"
      title="Cambiar tema"
      className={cn(
        "grid size-10 place-items-center rounded-md border border-input bg-card text-foreground shadow-sm transition hover:-translate-y-0.5 hover:border-copper/60 hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Moon className="size-4.5 dark:hidden" />
      <Sun className="hidden size-4.5 dark:block" />
    </button>
  );
}
