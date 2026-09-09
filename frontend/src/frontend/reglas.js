/** Calcula años cumplidos con calendario local; rechaza fechas inexistentes. */
export function ageAt(birth, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || "")) return NaN;
  const [year, month, day] = birth.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  )
    return NaN;
  let age = now.getFullYear() - year;
  if (
    now.getMonth() < month - 1 ||
    (now.getMonth() === month - 1 && now.getDate() < day)
  )
    age--;
  return age;
}
/** Determina la visibilidad social; el backend deberá repetir esta autorización. */
export function canViewProfile(viewer, owner) {
  if (!viewer || !owner || owner.suspended) return false;
  if (viewer.blocked.includes(owner.id) || owner.blocked.includes(viewer.id))
    return false;
  return (
    !owner.private ||
    viewer.id === owner.id ||
    viewer.following.includes(owner.id)
  );
}
