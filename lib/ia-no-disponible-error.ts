/**
 * BA3 · El error tipado de «fallaron los dos proveedores de IA» (el principal y
 * el respaldo). Sin dependencias a propósito: lo lanza lib/modelos-ia.ts y lo
 * leen las rutas, el reporte a Sentry y los tests.
 */
export const NOMBRE_IA_NO_DISPONIBLE = 'IaNoDisponibleError'

export class IaNoDisponibleError extends Error {
  readonly uso: string
  readonly proveedor: string
  readonly modelo: string
  /** El modelo de respaldo que también falló (si había). */
  readonly respaldo: string | null

  constructor(datos: { uso: string; proveedor: string; modelo: string; respaldo?: string | null; causa?: unknown }) {
    super(`La IA no está disponible (${datos.uso}: ${datos.modelo}${datos.respaldo ? ` y ${datos.respaldo}` : ''})`, datos.causa === undefined ? undefined : { cause: datos.causa })
    this.name = NOMBRE_IA_NO_DISPONIBLE
    this.uso = datos.uso
    this.proveedor = datos.proveedor
    this.modelo = datos.modelo
    this.respaldo = datos.respaldo ?? null
  }
}

/** Duck typing: no depende de `instanceof` (los bundles pueden duplicar la clase). Sigue `cause` y `lastError` (el reintento del SDK). */
export function esIaNoDisponibleTipado(error: unknown, depth = 0): error is IaNoDisponibleError {
  if (!error || typeof error !== 'object' || depth > 3) return false
  const e = error as { name?: string; cause?: unknown; lastError?: unknown }
  if (e.name === NOMBRE_IA_NO_DISPONIBLE) return true
  return esIaNoDisponibleTipado(e.cause, depth + 1) || esIaNoDisponibleTipado(e.lastError, depth + 1)
}

/** El error tipado dentro de una cadena de causas, o null. */
export function iaNoDisponibleDe(error: unknown, depth = 0): IaNoDisponibleError | null {
  if (!error || typeof error !== 'object' || depth > 3) return null
  const e = error as { name?: string; cause?: unknown; lastError?: unknown }
  if (e.name === NOMBRE_IA_NO_DISPONIBLE) return error as IaNoDisponibleError
  return iaNoDisponibleDe(e.cause, depth + 1) ?? iaNoDisponibleDe(e.lastError, depth + 1)
}

/** AP3: la pantalla del banco de preguntas del docente (vive acá para que el cliente la importe sin arrastrar el servidor). */
export const HREF_DEL_BANCO = '/teacher/banco'
