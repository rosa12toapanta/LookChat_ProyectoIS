import { lazy, Suspense, useEffect, useState } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { StoreProvider } from "./frontend/store";
import { useStore } from "./frontend/useStore";
import Auth from "./frontend/Auth";
import { Create, Detail, Feed, Profile, Search } from "./frontend/Pages";
// Estas pantallas se cargan al abrirlas para reducir el peso inicial del login y del muro.
const Admin = lazy(() =>
  import("./frontend/AccountPages").then((module) => ({
    default: module.Admin,
  })),
);
const Messages = lazy(() =>
  import("./frontend/AccountPages").then((module) => ({
    default: module.Messages,
  })),
);
const Notifications = lazy(() =>
  import("./frontend/AccountPages").then((module) => ({
    default: module.Notifications,
  })),
);
const Settings = lazy(() =>
  import("./frontend/AccountPages").then((module) => ({
    default: module.Settings,
  })),
);
import { Avatar, Modal } from "./frontend/UI";
import Icon from "./frontend/Icon";
import Notice from "./frontend/Notice";
import { isMessageNotice } from "./frontend/notificationRules";
import "./App.css";
import "./appearance.css";
import "./layout-refinements.css";
// El diseño compartido mantiene navegación, anuncios y sesión coherentes en todas las páginas.
function Layout() {
  const {
      me,
      data,
      mode,
      authLoading,
      dataLoading,
      dataError,
      refresh,
      logout,
      login,
      notice,
      noticeState,
      dismissNotice,
    } = useStore(),
    [switcher, setSwitcher] = useState(false);
  const [menuPinned, setMenuPinned] = useState(false);
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  if (authLoading) return <SessionLoading />;
  if (!me) return <Navigate to="/iniciar-sesion" replace />;
  if (dataLoading) return <SessionLoading />;
  if (dataError)
    return (
      <section className="panel" style={{ margin: "10vh auto", maxWidth: 560 }}>
        <h1>No pudimos cargar tu cuenta</h1>
        <p role="alert">{dataError}</p>
        <div className="button-row">
          <button className="primary" onClick={refresh}>
            Reintentar
          </button>
          <button className="secondary" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </section>
    );
  const unread = data.notifications.filter(
    (n) => n.to === me.id && !n.read && !me.blocked.includes(n.from) && !isMessageNotice(n),
  ).length;
  const unreadMessages = data.notifications.filter(n => n.to === me.id && !n.read && isMessageNotice(n) && !me.blocked.includes(n.from)).length;
  const nav = [
    ["/", "home", "Inicio"],
    ["/buscar", "search", "Buscar"],
    ["/explorar", "explore", "Explorar"],
    ["/mensajes", "send", "Mensajes"],
    ["/notificaciones", "heart", "Notificaciones"],
    ["/guardados", "save", "Guardados"],
    [`/perfil/${me.username}`, "user", "Mi perfil"],
  ];
  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <aside className={`sidebar ${menuPinned ? "sidebar-pinned" : ""}`}>
        <Link to="/" className="wordmark">
          lookchat<span>.</span>
        </Link>
        <span className="sidebar-caption">COMPARTE TU MUNDO</span>
        <button
          className="sidebar-toggle icon-button"
          aria-label={
            menuPinned ? "Dejar de fijar menú" : "Mantener menú abierto"
          }
          aria-pressed={menuPinned}
          onClick={() => setMenuPinned(!menuPinned)}
        >
          <Icon name="more" />
        </button>
        <nav aria-label="Navegación principal">
          {nav.map(([path, icon, label]) => (
            <NavLink key={path} to={path} end={path === "/"} aria-label={label}>
              <Icon name={icon} />
              <span>{label}</span>
              {path === "/notificaciones" && unread > 0 && (
                <b className="badge">{unread}</b>
              )}
              {path === "/mensajes" && unreadMessages > 0 && <b className="badge">{unreadMessages}</b>}
            </NavLink>
          ))}
          <NavLink
            to="/crear"
            className="create-nav"
            aria-label="Crear publicación"
          >
            <Icon name="plus" />
            <span>Crear publicación</span>
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          {me.role === "admin" && (
            <NavLink to="/administracion" aria-label="Administración">
              <Icon name="shield" />
              <span>Administración</span>
            </NavLink>
          )}
          <NavLink to="/configuracion" aria-label="Configuración">
            <Icon name="settings" />
            <span>Configuración</span>
          </NavLink>
          <button
            className="session-user"
            aria-label={`Cuenta de ${me.username}`}
            onClick={() => setSwitcher(true)}
          >
            <Avatar user={me} />
            <span>
              <strong>{me.username}</strong>
              <small>
                {mode === "supabase"
                  ? "Cuenta conectada"
                  : "Cambiar perfil de prueba"}
              </small>
            </span>
            <Icon name="more" size={18} />
          </button>
          <button
            className="logout-button"
            onClick={logout}
            aria-label="Cerrar sesión"
          >
            <Icon name="logout" size={18} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>
      <header className="mobile-header">
        <Link to="/" className="wordmark">
          lookchat<span>.</span>
        </Link>
        <Link to="/explorar" aria-label="Explorar">
          <Icon name="explore" />
        </Link>
        <Link to="/configuracion" aria-label="Configuración">
          <Icon name="settings" />
        </Link>
        <button
          className="icon-button"
          aria-label="Cambiar perfil"
          onClick={() => setSwitcher(true)}
        >
          <Avatar user={me} />
        </button>
      </header>
      <main id="contenido" className={`main-content ${location.pathname === '/mensajes' ? 'messages-content' : ''}`} tabIndex={-1}>
        <Suspense
          fallback={
            <div className="empty" role="status">
              Cargando…
            </div>
          }
        >
          <Outlet key={me.id} />
        </Suspense>
      </main>
      {notice && (
        <Notice
          key={noticeState.id}
          message={notice}
          type={noticeState.type}
          dismiss={dismissNotice}
        />
      )}
      {switcher && (
        <Modal
          title={mode === "supabase" ? "Tu cuenta" : "Perfiles de demostración"}
          close={() => setSwitcher(false)}
        >
          <p className="muted">
            {mode === "supabase"
              ? "Tu sesión está activa. Para probar los perfiles ficticios, cierra sesión y entra a la demostración."
              : "Cambia de perfil para probar mensajes, solicitudes y moderación. Esto no es autenticación real."}
          </p>
          <div className="button-row">
            <Link
              className="secondary small"
              to="/guardados"
              onClick={() => setSwitcher(false)}
            >
              Guardados
            </Link>
            {me.role === "admin" && (
              <Link
                className="secondary small"
                to="/administracion"
                onClick={() => setSwitcher(false)}
              >
                Administración
              </Link>
            )}
            <button
              className="secondary small"
              onClick={() => {
                setSwitcher(false);
                logout();
              }}
            >
              Cerrar sesión
            </button>
          </div>
          {mode === "demo" && (
            <div className="stack">
              {data.users
                .filter((u) => !u.password && !u.suspended)
                .map((u) => (
                  <button
                    key={u.id}
                    className="person-row switch-profile"
                    onClick={() => {
                      login(u.id);
                      setSwitcher(false);
                    }}
                  >
                    <Avatar user={u} />
                    <span>
                      <strong>{u.name}</strong>
                      <small>
                        {u.role === "admin"
                          ? "Administrador · gestionar comunidad"
                          : `@${u.username}`}
                      </small>
                    </span>
                    <Icon name="arrow" size={18} />
                  </button>
                ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
// Evita volver al formulario si ya existe una sesión activa.
function AuthRoute({ register }) {
  const { me, authLoading } = useStore();
  if (authLoading) return <SessionLoading />;
  return me ? (
    <Navigate to="/" replace />
  ) : (
    <Auth key={String(register)} register={register} />
  );
}
// Evita redirigir al login mientras Supabase restaura la sesión persistida.
function SessionLoading() {
  return (
    <div className="session-loading" role="status">
      Conectando con tu cuenta…
    </div>
  );
}
// Declara las rutas públicas y las pantallas que requieren una sesión local.
export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/iniciar-sesion" element={<AuthRoute />} />
          <Route path="/registrarse" element={<AuthRoute register />} />
          <Route element={<Layout />}>
            <Route index element={<Feed />} />
            <Route path="buscar" element={<Search key="buscar" />} />
            <Route
              path="explorar"
              element={<Search key="explorar" explore />}
            />
            <Route
              path="guardados"
              element={<Search key="guardados" saved />}
            />
            <Route path="crear" element={<Create />} />
            <Route path="perfil/:username" element={<Profile />} />
            <Route path="publicacion/:id" element={<Detail />} />
            <Route path="mensajes" element={<Messages />} />
            <Route path="notificaciones" element={<Notifications />} />
            <Route path="configuracion" element={<Settings />} />
            <Route path="administracion" element={<Admin />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}


