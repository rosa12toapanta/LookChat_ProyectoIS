/** Agrupa reacciones iguales, excluyendo las retiradas, sin perder sus participantes. */
export function groupReactions(reactions = {}) {
  const groups = new Map();
  for (const [userId, emoji] of Object.entries(reactions)) {
    if (!emoji) continue;
    if (!groups.has(emoji)) groups.set(emoji, { emoji, users: [] });
    groups.get(emoji).users.push(userId);
  }
  return [...groups.values()];
}
