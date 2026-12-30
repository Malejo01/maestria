/**
 * Tandas AA3 + AB2 · /profes: lo que se decide sin pantalla.
 *
 * El botón «Empezar gratis» lleva al ingreso del docente y vuelve a su panel,
 * conservando de dónde vino (`origen` y `ref`, que en el anuncio de Meta es la
 * campaña `AD-…`). El middleware ya guardó eso en la cookie en la primera
 * visita; repetirlo en la URL es por si la cookie no se pudo escribir.
 */
import { normalizarRef, normalizarUtm } from '@/lib/origen'

export const DESTINO_DEL_DOCENTE = '/teacher'

/** `/sign-in?rol=docente&callbackUrl=/teacher` más el `origen`, el `ref` y las UTM que traía la página, ya limpios. */
export function linkParaEmpezar(params: URLSearchParams | null | undefined): string {
  // BJ1: no se fija la modalidad: la bienvenida pregunta «¿Cómo das clases?» (Particulares, En un curso, Las dos).
  const destino = new URLSearchParams({ rol: 'docente', callbackUrl: DESTINO_DEL_DOCENTE })
  // El canal se pasa tal cual si tiene forma de canal (`meta`, `ig`…): quien lo
  // valida contra la lista es el middleware al guardar la cookie (lib/origen.ts).
  const origen = params?.get('origen')?.trim().toLowerCase() ?? ''
  // BU1 (C16): sin canal, `origen=profes`: es lo que deja cargar el píxel en /sign-in (solo depende de la URL). No es un canal.
  destino.set('origen', /^[a-z]{2,12}$/.test(origen) ? origen : 'profes')
  const ref = params ? normalizarRef(params.get('ref')) : null
  if (ref) destino.set('ref', ref)
  // L60-5: las UTM también viajan, por si la cookie de origen no se escribió.
  for (const clave of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
    const valor = normalizarUtm(params?.get(clave))
    if (valor) destino.set(clave, valor)
  }
  return `/sign-in?${destino.toString()}`
}

// ─── BU2 · /profes por ángulo ────────────────────────────────────────────────

/** Los tres ángulos del kit de anuncios (`docs/anuncios/kit-2026-12.md`). */
export const ANGULOS = ['a1', 'a2', 'a3'] as const
export type Angulo = (typeof ANGULOS)[number]

export const esAngulo = (v: unknown): v is Angulo => typeof v === 'string' && (ANGULOS as readonly string[]).includes(v)

/**
 * Qué ángulo pide la URL. `?a=1|2|3` manda; si no, el prefijo de `utm_content` (`a1-falta-feed45`, `a2-…`, `a3-…`,
 * o solo `a1`). Cualquier otra cosa (`a4-…`, `a12-x`, `a1x`, vacío) es «sin ángulo»: la página de siempre.
 */
export function anguloDeLaUrl(params: URLSearchParams | null | undefined): Angulo | null {
  if (!params) return null
  const explicito = params.get('a')?.trim()
  if (explicito && /^[123]$/.test(explicito)) return `a${explicito}` as Angulo
  const contenido = normalizarUtm(params.get('utm_content'))
  const m = contenido ? /^(a[123])(?:[-_.]|$)/.exec(contenido) : null
  return m ? (m[1] as Angulo) : null
}

/**
 * BU2: `/profes` es estática, así que el ángulo no se lee en la página: el proxy reescribe `/profes?…` a la variante
 * estática `/profes/a1` (sin cambiar la URL del navegador ni perder las UTM, que viajan en la misma query).
 * Devuelve la ruta destino o null (otra ruta, o sin ángulo).
 */
export function reescrituraDeProfes(pathname: string, params: URLSearchParams | null | undefined): string | null {
  if (pathname !== '/profes' && pathname !== '/profes/') return null
  const angulo = anguloDeLaUrl(params)
  return angulo ? `/profes/${angulo}` : null
}

/** BU2: qué captura va primero en «Lo que vas a ver» (la del ángulo; el resto, en el orden de siempre). */
export type ClavePantalla = 'paraHoy' | 'revision' | 'enVivo'
const ORDEN_DE_PANTALLAS: Record<Angulo | 'base', readonly ClavePantalla[]> = {
  base: ['paraHoy', 'revision', 'enVivo'],
  a1: ['paraHoy', 'revision', 'enVivo'], // la ficha del alumno ya va arriba, en la tarjeta de ejemplo
  a2: ['revision', 'paraHoy', 'enVivo'],
  a3: ['paraHoy', 'revision', 'enVivo'],
}
export const pantallasDelAngulo = (angulo: Angulo | null | undefined): readonly ClavePantalla[] => ORDEN_DE_PANTALLAS[angulo ?? 'base']
