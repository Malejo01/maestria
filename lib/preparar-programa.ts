import { esVueltaDePreparar } from '@/lib/codigo-del-link'
import { slugValido } from '@/lib/programas-compartidos'
import { DIAS_MAXIMOS_ADELANTE, diasHasta, esFechaValida } from '@/lib/preparacion'

/**
 * BR2 · El link `/preparar?programa=<slug>[&codigo=…]` (parte pura).
 *
 * El slug viaja en la URL y dentro del `callbackUrl` del ingreso con Google, igual que el código (BI4): la vuelta de Google
 * tiene que traer los dos o la persona cae en la página de siempre y pierde el programa.
 */

/** El slug del link, o null si no viene o no tiene forma de slug (nunca se consulta ni se muestra algo raro). */
export function programaDelLink(valor: unknown): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor
  return typeof texto === 'string' && slugValido(texto) ? texto : null
}

/** A dónde vuelve el ingreso: la misma página, con el programa y el código si lo hay. */
export function vueltaDelPrograma(slug: string, codigo: string | null): string {
  const base = `/preparar?programa=${encodeURIComponent(slug)}`
  return codigo ? `${base}&codigo=${encodeURIComponent(codigo)}` : base
}

/** El ingreso con Google (sin JavaScript) que vuelve a la página del programa. */
export function linkDeEntradaAlPrograma(slug: string, codigo: string | null): string {
  return `/sign-in?rol=alumno&callbackUrl=${encodeURIComponent(vueltaDelPrograma(slug, codigo))}`
}

/** La materia de «Me preparo solo»: el nombre del programa, tal cual. */
export function nombreDeLaMateriaDelPrograma(nombre: string): string {
  return nombre.trim().slice(0, 120)
}

export type FechaDeRendir = { ok: true; fecha: string | null } | { ok: false }

/**
 * «¿Cuándo rendís?»: una fecha de hoy (Argentina) en adelante y no más allá de dos años, o null («Todavía no sé»).
 * `undefined` y cadena vacía valen «todavía no sé». Cualquier otra cosa se rechaza.
 */
export function fechaDeRendir(valor: unknown, ahora: Date = new Date()): FechaDeRendir {
  if (valor === null || valor === undefined || valor === '') return { ok: true, fecha: null }
  if (typeof valor !== 'string' || !esFechaValida(valor)) return { ok: false }
  const dias = diasHasta(valor, ahora)
  if (dias < 0 || dias > DIAS_MAXIMOS_ADELANTE) return { ok: false }
  return { ok: true, fecha: valor }
}

/**
 * El programa del link se recuerda en el navegador mientras dura el alta: quien entra con Google por primera vez pasa por la
 * bienvenida antes de volver, y esa pantalla lo manda a `/preparar?programa=…` en vez de a `/autodidacta` (si no, perdería
 * el programa). Dura lo mismo que la marca «viene de preparar»: 2 horas.
 */
export const CLAVE_DEL_PROGRAMA = 'maestria:programa-del-link'
export const VIGENCIA_DEL_PROGRAMA_MS = 2 * 60 * 60 * 1000

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

export function recordarPrograma(almacen: Almacen | null | undefined, valor: unknown, ahora: number = Date.now()): string | null {
  const slug = programaDelLink(valor)
  if (!slug || !almacen) return null
  try {
    almacen.setItem(CLAVE_DEL_PROGRAMA, JSON.stringify({ slug, vence: ahora + VIGENCIA_DEL_PROGRAMA_MS }))
  } catch {
    /* sin almacenamiento: la bienvenida manda a /autodidacta como siempre */
  }
  return slug
}

/** El recordado, o null si venció, está roto o no es un slug. */
export function programaRecordado(almacen: Almacen | null | undefined, ahora: number = Date.now()): string | null {
  try {
    const crudo = almacen?.getItem(CLAVE_DEL_PROGRAMA)
    if (!crudo) return null
    const dato = JSON.parse(crudo) as { slug?: unknown; vence?: unknown }
    if (typeof dato.vence !== 'number' || dato.vence <= ahora) return null
    return programaDelLink(dato.slug)
  } catch {
    return null
  }
}

export function olvidarPrograma(almacen: Partial<Pick<Storage, 'removeItem'>> | null | undefined): void {
  try {
    almacen?.removeItem?.(CLAVE_DEL_PROGRAMA)
  } catch {
    /* nada que borrar */
  }
}

/**
 * L58 (C691) · Con la sesión ya iniciada no se pasa por «Entrá con Google»: el programa del link se recuerda desde la propia URL,
 * cuando la bienvenida tapa `/preparar?programa=…`. `true` si había uno.
 */
export function recordarProgramaDeLaUrl(almacen: Almacen | null | undefined, pathname: string, search: string): boolean {
  if (!esVueltaDePreparar(pathname)) return false
  return recordarPrograma(almacen, new URLSearchParams(search).get('programa')) !== null
}

/** A dónde manda la bienvenida de quien viene a preparar: la página del programa si lo trajo, si no el paso de siempre. */
export function destinoDeLaBienvenida(programa: string | null, codigo: string | null, porDefecto: string): string {
  return programa ? vueltaDelPrograma(programa, codigo) : porDefecto
}
