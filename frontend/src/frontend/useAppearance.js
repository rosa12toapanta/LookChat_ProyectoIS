import { createContext, useContext } from "react";
export const AppearanceContext = createContext(null);
/** Permite cambiar el tema desde Configuración sin modificar los datos de la cuenta. */
export function useAppearance() {
  return useContext(AppearanceContext);
}
