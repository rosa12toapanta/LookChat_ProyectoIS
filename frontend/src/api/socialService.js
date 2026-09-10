const added = (before, after, key = (x) => x.id) =>
  after.filter((x) => !before.some((y) => key(y) === key(x)));
const relationKey = (x) => `${x.from}:${x.to}`;

/** Traduce cambios de la interfaz en órdenes pequeñas; el servidor vuelve a validar cada permiso. */
export function socialOperations(before, after, actor) {
  const ops = [];
  const old = before.users.find((u) => u.id === actor);
  const me = after.users.find((u) => u.id === actor);
  const blockedNow = me.blocked.filter((id) => !old.blocked.includes(id));
  for (const target of blockedNow) ops.push({ kind: "block", target });
  for (const target of old.blocked.filter((id) => !me.blocked.includes(id)))
    ops.push({ kind: "unblock", target });
  const privacyChanged = old.private !== me.private;
  if (privacyChanged) ops.push({ kind: "privacy", value: me.private });
  if (
    ["name", "username", "bio", "birth", "avatar"].some(
      (key) => old[key] !== me[key],
    )
  ) {
    ops.push({
      kind: "profile",
      name: me.name,
      username: me.username,
      bio: me.bio,
      birth: me.birth,
      avatar: me.avatar,
    });
  }
  for (const target of me.following.filter((id) => !old.following.includes(id)))
    ops.push({ kind: "follow", target });
  for (const target of old.following.filter(
    (id) => !me.following.includes(id) && !blockedNow.includes(id),
  ))
    ops.push({ kind: "unfollow", target });
  for (const r of added(before.requests, after.requests, relationKey))
    if (r.from === actor) ops.push({ kind: "request", target: r.to });
  for (const r of added(after.requests, before.requests, relationKey)) {
    const target = r.from === actor ? r.to : r.from;
    if (
      blockedNow.includes(target) ||
      (privacyChanged && !me.private && r.to === actor)
    )
      continue;
    ops.push({
      kind:
        r.from === actor
          ? "cancel_request"
          : after.users.find((u) => u.id === r.from)?.following.includes(actor)
            ? "accept"
            : "reject",
      target,
    });
  }
  for (const p of added(before.posts, after.posts))
    ops.push({
      kind: "post",
      text: p.text,
      media: p.media,
      type: p.type,
      alt: p.alt,
      location: p.location,
    });
  for (const p of added(after.posts, before.posts))
    ops.push({ kind: "delete_post", postId: p.id });
  for (const p of after.posts) {
    const previous = before.posts.find((x) => x.id === p.id);
    if (!previous) continue;
    for (const [field, yes, no] of [
      ["likes", "like", "unlike"],
      ["saved", "save", "unsave"],
    ]) {
      if (previous[field].includes(actor) !== p[field].includes(actor))
        ops.push({ kind: p[field].includes(actor) ? yes : no, postId: p.id });
    }
    for (const c of added(previous.comments, p.comments))
      ops.push({ kind: "comment", postId: p.id, text: c.text, parentId: c.parentId || null });
    for (const c of p.comments) {
      const oldComment = previous.comments.find(x => x.id === c.id);
      if (oldComment && !!c.likes?.includes(actor) !== !!oldComment.likes?.includes(actor)) ops.push({kind:c.likes?.includes(actor) ? 'comment_like' : 'comment_unlike',postId:p.id,id:c.id});
    }
    for (const c of added(p.comments, previous.comments))
      ops.push({ kind: "delete_comment", postId: p.id, id: c.id });
  }
  for (const m of added(before.messages, after.messages))
    ops.push({
      kind: "message",
      target: m.to,
      text: m.text,
      postId: m.postId || null,
      replyTo: m.replyTo || null,
      media: m.forwardId ? "" : m.media || "",
      mediaType: m.mediaType || "text",
      forwardId: m.forwardId || null,
    });
  for (const m of after.messages) {
    const oldMessage = before.messages.find(x => x.id === m.id);
    if (!oldMessage) continue;
    if (m.unsent && !oldMessage.unsent) { ops.push({kind: 'message_unsend', id: m.id}); continue; }
    if (!!m.pinned !== !!oldMessage.pinned) ops.push({kind: 'message_pin', id: m.id, value: !!m.pinned});
    if ((m.reactions?.[actor] || '') !== (oldMessage.reactions?.[actor] || '')) ops.push({kind: 'message_react', id: m.id, emoji: m.reactions?.[actor] || ''});
  }
  for (const r of added(before.reports, after.reports))
    ops.push({ kind: "report", postId: r.postId, reason: r.reason });
  for (const r of after.reports)
    if (
      r.status === "Desestimado" &&
      before.reports.find((x) => x.id === r.id)?.status !== r.status
    )
      ops.push({ kind: "dismiss_report", id: r.id });
  for (const u of after.users)
    if (!!u.suspended !== !!before.users.find((x) => x.id === u.id)?.suspended)
      ops.push({ kind: "suspend", target: u.id, value: !!u.suspended });
  // Los avisos nuevos los genera la base de datos: el navegador solo puede marcar los suyos como leídos.
  for (const n of after.notifications)
    if (
      n.to === actor &&
      n.read &&
      before.notifications.find((x) => x.id === n.id)?.read === false
    )
      ops.push({ kind: "read", id: n.id });
  return ops;
}

/** Guarda archivos privados y sustituye sus rutas por enlaces temporales al presentar datos. */
export function createSocialService(client) {
  const paths = new Map();
  const signedCache = new Map();
  const bucket = () => client.storage.from("lookchat-media");
  function check(error) {
    if (!error) return;
    if (error.code === "23505")
      throw new Error("Este nombre de usuario ya está ocupado.");
    if (error.code === "PGRST202")
      throw new Error(
        "Falta instalar la actualización de la base de datos de LookChat.",
      );
    throw new Error(
      error.code === "P0001"
        ? error.message
        : "No se pudo guardar o cargar la información en Supabase. Inténtalo de nuevo.",
    );
  }
  async function present(path) {
    if (!path || /^https?:\/\//.test(path)) return path || "";
    const cached = signedCache.get(path);
    if (cached && cached.expires > Date.now()) return cached.url;
    const { data, error } = await bucket().createSignedUrl(path, 300);
    if (error) return "";
    paths.set(data.signedUrl, path);
    signedCache.set(path, {
      url: data.signedUrl,
      expires: Date.now() + 240000,
    });
    return data.signedUrl;
  }
  async function upload(value, actor, purpose = "post") {
    if (!value) return "";
    if (!value.startsWith("data:")) return paths.get(value) || value;
    const blob = await (await fetch(value)).blob();
    const ext = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "audio/webm": "webm",
      "audio/mp4": "m4a",
      "audio/ogg": "ogg",
    }[blob.type];
    if (!ext || blob.size > 2097152)
      throw new Error("El archivo debe ser una imagen o video de hasta 2 MB.");
    const path = `${actor}/${crypto.randomUUID()}.${ext}`;
    const { data: uploaded, error } = await bucket().upload(path, blob, {
      contentType: blob.type,
      purpose,
      upsert: false,
    });
    check(error);
    return uploaded?.path || path;
  }
  return {
    async load() {
      const { data, error } = await client.rpc("lc_snapshot");
      check(error);
      if (
        !data ||
        ![
          "users",
          "posts",
          "messages",
          "notifications",
          "requests",
          "reports",
        ].every((key) => Array.isArray(data[key]))
      )
        throw new Error("La base de datos devolvió una respuesta incompleta.");
      await Promise.all([
        ...data.users.map(async (u) => {
          u.avatar = await present(u.avatar);
        }),
        ...data.messages.map(async m => { if (m.mediaType !== "sticker") m.media = await present(m.media); }),
        ...data.posts.map(async (p) => {
          p.media = await present(p.media);
        }),
      ]);
      return data;
    },
    async save(before, after, actor) {
      const operations = socialOperations(before, after, actor);
      for (const op of operations) {
        if (op.kind === "message" && op.mediaType !== "sticker" && !op.forwardId) op.media = await upload(op.media, actor, "message");
        if (op.kind === "post") op.media = await upload(op.media, actor);
        if (op.kind === "profile") op.avatar = await upload(op.avatar, actor, "avatar");
      }
      if (operations.length) {
        const { error } = await client.rpc("lc_mutate", { operations });
        check(error);
      }
    },
  };
}

