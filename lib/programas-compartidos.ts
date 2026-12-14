import { CARACTERES, type Caracter } from '@/lib/areas'
import { codigoValido, normalizarCodigo, validarCodigo, type CodigoDeDescuento } from '@/lib/codigos-descuento'
import type { Nivel } from '@/lib/types'
import { PROGRAMAS_ADMIN } from '@/lib/textos'

/**
 * BR1 · Programas compartidos: la parte pura (sin base ni IA).
 *
 * Un programa compartido es una plantilla de solo lectura que arma el admin y que el alumno copia a
 * «Me preparo solo» al entrar por /preparar?programa=<slug>. Acá viven el slug, los estados y sus
 * transiciones, la validación del temario editado y el link/mensaje para pasar por WhatsApp.
 */

export const ESTADOS_DE_PROGRAMA = ['borrador', 'publicado', 'archivado'] as const
export type EstadoDePrograma = (typeof ESTADOS_DE_PROGRAMA)[number]

export interface TemaDePrograma {
  id: string
  name: string
}
export interface UnidadDePrograma {
  id: string
  name: string
  caracter?: Caracter
  topics: TemaDePrograma[]
}

export const NIVELES_DE_PROGRAMA: readonly Nivel[] = ['Primario', 'Secundario', 'Superior']

// ── Slug ────────────────────────────────────────────────────────────────────

/** Sin 0/o, 1/l/i ni u/v: se dicta y se lee sin dudas. */
export const ALFABETO_DEL_SLUG = 'abcdefghjkmnpqrstwxyz23456789'
const LARGO_DEL_SLUG = 7
const LETRAS = [...ALFABETO_DEL_SLUG].filter((c) => /[a-z]/.test(c))

/** 7 caracteres, empieza con letra (así un slug nunca se confunde con un id numérico). */
const azarSeguro = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

export function generarSlug(azar: () => number = azarSeguro): string {
  const tomar = (de: readonly string[] | string) => de[Math.min(de.length - 1, Math.floor(azar() * de.length))]
  let slug = tomar(LETRAS)
  while (slug.length < LARGO_DEL_SLUG) slug += tomar(ALFABETO_DEL_SLUG)
  return slug
}

export function slugValido(valor: unknown): valor is string {
  return typeof valor === 'string' && /^[a-z][a-z0-9]{4,15}$/.test(valor)
}

// ── Estados ─────────────────────────────────────────────────────────────────

const TRANSICIONES: Record<EstadoDePrograma, readonly EstadoDePrograma[]> = {
  borrador: ['publicado', 'archivado'],
  publicado: ['archivado'],
  archivado: ['publicado'],
}

export function puedePasarA(desde: EstadoDePrograma, hasta: EstadoDePrograma): boolean {
  return TRANSICIONES[desde].includes(hasta)
}

export function esEstadoDePrograma(valor: unknown): valor is EstadoDePrograma {
  return typeof valor === 'string' && (ESTADOS_DE_PROGRAMA as readonly string[]).includes(valor)
}

// ── Temario ─────────────────────────────────────────────────────────────────

export const TOPE_UNIDADES = 60
export const TOPE_TEMAS_POR_UNIDAD = 100
export const TOPE_NOMBRE = 200
/** El nombre de la materia y la carrera. */
export const TOPE_NOMBRE_MATERIA = 120
/** El cuerpo de un PATCH (el temario más grande permitido entra holgado). */
export const TOPE_CUERPO_BYTES = 400_000

const limpiar = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

export type ResultadoTemario = { ok: true; unidades: UnidadDePrograma[] } | { ok: false; error: string }

/**
 * El temario que viene del editor (o de la lectura): recorta nombres, descarta temas vacíos, exige al
 * menos un tema por unidad y vuelve a numerar los ids (u-1, u-1-t-1) para que reordenar no deje ids viejos.
 */
export function validarTemario(entrada: unknown): ResultadoTemario {
  const T = PROGRAMAS_ADMIN.errores
  if (!Array.isArray(entrada) || entrada.length === 0) return { ok: false, error: T.sinUnidades }
  if (entrada.length > TOPE_UNIDADES) return { ok: false, error: T.demasiadasUnidades(TOPE_UNIDADES) }

  const unidades: UnidadDePrograma[] = []
  for (const [i, cruda] of entrada.entries()) {
    const u = (cruda ?? {}) as { name?: unknown; caracter?: unknown; topics?: unknown }
    const nombre = limpiar(u.name)
    if (!nombre) return { ok: false, error: T.unidadSinNombre(i + 1) }
    if (nombre.length > TOPE_NOMBRE) return { ok: false, error: T.nombreLargo(nombre) }
    const temasCrudos = Array.isArray(u.topics) ? u.topics : []
    const temas = temasCrudos.map((t) => limpiar((t as { name?: unknown } | null)?.name)).filter(Boolean)
    if (temas.length === 0) return { ok: false, error: T.unidadSinTemas(nombre) }
    if (temas.length > TOPE_TEMAS_POR_UNIDAD) return { ok: false, error: T.demasiadosTemas(nombre, TOPE_TEMAS_POR_UNIDAD) }
    const largo = temas.find((t) => t.length > TOPE_NOMBRE)
    if (largo) return { ok: false, error: T.nombreLargo(largo) }

    const id = `u-${i + 1}`
    const caracter = (CARACTERES as readonly unknown[]).includes(u.caracter) ? (u.caracter as Caracter) : undefined
    unidades.push({
      id,
      name: nombre,
      ...(caracter ? { caracter } : {}),
      topics: temas.map((name, j) => ({ id: `${id}-t-${j + 1}`, name })),
    })
  }
  return { ok: true, unidades }
}

// ── Datos del programa ──────────────────────────────────────────────────────

export interface DatosDelPrograma {
  nombre: string
  carrera: string
  anio: number | null
  nivel: Nivel
}

export function validarDatosDelPrograma(entrada: {
  nombre: unknown
  carrera: unknown
  anio: unknown
  nivel: unknown
}): { ok: true; datos: DatosDelPrograma } | { ok: false; error: string } {
  const T = PROGRAMAS_ADMIN.errores
  const nombre = limpiar(entrada.nombre)
  if (!nombre) return { ok: false, error: T.sinNombre }
  if (nombre.length > TOPE_NOMBRE_MATERIA) return { ok: false, error: T.nombreLargo(nombre) }
  const carrera = limpiar(entrada.carrera)
  if (carrera.length > TOPE_NOMBRE_MATERIA) return { ok: false, error: T.nombreLargo(carrera) }
  const anio = entrada.anio === null || entrada.anio === undefined || entrada.anio === '' ? null : entrada.anio
  if (anio !== null && (typeof anio !== 'number' || !Number.isInteger(anio) || anio < 1 || anio > 10)) return { ok: false, error: T.anioInvalido }
  if (!(NIVELES_DE_PROGRAMA as readonly unknown[]).includes(entrada.nivel)) return { ok: false, error: T.nivelInvalido }
  return { ok: true, datos: { nombre, carrera, anio, nivel: entrada.nivel as Nivel } }
}

// ── Reordenar ───────────────────────────────────────────────────────────────

/** Una copia con el elemento `indice` movido una posición (-1 arriba, 1 abajo). En el borde, no cambia nada. */
export function moverElemento<T>(lista: readonly T[], indice: number, sentido: -1 | 1): T[] {
  const copia = [...lista]
  const destino = indice + sentido
  if (indice < 0 || indice >= copia.length || destino < 0 || destino >= copia.length) return copia
  ;[copia[indice], copia[destino]] = [copia[destino], copia[indice]]
  return copia
}

// ── Link y mensaje ──────────────────────────────────────────────────────────

/** `<origen>/preparar?programa=<slug>[&codigo=<CÓDIGO>]`. Un código que no es de los nuestros no se suma. */
/** Un id numérico de la URL que entra en un int4; si no, no puede existir (y no se consulta). */
export function idNumericoValido(clave: string): number | null {
  if (!/^\d{1,10}$/.test(clave)) return null
  const n = Number(clave)
  return n >= 1 && n <= 2_147_483_647 ? n : null
}

export function linkDelPrograma(origen: string, slug: string, codigo: string): string {
  const base = `${origen.replace(/\/+$/, '')}/preparar?programa=${encodeURIComponent(slug)}`
  const limpio = normalizarCodigo(codigo)
  return limpio && codigoValido(limpio) ? `${base}&codigo=${encodeURIComponent(limpio)}` : base
}

export function mensajeParaWhatsApp({ nombre, link }: { nombre: string; link: string }): string {
  return PROGRAMAS_ADMIN.mensajeWhatsApp(nombre, link)
}

/**
 * BR11 · Lo que Mauro ve mientras escribe el código del link: si existe y de cuánto es. Es la misma validación del pago
 * (`validarCodigo`) para el pase de un alumno que lo usa por primera vez: no inventa reglas. Sin lista de códigos
 * (no se pudo leer) o sin texto, no dice nada.
 */
export function estadoDelCodigoDelLink(
  texto: string,
  codigos: readonly CodigoDeDescuento[] | null,
  ahora: Date,
): { tipo: 'ok' | 'aviso'; texto: string } | null {
  const limpio = normalizarCodigo(texto)
  if (!limpio || codigos === null) return null
  const E = PROGRAMAS_ADMIN.compartir.codigoEstado
  if (!codigoValido(limpio)) return { tipo: 'aviso', texto: E.formato }
  const codigo = codigos.find((c) => c.codigo === limpio) ?? null
  const r = validarCodigo({ codigo, que: { plan: 'pase_alumno', forma: 'pase' }, primerUsoDeLaPersona: null, ahora })
  if (!r.ok) return { tipo: 'aviso', texto: E[r.motivo] }
  return { tipo: 'ok', texto: E.ok(r.codigo.porcentaje, r.codigo.meses, Math.max(0, r.codigo.usosMaximos - r.codigo.usosHechos)) }
}
