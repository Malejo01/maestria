/**
 * BZ1 · Los cursos del instituto, la parte que no toca la base (migración 076).
 * Decisión y revisión: docs/decisiones/bz0-institucional-2.md. La parte que lee y escribe es lib/cursos-institucion-server.ts.
 */
import { consentimientoVigente } from '@/lib/progreso-compartido'

/** Cuánto dura el link de un curso. 30 días, como los links personales: un link filtrado se apaga solo. */
export const DIAS_DEL_LINK_DE_CURSO = 30

/** El largo máximo del nombre de un curso (el `CHECK` de la 076 y la pantalla). */
export const LARGO_MAXIMO_NOMBRE_DE_CURSO = 80

/** Cursos abiertos que puede tener una docente a la vez. */
export const MAX_CURSOS_ABIERTOS = 20

/** Materias (alumnos) que puede tener un curso. Cuentan solo las activas. */
export const MAX_MATERIAS_POR_CURSO = 200

/** «Temas para reforzar» solo aparece si comparten al menos tantos alumnos. */
export const MIN_ALUMNOS_QUE_COMPARTEN = 5

/** Un alumno entra en el agregado de un tema solo con al menos tantas respuestas en él (`total`: cada consigna del TP vale 2). */
export const MIN_RESPUESTAS_POR_TEMA = 3

/** Hasta cuántos nombres de temas se muestran en «Temas para reforzar». */
export const MAX_TEMAS_PARA_REFORZAR = 5

/**
 * La clave del texto del consentimiento hacia la docente del curso. Se guarda en `teacher_programs.consentimiento_version` al
 * marcar; al cambiar el texto se sube la versión y se vuelve a pedir.
 */
export const CONSENTIMIENTO_CURSO_VERSION = 'curso-2026-12-v1'

/** E11 · La del texto que ve la alumna cuando su docente además coordina el instituto (cambia la última frase). */
export const CONSENTIMIENTO_CURSO_VERSION_COORDINACION = 'curso-2026-12-v1-coord'

/**
 * L40-d (H5) · La del texto que avisa que la coordinación ve totales (con MAESTRIA_COORDINACION_TOTALES_LINK=1). Para la docente
 * vale igual que la primera; en los totales entra SOLO quien aceptó este texto (el anterior prometía «no ve nada»).
 */
export const CONSENTIMIENTO_CURSO_VERSION_TOTALES = 'curso-2026-12-v2-totales'

/** L40-d · La versión del texto que la tarjeta le muestra a la alumna: la manda al aceptar, y se guarda solo si sigue siendo la vigente. */
export function versionDelTextoMostrado(curso: { coordina?: boolean; totales?: boolean }): string {
  if (curso.coordina) return CONSENTIMIENTO_CURSO_VERSION_COORDINACION
  return curso.totales ? CONSENTIMIENTO_CURSO_VERSION_TOTALES : CONSENTIMIENTO_CURSO_VERSION
}

/** Las dos llaves juntas: sin cualquiera de las dos, los cursos no existen (404). Solo el valor exacto `1` prende. */
/**
 * BZ5 (P2-8) · El texto del consentimiento, partido en dos párrafos en «No ve tus respuestas…» para que se lea mejor. NO cambia una palabra:
 * `a + ' ' + b` es EXACTAMENTE `texto` (por eso la versión del texto no sube). Sin esa frase, todo va en el primero.
 */
export function partirElConsentimiento(texto: string): readonly [string, string] {
  const i = texto.indexOf('No ve tus respuestas')
  if (i <= 0) return [texto, '']
  return [texto.slice(0, i).trimEnd(), texto.slice(i)]
}

export function cursosActivos(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAESTRIA_INSTITUCIONES_CURSOS === '1' && env.MAESTRIA_INSTITUCIONES === '1'
}

export type TramoDeActividad = 'esta_semana' | '1_2_semanas' | 'mas_de_2' | 'sin_actividad'

const MS_POR_DIA = 86_400_000

/**
 * El tramo de la última práctica, nunca la fecha. Es el mismo corte que hace el SQL de la vista docente (`NOW()` contra
 * `MAX(creado_el)`): menos de 7 días, de 7 a menos de 14, y más.
 */
export function tramoDeActividad(ultima: Date | string | null | undefined, ahora: Date = new Date()): TramoDeActividad {
  if (ultima === null || ultima === undefined) return 'sin_actividad'
  const t = new Date(ultima).getTime()
  if (!Number.isFinite(t)) return 'sin_actividad'
  const dias = (ahora.getTime() - t) / MS_POR_DIA
  if (dias < 7) return 'esta_semana'
  if (dias < 14) return '1_2_semanas'
  return 'mas_de_2'
}

/** El vencimiento del link de un curso. */
export function venceElDelLinkDeCurso(ahora: Date, dias: number = DIAS_DEL_LINK_DE_CURSO): Date {
  return new Date(ahora.getTime() + dias * MS_POR_DIA)
}

// ── L21-b · El link del curso avisa antes de vencer (C414) ──────────────────────────────────────────────────────────────────

/** Desde cuántos días antes del vencimiento se avisa. */
export const DIAS_DE_AVISO_DEL_LINK = 5

/** Hasta cuántos días después de vencido se sigue avisando (la misma ventana que CR2). */
const DIAS_DE_AVISO_DEL_LINK_VENCIDO = 7

export type EstadoDelLinkDelCurso = 'vigente' | 'vencePronto' | 'vencido' | 'vencidoViejo'

/**
 * Cómo está el link de un curso ABIERTO. Si sigue vigente lo dice la base (`linkVigente`); un link solo se revoca al cerrar el
 * curso, así que en un curso abierto `!linkVigente` quiere decir que venció. Solo mira el link: nada de alumnas.
 */
export function estadoDelLinkDelCurso({ linkVigente, venceEl }: { linkVigente: boolean; venceEl: string | null }, ahora: Date): EstadoDelLinkDelCurso {
  const vence = venceEl ? new Date(venceEl).getTime() : Number.NaN
  if (!Number.isFinite(vence)) return linkVigente ? 'vigente' : 'vencidoViejo'
  const faltan = vence - ahora.getTime()
  // Con la fecha ya pasada y la base diciendo que vale (relojes corridos), no se avisa: «vence el» con una fecha vieja confunde.
  if (linkVigente) return faltan > 0 && faltan <= DIAS_DE_AVISO_DEL_LINK * MS_POR_DIA ? 'vencePronto' : 'vigente'
  return -faltan <= DIAS_DE_AVISO_DEL_LINK_VENCIDO * MS_POR_DIA ? 'vencido' : 'vencidoViejo'
}

/** ¿Se muestra «Temas para reforzar»? Solo con 5 o más que comparten. */
export function seMuestranTemasParaReforzar(quienesComparten: number): boolean {
  return quienesComparten >= MIN_ALUMNOS_QUE_COMPARTEN
}

/** ¿Este alumno entra en el agregado de un tema? Con 3 o más respuestas en él. */
export function entraEnElTema(respuestasEnElTema: number): boolean {
  return respuestasEnElTema >= MIN_RESPUESTAS_POR_TEMA
}

/** ¿Un tema tiene suficientes alumnos para mostrarse? Solo con 5 o más que entran en él. */
export function temaConSuficientesAlumnos(alumnosEnElTema: number): boolean {
  return alumnosEnElTema >= MIN_ALUMNOS_QUE_COMPARTEN
}

/**
 * BZ2 · ¿El consentimiento hacia la docente del curso vale HOY? Marcado, no retirado después y dado sobre la versión ACTUAL del texto:
 * si el texto cambió (`CONSENTIMIENTO_CURSO_VERSION`), un «sí» viejo no vale y se vuelve a pedir (la casilla aparece sin marcar).
 * Lo usan la materia del alumno y la vista de la docente (BZ3). E11: con una docente que coordina vale solo la versión de ese texto.
 */
export function consentimientoDelCursoVigente(fila: { compartir: boolean; compartidoEn: string | null; retiradoEn: string | null; version: string | null }, docenteCoordina = false): boolean {
  const vigente = docenteCoordina ? CONSENTIMIENTO_CURSO_VERSION_COORDINACION : CONSENTIMIENTO_CURSO_VERSION
  const vale = fila.version === vigente || (!docenteCoordina && fila.version === CONSENTIMIENTO_CURSO_VERSION_TOTALES)
  return vale && consentimientoVigente({ compartir: fila.compartir, compartidoEn: fila.compartidoEn, retiradoEn: fila.retiradoEn })
}

// ── CI3 · La docente sugiere temas al curso (migración 077) ────────────────────────────────────────────────────────────────

/** Cuántos temas puede sugerir la docente a la vez. */
export const MAX_TEMAS_SUGERIDOS = 3

/** Cuánto dura una sugerencia. Se calcula al leer: la base guarda solo cuándo se sugirió. */
export const DIAS_DE_LA_SUGERENCIA = 7

export interface UnidadParaSugerir {
  nombre: string
  temas: { id: string; nombre: string }[]
}

/** Lo que se guarda en `cursos_institucion.sugerencia`: los nombres los pone el servidor. */
export interface TemaSugerido {
  id: string
  nombre: string
}

/**
 * Los temas de `programas_compartidos.temario` con el id con que la materia de la alumna los numera: el propio, o `ad-u-<i>-t-<j>`
 * cuando el temario no trae (el mismo relleno de `crearMateriaDelPrograma`). Conserva el orden. Los de nombre vacío no se ofrecen.
 */
export function unidadesParaSugerir(temario: unknown): UnidadParaSugerir[] {
  if (!Array.isArray(temario)) return []
  return (temario as { name?: unknown; topics?: { id?: unknown; name?: unknown }[] }[]).map((u, i) => ({
    nombre: typeof u?.name === 'string' ? u.name : '',
    temas: (Array.isArray(u?.topics) ? u.topics : [])
      .map((t, j) => ({ id: typeof t?.id === 'string' && t.id ? t.id : `ad-u-${i + 1}-t-${j + 1}`, nombre: typeof t?.name === 'string' ? t.name.trim() : '' }))
      .filter((t) => t.nombre !== ''),
  }))
}

/**
 * Los ids que mandó la docente a `{ id, nombre }` con los nombres DEL TEMARIO (nunca los que ella escriba). null si son 0 o más de
 * `MAX_TEMAS_SUGERIDOS`, si hay uno repetido o si alguno no está en el temario. Conserva el orden en que los mandó.
 */
export function resolverTemasSugeridos(temario: unknown, ids: readonly unknown[]): TemaSugerido[] | null {
  if (ids.length < 1 || ids.length > MAX_TEMAS_SUGERIDOS) return null
  const porId = new Map<string, string>()
  for (const u of unidadesParaSugerir(temario)) for (const t of u.temas) if (!porId.has(t.id)) porId.set(t.id, t.nombre)
  const salida: TemaSugerido[] = []
  for (const id of ids) {
    if (typeof id !== 'string' || !porId.has(id) || salida.some((s) => s.id === id)) return null
    salida.push({ id, nombre: porId.get(id) as string })
  }
  return salida
}

/** Los ids que corresponden a esos nombres (para precargar con «Temas para reforzar»): el primero de cada nombre, hasta el tope. */
export function idsDeLosNombres(temario: unknown, nombres: readonly string[]): string[] {
  const salida: string[] = []
  const todos = unidadesParaSugerir(temario).flatMap((u) => u.temas)
  for (const n of nombres) {
    const t = todos.find((x) => x.nombre === n)
    if (t && !salida.includes(t.id)) salida.push(t.id)
  }
  return salida.slice(0, MAX_TEMAS_SUGERIDOS)
}

/** Cuándo vence una sugerencia hecha en `sugeridaEl`. */
export function venceLaSugerencia(sugeridaEl: Date | string): Date {
  return new Date(new Date(sugeridaEl).getTime() + DIAS_DE_LA_SUGERENCIA * MS_POR_DIA)
}

export interface SugerenciaDelCurso {
  temas: string[]
  /** Hasta cuándo vale (ISO). */
  hasta: string
}

/**
 * La sugerencia que vale AHORA, o null: mal formada, sin temas o vencida. Vence a los 7 días: a los 7 días y 1 minuto ya no está.
 * Los nombres salen de lo guardado (puestos por el servidor al sugerir), nunca de otro lado.
 */
export function sugerenciaVigente(crudo: unknown, sugeridaEl: Date | string | null | undefined, ahora: Date = new Date()): SugerenciaDelCurso | null {
  if (!sugeridaEl || !crudo || typeof crudo !== 'object') return null
  const desde = new Date(sugeridaEl)
  if (Number.isNaN(desde.getTime())) return null
  const lista = (crudo as { temas?: unknown }).temas
  if (!Array.isArray(lista)) return null
  const temas = lista
    .map((t) => (t && typeof t === 'object' && typeof (t as { nombre?: unknown }).nombre === 'string' ? (t as { nombre: string }).nombre.trim() : ''))
    .filter(Boolean)
    .slice(0, MAX_TEMAS_SUGERIDOS)
  if (temas.length === 0) return null
  const hasta = venceLaSugerencia(desde)
  if (ahora.getTime() >= hasta.getTime()) return null
  return { temas, hasta: hasta.toISOString() }
}

export interface SugerenciaVencida {
  temas: string[]
  /** Los ids que siguen en el temario del programa (lo que se manda al sugerir de nuevo). */
  ids: string[]
  /** Cuándo venció (ISO). */
  vencioEl: string
}

/**
 * CO2 · Lo que la docente sugirió y ya venció (la base no lo borra: solo «Quitar» lo pone en NULL). Solo si NO está vigente, está bien
 * formada y queda al menos un tema que siga en el temario; los que ya no están salen de `ids` y de `temas`. Es lo que la docente
 * guardó: no lleva nada de alumnas. La alumna no la ve nunca (`sugerenciaParaLaMateria` lee solo la vigente).
 */
export function sugerenciaVencida(crudo: unknown, sugeridaEl: Date | string | null | undefined, ahora: Date, temario: unknown): SugerenciaVencida | null {
  if (!sugeridaEl || !crudo || typeof crudo !== 'object') return null
  const desde = new Date(sugeridaEl)
  if (Number.isNaN(desde.getTime())) return null
  const lista = (crudo as { temas?: unknown }).temas
  if (!Array.isArray(lista)) return null
  const vencio = venceLaSugerencia(desde)
  if (ahora.getTime() < vencio.getTime()) return null
  const enElTemario = new Set(unidadesParaSugerir(temario).flatMap((u) => u.temas.map((t) => t.id)))
  const ids: string[] = []
  const temas: string[] = []
  for (const t of lista) {
    const id = (t as { id?: unknown } | null)?.id
    const nombre = (t as { nombre?: unknown } | null)?.nombre
    if (typeof id !== 'string' || typeof nombre !== 'string' || !nombre.trim() || !enElTemario.has(id) || ids.includes(id)) continue
    if (ids.length >= MAX_TEMAS_SUGERIDOS) break
    ids.push(id)
    temas.push(nombre.trim())
  }
  return ids.length === 0 ? null : { temas, ids, vencioEl: vencio.toISOString() }
}

/** CO6b · Hubo una sugerencia con temas, ya venció y ninguno sigue en el programa (`sugerenciaVencida` da null). */
export function sugerenciaVencidaSinTemas(crudo: unknown, sugeridaEl: Date | string | null | undefined, ahora: Date, temario: unknown): boolean {
  if (!sugeridaEl || !crudo || typeof crudo !== 'object') return false
  const desde = new Date(sugeridaEl)
  if (Number.isNaN(desde.getTime()) || ahora.getTime() < venceLaSugerencia(desde).getTime()) return false
  const lista = (crudo as { temas?: unknown }).temas
  const hubo = Array.isArray(lista) && lista.some((t) => typeof (t as { id?: unknown } | null)?.id === 'string' && typeof (t as { nombre?: unknown } | null)?.nombre === 'string')
  return hubo && sugerenciaVencida(crudo, sugeridaEl, ahora, temario) === null
}

/** CR2 · Cómo está la sugerencia de un curso para la docente que vuelve: vigente (hasta cuándo) o vencida (desde cuándo). */
export type EstadoDeLaSugerencia = { estado: 'vigente'; venceEl: string } | { estado: 'vencida'; vencioEl: string }

/**
 * CR2 · Un solo estado por curso, para la lista de cursos y para «Hoy». null: sin sugerencia, mal formada, o vencida sin ningún tema
 * que siga en el programa (no hay nada que volver a sugerir). Solo lo que la docente guardó: nada de alumnas.
 */
export function estadoDeLaSugerencia(crudo: unknown, sugeridaEl: Date | string | null | undefined, ahora: Date, temario: unknown): EstadoDeLaSugerencia | null {
  const vigente = sugerenciaVigente(crudo, sugeridaEl, ahora)
  if (vigente) return { estado: 'vigente', venceEl: vigente.hasta }
  const vencida = sugerenciaVencida(crudo, sugeridaEl, ahora, temario)
  return vencida ? { estado: 'vencida', vencioEl: vencida.vencioEl } : null
}

/** Minúsculas, sin tildes ni signos, espacios simples: «Números Reales.» y «numeros  reales» son el mismo tema. */
export function nombreNormalizadoDelTema(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()
}

/**
 * Cruza la sugerencia con las unidades de la materia de la alumna por nombre normalizado y devuelve los nombres DE SU materia (los
 * que `empezar` sabe pedir). Un tema que no está en su materia se descarta; sin ninguno, null (no se dibuja el bloque).
 */
export function temasSugeridosEnLaMateria(sugeridos: readonly string[], unidadesDeLaAlumna: unknown): string[] | null {
  if (!Array.isArray(unidadesDeLaAlumna)) return null
  const suyos = new Map<string, string>()
  for (const u of unidadesDeLaAlumna as { topics?: { name?: unknown }[] }[]) {
    for (const t of Array.isArray(u?.topics) ? u.topics : []) {
      if (typeof t?.name !== 'string') continue
      const clave = nombreNormalizadoDelTema(t.name)
      if (clave && !suyos.has(clave)) suyos.set(clave, t.name)
    }
  }
  const salida: string[] = []
  for (const s of sugeridos) {
    const suyo = suyos.get(nombreNormalizadoDelTema(s))
    if (suyo && !salida.includes(suyo)) salida.push(suyo)
  }
  return salida.length > 0 ? salida : null
}
