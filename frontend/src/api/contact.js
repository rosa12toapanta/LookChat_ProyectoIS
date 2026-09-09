/** Acepta correo o celular internacional, sin inferir un país ni cambiar un número. */
export function parseContact(value) {
  const text = (value || "").trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))
    return { email: text.toLowerCase() };
  const phone = text.replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(phone)) return { phone };
  throw new Error(
    "Escribe un correo válido o un celular con código de país, por ejemplo +593 99 123 4567.",
  );
}
