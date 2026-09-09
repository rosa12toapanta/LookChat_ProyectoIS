import test from "node:test";
import assert from "node:assert/strict";
import { ageAt, canViewProfile } from "../src/frontend/reglas.js";
const today = new Date(2026, 8, 4);
test("edad: distingue el día anterior del cumpleaños y los 13 años cumplidos", () => {
  assert.equal(ageAt("2013-09-05", today), 12);
  assert.equal(ageAt("2013-09-04", today), 13);
  assert.equal(ageAt("2013-09-03", today), 13);
});
test("edad: rechaza fechas inválidas y reconoce fecha futura", () => {
  assert.ok(Number.isNaN(ageAt("2025-02-29", today)));
  assert.ok(Number.isNaN(ageAt("", today)));
  assert.ok(ageAt("2027-01-01", today) < 0);
  assert.equal(ageAt("2000-02-29", today), 26);
});
const viewer = { id: "a", blocked: [], following: [] };
const owner = { id: "b", blocked: [], private: false };
test("visibilidad: público, privado y seguidores aprobados", () => {
  assert.equal(canViewProfile(viewer, owner), true);
  assert.equal(canViewProfile(viewer, { ...owner, private: true }), false);
  assert.equal(
    canViewProfile(
      { ...viewer, following: ["b"] },
      { ...owner, private: true },
    ),
    true,
  );
});
test("visibilidad: ambos sentidos del bloqueo prevalecen sobre el seguimiento", () => {
  assert.equal(
    canViewProfile({ ...viewer, blocked: ["b"], following: ["b"] }, owner),
    false,
  );
  assert.equal(canViewProfile(viewer, { ...owner, blocked: ["a"] }), false);
});
test("visibilidad: contenido propio, suspensión y perfil inexistente", () => {
  assert.equal(
    canViewProfile(viewer, { ...owner, id: "a", private: true }),
    true,
  );
  assert.equal(canViewProfile(viewer, { ...owner, suspended: true }), false);
  assert.equal(canViewProfile(viewer, undefined), false);
  assert.equal(canViewProfile(null, owner), false);
});

test("archivos: rechaza formatos ejecutables o no soportados", async () => {
  const { readFile } = await import("../src/frontend/media.js");
  await assert.rejects(
    readFile({ type: "text/html", size: 100 }),
    /Selecciona una imagen/,
  );
  await assert.rejects(readFile(undefined), /Selecciona una imagen/);
});
test("archivos: rechaza medios y avatares que superan la capacidad configurada", async () => {
  const { readFile } = await import("../src/frontend/media.js");
  await assert.rejects(
    readFile({ type: "video/mp4", size: 3 * 1024 * 1024 }),
    /2 MB/,
  );
  await assert.rejects(
    readFile({ type: "image/png", size: 1024 * 1024 }, 0.5),
    /0.5 MB/,
  );
});
