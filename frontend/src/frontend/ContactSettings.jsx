import { useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "./useStore";
import { Modal } from "./UI";
import { parseContact } from "../api/contact";

/** Mantiene el contacto actual hasta que Auth confirme el nuevo correo o celular. */
export default function ContactSettings() {
  const { me, mode, authService, acceptSession, setNotice } = useStore();
  const [kind, setKind] = useState(null),
    [value, setValue] = useState(""),
    [pending, setPending] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  function open(type) {
    setKind(type);
    setValue(me[type] || "");
    setPending("");
    setError("");
    setMessage("");
  }
  async function synchronize() {
    const { user } = await authService.currentUser();
    const expected = parseContact(pending)[kind];
    if (user?.[kind] !== expected) {
      setMessage(
        "La confirmación sigue pendiente. Revisa el enlace o código recibido.",
      );
      return false;
    }
    const restored = await authService.restore();
    if (restored?.session?.user?.id === me.id)
      acceptSession({ ...restored.session, user });
    setKind(null);
    setNotice("Contacto verificado y asociado a tu cuenta.");
    return true;
  }
  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {["email", "phone"].map((type) => (
        <div key={type} className="contact-setting">
          <span>
            {type === "email" ? "Correo electrónico" : "Número de celular"}
          </span>
          <div className="person-row">
            <span>{me[type] || "No asociado"}</span>
            <button
              type="button"
              className="secondary small"
              onClick={() => open(type)}
            >
              {me[type] ? "Cambiar" : "Asociar"}
            </button>
          </div>
        </div>
      ))}
      {kind &&
        createPortal(
          <Modal
            title={
              kind === "email"
                ? "Asociar correo electrónico"
                : "Asociar celular"
            }
            close={() => {
              if (!busy) setKind(null);
            }}
          >
            <p>
              Este contacto quedará asociado a tu misma cuenta después de
              verificarlo.
            </p>
            {mode !== "supabase" ? (
              <p>
                Entra con tu cuenta real para asociar y verificar tus datos de
                contacto.
              </p>
            ) : (
              <>
                {!pending ? (
                  <div>
                    <label>
                      {kind === "email"
                        ? "Correo electrónico"
                        : "Celular con código de país"}
                      <input
                        type={kind === "email" ? "email" : "tel"}
                        autoComplete={kind === "email" ? "email" : "tel"}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder={
                          kind === "email" ? "tu@correo.com" : "+593991234567"
                        }
                        disabled={busy}
                      />
                    </label>
                    <button
                      type="button"
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const contact = parseContact(value);
                          if (!contact[kind])
                            throw new Error(
                              kind === "email"
                                ? "Escribe un correo válido."
                                : "Escribe un celular con código de país.",
                            );
                          if (contact[kind] === me[kind])
                            throw new Error("Ese contacto ya está asociado.");
                          await authService.updateContact(contact[kind]);
                          setPending(contact[kind]);
                          setMessage(
                            kind === "email"
                              ? "Revisa tu correo y abre el enlace de confirmación. Si cambias un correo existente, Supabase puede pedir confirmar en ambos correos."
                              : "Te enviamos un SMS. Escribe el código recibido.",
                          );
                        })
                      }
                    >
                      {busy ? "Enviando…" : "Enviar verificación"}
                    </button>
                  </div>
                ) : (
                  <div>
                    <p>
                      <strong>{pending}</strong>
                    </p>
                    {kind === "phone" && (
                      <label>
                        Código SMS
                        <input
                          id="contact-code"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={10}
                          disabled={busy}
                        />
                      </label>
                    )}
                    <div className="button-row">
                      <button
                        type="button"
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            if (kind === "phone") {
                              const token = document
                                .getElementById("contact-code")
                                .value.trim();
                              if (!/^\d{6,10}$/.test(token))
                                throw new Error(
                                  "Escribe el código recibido por SMS.",
                                );
                              await authService.verifyContact(pending, token);
                            }
                            await synchronize();
                          })
                        }
                      >
                        {busy
                          ? "Comprobando…"
                          : kind === "email"
                            ? "Ya confirmé mi correo"
                            : "Verificar código"}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await authService.resendContact(pending);
                            setMessage(
                              "Verificación reenviada. Revisa el correo o SMS.",
                            );
                          })
                        }
                      >
                        Reenviar
                      </button>
                    </div>
                  </div>
                )}
                {message && <p role="status">{message}</p>}
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => setKind(null)}
            >
              Cerrar
            </button>
          </Modal>,
          document.body,
        )}
    </>
  );
}
