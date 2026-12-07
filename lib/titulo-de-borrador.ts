/**
 * AU6c · Dos tarjetas «Matemática - Ejercicios - 7/12/2026» iguales, una borrador: el borrador lleva la hora de
 * creación en el título que se muestra («… · 14:32»), para distinguirlos. No cambia el título guardado.
 */
export function tituloEnLista(quiz: { title: string; borrador?: boolean; createdAt?: string }, zonaHoraria?: string): string {
  if (!quiz.borrador || !quiz.createdAt) return quiz.title
  const fecha = new Date(quiz.createdAt)
  if (Number.isNaN(fecha.getTime())) return quiz.title
  const hora = fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zonaHoraria })
  return `${quiz.title} · ${hora}`
}
