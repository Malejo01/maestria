import { z } from 'zod'
import { TEXTO_DE_CAMPO as T } from '@/lib/textos'

/**
 * LS404 · Lo que el servidor le exige a un texto que el docente (o el alumno) escribe en un campo y la app guarda.
 * El tope del campo en la pantalla (`maxLength`) lo frena el navegador, no el servidor: un pedido armado a mano pasa de largo.
 * Acá está la misma regla del lado del servidor, una sola vez, para que cada ruta no la reescriba a su manera.
 *
 * Caracteres de control: los C0 (0–31) y DEL, los C1 (127–159) y los separadores de línea y párrafo de Unicode. En un campo
 * de varias líneas se permiten el salto de línea (\n, \r) y la tabulación; en uno de una línea, ninguno.
 */
const CONTROLES_DE_UNA_LINEA = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/
const CONTROLES_DE_VARIAS_LINEAS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u2028\u2029]/
const CONTROLES_DE_UNA_LINEA_GLOBAL = new RegExp(CONTROLES_DE_UNA_LINEA.source, 'g')
const CONTROLES_DE_VARIAS_LINEAS_GLOBAL = new RegExp(CONTROLES_DE_VARIAS_LINEAS.source, 'g')

export function tieneControles(texto: string, variasLineas = false): boolean {
  return (variasLineas ? CONTROLES_DE_VARIAS_LINEAS : CONTROLES_DE_UNA_LINEA).test(texto)
}

/** El texto sin sus caracteres de control (para lo que la ruta ya limpia en silencio en vez de rechazar). */
export function sinControles(texto: string, variasLineas = false): string {
  return texto.replace(variasLineas ? CONTROLES_DE_VARIAS_LINEAS_GLOBAL : CONTROLES_DE_UNA_LINEA_GLOBAL, '')
}

export type MotivoDeCampo = 'tipo' | 'vacio' | 'largo' | 'controles'

export interface OpcionesDeCampo {
  /** Cuántos caracteres admite, después de recortar los espacios de los bordes. */
  max: number
  /** Campo de varias líneas (una nota, una explicación): admite salto de línea y tabulación. */
  variasLineas?: boolean
  /** Con `true`, un texto que queda vacío después del trim no vale. Por defecto, sí vale (un campo opcional). */
  obligatorio?: boolean
}

/** El texto del campo, recortado, o el motivo por el que no vale. `undefined`/`null` cuentan como vacío. */
export function leerCampo(valor: unknown, { max, variasLineas = false, obligatorio = false }: OpcionesDeCampo): { ok: true; valor: string } | { ok: false; motivo: MotivoDeCampo } {
  if (valor !== undefined && valor !== null && typeof valor !== 'string') return { ok: false, motivo: 'tipo' }
  const texto = (valor ?? '').trim()
  if (tieneControles(texto, variasLineas)) return { ok: false, motivo: 'controles' }
  if (texto.length > max) return { ok: false, motivo: 'largo' }
  if (obligatorio && texto === '') return { ok: false, motivo: 'vacio' }
  return { ok: true, valor: texto }
}

/** El mensaje (en voseo) de un motivo, para un 400. */
export function mensajeDeCampo(motivo: MotivoDeCampo, max: number): string {
  if (motivo === 'controles') return T.controles
  if (motivo === 'largo') return T.largo(max)
  if (motivo === 'vacio') return T.vacio
  return T.tipo
}

/**
 * Lo mismo para un esquema de Zod: texto recortado, con tope y sin caracteres de control. Con `obligatorio`, no puede
 * quedar vacío. Sin él queda en '' si no viene (un campo opcional).
 */
export function textoSeguro({ max, variasLineas = false, obligatorio = false }: OpcionesDeCampo) {
  const recortado = z.string().trim()
  const conTope = (obligatorio ? recortado.min(1, { message: T.vacio }) : recortado).max(max, { message: T.largo(max) })
  return conTope.refine((t) => !tieneControles(t, variasLineas), { message: T.controles })
}

/**
 * Un dato que no escribe nadie a mano (el nombre y el tipo de un archivo subido, un identificador de ícono): sin
 * caracteres de control y con tope, en silencio. `null` si no queda nada o no era texto.
 */
export function metadatoLimpio(valor: unknown, max: number): string | null {
  if (typeof valor !== 'string') return null
  const limpio = sinControles(valor).trim().slice(0, max).trim()
  return limpio === '' ? null : limpio
}

/** Un identificador corto en minúsculas («book-open», «teal»); lo que no lo es, el valor por defecto. */
export function identificadorCorto(valor: unknown, porDefecto: string): string {
  return typeof valor === 'string' && /^[a-z0-9-]{1,30}$/.test(valor) ? valor : porDefecto
}

/** El nombre de una persona tal como se guarda: sin controles, con los espacios juntados y con tope. Lo que no es texto, vacío. */
export function nombreDePersonaLimpio(valor: unknown, max: number): string {
  if (typeof valor !== 'string') return ''
  return sinControles(valor.replace(/\s+/g, ' ')).replace(/ {2,}/g, ' ').trim().slice(0, max).trim()
}
