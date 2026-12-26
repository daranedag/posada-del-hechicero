"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { HeaderTooltip, headerIconButton } from "@/components/header-tooltip";

const STORAGE_KEY = "pdh-theme";

export function ThemeToggle({ className }: { className?: string }) {
  function toggleTheme() {
    const root = document.documentElement;
    const isDark = root.classList.toggle("dark");

    root.dataset.theme = isDark ? "oscuro" : "claro";
    try { window.localStorage.setItem(STORAGE_KEY, isDark ? "dark" : "light"); } catch { /* Theme still works without storage. */ }
  }

  return (
    <HeaderTooltip label="Cambiar entre tema claro y oscuro"><button
      type="button"
      onClick={toggleTheme}
      aria-label="Cambiar tema claro u oscuro"
      className={cn(
        headerIconButton,
        className,
      )}
    >
      <Moon aria-hidden="true" className="size-5 dark:hidden" />
      <Sun aria-hidden="true" className="hidden size-5 dark:block" />
    </button></HeaderTooltip>
  );
}
