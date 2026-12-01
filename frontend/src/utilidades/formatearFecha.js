
export function tiempoRelativo(fecha) {
  const min = Math.floor((Date.now() - new Date(fecha)) / 60000)
  if (min < 1) return 'ahora'
  if (min < 60) return `${min}m`
  if (min < 1440) return `${Math.floor(min / 60)}h`
  if (min < 10080) return `${Math.floor(min / 1440)}d`
  if (min < 43200) return `${Math.floor(min / 10080)}sem`
  return new Date(fecha).toLocaleDateString('es', { day: 'numeric', month: 'short' })
}