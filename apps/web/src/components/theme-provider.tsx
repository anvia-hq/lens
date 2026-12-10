import { readStoredValue, useStoredState, isOneOf } from "@lens/ui/hooks/use-stored-state";
import { type ReactNode, useEffect, useMemo } from "react";
import { type Theme, ThemeContext } from "../hooks/use-theme";

/**
 * Key inside the shared `lens:ui:` namespace. The previous standalone key `lens-ui-theme` is read
 * once as a migration fallback so existing users keep their chosen theme.
 */
const storageKey = "theme";
const legacyStorageKey = "lens-ui-theme";
const themes = ["light", "dark", "system"] as const;
const isTheme = isOneOf(themes);

function readInitialTheme(): Theme {
  const stored = readStoredValue<Theme>(storageKey, "system", isTheme);
  if (stored !== "system") return stored;
  try {
    const legacy = window.localStorage.getItem(legacyStorageKey);
    return isTheme(legacy) ? legacy : stored;
  } catch {
    return stored;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useStoredState<Theme>(storageKey, readInitialTheme(), isTheme);

  useEffect(() => {
    const root = window.document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolvedTheme = theme === "system" ? (media.matches ? "dark" : "light") : theme;
      root.classList.remove("light", "dark");
      root.classList.add(resolvedTheme);
      document.getElementById("favicon")?.setAttribute("href", `/favicon-${resolvedTheme}.svg?v=2`);
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
