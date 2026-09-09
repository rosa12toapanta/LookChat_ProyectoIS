/** Invalida lecturas anteriores a una escritura y respuestas recibidas fuera de orden. */
export function createSyncGate() {
  let version = 0;
  return {
    begin: () => ++version,
    invalidate: () => { version += 1; },
    accepts: (ticket) => ticket === version,
  };
}
