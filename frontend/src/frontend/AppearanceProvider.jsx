import { useEffect, useState } from "react";
import { AppearanceContext } from "./useAppearance";
import { applyTheme, normalizeTheme, readTheme } from "./appearance";

export function AppearanceProvider({ children }) {
  const [theme, setPreference] = useState(readTheme);
  // Mantiene el modo automático sincronizado y escucha cambios en otras pestañas.
  useEffect(() => {
    applyTheme(theme);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const systemChanged = () => {
      if (theme === "system") applyTheme(theme);
    };
    const stored = (event) => {
      if (event.key === "lookchat.theme")
        setPreference(normalizeTheme(event.newValue));
    };
    media.addEventListener("change", systemChanged);
    window.addEventListener("storage", stored);
    return () => {
      media.removeEventListener("change", systemChanged);
      window.removeEventListener("storage", stored);
    };
  }, [theme]);
  // Cambia de inmediato; si el navegador no permite persistencia, la elección sigue activa.
  function setTheme(value) {
    const next = normalizeTheme(value);
    applyTheme(next);
    setPreference(next);
    try {
      localStorage.setItem("lookchat.theme", next);
      return true;
    } catch {
      return false;
    }
  }
  return (
    <AppearanceContext.Provider value={{ theme, setTheme }}>
      {children}
    </AppearanceContext.Provider>
  );
}
