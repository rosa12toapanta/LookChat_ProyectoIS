import { parseContact } from "./contact.js";
/** Traduce fallos conocidos del proveedor sin mostrar tokens ni detalles de solicitudes. */
export function authError(error) {
  const message = error?.message || "";
  const code = error?.code || "";
  if (
    code === "phone_provider_disabled" ||
    /phone.*(disabled|not enabled)|unsupported phone/i.test(message)
  )
    return "El acceso por celular aún no está habilitado en Supabase. Por ahora puedes utilizar tu correo electrónico.";
  if (
    code === "sms_send_failed" ||
    /sms.*(fail|error)|error sending.*sms/i.test(message)
  )
    return "No se pudo enviar el SMS. Revisa el número o utiliza tu correo electrónico.";
  if (code === "otp_expired" || /token.*expired|invalid.*token/i.test(message))
    return "El código no es válido o ya venció. Solicita uno nuevo.";
  if (
    code === "invalid_credentials" ||
    /Invalid login credentials/i.test(message)
  )
    return "Correo o contraseña incorrectos.";
  if (code === "email_not_confirmed" || /Email not confirmed/i.test(message))
    return "Confirma tu correo antes de iniciar sesión. Puedes reenviar el enlace abajo.";
  if (/already registered|already been registered/i.test(message))
    return "Este correo ya está registrado. Inicia sesión con tu cuenta.";
  if (/rate.limit|too many|security purposes/i.test(message + code))
    return "Demasiados intentos. Espera unos minutos antes de volver a intentar.";
  if (/fetch|network|timeout/i.test(message))
    return "No se pudo conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.";
  return "No se pudo completar la operación con Supabase. Inténtalo de nuevo.";
}

/** Adapta la identidad de Supabase al frontend; los roles nunca salen de user_metadata. */
export function profileFromAuth(user, previous = {}) {
  const meta = user.user_metadata || {};
  return {
    ...previous,
    id: user.id,
    username:
      meta.nombre_usuario ||
      previous.username ||
      `usuario_${user.id.slice(0, 8)}`,
    name: meta.nombre_completo || previous.name || "Mi perfil",
    email: user.email || "",
    phone: user.phone || "",
    birth: meta.fecha_nacimiento || previous.birth || "",
    bio: meta.biografia ?? previous.bio ?? "",
    avatar: previous.avatar || "",
    private: previous.private ?? false,
    role: user.app_metadata?.role === "admin" ? "admin" : "user",
    following: previous.following || [],
    blocked: previous.blocked || [],
    source: "supabase",
  };
}

/** Aísla el SDK para reemplazar después estas operaciones por endpoints del backend. */
export function createAuthService(client) {
  function auth() {
    if (!client)
      throw new Error(
        "Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.",
      );
    return client.auth;
  }
  async function result(operation) {
    try {
      const { data, error } = await operation();
      if (error) throw new Error(authError(error));
      return data;
    } catch (error) {
      if (error instanceof TypeError) throw new Error(authError(error));
      throw error;
    }
  }
  return {
    // Recupera los tokens y la sesión que administra el SDK existente.
    restore: () => result(() => auth().getSession()),
    // No se ejecutan llamadas asíncronas dentro del callback de eventos del SDK.
    subscribe: (callback) =>
      auth().onAuthStateChange(callback).data.subscription,
    signIn: (contact, password) =>
      result(() =>
        auth().signInWithPassword({ ...parseContact(contact), password }),
      ),
    // Mantiene los nombres de metadata usados en el registro anterior y añade la fecha.
    signUp: (form) =>
      result(() =>
        auth().signUp({
          ...parseContact(form.contact ?? form.email),
          password: form.password,
          options: {
            data: {
              nombre_usuario: form.username.toLowerCase(),
              nombre_completo: form.name.trim(),
              fecha_nacimiento: form.birth,
            },
          },
        }),
      ),
    // Cierra este navegador sin desconectar la cuenta en otros dispositivos.
    signOut: () => result(() => auth().signOut({ scope: "local" })),
    resend: (value) =>
      result(() => {
        const contact = parseContact(value);
        return auth().resend({
          type: contact.phone ? "sms" : "signup",
          ...contact,
        });
      }),
    verifyPhone: (phone, token) =>
      result(() =>
        auth().verifyOtp({ ...parseContact(phone), token, type: "sms" }),
      ),
    // Asocia un contacto a la sesión actual; nunca crea una segunda cuenta.
    updateContact: (value) =>
      result(() => auth().updateUser(parseContact(value))),
    resendContact: (value) =>
      result(() => {
        const contact = parseContact(value);
        return auth().resend({
          ...contact,
          type: contact.phone ? "phone_change" : "email_change",
        });
      }),
    verifyContact: (value, token) =>
      result(() => {
        const contact = parseContact(value);
        return auth().verifyOtp({
          ...contact,
          token,
          type: contact.phone ? "phone_change" : "email_change",
        });
      }),
    currentUser: () => result(() => auth().getUser()),
    // Los medios y permisos sociales se conectarán al backend; no se almacenan en el JWT.
    updateProfile: (profile) =>
      result(() =>
        auth().updateUser({
          data: {
            nombre_completo: profile.name,
            nombre_usuario: profile.username,
            biografia: profile.bio,
            fecha_nacimiento: profile.birth,
          },
        }),
      ),
  };
}
