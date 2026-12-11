/**
 * LS278: el tope de intentos que escribe la docente al mandar una tarea. El
 * servidor (LS272) acepta enteros de 1 a 1000; acá se dice antes de enviar.
 */
export const MAXIMO_DE_INTENTOS_DEL_FORMULARIO = 1000

export function intentosDelFormulario(texto: string): { ok: true; maximo: number | null } | { ok: false } {
  if (!texto.trim()) return { ok: true, maximo: null }
  const n = Number(texto)
  return Number.isInteger(n) && n >= 1 && n <= MAXIMO_DE_INTENTOS_DEL_FORMULARIO ? { ok: true, maximo: n } : { ok: false }
}
