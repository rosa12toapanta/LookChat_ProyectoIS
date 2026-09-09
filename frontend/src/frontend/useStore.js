import { createContext, useContext } from "react";
export const StoreContext = createContext(null);
/** Acceso a la base local compartida por todos los componentes. */
export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore necesita StoreProvider.");
  return value;
}
