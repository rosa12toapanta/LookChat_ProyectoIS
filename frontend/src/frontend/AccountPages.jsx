import ContactSettings from "./ContactSettings";
import MessageActions from "./MessageActions";
import { isMessageNotice, noticeMatches } from "./notificationRules";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useStore } from "./useStore";
import { Avatar, Empty, Modal } from "./UI";
import { readFile } from "./media";
import Icon from "./Icon";
import { useAppearance } from "./useAppearance";
import { ageAt } from "./reglas";
// Presenta contactos permitidos y el historial de la conversación seleccionada.
export function Messages() {
  const { data, me, update, notify, saving, mode } = useStore(),
    [params, setParams] = useSearchParams(),
    [search, setSearch] = useState("");
  const [reply, setReply] = useState(null);
  const [draft, setDraft] = useState('');
  const reading = useRef('');
  const end = useRef(null),
    id = params.get("usuario");
  const nearBottom = useRef(true);
  const previousChat = useRef(null);
  const people = data.users.filter(
    (u) =>
      u.id !== me.id &&
      !u.suspended &&
      !me.blocked.includes(u.id) &&
      !u.blocked.includes(me.id) &&
      u.username.includes(search.toLowerCase()),
  );
  const user =
    people.find((u) => u.id === id) ||
    data.users.find(
      (u) =>
        u.id === id &&
        !u.suspended &&
        !me.blocked.includes(u.id) &&
        !u.blocked.includes(me.id),
    );
  const messages = data.messages.filter(
    (m) =>
      (m.from === me.id && m.to === id) || (m.from === id && m.to === me.id),
  );
  useEffect(() => {
    // Desplaza el historial, nunca la página que contiene cabecera y compositor.
    const history = end.current?.parentElement;
    if (history && (previousChat.current !== id || nearBottom.current)) history.scrollTop = history.scrollHeight;
    previousChat.current = id;
  }, [id, data.messages.length]);
  const unreadIds = data.notifications.filter(n => n.to === me.id && n.from === id && !n.read && isMessageNotice(n)).map(n => n.id).join(',');
  useEffect(() => {
    if (!unreadIds || saving || !user || document.hidden || reading.current === unreadIds) return;
    reading.current = unreadIds;
    update(d => { d.notifications.filter(n => unreadIds.split(',').includes(n.id)).slice(0,100).forEach(n => { n.read=true; }); return d; });
  }, [unreadIds, saving, id, user, update]);
  useEffect(() => { setReply(null); setDraft(''); }, [id]);
  // Guarda el mensaje y limpia el borrador solo cuando se confirma la operación.
  async function send(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const text = draft.trim();
    if (!text || !user) return;
    nearBottom.current = true;
    if (
      await update((d) => {
        d.messages.push({
          id: crypto.randomUUID(),
          from: me.id,
          to: id,
          text,
          date: new Date().toISOString(),
          replyTo: reply?.id || null,
        });
        notify(d, id, "te envió un mensaje.");
        return d;
      })
    )
      { form.reset(); setDraft(''); setReply(null); }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            LAS BUENAS CONVERSACIONES EMPIEZAN AQUÍ
          </span>
          <h1>
            Mensajes<span>.</span>
          </h1>
        </div>
      </div>
      <div className="messenger">
        <aside>
          <h3>Tus conversaciones</h3>
          <input
            aria-label="Buscar conversación"
            placeholder="Buscar o iniciar conversación"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {people.map((u) => {
            const last = data.messages
              .filter(
                (m) =>
                  (m.from === me.id && m.to === u.id) ||
                  (m.from === u.id && m.to === me.id),
              )
              .at(-1);
            return (
              <button
                key={u.id}
                className={`conversation ${u.id === id ? "active" : ""}`}
                aria-label={`Conversación con ${u.username}`}
                onClick={() => setParams({ usuario: u.id })}
              >
                <Avatar user={u} />
                <span>
                  <strong>{u.username}</strong>
                  <small>{last?.text || "Inicia una conversación"}</small>
                </span>
              </button>
            );
          })}
        </aside>
        <section className="chat-panel">
          {user ? (
            <>
              <header>
                <Link className="person" to={`/perfil/${user.username}`}>
                  <Avatar user={user} />
                  <span>
                    <strong>{user.name}</strong>
                    <small>@{user.username}</small>
                  </span>
                </Link>
              </header>
              <div className="message-list" onScroll={e => { const el=e.currentTarget; nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight < 80; }}>
                {mode === 'demo' && <p className="chat-note">
                  Mensajes de demostración guardados en este navegador.
                </p>}
                {messages.some(m => m.pinned && !m.unsent) && <details className="pinned-messages"><summary>Mensajes fijados</summary>{messages.filter(m => m.pinned && !m.unsent).map(m => <a key={m.id} href={`#message-${m.id}`}>{m.text}</a>)}</details>}
                {messages.map((m) => (
                  <div className={`message-row ${m.from === me.id ? 'own-row' : ''}`} key={m.id}>
                  <div
                    key={m.id}
                    id={`message-${m.id}`}
                    className={`bubble ${m.from === me.id ? "mine" : ""}`}
                  >
                    {m.replyTo && <blockquote>{messages.find(x => x.id === m.replyTo)?.unsent ? 'Mensaje anulado' : messages.find(x => x.id === m.replyTo)?.text || 'Mensaje no disponible'}</blockquote>}
                    {m.pinned && <small>Fijado</small>}
                    <p>{m.unsent ? 'Mensaje anulado' : m.text}</p>
                    {m.postId && (
                      <Link to={`/publicacion/${m.postId}`}>
                        Ver publicación compartida →
                      </Link>
                    )}
                    <small>
                      {new Date(m.date).toLocaleTimeString("es", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </small>
                    <MessageActions message={m} onReply={setReply} />
                  </div>
                  </div>
                ))}
                {!messages.length && (
                  <Empty
                    title="Di hola"
                    text="Este puede ser el comienzo de una buena conversación."
                  />
                )}
                <div ref={end} />
              </div>
              {reply && <div className="reply-preview">Respondiendo: {reply.text}<button type="button" aria-label="Cancelar respuesta" onClick={() => setReply(null)}>×</button></div>}
              <form className="message-form" onSubmit={send} autoComplete="off">
                <textarea
                  aria-label="Escribe un mensaje"
                  name="message"
                  autoComplete="off"
                  rows={1}
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={e => { if(e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if(!saving) e.currentTarget.form.requestSubmit(); } }}
                  placeholder="Escribe un mensaje…"
                  required
                  maxLength={2000}
                />
                <button className="primary" aria-label="Enviar mensaje" disabled={saving || !draft.trim()}>
                  <Icon name="send" size={20} />
                </button>
              </form>
            </>
          ) : (
            <Empty
              title="Tus personas, más cerca"
              text="Elige una conversación o busca a alguien para empezar."
            />
          )}
        </section>
      </div>
    </>
  );
}
// Lista actividad personal y permite gestionar solicitudes de seguimiento.
export function Notifications() {
  const { data, me, update } = useStore();
  const [filter, setFilter] = useState('Todas');
  const items = data.notifications.filter(
    (n) =>
      n.to === me.id &&
      noticeMatches(n, filter, me) &&
      !me.blocked.includes(n.from) &&
      !data.users.find((u) => u.id === n.from)?.blocked.includes(me.id),
  );
  // Acepta o rechaza una solicitud, manteniendo la relación y el aviso sincronizados.
  function request(from, accept) {
    update((d) => {
      d.requests = d.requests.filter(
        (r) => !(r.from === from && r.to === me.id),
      );
      if (accept) {
        const u = d.users.find((u) => u.id === from);
        if (!u.following.includes(me.id)) u.following.push(me.id);
        d.notifications.unshift({
          id: crypto.randomUUID(),
          from: me.id,
          to: from,
          text: "aceptó tu solicitud de seguimiento.",
          read: false,
        });
      }
      return d;
    });
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">AL DÍA CON TU COMUNIDAD</span>
          <h1>
            Notificaciones<span>.</span>
          </h1>
        </div>
        <button
          className="secondary small"
          onClick={() =>
            update((d) => {
              d.notifications
                .filter((n) => n.to === me.id && !isMessageNotice(n))
                .slice(0,100)
                .forEach((n) => {
                  n.read = true;
                });
              return d;
            })
          }
        >
          Marcar todo como leído
        </button>
      </div>
      <div className="notification-filters">{['Todas','Personas que sigues','Comentarios','Seguidores','Etiquetas y menciones'].map(label => <button type="button" key={label} className={filter === label ? 'primary small' : 'secondary small'} aria-pressed={filter === label} onClick={() => setFilter(label)}>{label}</button>)}</div>
      <div className="notification-list">
        {data.requests
          .filter((r) => r.to === me.id && ['Todas','Seguidores'].includes(filter))
          .map((r) => {
            const u = data.users.find((u) => u.id === r.from);
            return (
              <div className="notification" key={r.from}>
                <Avatar user={u} />
                <p>
                  <strong>{u.username}</strong> quiere seguirte.
                </p>
                <button
                  className="primary small"
                  onClick={() => request(r.from, true)}
                >
                  Aceptar
                </button>
                <button
                  className="secondary small"
                  onClick={() => request(r.from, false)}
                >
                  Rechazar
                </button>
              </div>
            );
          })}
        {items.map((n) => {
          const u = data.users.find((u) => u.id === n.from);
          return (
            <Link
              to={
                n.postId
                  ? `/publicacion/${n.postId}`
                  : n.text.includes("mensaje")
                    ? `/mensajes?usuario=${n.from}`
                    : `/perfil/${u?.username}`
              }
              className={`notification ${n.read ? "" : "unread"}`}
              key={n.id}
              onClick={() =>
                update((d) => {
                  d.notifications.find((x) => x.id === n.id).read = true;
                  return d;
                })
              }
            >
              <Avatar user={u} />
              <p>
                <strong>{u?.username}</strong> {n.text}
              </p>
              {!n.read && <span className="dot" />}
              <Icon name="arrow" size={18} />
            </Link>
          );
        })}
        {!items.length && (
          <Empty
            title="Todo está tranquilo"
            text="Las reacciones, comentarios y nuevos seguidores aparecerán aquí."
          />
        )}
      </div>
    </>
  );
}
// Edita datos públicos y administra privacidad y usuarios bloqueados.
export function Settings() {
  const { theme, setTheme } = useAppearance();
  const { me, data, mode, update, saveProfile, setNotice } = useStore(),
    [avatar, setAvatar] = useState(me.avatar),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  // Valida la imagen del avatar y actualiza su previsualización.
  async function upload(e) {
    setBusy(true);
    try {
      const result = await readFile(e.target.files[0], 0.5);
      if (result.type !== "image")
        throw new Error("La foto de perfil debe ser una imagen.");
      setAvatar(result.media);
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  // Valida campos y unicidad del usuario antes de persistir el perfil.
  async function save(e) {
    e.preventDefault();
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (!f.name.trim()) {
      setError("Escribe tu nombre.");
      return;
    }
    if (
      data.users.some(
        (user) =>
          user.id !== me.id && user.username === f.username.toLowerCase(),
      )
    ) {
      setError("Este nombre de usuario ya está ocupado.");
      return;
    }
    const age = ageAt(f.birth);
    if (!Number.isFinite(age) || age < 13 || age > 120) {
      setError("Revisa tu fecha de nacimiento. Debes tener al menos 13 años.");
      return;
    }
    setBusy(true);
    try {
      if (
        await saveProfile({
          name: f.name.trim(),
          username: f.username.toLowerCase(),
          bio: f.bio.trim(),
          birth: f.birth,
          avatar,
        })
      ) {
        setNotice(
          mode === "supabase"
            ? "Tu perfil y fotografía se guardaron en Supabase."
            : "Tu perfil de prueba se actualizó correctamente.",
        );
      }
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  // Al volver pública una cuenta, aprueba las solicitudes pendientes de seguimiento.
  async function privacy(value) {
    const ok = await update((d) => {
      d.users.find((u) => u.id === me.id).private = value;
      if (!value) {
        d.requests
          .filter((r) => r.to === me.id)
          .forEach((r) => {
            const u = d.users.find((u) => u.id === r.from);
            if (!u.following.includes(me.id)) u.following.push(me.id);
          });
        d.requests = d.requests.filter((r) => r.to !== me.id);
      }
      return d;
    });
    if (!ok) return;
    setNotice(
      value ? "Tu cuenta ahora es privada." : "Tu cuenta ahora es pública.",
    );
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">A TU MANERA</span>
          <h1>
            Configuración<span>.</span>
          </h1>
          <p className="muted">Tu perfil, tu privacidad y tu experiencia.</p>
        </div>
      </div>
      <div className="settings-layout">
        <form className="panel" onSubmit={save}>
          <h2>Editar perfil</h2>
          <div className="person-row">
            <Avatar user={{ ...me, avatar }} size="large" />
            <label className="file-button secondary">
              Cambiar foto
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={upload}
              />
            </label>
            <button
              type="button"
              className="text-button muted"
              onClick={() => setAvatar("")}
            >
              Quitar
            </button>
          </div>
          <small>Foto de perfil: máximo 500 KB.</small>
          <label>
            Nombre completo
            <input name="name" defaultValue={me.name} required maxLength={60} />
          </label>
          <label>
            Nombre de usuario
            <input
              name="username"
              defaultValue={me.username}
              pattern="[a-zA-Z0-9._]{3,30}"
              title="3 a 30 letras, números, puntos o guiones bajos"
              required
            />
          </label>
          <label>
            Biografía
            <textarea
              name="bio"
              defaultValue={me.bio}
              maxLength={150}
              rows={4}
            />
          </label>
          <ContactSettings />
          <label>
            Fecha de nacimiento
            <input
              type="date"
              name="birth"
              defaultValue={me.birth}
              max={new Date().toISOString().slice(0, 10)}
              required
            />
            <small>
              Dato privado. Se guarda con tu cuenta de Supabase al actualizar el
              perfil.
            </small>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Guardando…" : "Guardar cambios"}
          </button>
        </form>
        <div>
          <section className="panel">
            <h2>Apariencia</h2>
            <p className="muted appearance-description">
              Elige cómo quieres ver LookChat. Tu preferencia se guarda en este
              navegador.
            </p>
            <fieldset className="theme-options">
              <legend className="sr-only">Tema de la aplicación</legend>
              {[
                ["light", "Claro", "Tu diseño de siempre"],
                ["dark", "Oscuro", "Más cómodo de noche"],
                ["system", "Automático", "Usar el tema del equipo"],
              ].map(([value, title, description]) => (
                <label
                  className={`theme-option ${theme === value ? "is-selected" : ""}`}
                  key={value}
                >
                  <input
                    type="radio"
                    name="appearance"
                    value={value}
                    checked={theme === value}
                    onChange={() => {
                      const saved = setTheme(value);
                      setNotice(
                        saved
                          ? `Apariencia: ${title.toLowerCase()}.`
                          : "Tema aplicado. El navegador no permite guardar esta preferencia.",
                      );
                    }}
                  />
                  <span
                    className={`theme-preview theme-preview-${value}`}
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                    <i />
                  </span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </label>
              ))}
            </fieldset>
          </section>
          <section className="panel">
            <h2>Privacidad</h2>
            <label className="toggle-row">
              <span>
                <strong>Cuenta privada</strong>
                <small>
                  Solo los seguidores aprobados podrán ver tus publicaciones.
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={me.private}
                onChange={(e) => privacy(e.target.checked)}
              />
            </label>
          </section>
          <section className="panel">
            <h2>Usuarios bloqueados</h2>
            {me.blocked.length ? (
              me.blocked.map((id) => {
                const u = data.users.find((u) => u.id === id);
                return (
                  <div className="person-row" key={id}>
                    <Avatar user={u} />
                    <strong>{u.username}</strong>
                    <button
                      className="secondary small"
                      onClick={() =>
                        update((d) => {
                          d.users.find((u) => u.id === me.id).blocked =
                            me.blocked.filter((x) => x !== id);
                          return d;
                        })
                      }
                    >
                      Desbloquear
                    </button>
                  </div>
                );
              })
            ) : (
              <p className="muted">No has bloqueado a nadie.</p>
            )}
          </section>
          <section className="panel local-panel">
            <h3>Acerca de esta versión</h3>
            <p>
              Las cuentas reales guardan sus publicaciones, mensajes, fotos y
              relaciones en Supabase. La demostración utiliza datos locales
              separados.
            </p>
            <p>
              La actividad se actualiza automáticamente mientras la aplicación
              está abierta.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
// Presenta moderación; el servidor vuelve a comprobar el rol en cada operación.
export function Admin() {
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { data, me, update, setNotice } = useStore(),
    [tab, setTab] = useState("Reportes"),
    [search, setSearch] = useState("");
  if (me.role !== "admin")
    return (
      <Empty
        title="Acceso restringido"
        text="Necesitas una cuenta con permiso de administración."
      />
    );
  // Elimina contenido moderado y cierra los reportes vinculados.
  async function remove(id) {
    const ok = await update((d) => {
      d.posts = d.posts.filter((p) => p.id !== id);
      d.reports
        .filter((r) => r.postId === id)
        .forEach((r) => {
          r.status = "Contenido eliminado";
        });
      return d;
    });
    if (!ok) return;
    setNotice("Publicación eliminada por moderación.");
    setPendingDelete(null);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CUIDAMOS LA COMUNIDAD</span>
          <h1>
            Administración<span>.</span>
          </h1>
          <p className="muted">
            Gestión de usuarios, publicaciones y reportes.
          </p>
        </div>
      </div>
      <div className="stat-cards">
        <div>
          <span>Usuarios</span>
          <strong>{data.users.length}</strong>
        </div>
        <div>
          <span>Publicaciones</span>
          <strong>{data.posts.length}</strong>
        </div>
        <div>
          <span>Reportes pendientes</span>
          <strong>
            {data.reports.filter((r) => r.status === "Pendiente").length}
          </strong>
        </div>
      </div>
      <div className="tabs">
        {["Reportes", "Usuarios", "Publicaciones"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <input
        className="admin-search"
        aria-label="Filtrar administración"
        placeholder="Filtrar por usuario o contenido…"
        value={search}
        onChange={(e) => setSearch(e.target.value.toLowerCase())}
      />
      <div className="admin-list">
        {tab === "Usuarios" ? (
          data.users
            .filter((u) =>
              `${u.name} ${u.username}`.toLowerCase().includes(search),
            )
            .map((u) => (
              <div className="person-row" key={u.id}>
                <Avatar user={u} />
                <div>
                  <strong>{u.username}</strong>
                  <small>
                    {u.role === "admin"
                      ? "Administrador"
                      : u.suspended
                        ? "Suspendido"
                        : "Activo"}
                  </small>
                </div>
                {u.id !== me.id && (
                  <button
                    className="secondary small"
                    onClick={() =>
                      update((d) => {
                        d.users.find((x) => x.id === u.id).suspended =
                          !u.suspended;
                        return d;
                      })
                    }
                  >
                    {u.suspended ? "Reactivar" : "Suspender"}
                  </button>
                )}
              </div>
            ))
        ) : tab === "Publicaciones" ? (
          data.posts
            .filter((p) => p.text.toLowerCase().includes(search))
            .map((p) => (
              <div className="admin-post" key={p.id}>
                <Link to={`/publicacion/${p.id}`}>
                  <strong>
                    @{data.users.find((u) => u.id === p.userId)?.username}
                  </strong>
                  <p>{p.text || "Publicación multimedia"}</p>
                </Link>
                <button
                  className="danger small"
                  onClick={() => setPendingDelete(p.id)}
                >
                  Eliminar
                </button>
              </div>
            ))
        ) : data.reports.length ? (
          data.reports
            .filter((r) => r.reason.toLowerCase().includes(search))
            .map((r) => (
              <div className="admin-post" key={r.id}>
                <div>
                  <strong>{r.reason}</strong>
                  <p className="muted">{r.status}</p>
                  <Link to={`/publicacion/${r.postId}`}>
                    Revisar publicación
                  </Link>
                </div>
                {r.status === "Pendiente" && (
                  <div className="button-row">
                    <button
                      className="secondary small"
                      onClick={() =>
                        update((d) => {
                          d.reports.find((x) => x.id === r.id).status =
                            "Desestimado";
                          return d;
                        })
                      }
                    >
                      Desestimar
                    </button>
                    <button
                      className="danger small"
                      onClick={() => setPendingDelete(r.postId)}
                    >
                      Eliminar contenido
                    </button>
                  </div>
                )}
              </div>
            ))
        ) : (
          <Empty
            title="No hay reportes pendientes"
            text="Los reportes de la comunidad aparecerán aquí para su revisión."
          />
        )}
      </div>
      {pendingDelete && (
        <Modal
          title="¿Eliminar publicación?"
          close={() => {
            if (!deleting) setPendingDelete(null);
          }}
        >
          <p>
            La publicación dejará de estar disponible para la comunidad y se
            resolverán sus reportes pendientes.
          </p>
          <div className="button-row confirmation-actions">
            <button
              className="secondary"
              disabled={deleting}
              onClick={() => setPendingDelete(null)}
            >
              Cancelar
            </button>
            <button
              className="danger"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  await remove(pendingDelete);
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? "Eliminando…" : "Eliminar publicación"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

