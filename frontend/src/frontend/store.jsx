import { useCallback, useEffect, useRef, useState } from "react";
import { StoreContext as Context } from "./useStore";
import { initialData } from "./datos";
import { canViewProfile } from "./reglas";
import { supabase } from "../api/supabase";
import { createAuthService, profileFromAuth } from "../api/authService";
import { createSocialService } from "../api/socialService";
import { createBackendClient } from "../api/backendClient";
import { createSyncGate } from "../api/syncGate";
import { watchActivity } from "../api/activityStream";

const authService = createAuthService(supabase);
const DEMO_KEY = "lookchat.frontend.v1";
const socialService = createSocialService(createBackendClient(supabase));
const emptyData = () => ({
  users: [],
  posts: [],
  messages: [],
  notifications: [],
  requests: [],
  reports: [],
});

// Recupera únicamente los datos de la demostración local.
function readData(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Object.keys(initialData).every((field) =>
      Array.isArray(value?.[field]),
    )
      ? value
      : structuredClone(initialData);
  } catch {
    return structuredClone(initialData);
  }
}

export function StoreProvider({ children }) {
  const [workspace, setWorkspace] = useState({
    data: structuredClone(initialData),
    key: DEMO_KEY,
    id: null,
    mode: "guest",
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [noticeState, setNoticeState] = useState({
    message: "",
    type: "success",
    id: 0,
  });
  const notice = noticeState.message;
  // Un identificador nuevo reinicia el tiempo incluso al repetir el mismo aviso.
  const setNotice = useCallback((message, type = "success") => {
    setNoticeState((previous) => ({ message, type, id: previous.id + 1 }));
  }, []);
  const dismissNotice = useCallback(() => setNotice(""), [setNotice]);
  const [dataError, setDataError] = useState("");
  const [dataLoading, setDataLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const current = useRef(workspace);
  current.current = workspace;
  const writing = useRef(false);
  const syncGate = useRef(createSyncGate());
  const { data, mode } = workspace;
  const me = data.users.find(
    (user) => user.id === workspace.id && !user.suspended,
  );

  // Sincroniza la identidad sin hacer solicitudes dentro del evento de autenticación.
  const acceptSession = useCallback((session) => {
    syncGate.current.invalidate();
    setWorkspace((previous) => {
      if (session?.user) {
        const key = `lookchat.frontend.supabase.${session.user.id}`;
        const next =
          key === previous.key ? structuredClone(previous.data) : emptyData();
        const existing = next.users.find((user) => user.id === session.user.id);
        const profile = {
          ...profileFromAuth(session.user, existing),
          ...existing,
          email: session.user.email || "",
          phone: session.user.phone || "",
        };
        next.users = [
          ...next.users.filter((user) => user.id !== profile.id),
          profile,
        ];
        sessionStorage.removeItem("lookchat.session");
        return { data: next, key, id: profile.id, mode: "supabase" };
      }
      const demoId = sessionStorage.getItem("lookchat.session");
      const demo = readData(DEMO_KEY);
      const allowed = initialData.users.some((user) => user.id === demoId);
      return {
        data: demo,
        key: DEMO_KEY,
        id: allowed ? demoId : null,
        mode: allowed ? "demo" : "guest",
      };
    });
    setAuthLoading(false);
  }, []);

  // Restaura la sesión existente y escucha renovaciones, confirmaciones y cierre de sesión.
  useEffect(() => {
    let active = true,
      eventReceived = false;
    let subscription;
    if (!supabase) {
      acceptSession(null);
      return;
    }
    subscription = authService.subscribe((_event, session) => {
      if (!active) return;
      eventReceived = true;
      acceptSession(session);
    });
    authService
      .restore()
      .then((result) => {
        if (active && !eventReceived) acceptSession(result?.session);
      })
      .catch((error) => {
        if (active && !eventReceived) {
          setNotice(error.message, "error");
          acceptSession(null);
        }
      });
    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [acceptSession, setNotice]);

  // Refresca actividad entre navegadores sin mezclarla con la demostración local.
  const refresh = useCallback(async () => {
    const identity = current.current;
    if (identity.mode !== "supabase" || writing.current) return;
    const ticket = syncGate.current.begin();
    try {
      const next = await socialService.load();
      if (current.current.id !== identity.id || writing.current || !syncGate.current.accepts(ticket)) return;
      const profile = identity.data.users.find((u) => u.id === identity.id);
      const own = next.users.find((u) => u.id === identity.id);
      if (own)
        Object.assign(own, {
          email: profile?.email || "",
          phone: profile?.phone || "",
        });
      setWorkspace((previous) =>
        previous.id === identity.id ? { ...previous, data: next } : previous,
      );
      setDataError("");
    } catch (error) {
      if (current.current.id === identity.id && syncGate.current.accepts(ticket)) setDataError(error.message);
    } finally {
      if (syncGate.current.accepts(ticket)) setDataLoading(false);
    }
  }, []);
  useEffect(() => {
    if (mode !== "supabase") {
      setDataError("");
      return;
    }
    setDataLoading(true);
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 5000);
    const focus = () => refresh();
    const stopActivity = watchActivity(supabase, focus);
    window.addEventListener("focus", focus);
    return () => {
      clearInterval(timer);
      stopActivity();
      window.removeEventListener("focus", focus);
    };
  }, [mode, workspace.id, refresh]);

  // Actualiza la vista inmediatamente; revierte si la transacción falla y reconcilia IDs con el servidor.
  async function update(transform) {
    if (writing.current) {
      setNotice("Espera a que termine la operación anterior.");
      return false;
    }
    const identity = current.current;
    const next = transform(structuredClone(identity.data));
    if (identity.mode === "supabase") {
      if (dataLoading || dataError) {
        setNotice("Espera a que se cargue tu cuenta.");
        return false;
      }
      writing.current = true;
      syncGate.current.invalidate();
      setSaving(true);
      const publish = (value) => {
        if (current.current.id !== identity.id) return;
        current.current = { ...current.current, data: value };
        setWorkspace((previous) => previous.id === identity.id ? { ...previous, data: value } : previous);
      };
      publish(next);
      let saved = false;
      try {
        await socialService.save(identity.data, next, identity.id);
        saved = true;
        const remote = await socialService.load();
        const own = remote.users.find((u) => u.id === identity.id);
        const old = identity.data.users.find((u) => u.id === identity.id);
        if (own) Object.assign(own, { email: old.email, phone: old.phone });
        publish(remote);
        setDataError("");
        return true;
      } catch (error) {
        if (!saved) publish(identity.data);
        setNotice(
          saved
            ? "El cambio se guardó, pero falta actualizar la vista. Se reintentará automáticamente."
            : error.message,
          "error",
        );
        return saved;
      } finally {
        writing.current = false;
        setSaving(false);
      }
    }
    try {
      localStorage.setItem(workspace.key, JSON.stringify(next));
      setWorkspace((previous) =>
        previous.key === workspace.key && previous.id === workspace.id
          ? { ...previous, data: next }
          : previous,
      );
      return true;
    } catch {
      setNotice(
        "No hay espacio local suficiente. Prueba con un archivo más pequeño.",
        "error",
      );
      return false;
    }
  }

  // El selector de prueba no puede sustituir una identidad autenticada ni concederle otro rol.
  function login(id) {
    if (mode === "supabase" || authLoading) return;
    if (!initialData.users.some((user) => user.id === id)) return;
    const demo = workspace.key === DEMO_KEY ? data : readData(DEMO_KEY);
    if (demo.users.find((user) => user.id === id)?.suspended) {
      setNotice("Este perfil de demostración está suspendido.");
      return;
    }
    sessionStorage.setItem("lookchat.session", id);
    setWorkspace({ data: demo, key: DEMO_KEY, id, mode: "demo" });
    setNotice("");
  }

  // Si falla el cierre remoto se conserva la sesión y se muestra el error.
  async function logout() {
    try {
      if (mode === "supabase") await authService.signOut();
      sessionStorage.removeItem("lookchat.session");
      acceptSession(null);
      setNotice("");
    } catch (error) {
      setNotice(error.message, "error");
    }
  }

  // Guarda los campos del perfil y su fotografía mediante el mismo contrato social.
  async function saveProfile(profile) {
    return update((draft) => {
      Object.assign(
        draft.users.find((user) => user.id === me.id),
        profile,
      );
      return draft;
    });
  }

  function notify(draft, to, text, postId = null) {
    if (to !== me.id)
      draft.notifications.unshift({
        id: crypto.randomUUID(),
        from: me.id,
        to,
        text,
        postId,
        read: false,
      });
  }
  function canSee(user) {
    return canViewProfile(me, user);
  }
  // Expresa el cambio de relación; Supabase decide si corresponde una solicitud privada.
  function follow(id) {
    return update((draft) => {
      const self = draft.users.find((user) => user.id === me.id),
        target = draft.users.find((user) => user.id === id);
      if (self.following.includes(id))
        self.following = self.following.filter((value) => value !== id);
      else if (target.private) {
        const existing = draft.requests.find(
          (request) => request.from === me.id && request.to === id,
        );
        if (existing)
          draft.requests = draft.requests.filter(
            (request) => request !== existing,
          );
        else {
          draft.requests.push({ from: me.id, to: id });
          notify(draft, id, "solicitó seguirte.");
        }
      } else {
        self.following.push(id);
        notify(draft, id, "comenzó a seguirte.");
      }
      return draft;
    });
  }
  return (
    <Context.Provider
      value={{
        data,
        me,
        mode,
        authLoading,
        dataLoading,
        dataError,
        refresh,
        saving,
        authService,
        acceptSession,
        saveProfile,
        update,
        login,
        logout,
        notice,
        noticeState,
        dismissNotice,
        setNotice,
        notify,
        canSee,
        follow,
      }}
    >
      {children}
    </Context.Provider>
  );
}

