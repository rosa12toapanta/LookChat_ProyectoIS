import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useStore } from "./useStore";
import Icon from "./Icon";
import { ageAt } from "./reglas";
import { parseContact } from "../api/contact";

// Conserva la autenticación de Supabase y presenta primero el contacto, como en la referencia.
export default function Auth({ register = false }) {
  const { authService, acceptSession, login, notice, setNotice } = useStore();
  const [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const [show, setShow] = useState(false),
    [busy, setBusy] = useState(false);
  const [contact, setContact] = useState(""),
    [pendingPhone, setPendingPhone] = useState("");
  const navigate = useNavigate();

  // Valida antes de enviar; una cuenta pendiente nunca se convierte en sesión local.
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setSuccess("");
    setNotice("");
    setBusy(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const identity = parseContact(form.contact);
      if (register) {
        const age = ageAt(form.birth);
        if (!Number.isFinite(age) || age < 13 || age > 120)
          throw new Error(
            "Debes tener al menos 13 años. Revisa tu fecha de nacimiento.",
          );
        if (!form.name.trim()) throw new Error("Escribe tu nombre completo.");
        if (form.password !== form.confirm)
          throw new Error("Las contraseñas no coinciden.");
        const result = await authService.signUp(form);
        if (result.session) {
          acceptSession(result.session);
          navigate("/");
        } else if (identity.phone) {
          setPendingPhone(identity.phone);
          setSuccess(
            "Introduce el código que recibiste por SMS para confirmar tu celular.",
          );
        } else
          setSuccess(
            "Solicitud de registro enviada. Revisa tu correo y confirma tu cuenta antes de iniciar sesión. Si ya tienes cuenta, entra con tus credenciales.",
          );
      } else {
        const result = await authService.signIn(form.contact, form.password);
        if (!result.session)
          throw new Error("No se recibió una sesión. Inténtalo de nuevo.");
        acceptSession(result.session);
        navigate("/");
      }
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Reenvía únicamente al contacto actual o al celular que está pendiente de verificación.
  async function resend() {
    if (busy) return;
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const value = pendingPhone || contact;
      const identity = parseContact(value);
      await authService.resend(value);
      if (identity.phone) {
        setPendingPhone(identity.phone);
        setSuccess(
          "Si tu cuenta está pendiente, recibirás un nuevo código por SMS.",
        );
      } else
        setSuccess(
          "Si tu cuenta está pendiente de confirmación, recibirás un nuevo enlace en tu correo.",
        );
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Confirma el SMS con Supabase; solo permite entrar cuando el servicio devuelve una sesión.
  async function verify(event) {
    event.preventDefault();
    if (busy) return;
    const token = new FormData(event.currentTarget).get("token").trim();
    setBusy(true);
    setError("");
    try {
      const result = await authService.verifyPhone(pendingPhone, token);
      if (!result.session)
        throw new Error(
          "No se recibió una sesión. Intenta iniciar sesión nuevamente.",
        );
      acceptSession(result.session);
      navigate("/");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-visual">
        <Link className="wordmark" to="/">
          lookchat<span>.</span>
        </Link>
        <div className="auth-copy">
          <span className="eyebrow">MENOS FILTROS. MÁS VIDA.</span>
          <h1>
            Lo cotidiano.
            <br />
            Lo extraordinario.
            <br />
            <em>Lo que eres.</em>
          </h1>
          <p>
            Un lugar para tus momentos y las personas
            <br />
            con quienes vale la pena compartirlos.
          </p>
        </div>
        <span className="auth-caption">
          MOMENTOS REALES, CONEXIONES REALES.
        </span>
      </section>
      <main className="auth-form">
        <Link className="wordmark mobile-brand" to="/">
          lookchat<span>.</span>
        </Link>
        <span className="eyebrow">TU MUNDO, MÁS CERCA</span>
        <h2>
          {pendingPhone
            ? "Confirma tu celular."
            : register
              ? "Empieza tu historia."
              : "Qué bueno verte."}
        </h2>
        <p className="muted">
          {pendingPhone
            ? `Enviamos el código a ${pendingPhone}.`
            : register
              ? "Crea tu cuenta y encuentra a tu comunidad."
              : "Entra y descubre lo que está pasando."}
        </p>
        {pendingPhone ? (
          <form onSubmit={verify}>
            <label htmlFor="confirmation-code">Código de verificación</label>
            <input
              id="confirmation-code"
              name="token"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6,10}"
              minLength={6}
              maxLength={10}
              required
              placeholder="Código recibido por SMS"
            />
            <button className="primary full verify-button" disabled={busy}>
              {busy ? "Verificando…" : "Confirmar celular"}
            </button>
            <button
              className="text-button full"
              type="button"
              disabled={busy}
              onClick={() => {
                setPendingPhone("");
                setSuccess("");
                setError("");
              }}
            >
              Volver al formulario
            </button>
          </form>
        ) : (
          <form onSubmit={submit} key={String(register)}>
            <fieldset className="auth-fields" disabled={busy}>
              <label htmlFor="auth-contact">
                Número de celular o correo electrónico
              </label>
              <input
                id="auth-contact"
                name="contact"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                placeholder="tu@correo.com o +593 99 123 4567"
                aria-describedby="contact-help"
                required
                maxLength={120}
              />
              <small id="contact-help">
                Usaremos este dato para confirmar tu cuenta. Para celular,
                incluye el código de país.
              </small>
              <label htmlFor="auth-password">Contraseña</label>
              <div className="password-field">
                <input
                  id="auth-password"
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={register ? 8 : undefined}
                  required
                  placeholder={
                    register ? "Al menos 8 caracteres" : "Tu contraseña"
                  }
                />
                <button
                  type="button"
                  aria-label={
                    show ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  aria-pressed={show}
                  onClick={() => setShow(!show)}
                >
                  {show ? "Ocultar" : "Mostrar"}
                </button>
              </div>
              {register && (
                <>
                  <label htmlFor="auth-birth">Fecha de nacimiento</label>
                  <input
                    id="auth-birth"
                    name="birth"
                    type="date"
                    required
                    max={new Date().toISOString().slice(0, 10)}
                    aria-describedby="birth-help"
                  />
                  <small id="birth-help">
                    No se mostrará en tu perfil. Edad mínima: 13 años.
                  </small>
                  <div className="form-grid">
                    <label>
                      Nombre completo
                      <input
                        name="name"
                        autoComplete="name"
                        required
                        maxLength={60}
                        placeholder="Nombre completo"
                      />
                    </label>
                    <label>
                      Nombre de usuario
                      <input
                        name="username"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        pattern="[a-zA-Z0-9._]{3,30}"
                        title="Entre 3 y 30 letras, números, puntos o guiones bajos"
                        placeholder="Nombre de usuario"
                      />
                    </label>
                  </div>
                  <label htmlFor="auth-confirm">Confirma tu contraseña</label>
                  <input
                    id="auth-confirm"
                    name="confirm"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                  <label className="check-row">
                    <input type="checkbox" required /> Entiendo que esta es una
                    versión en desarrollo: mi cuenta se registra en Supabase y
                    las funciones sociales aún son de prueba.
                  </label>
                </>
              )}
              <button className="primary full auth-submit" disabled={busy}>
                {busy
                  ? "Un momento…"
                  : register
                    ? "Crear mi cuenta"
                    : "Iniciar sesión"}
                <Icon name="arrow" size={18} />
              </button>
            </fieldset>
          </form>
        )}
        {success && (
          <p className="auth-success" role="status">
            {success}
          </p>
        )}
        {(error || notice) && (
          <p className="form-error" role="alert">
            {error || notice}
          </p>
        )}
        <p className="auth-switch">
          {register ? "¿Ya tienes una cuenta?" : "¿Todavía no tienes cuenta?"}{" "}
          <Link to={register ? "/iniciar-sesion" : "/registrarse"}>
            {register ? "Inicia sesión" : "Regístrate"}
          </Link>
        </p>
        <button className="text-button full" disabled={busy} onClick={resend}>
          Reenviar confirmación
        </button>
        <div className="divider">O EXPLORA SIN TU CUENTA</div>
        <button
          className="secondary full"
          disabled={busy}
          onClick={() => {
            login("santi");
            navigate("/");
          }}
        >
          Entrar a la demostración
        </button>
        <p className="local-note">
          Cuentas con Supabase · Demostración local independiente.
        </p>
      </main>
    </div>
  );
}
