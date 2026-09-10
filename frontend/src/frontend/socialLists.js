/** Un perfil nuevo no es una conversación: solo la búsqueda permite iniciar otro chat. */
export function conversationPeople(data, me, query = '') {
  const latest = new Map();
  for (const m of data.messages) {
    const other = m.from === me.id ? m.to : m.to === me.id ? m.from : null;
    if (other) latest.set(other, Math.max(latest.get(other) || 0, Date.parse(m.date) || 0));
  }
  const search = query.trim().toLowerCase();
  return data.users.filter(u => u.id !== me.id && !u.suspended && !me.blocked.includes(u.id) && !u.blocked.includes(me.id)
    && (search ? `${u.username} ${u.name}`.toLowerCase().includes(search) : latest.has(u.id)))
    .sort((a,b) => (latest.get(b.id) || 0) - (latest.get(a.id) || 0));
}
export function inspiringPeople(data, me) {
  const authors = new Set(data.posts.map(p => p.userId));
  return data.users.filter(u => me.following.includes(u.id) && authors.has(u.id) && !u.suspended && !me.blocked.includes(u.id) && !u.blocked.includes(me.id));
}
