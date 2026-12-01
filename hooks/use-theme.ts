"use client";

import { useTheme as useNextTheme } from "next-themes";
import { useHydrated } from "@/hooks/use-hydrated";

export type ThemeMode = "light" | "dark" | "system";

export function useTheme() {
  const { theme, setTheme, resolvedTheme, systemTheme } = useNextTheme();
  const mounted = useHydrated();

  const currentTheme = (theme as ThemeMode | undefined) ?? "system";
  const effectiveTheme =
    (resolvedTheme as "light" | "dark" | undefined) ?? "light";

  return {
    mounted,
    theme: currentTheme,
    resolvedTheme: effectiveTheme,
    systemTheme,
    setTheme: (mode: ThemeMode) => setTheme(mode),
    toggleTheme: () =>
      setTheme(effectiveTheme === "dark" ? "light" : "dark"),
  };
}
