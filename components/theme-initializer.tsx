"use client";

import { useLayoutEffect } from "react";
import { initialTheme } from "@/lib/brand";

export function ThemeInitializer() {
  useLayoutEffect(() => {
    let savedTheme: string | null = null;
    try {
      savedTheme = window.localStorage.getItem("pdh-theme");
    } catch {
      // The brand defaults to dark when browser storage is unavailable.
    }

    const isDark = initialTheme(savedTheme) === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.dataset.theme = isDark ? "oscuro" : "claro";
  }, []);

  return null;
}
