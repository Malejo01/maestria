/**
 * Ronda V · V1 — De qué canal llegó cada persona.
 *
 * Mauro difunde por Instagram, WhatsApp, Facebook, TikTok, LinkedIn y
 * YouTube. Cada link lleva `?origen=ig` (o `wa`, `fb`, `tt`, `li`, `yt`,
 * `otro`), y el de un docente que recomienda lleva además `?ref=CODIGO` (V3).
 * La primera visita guarda eso en una cookie por 30 días; al registrarse,
 * queda en `users.origen` (migración 044). Una visita posterior con otro link
 * no pisa la primera: cuenta el canal que la trajo.
 *
 * Tanda AA · AA2: el canal `meta` (los anuncios de Meta) y las campañas. El
 * link del anuncio es `/profes?origen=meta&ref=AD-<nombre>`: un `ref` que
 * empieza con `AD-` es el nombre del anuncio, NO el código de referido de un
 * docente. Viaja en el mismo lugar que el ref (cookie y `users.origen_ref`,
 * sin migración) y se separa al leerlo con `separarRef`: nunca llega a
 * `registrarReferido` como referido. Por eso ningún código de docente puede
 * empezar con `AD-` (ver `codigoParaDocente`).
 *
 * Todo esto es puro (lo usan el middleware, el registro y el panel).
 */

export const CANALES = ['ig', 'wa', 'fb', 'tt', 'li', 'yt', 'meta', 'otro'] as const
export type Canal = (typeof CANALES)[number]

export const NOMBRE_DEL_CANAL: Record<Canal, string> = {
  ig: 'Instagram',
  wa: 'WhatsApp',
  fb: 'Facebook',
  tt: 'TikTok',
  li: 'LinkedIn',
  yt: 'YouTube',
  meta: 'Anuncio de Meta',
  otro: 'Otro',
}

export const COOKIE_DE_ORIGEN = 'maestria_origen'
export const DIAS_DE_LA_COOKIE = 30

export const esCanal = (v: unknown): v is Canal => typeof v === 'string' && (CANALES as readonly string[]).includes(v)

export interface Origen {
  origen: Canal | null
  /** El código de referido (V3), en mayúsculas. Nunca uno que empiece con `AD-`. */
  ref: string | null
  /** AA2: el anuncio (`AD-<nombre>`), en mayúsculas. Sólo está si vino uno. */
  campana?: string
  /** El día de la primera visita (AAAA-MM-DD). */
  el?: string
  /** AW1: las UTM del link, en minúsculas y limpias. Sólo están si vinieron. */
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  /** BF3: `utm_content`, lo que distingue un anuncio de otro dentro de la campaña. */
  utmContent?: string
}

/** AW1: un valor de UTM: minúsculas, letras, números y `_ . -`, hasta 60. Si no, nada. */
export function normalizarUtm(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const limpio = valor.trim().toLowerCase()
  return /^[a-z0-9][a-z0-9_.-]{0,59}$/.test(limpio) ? limpio : null
}

/** AW1: los `utm_source` que son un anuncio de Meta. */
export const UTM_SOURCE_DE_META = ['meta', 'facebook', 'instagram', 'fb', 'ig'] as const
export const esUtmDeMeta = (v: unknown): boolean => typeof v === 'string' && (UTM_SOURCE_DE_META as readonly string[]).includes(v)

/** Un código de referido válido: letras, números y guiones, de 3 a 40. */
export function normalizarRef(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const limpio = valor.trim().toUpperCase()
  return /^[A-Z0-9][A-Z0-9-]{2,39}$/.test(limpio) ? limpio : null
}

/** AA2: el prefijo de los anuncios. `ref=AD-…` es una campaña, no un referido. */
export const PREFIJO_DE_CAMPANA = 'AD-'

/** AA2: si un ref (ya normalizado o no) es el nombre de un anuncio. */
export function esCampana(ref: unknown): boolean {
  const limpio = normalizarRef(ref)
  return limpio !== null && limpio.startsWith(PREFIJO_DE_CAMPANA) && limpio.length > PREFIJO_DE_CAMPANA.length
}

/** AA2: separa lo que vino en `ref`: o es un código de referido, o es una campaña. Nunca las dos. */
export function separarRef(valor: unknown): { ref: string | null; campana?: string } {
  const limpio = normalizarRef(valor)
  if (limpio === null) return { ref: null }
  if (limpio.startsWith(PREFIJO_DE_CAMPANA)) return esCampana(limpio) ? { ref: null, campana: limpio } : { ref: null }
  return { ref: limpio }
}

/**
 * Lo que trae la URL. Un `origen` desconocido cuenta como "otro" (alguien
 * armó un link a mano); sin `origen` pero con `ref`, el canal no se sabe.
 */
export function origenDeLaUrl(params: URLSearchParams): Origen | null {
  const pedido = params.get('origen')?.trim().toLowerCase() ?? ''
  // BU1: `origen=profes` solo le avisa al píxel que viene del embudo de docentes (lib/pixel-guardia.ts); no es un canal.
  // L61-3 y L61-4: `origen=institutos` y `origen=cursos` dicen de qué página viene el alta; tampoco son canales.
  const crudo = ['profes', 'cursos', 'institutos'].includes(pedido) ? '' : pedido
  const { ref, campana } = separarRef(params.get('ref'))
  const utmSource = normalizarUtm(params.get('utm_source'))
  const utmMedium = normalizarUtm(params.get('utm_medium'))
  const utmCampaign = normalizarUtm(params.get('utm_campaign'))
  const utmContent = normalizarUtm(params.get('utm_content'))
  // AW1: sin `origen=`, un utm_source de Meta cuenta como canal `meta`; y un
  // utm_campaign `AD-…` sin ref es el anuncio (igual que `ref=AD-…`).
  const origen = crudo ? (esCanal(crudo) ? crudo : 'otro') : esUtmDeMeta(utmSource) ? 'meta' : null
  const deLaUtm = !ref && !campana ? separarRef(params.get('utm_campaign')).campana : undefined
  const anuncio = campana ?? deLaUtm
  if (!origen && !ref && !anuncio && !utmSource && !utmMedium && !utmCampaign && !utmContent) return null
  const o: Origen = anuncio ? { origen, ref, campana: anuncio } : { origen, ref }
  if (utmSource) o.utmSource = utmSource
  if (utmMedium) o.utmMedium = utmMedium
  if (utmCampaign) o.utmCampaign = utmCampaign
  if (utmContent) o.utmContent = utmContent
  return o
}

/** El valor de la cookie: `ig|CODIGO|2026-11-23`. AA2: la campaña va en el lugar del ref (`meta|AD-X|…`). */
export function cookieDeOrigen(o: Origen, ahora: Date): string {
  const base = [o.origen ?? '', o.campana ?? o.ref ?? '', ahora.toISOString().slice(0, 10)]
  // AW1: las UTM van DESPUÉS de los tres campos de siempre; una cookie vieja (3 campos) se sigue leyendo.
  // BF3: `utm_content` es el 7.º campo; una cookie de 6 campos (sin él) se sigue leyendo.
  if (o.utmSource || o.utmMedium || o.utmCampaign || o.utmContent) {
    base.push(o.utmSource ?? '', o.utmMedium ?? '', o.utmCampaign ?? '')
    if (o.utmContent) base.push(o.utmContent)
  }
  return base.join('|')
}

export function leerCookieDeOrigen(valor: string | null | undefined): Origen | null {
  if (!valor) return null
  const [origen, crudo, el, utmSource, utmMedium, utmCampaign, utmContent] = decodeURIComponent(valor).split('|')
  const { ref, campana } = separarRef(crudo)
  const o: Origen = { origen: esCanal(origen) ? origen : null, ref, el: /^\d{4}-\d{2}-\d{2}$/.test(el ?? '') ? el : undefined }
  if (campana) o.campana = campana
  const fuente = normalizarUtm(utmSource)
  const medio = normalizarUtm(utmMedium)
  const camp = normalizarUtm(utmCampaign)
  const contenido = normalizarUtm(utmContent)
  if (fuente) o.utmSource = fuente
  if (medio) o.utmMedium = medio
  if (camp) o.utmCampaign = camp
  if (contenido) o.utmContent = contenido
  return o.origen || o.ref || o.campana || fuente || medio || camp || contenido ? o : null
}

/** La primera visita manda: sólo se guarda si no hay una cookie válida. */
export function cookieAGuardar(existente: string | null | undefined, params: URLSearchParams, ahora: Date): string | null {
  if (leerCookieDeOrigen(existente)) return null
  const nuevo = origenDeLaUrl(params)
  return nuevo ? cookieDeOrigen(nuevo, ahora) : null
}

/** El link de un canal para copiar (base sin barra final). */
export function linkDeCanal(base: string, canal: Canal, ref?: string | null): string {
  const url = new URL('/', base.replace(/\/+$/, '') + '/')
  url.searchParams.set('origen', canal)
  const codigo = normalizarRef(ref)
  if (codigo) url.searchParams.set('ref', codigo)
  return url.toString()
}

// ─── El panel ───────────────────────────────────────────────────────────────

export interface PersonaConOrigen {
  origen: string | null
  rol: 'DOCENTE' | 'ALUMNO' | string | null
  /** Para los docentes: el índice del paso del embudo alcanzado (0 = registro). */
  pasoDelEmbudo?: number
}

export interface FilaPorCanal {
  canal: Canal | 'sin-dato'
  docentes: number
  alumnos: number
  /** Docentes que mandaron al menos una tarea (paso 3 del embudo). */
  conTarea: number
  /** Docentes con al menos un alumno que respondió (paso 4). */
  conAlumnos: number
}

/**
 * Docentes y alumnos por canal, y cuántos docentes de cada canal llegaron a
 * mandar una tarea y a tener alumnos: la conversión del canal. Los que se
 * registraron antes de la 044 (o sin link) van en "sin dato".
 */
export function resumenPorCanal(personas: readonly PersonaConOrigen[]): FilaPorCanal[] {
  const filas = new Map<FilaPorCanal['canal'], FilaPorCanal>()
  const fila = (canal: FilaPorCanal['canal']) => {
    if (!filas.has(canal)) filas.set(canal, { canal, docentes: 0, alumnos: 0, conTarea: 0, conAlumnos: 0 })
    return filas.get(canal)!
  }
  for (const p of personas) {
    const f = fila(esCanal(p.origen) ? p.origen : 'sin-dato')
    if (p.rol === 'DOCENTE') {
      f.docentes++
      if ((p.pasoDelEmbudo ?? 0) >= 3) f.conTarea++
      if ((p.pasoDelEmbudo ?? 0) >= 4) f.conAlumnos++
    } else {
      f.alumnos++
    }
  }
  const orden: FilaPorCanal['canal'][] = [...CANALES, 'sin-dato']
  return [...filas.values()].sort((a, b) => orden.indexOf(a.canal) - orden.indexOf(b.canal))
}

/** "40 %" o "—" sin docentes. */
export const porcentaje = (parte: number, total: number) => (total > 0 ? `${Math.round((100 * parte) / total)} %` : '—')
