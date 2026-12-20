/**
 * CD5 · Al responder, la explicación puede quedar tapada por la barra de acción fija de abajo.
 * Cuántos píxeles bajar para que se vea entera, sin subir el comienzo de la explicación por encima del borde de arriba.
 */
export function pixelesParaVerLaExplicacion(caja: { top: number; bottom: number }, topeDeLaBarra: number, margen = 16): number {
  const falta = Math.ceil(caja.bottom - (topeDeLaBarra - margen))
  if (falta <= 0) return 0
  // Si no entra entera, que al menos se vea el comienzo (queda `margen` desde arriba).
  const maximo = Math.max(0, Math.floor(caja.top - margen))
  return Math.min(falta, maximo)
}
