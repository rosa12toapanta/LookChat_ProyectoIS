import test from "node:test";
import assert from "node:assert/strict";
import { createAuthService, profileFromAuth } from "../src/api/authService.js";

// Dobles del SDK: verifican el contrato sin crear cuentas o enviar correos reales.
function fixture(responses = {}) {
  const calls = [];
  const auth = Object.fromEntries(
    [
      "getSession",
      "signInWithPassword",
      "signUp",
      "signOut",
      "resend",
      "updateUser",
    ].map((method) => [
      method,
      async (argument) => {
        calls.push({ method, argument });
        return responses[method] || { data: {}, error: null };
      },
    ]),
  );
  return { service: createAuthService({ auth }), calls, auth };
}

test("Supabase: el login usa las credenciales existentes sin una contraseña local ni mínimo nuevo", async () => {
  const session = {
    user: { id: "real-user" },
    access_token: "fake-test-token",
  };
  const { service, calls } = fixture({
    signInWithPassword: { data: { session }, error: null },
  });
  assert.equal(
    (await service.signIn("  USER@EXAMPLE.TEST ", "123456")).session,
    session,
  );
  assert.deepEqual(calls[0], {
    method: "signInWithPassword",
    argument: { email: "user@example.test", password: "123456" },
  });
});

test("Supabase: el registro guarda nombre, usuario y fecha de nacimiento en metadata", async () => {
  const { service, calls } = fixture({
    signUp: { data: { session: null, user: { id: "pending" } }, error: null },
  });
  const result = await service.signUp({
    name: " Ana Pérez ",
    username: "ANA",
    email: "ANA@example.test",
    birth: "2001-03-04",
    password: "OnlyForTest123",
  });
  assert.equal(
    result.session,
    null,
    "No inicia sesión antes de confirmar el correo",
  );
  assert.deepEqual(calls[0].argument.options.data, {
    nombre_usuario: "ana",
    nombre_completo: "Ana Pérez",
    fecha_nacimiento: "2001-03-04",
  });
});

test("Supabase: cierre local y reenvío de confirmación utilizan el SDK", async () => {
  const { service, calls } = fixture();
  await service.signOut();
  await service.resend(" TEST@example.test ");
  assert.deepEqual(calls, [
    { method: "signOut", argument: { scope: "local" } },
    {
      method: "resend",
      argument: { type: "signup", email: "test@example.test" },
    },
  ]);
});

test("Supabase: actualización de perfil no introduce roles ni medios en user_metadata", async () => {
  const { service, calls } = fixture();
  await service.updateProfile({
    name: "Ana",
    username: "ana",
    bio: "Hola",
    birth: "2000-01-01",
    avatar: "data:image/png;base64,test",
    role: "admin",
  });
  assert.deepEqual(calls[0].argument, {
    data: {
      nombre_completo: "Ana",
      nombre_usuario: "ana",
      biografia: "Hola",
      fecha_nacimiento: "2000-01-01",
    },
  });
});

test("Supabase: error de credenciales y correo no confirmado se muestran en español", async () => {
  const first = fixture({
    signInWithPassword: { data: null, error: { code: "invalid_credentials" } },
  });
  await assert.rejects(
    first.service.signIn("a@example.test", "invalid"),
    /Correo o contraseña incorrectos/,
  );
  const second = fixture({
    signInWithPassword: { data: null, error: { code: "email_not_confirmed" } },
  });
  await assert.rejects(
    second.service.signIn("a@example.test", "invalid"),
    /Confirma tu correo/,
  );
});

test("Supabase: no oculta errores de red ni una configuración ausente", async () => {
  await assert.rejects(createAuthService(null).restore(), /Falta configurar/);
  const service = createAuthService({
    auth: {
      getSession: async () => {
        throw new TypeError("Failed to fetch");
      },
    },
  });
  await assert.rejects(service.restore(), /No se pudo conectar/);
});

test("Supabase: restaura sesión y expone la suscripción para limpiarla al desmontar", async () => {
  const { service, auth } = fixture({
    getSession: { data: { session: { user: { id: "u1" } } }, error: null },
  });
  const subscription = { unsubscribe() {} };
  let storedCallback;
  auth.onAuthStateChange = (callback) => {
    storedCallback = callback;
    return { data: { subscription } };
  };
  const listener = () => {};
  assert.equal(service.subscribe(listener), subscription);
  assert.equal(storedCallback, listener);
  assert.equal((await service.restore()).session.user.id, "u1");
});

test("Perfil: conserva cuenta antigua sin fecha y nunca acepta el rol de user_metadata", () => {
  const mapped = profileFromAuth(
    {
      id: "real-user",
      email: "old@example.test",
      user_metadata: {
        nombre_usuario: "anterior",
        nombre_completo: "Cuenta anterior",
        role: "admin",
      },
    },
    { following: ["santi"], avatar: "local-photo", role: "admin" },
  );
  assert.equal(mapped.username, "anterior");
  assert.equal(mapped.birth, "");
  assert.equal(mapped.role, "user");
  assert.equal(mapped.source, "supabase");
  assert.deepEqual(mapped.following, ["santi"]);
});

test("Perfil: respeta la fecha remota y solo el rol gestionado en app_metadata", () => {
  const mapped = profileFromAuth({
    id: "u1",
    user_metadata: { fecha_nacimiento: "2001-02-03" },
    app_metadata: { role: "admin" },
  });
  assert.equal(mapped.birth, "2001-02-03");
  assert.equal(mapped.role, "admin");
});

test("Supabase: celular usa phone en registro y login sin alterar metadata", async () => {
  const { service, calls } = fixture();
  await service.signUp({
    contact: "+593 99 123 4567",
    name: "Ana",
    username: "ana",
    birth: "2000-01-01",
    password: "OnlyForTest123",
  });
  await service.signIn("+593 99 123 4567", "OnlyForTest123");
  assert.equal(calls[0].argument.phone, "+593991234567");
  assert.equal(calls[0].argument.email, undefined);
  assert.equal(calls[0].argument.options.data.fecha_nacimiento, "2000-01-01");
  assert.deepEqual(calls[1].argument, {
    phone: "+593991234567",
    password: "OnlyForTest123",
  });
});
test("Supabase: reenvío y verificación del celular utilizan SMS", async () => {
  const { service, calls, auth } = fixture();
  auth.verifyOtp = async (argument) => {
    calls.push({ method: "verifyOtp", argument });
    return { data: { session: { user: { id: "phone-user" } } }, error: null };
  };
  await service.resend("+593991234567");
  const result = await service.verifyPhone("+593991234567", "123456");
  assert.deepEqual(calls[0].argument, { type: "sms", phone: "+593991234567" });
  assert.deepEqual(calls[1].argument, {
    type: "sms",
    phone: "+593991234567",
    token: "123456",
  });
  assert.equal(result.session.user.id, "phone-user");
});
