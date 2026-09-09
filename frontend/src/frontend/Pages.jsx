import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useStore } from "./useStore";
import { Avatar, Empty, FollowButton, Media, Modal, Post } from "./UI";
import Icon from "./Icon";
import { readFile } from "./media";
// Construye el muro según privacidad y el filtro de cuentas seguidas.
export function Feed() {
  const { data, me, canSee } = useStore(),
    [tab, setTab] = useState("Para ti");
  const posts = data.posts.filter(
    (p) =>
      canSee(data.users.find((u) => u.id === p.userId)) &&
      (tab === "Para ti" ||
        me.following.includes(p.userId) ||
        p.userId === me.id),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">UN NUEVO DÍA, NUEVAS HISTORIAS</span>
          <h1>
            Tu mundo, aquí<span>.</span>
          </h1>
          <p className="muted">Momentos que merecen ser compartidos.</p>
        </div>
        <span className="date-label">COMUNIDAD LOOKCHAT</span>
      </div>
      <div className="feed-layout">
        <div>
          <div className="community-strip">
            <div className="community-title">
              PERSONAS QUE TE INSPIRAN{" "}
              <Link to="/buscar">
                Descubrir <Icon name="arrow" size={14} />
              </Link>
            </div>
            <div className="people-strip">
              {data.users
                .filter(
                  (u) =>
                    u.role !== "admin" &&
                    !u.suspended &&
                    !me.blocked.includes(u.id) &&
                    !u.blocked.includes(me.id),
                )
                .map((u) => (
                  <Link to={`/perfil/${u.username}`} key={u.id}>
                    <div className="avatar-ring">
                      <Avatar user={u} size="large" />
                    </div>
                    <span>
                      {u.id === me.id ? "Tu perfil" : u.username.split(".")[0]}
                    </span>
                  </Link>
                ))}
            </div>
          </div>
          <div className="tabs">
            {["Para ti", "Siguiendo"].map((t) => (
              <button
                key={t}
                className={tab === t ? "active" : ""}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
            <span>Un poco más cerca.</span>
          </div>
          <div className="feed-posts">
            {posts.map((p) => (
              <Post key={p.id} post={p} />
            ))}
            {!posts.length && (
              <Empty
                title="Tu feed está por comenzar"
                text="Sigue a otras personas o comparte tu primera publicación."
              />
            )}
          </div>
        </div>
        <aside className="suggestions">
          <div className="person-row">
            <Avatar user={me} />
            <div>
              <strong>{me.username}</strong>
              <small>{me.name}</small>
            </div>
            <Link to={`/perfil/${me.username}`}>Mi perfil</Link>
          </div>
          <div className="aside-title">
            <h3>Personas para descubrir</h3>
            <Link to="/buscar">Ver todas</Link>
          </div>
          {data.users
            .filter(
              (u) =>
                u.id !== me.id &&
                u.role !== "admin" &&
                !me.following.includes(u.id) &&
                !u.suspended &&
                !me.blocked.includes(u.id) &&
                !u.blocked.includes(me.id),
            )
            .map((u) => (
              <div className="person-row" key={u.id}>
                <Link to={`/perfil/${u.username}`}>
                  <Avatar user={u} />
                </Link>
                <div>
                  <Link to={`/perfil/${u.username}`}>
                    <strong>{u.username}</strong>
                  </Link>
                  <small>{u.name}</small>
                </div>
                <FollowButton user={u} />
              </div>
            ))}
          <div className="daily-note">
            <span className="eyebrow">UN PEQUEÑO RECORDATORIO</span>
            <h3>
              Las mejores historias
              <br />
              son las tuyas.
            </h3>
            <p>
              No tiene que ser perfecto.
              <br />
              Solo tiene que ser tuyo.
            </p>
            <Link to="/crear">
              Comparte un momento <Icon name="arrow" size={17} />
            </Link>
          </div>
          <p className="aside-footer">
            Hecho para conectar.
            <br />© 2026 LookChat
            <br />
            <span>Comparte y conecta con tu comunidad</span>
          </p>
        </aside>
      </div>
    </>
  );
}
// Filtra perfiles y publicaciones; reutiliza la retícula para explorar y guardados.
export function Search({ explore = false, saved = false }) {
  const { data, me, canSee } = useStore(),
    [params, setParams] = useSearchParams(),
    [kind, setKind] = useState("Todo");
  const q = (params.get("q") || "").toLowerCase();
  const users = data.users.filter(
    (u) =>
      u.role !== "admin" &&
      !u.suspended &&
      !me.blocked.includes(u.id) &&
      !u.blocked.includes(me.id) &&
      `${u.username} ${u.name}`.toLowerCase().includes(q),
  );
  const posts = data.posts.filter(
    (p) =>
      canSee(data.users.find((u) => u.id === p.userId)) &&
      (!saved || p.saved.includes(me.id)) &&
      `${p.text} ${p.location}`.toLowerCase().includes(q),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {saved ? "TU COLECCIÓN PERSONAL" : "SAL DE LO DE SIEMPRE"}
          </span>
          <h1>
            {saved
              ? "Guardados"
              : explore
                ? "Explorar"
                : "Encuentra tu comunidad"}
            <span>.</span>
          </h1>
          <p className="muted">
            {saved
              ? "Esos momentos a los que quieres volver."
              : "Personas, lugares e ideas que conectan contigo."}
          </p>
        </div>
      </div>
      <div className="search-field">
        <Icon name="search" />
        <input
          aria-label="Buscar usuarios o hashtags"
          placeholder="Busca personas, palabras o #hashtags"
          value={params.get("q") || ""}
          onChange={(e) =>
            setParams(e.target.value ? { q: e.target.value } : {}, {
              replace: true,
            })
          }
        />
      </div>
      {!saved && (
        <div className="tabs">
          {["Todo", "Personas", "Publicaciones"].map((t) => (
            <button
              key={t}
              className={kind === t ? "active" : ""}
              onClick={() => setKind(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {!saved &&
        (!explore || kind === "Personas") &&
        kind !== "Publicaciones" && (
          <div className="user-results">
            {users.map((u) => (
              <div className="person-row" key={u.id}>
                <Link className="person" to={`/perfil/${u.username}`}>
                  <Avatar user={u} />
                  <span>
                    <strong>{u.username}</strong>
                    <small>
                      {u.name} {u.private && "· Privada"}
                    </small>
                  </span>
                </Link>
                <FollowButton user={u} />
              </div>
            ))}
          </div>
        )}
      {kind !== "Personas" && (
        <div className="photo-grid">
          {posts.map((p) => (
            <Link key={p.id} to={`/publicacion/${p.id}`}>
              <Media post={p} />
              {!p.media && <p>{p.text}</p>}
              <span className="grid-overlay">
                <Icon name="heart" size={18} /> {p.likes.length}{" "}
                <Icon name="chat" size={18} /> {p.comments.length}
              </span>
            </Link>
          ))}
        </div>
      )}
      {((kind === "Personas" && !users.length) ||
        (kind !== "Personas" && !posts.length)) && (
        <Empty
          title={saved ? "Todavía no hay guardados" : "Sin publicaciones"}
          text={
            saved
              ? "Toca el marcador de una publicación para guardarla aquí."
              : "Prueba con otra palabra o explora nuevos perfiles."
          }
        />
      )}
    </>
  );
}
// Resuelve un enlace directo y comprueba acceso antes de mostrar la publicación.
export function Detail() {
  const { id } = useParams(),
    { data, me, canSee } = useStore();
  const p = data.posts.find((p) => p.id === id);
  return (
    <div className="detail">
      <Link className="back-link" to="/">
        ← Volver al inicio
      </Link>
      {p &&
      (me.role === "admin" ||
        canSee(data.users.find((u) => u.id === p.userId))) ? (
        <Post post={p} />
      ) : (
        <Empty
          title="Publicación no disponible"
          text="Se eliminó o no tienes acceso a este contenido."
        />
      )}
    </div>
  );
}
// Gestiona el borrador y guarda texto, multimedia, ubicación y menciones.
export function Create() {
  const { me, data, update, notify, setNotice } = useStore(),
    navigate = useNavigate();
  const [media, setMedia] = useState(null),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  // Lee el archivo seleccionado y presenta errores de formato o tamaño.
  async function upload(e) {
    setError("");
    setLoading(true);
    try {
      setMedia(await readFile(e.target.files[0]));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  // Publica el borrador y avisa a los usuarios mencionados.
  async function submit(e) {
    e.preventDefault();
    if (!text.trim() && !media) {
      setError("Añade una foto, un video o escribe algo para publicar.");
      return;
    }
    const mentions = new Set(
      (text.match(/@[a-zA-Z0-9._]+/g) || []).map((value) =>
        value.toLowerCase(),
      ),
    );
    const f = new FormData(e.currentTarget),
      id = crypto.randomUUID();
    if (
      await update((d) => {
        d.posts.unshift({
          id,
          userId: me.id,
          text: text.trim(),
          media: media?.media || "",
          type: media?.type || "text",
          alt: f.get("alt"),
          location: f.get("location").trim(),
          date: new Date().toISOString(),
          likes: [],
          saved: [],
          comments: [],
        });
        data.users
          .filter(
            (u) =>
              mentions.has(`@${u.username}`) &&
              !me.blocked.includes(u.id) &&
              !u.blocked.includes(me.id),
          )
          .forEach((u) =>
            notify(d, u.id, "te etiquetó en una publicación.", id),
          );
        return d;
      })
    ) {
      setNotice("Tu momento ya está publicado.");
      navigate("/");
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">DALE UN LUGAR A ESE MOMENTO</span>
          <h1>
            Crear publicación<span>.</span>
          </h1>
          <p className="muted">Una foto, un video o algo que quieras contar.</p>
        </div>
      </div>
      <form className="create-layout" onSubmit={submit}>
        <div className="upload-panel">
          {media ? (
            <>
              <Media post={{ ...media, text }} />
              <button
                type="button"
                className="secondary"
                onClick={() => setMedia(null)}
              >
                Quitar archivo
              </button>
            </>
          ) : (
            <div className="upload-empty">
              <Icon name="image" size={52} />
              <h2>Tu próximo recuerdo</h2>
              <p>Selecciona una foto o un video para compartir.</p>
              <label className="file-button">
                Elegir archivo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                  onChange={upload}
                />
              </label>
              <small>JPG, PNG, WebP, GIF, MP4 o WebM · Máx. 2 MB</small>
            </div>
          )}
        </div>
        <div className="create-form">
          <div className="person">
            <Avatar user={me} />
            <strong>{me.username}</strong>
          </div>
          <label>
            ¿Qué quieres compartir?
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2200}
              rows={7}
              placeholder="Cuenta tu historia… Usa #hashtags y @usuario para etiquetar."
            />
          </label>
          <small className="char-count">{text.length} / 2200</small>
          <label>
            Ubicación
            <input
              name="location"
              maxLength={80}
              placeholder="¿Dónde fue ese momento?"
            />
          </label>
          {media?.type === "image" && (
            <label>
              Descripción de la imagen
              <input
                name="alt"
                maxLength={250}
                placeholder="Ayuda a quienes usan lectores de pantalla"
              />
            </label>
          )}
          <p className="muted">
            Visibilidad: {me.private ? "solo tus seguidores" : "público"}.
            Puedes cambiarla en Configuración.
          </p>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <button className="primary full" disabled={loading}>
            {loading ? "Leyendo archivo…" : "Compartir publicación"}
          </button>
        </div>
      </form>
    </>
  );
}
// Muestra biografía, estadísticas y contenido permitido para el visitante.
export function Profile() {
  const { username } = useParams(),
    { data, me, canSee, update, setNotice } = useStore(),
    [block, setBlock] = useState(false);
  const user = data.users.find((u) => u.username === username && !u.suspended);
  if (!user || user.blocked.includes(me.id))
    return (
      <Empty
        title="Perfil no disponible"
        text="No se pudo encontrar este usuario."
      />
    );
  const own = user.id === me.id,
    blocked = me.blocked.includes(user.id),
    visible = canSee(user);
  const posts = data.posts.filter((p) => p.userId === user.id),
    followers = data.users.filter((u) => u.following.includes(user.id));
  // Bloquea la interacción en ambos sentidos y cancela seguimientos y solicitudes.
  async function blockUser() {
    const ok = await update((d) => {
      const self = d.users.find((u) => u.id === me.id),
        other = d.users.find((u) => u.id === user.id);
      self.blocked.push(user.id);
      self.following = self.following.filter((id) => id !== user.id);
      other.following = other.following.filter((id) => id !== me.id);
      d.requests = d.requests.filter(
        (r) =>
          !(
            [me.id, user.id].includes(r.from) && [me.id, user.id].includes(r.to)
          ),
      );
      return d;
    });
    if (!ok) return;
    setBlock(false);
    setNotice("Usuario bloqueado. Puedes desbloquearlo en Configuración.");
  }
  return (
    <>
      <div className="profile-header">
        <Avatar user={user} size="profile-avatar" />
        <div>
          <span className="eyebrow">
            {user.private ? "CUENTA PRIVADA" : "PERFIL PÚBLICO"}
          </span>
          <h1>
            {user.username}
            <span>.</span>
          </h1>
          <div className="profile-stats">
            <span>
              <strong>{posts.length}</strong> publicaciones
            </span>
            <span>
              <strong>{followers.length}</strong> seguidores
            </span>
            <span>
              <strong>{user.following.length}</strong> siguiendo
            </span>
          </div>
          <h3>{user.name}</h3>
          <p className="bio">
            {user.bio || "Este espacio espera una nueva historia."}
          </p>
          <div className="button-row">
            {own ? (
              <Link className="secondary" to="/configuracion">
                Editar perfil
              </Link>
            ) : blocked ? (
              <button
                className="secondary"
                onClick={() =>
                  update((d) => {
                    d.users.find((u) => u.id === me.id).blocked =
                      me.blocked.filter((id) => id !== user.id);
                    return d;
                  })
                }
              >
                Desbloquear
              </button>
            ) : (
              <>
                <FollowButton user={user} />
                <Link
                  className="secondary small"
                  to={`/mensajes?usuario=${user.id}`}
                >
                  Mensaje
                </Link>
                <button
                  className="text-button muted"
                  onClick={() => setBlock(true)}
                >
                  Bloquear
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="tabs">
        <button className="active">Publicaciones</button>
        {own && <Link to="/guardados">Guardados</Link>}
      </div>
      {visible ? (
        posts.length ? (
          <div className="photo-grid">
            {posts.map((p) => (
              <Link key={p.id} to={`/publicacion/${p.id}`}>
                <Media post={p} />
                {!p.media && <p>{p.text}</p>}
              </Link>
            ))}
          </div>
        ) : (
          <Empty
            title="Cada historia tiene un comienzo"
            text="Las publicaciones aparecerán aquí."
          />
        )
      ) : (
        <Empty
          title={
            blocked ? "Has bloqueado este perfil" : "Esta cuenta es privada"
          }
          text={
            blocked
              ? "Desbloquea al usuario para volver a interactuar."
              : "Envía una solicitud para ver sus publicaciones."
          }
        />
      )}
      {block && (
        <Modal
          title={`¿Bloquear a ${user.username}?`}
          close={() => setBlock(false)}
        >
          <p>
            Dejarán de seguirse y no podrán ver sus publicaciones ni enviarse
            mensajes. Puedes deshacer el bloqueo en Configuración.
          </p>
          <button className="danger" onClick={blockUser}>
            Bloquear usuario
          </button>
        </Modal>
      )}
    </>
  );
}
