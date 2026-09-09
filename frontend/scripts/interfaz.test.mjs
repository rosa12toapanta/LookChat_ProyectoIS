import test from "node:test";
import assert from "node:assert/strict";
import { parseContact } from "../src/api/contact.js";
import { normalizeTheme, resolveTheme } from "../src/frontend/appearance.js";

test("contacto: conserva acceso por correo y normaliza espacios y mayúsculas", () => {
  assert.deepEqual(parseContact("  ANA@EXAMPLE.TEST "), {
    email: "ana@example.test",
  });
});
test("contacto: celular internacional sin inventar código de país", () => {
  assert.deepEqual(parseContact("+593 (99) 123-4567"), {
    phone: "+593991234567",
  });
  assert.throws(() => parseContact("0991234567"), /código de país/);
  assert.throws(() => parseContact("+0123456789"), /correo válido/);
  assert.throws(() => parseContact("incorrecto@"), /correo válido/);
  assert.throws(() => parseContact("+1234567890123456"), /correo válido/);
});
test("apariencia: conserva el diseño claro por defecto y valida valores almacenados", () => {
  assert.equal(normalizeTheme(null), "light");
  assert.equal(normalizeTheme("invalido"), "light");
  assert.equal(normalizeTheme("dark"), "dark");
});
test("apariencia: modo automático responde al equipo; una elección explícita prevalece", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});
