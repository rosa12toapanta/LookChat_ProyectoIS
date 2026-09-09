import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "./useStore";
import Icon from "./Icon";
// Muestra la fotografía con una inicial de respaldo si la imagen falla.
export function Avatar({ user, size = "" }) {
  return (
    <span className={`avatar ${size}`}>
      {user?.avatar ? (
        <img
          src={user.avatar}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : null}
      <span>{user?.name?.slice(0, 1) || "L"}</span>
    </span>
  );
}
// Explica un estado vacío y orienta al usuario sobre su siguiente acción.
export function Empty({ title, text }) {
  return (
    <div className="empty">
      <Icon name="image" size={36} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
// Confina el foco y devuelve el foco al disparador para navegación con teclado.
export function Modal({ title, close, children }) {
  const ref = useRef(null);
  const closeRef = useRef(close);
  // Actualiza el cierre sin reiniciar el foco cuando cambia el texto del formulario.
  useEffect(() => {
    closeRef.current = close;
  }, [close]);
  useEffect(() => {
    const previous = document.activeElement;
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector("button, input, textarea, select")?.focus();
    function key(e) {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const items = [
          ...ref.current.querySelectorAll(
            "button, input, textarea, select, a[href]",
          ),
        ].filter((el) => !el.disabled && el.offsetParent !== null);
        const first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={close} aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
// Refleja las tres situaciones posibles: seguir, siguiendo y solicitud pendiente.
export function FollowButton({ user }) {
  const { me, data, follow } = useStore();
  if (user.id === me.id) return null;
  const follows = me.following.includes(user.id),
    requested = data.requests.some((r) => r.from === me.id && r.to === user.id);
  return (
    <button
      className={follows || requested ? "secondary small" : "primary small"}
      onClick={() => follow(user.id)}
    >
      {follows ? "Siguiendo" : requested ? "Solicitud enviada" : "Seguir"}
    </button>
  );
}
// Convierte etiquetas y menciones en enlaces internos sin insertar HTML del usuario.
export function RichText({ text }) {
  return text.split(/(#[\p{L}\p{N}_]+|@[a-zA-Z0-9._]+)/gu).map((part, i) =>
    part[0] === "#" ? (
      <Link key={i} to={`/buscar?q=${encodeURIComponent(part)}`}>
        {part}
      </Link>
    ) : part[0] === "@" ? (
      <Link key={i} to={`/perfil/${part.slice(1)}`}>
        {part}
      </Link>
    ) : (
      part
    ),
  );
}
// Selecciona el reproductor adecuado para imágenes y videos.
export function Media({ post }) {
  return post.media ? (
    post.type === "video" ? (
      <video
        className="post-media"
        controls
        preload="metadata"
        src={post.media}
      />
    ) : (
      <img
        className="post-media"
        src={post.media}
        alt={post.alt || post.text.slice(0, 120) || "Fotografía compartida"}
        loading="lazy"
      />
    )
  ) : null;
}
// Reúne autor, contenido y las acciones interactivas de una publicación.
export function Post({ post }) {
  const { data, me, update, notify, setNotice } = useStore();
  const [comments, setComments] = useState(false),
    [menu, setMenu] = useState(false),
    [modal, setModal] = useState(null);
  const author = data.users.find((u) => u.id === post.userId);
  // Alterna una reacción o guardado sin duplicar usuarios en la colección.
  function toggle(field) {
    update((d) => {
      const p = d.posts.find((p) => p.id === post.id);
      const has = p[field].includes(me.id);
      p[field] = has
        ? p[field].filter((id) => id !== me.id)
        : [...p[field], me.id];
      if (field === "likes" && !has)
        notify(d, p.userId, "indicó que le gusta tu publicación.", p.id);
      return d;
    });
  }
  // Añade un comentario no vacío y notifica al autor de la publicación.
  async function comment(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const text = new FormData(form).get("comment").trim();
    if (!text) return;
    if (
      await update((d) => {
        d.posts
          .find((p) => p.id === post.id)
          .comments.push({ id: crypto.randomUUID(), userId: me.id, text });
        notify(d, post.userId, "comentó tu publicación.", post.id);
        return d;
      })
    )
      form.reset();
  }
  // Registra un reporte sin duplicar solicitudes de revisión pendientes.
  async function report(e) {
    e.preventDefault();
    const reason = new FormData(e.currentTarget).get("reason");
    if (
      data.reports.some(
        (r) =>
          r.postId === post.id && r.by === me.id && r.status === "Pendiente",
      )
    ) {
      setNotice("Ya enviaste un reporte de esta publicación.");
      setModal(null);
      return;
    }
    const ok = await update((d) => {
      d.reports.push({
        id: crypto.randomUUID(),
        postId: post.id,
        by: me.id,
        reason,
        status: "Pendiente",
      });
      return d;
    });
    if (!ok) return;
    setModal(null);
    setNotice("Reporte enviado a revisión.");
  }
  // Comparte un enlace interno en la conversación del destinatario.
  async function share(id) {
    const ok = await update((d) => {
      d.messages.push({
        id: crypto.randomUUID(),
        from: me.id,
        to: id,
        text: `Te comparto una publicación de @${author.username}`,
        postId: post.id,
        date: new Date().toISOString(),
      });
      notify(d, id, "te compartió una publicación.", post.id);
      return d;
    });
    if (!ok) return;
    setModal(null);
    setNotice("Publicación compartida por mensaje.");
  }
  return (
    <article className="post">
      <header className="post-header">
        <Link to={`/perfil/${author.username}`} className="person">
          <Avatar user={author} />
          <span>
            <strong>{author.username}</strong>
            <small>{post.location || "LookChat"}</small>
          </span>
        </Link>
        <span className="post-date">
          {new Date(post.date).toLocaleDateString("es", {
            day: "numeric",
            month: "short",
          })}
        </span>
        <div className="menu-wrap">
          <button
            className="icon-button"
            aria-label="Opciones de publicación"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Icon name="more" />
          </button>
          {menu && (
            <div className="dropdown">
              {post.userId === me.id ? (
                <button
                  onClick={() => {
                    setMenu(false);
                    setModal("delete");
                  }}
                >
                  Eliminar publicación
                </button>
              ) : (
                <button
                  onClick={() => {
                    setMenu(false);
                    setModal("report");
                  }}
                >
                  Reportar publicación
                </button>
              )}
            </div>
          )}
        </div>
      </header>
      <Link
        to={`/publicacion/${post.id}`}
        className="media-link"
        aria-label="Ver publicación"
      >
        {post.type !== "video" && <Media post={post} />}
      </Link>
      {post.type === "video" && <Media post={post} />}
      <div className="post-body">
        <div className="post-actions">
          <button
            className={`icon-button ${post.likes.includes(me.id) ? "liked" : ""}`}
            aria-label="Me gusta"
            aria-pressed={post.likes.includes(me.id)}
            onClick={() => toggle("likes")}
          >
            <Icon name="heart" />
          </button>
          <button
            className="icon-button"
            aria-label="Comentarios"
            aria-expanded={comments}
            onClick={() => setComments(!comments)}
          >
            <Icon name="chat" />
          </button>
          <button
            className="icon-button"
            aria-label="Compartir publicación"
            onClick={() => setModal("share")}
          >
            <Icon name="send" />
          </button>
          <button
            className={`icon-button save-action ${post.saved.includes(me.id) ? "selected" : ""}`}
            aria-label="Guardar publicación"
            aria-pressed={post.saved.includes(me.id)}
            onClick={() => toggle("saved")}
          >
            <Icon name="save" />
          </button>
        </div>
        <strong className="likes-count">{post.likes.length} Me gusta</strong>
        <p className="caption">
          <Link to={`/perfil/${author.username}`}>
            <strong>{author.username}</strong>
          </Link>{" "}
          <RichText text={post.text} />
        </p>
        <button
          className="text-button muted"
          onClick={() => setComments(!comments)}
        >
          {comments
            ? "Ocultar comentarios"
            : `Ver los ${post.comments.length} comentarios`}
        </button>
        {comments && (
          <div className="comments">
            {post.comments.length === 0 && (
              <p className="muted">Sé la primera persona en comentar.</p>
            )}
            {post.comments.map((c) => {
              const u = data.users.find((u) => u.id === c.userId);
              if (
                !u ||
                u.suspended ||
                me.blocked.includes(u.id) ||
                u.blocked.includes(me.id)
              )
                return null;
              return (
                <div key={c.id} className="comment">
                  <p>
                    <Link to={`/perfil/${u?.username}`}>
                      <strong>{u?.username}</strong>
                    </Link>{" "}
                    <RichText text={c.text} />
                  </p>
                  {(c.userId === me.id || post.userId === me.id) && (
                    <button
                      className="text-button"
                      aria-label="Eliminar comentario"
                      onClick={() =>
                        update((d) => {
                          const p = d.posts.find((p) => p.id === post.id);
                          p.comments = p.comments.filter((x) => x.id !== c.id);
                          return d;
                        })
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <form className="comment-form" onSubmit={comment}>
          <input
            name="comment"
            aria-label="Añade un comentario"
            placeholder="Añade un comentario…"
            maxLength={500}
            required
          />
          <button>Publicar</button>
        </form>
      </div>
      {modal && (
        <Modal
          title={
            modal === "share"
              ? "Compartir publicación"
              : modal === "delete"
                ? "¿Eliminar publicación?"
                : "Reportar publicación"
          }
          close={() => setModal(null)}
        >
          {modal === "share" ? (
            <div className="stack">
              {data.users
                .filter(
                  (u) =>
                    u.id !== me.id &&
                    !u.suspended &&
                    !me.blocked.includes(u.id) &&
                    !u.blocked.includes(me.id),
                )
                .map((u) => (
                  <div className="person-row" key={u.id}>
                    <Avatar user={u} />
                    <span>{u.username}</span>
                    <button
                      className="primary small"
                      onClick={() => share(u.id)}
                    >
                      Enviar
                    </button>
                  </div>
                ))}
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `${location.origin}/publicacion/${post.id}`,
                    );
                    setNotice(
                      "Enlace copiado. El destinatario debe tener acceso a la publicación.",
                    );
                    setModal(null);
                  } catch {
                    setNotice("Tu navegador no permitió copiar el enlace.");
                  }
                }}
              >
                Copiar enlace
              </button>
            </div>
          ) : modal === "delete" ? (
            <>
              <p>
                La publicación y sus comentarios se eliminarán. Esta acción no
                se puede deshacer.
              </p>
              <button
                className="danger"
                onClick={() =>
                  update((d) => {
                    d.posts = d.posts.filter((p) => p.id !== post.id);
                    return d;
                  })
                }
              >
                Eliminar definitivamente
              </button>
            </>
          ) : (
            <form onSubmit={report}>
              <label>
                Motivo
                <select name="reason">
                  <option>Contenido inapropiado</option>
                  <option>Acoso o intimidación</option>
                  <option>Spam</option>
                  <option>Información falsa</option>
                  <option>Otro motivo</option>
                </select>
              </label>
              <p className="muted">El autor no verá quién envió el reporte.</p>
              <button className="primary">Enviar reporte</button>
            </form>
          )}
        </Modal>
      )}
    </article>
  );
}
