import { useEffect, useState } from "react";

// Los avisos breves caducan; errores, foco y lectura con el cursor mantienen el aviso visible.
export default function Notice({ message, type, dismiss }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (type === "error" || hovered || focused) return;
    const timer = setTimeout(dismiss, 5000);
    return () => clearTimeout(timer);
  }, [type, hovered, focused, dismiss]);
  return (
    <div
      className={`toast toast-${type}`}
      role={type === "error" ? "alert" : "status"}
      aria-atomic="true"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
    >
      <span className="notice-symbol" aria-hidden="true">
        {type === "error" ? "!" : "✓"}
      </span>
      <div>
        <strong>{type === "error" ? "No se pudo completar" : "Listo"}</strong>
        <p>{message}</p>
      </div>
      <button type="button" aria-label="Cerrar aviso" onClick={dismiss}>
        ×
      </button>
    </div>
  );
}
