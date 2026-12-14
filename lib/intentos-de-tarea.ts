import { MAXIMO_DE_INTENTOS } from '@/lib/classrooms'

/**
 * LS278: el tope de intentos que escribe la docente al mandar una tarea. El
 * servidor (LS272) acepta los mismos enteros (1 a MAXIMO_DE_INTENTOS); acá se dice antes de enviar.
 */

export function intentosDelFormulario(texto: string): { ok: true; maximo: number | null } | { ok: false } {
  if (!texto.trim()) return { ok: true, maximo: null }
  const n = Number(texto)
  return Number.isInteger(n) && n >= 1 && n <= MAXIMO_DE_INTENTOS ? { ok: true, maximo: n } : { ok: false }
}
