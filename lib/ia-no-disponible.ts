/**
 * BA3 · Qué se le dice a quien usa la app cuando la IA no responde.
 *
 * `esIaNoDisponible(error)`: true si fallaron los dos proveedores (error tipado
 * de lib/modelos-ia.ts) o si el único proveedor configurado falló por su culpa
 * (un error del SDK de IA con 429, 5xx, cuota o red; NO un corte de la base ni un 404 de modelo mal configurado,
 * que siguen siendo 500 visibles): en ambos casos la persona no puede hacer nada más que
 * esperar. Los errores nuestros (esquema, validación) NO entran: siguen siendo 500/502.
 *
 * Docente: 503 con «La IA no responde ahora; probá en unos minutos. Mientras
 * tanto, podés armar la tarea con tu banco» y el link al banco (AP3). Alumno:
 * 503 con `motivo`, que la pantalla traduce en «no mostrar nada» (la pista no aparece).
 */
import { NextResponse } from 'next/server'
import { esFalloDeIaDelSdk } from '@/lib/fallo-del-proveedor'
import { esIaNoDisponibleTipado, HREF_DEL_BANCO } from '@/lib/ia-no-disponible-error'
import { IA_NO_DISPONIBLE as T } from '@/lib/textos'

export const CODIGO_IA_NO_DISPONIBLE = 'ia_no_disponible'
export const STATUS_IA_NO_DISPONIBLE = 503
export { HREF_DEL_BANCO }

export function esIaNoDisponible(error: unknown): boolean {
  return esIaNoDisponibleTipado(error) || esFalloDeIaDelSdk(error)
}

export interface CuerpoIaNoDisponible {
  error: string
  codigo: typeof CODIGO_IA_NO_DISPONIBLE
  /** Sólo para el docente: adónde ir mientras tanto. */
  banco?: string
}

/** Con banco = el docente que arma tareas (se le ofrece el banco); sin banco = el resto de las rutas de IA del docente. */
export function cuerpoIaNoDisponible(opciones: { banco?: boolean } = {}): CuerpoIaNoDisponible {
  return opciones.banco
    ? { error: `${T.docente} ${T.conBanco}`, codigo: CODIGO_IA_NO_DISPONIBLE, banco: HREF_DEL_BANCO }
    : { error: T.docente, codigo: CODIGO_IA_NO_DISPONIBLE }
}

export function respuestaIaNoDisponible(opciones: { banco?: boolean } = {}): NextResponse {
  return NextResponse.json(cuerpoIaNoDisponible(opciones), { status: STATUS_IA_NO_DISPONIBLE, headers: { 'Retry-After': '120' } })
}

/** El alumno: sin mensaje de error; la pantalla decide no mostrar nada (la pista no aparece). */
export function respuestaIaNoDisponibleParaAlumno(): NextResponse {
  return NextResponse.json({ error: T.alumno, codigo: CODIGO_IA_NO_DISPONIBLE, motivo: CODIGO_IA_NO_DISPONIBLE }, { status: STATUS_IA_NO_DISPONIBLE, headers: { 'Retry-After': '120' } })
}
