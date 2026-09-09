/** Normaliza la preferencia para no depender de valores antiguos o inválidos. */
export function normalizeTheme(value) {
  return ["light", "dark", "system"].includes(value) ? value : "light";
}
/** Resuelve el tema del sistema sin alterar la elección que guardó el usuario. */
export function resolveTheme(preference, systemDark) {
  const theme = normalizeTheme(preference);
  return theme === "system" ? (systemDark ? "dark" : "light") : theme;
}
export function readTheme() {
  try {
    return normalizeTheme(localStorage.getItem("lookchat.theme"));
  } catch {
    return "light";
  }
}
/** Aplica colores y controles nativos antes del primer render para evitar destellos. */
export function applyTheme(preference) {
  const resolved = resolveTheme(
    preference,
    window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  return resolved;
}
