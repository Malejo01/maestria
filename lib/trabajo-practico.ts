/**
 * Tanda BI · BI3 — El trabajo práctico del modo «Me preparo solo para un examen» (puro).
 *
 * Son de 2 a 4 consignas de desarrollo (explicar, justificar, resolver con procedimiento o
 * analizar un caso). La IA corrige cada respuesta con una rúbrica y devuelve, por consigna:
 * qué estuvo bien, qué faltó, una sugerencia y un nivel. SIN nota numérica.
 *
 * Niveles que ve el alumno: Logrado / En proceso / Inicial. Equivalen a los de la respuesta
 * larga de `lib/ensayo.ts` (logrado / parcial / no_logrado).
 *
 * PESO EN EL PROGRESO POR TEMA. El progreso (`autodidacta_resultados.por_tema`, `{tema,
 * correctas, total}`) cuenta respuestas de cuestionario. Cada consigna vale **2 respuestas**:
 *   Logrado = 2 de 2 · En proceso = 1 de 2 · Inicial = 0 de 2.
 * Así un TP de 3 consignas pesa como 6 preguntas, más que una pregunta suelta (una consigna de
 * desarrollo pide más que tildar una opción) pero sin tapar lo que mostró el cuestionario. Con
 * este peso, un tema pasa a «sabido» (≥ 70 % con al menos 2 respuestas) con un solo Logrado,
 * y con un En proceso queda en «reforzar» (50 %). Las consignas del mismo tema se suman.
 */
import { LARGO_MAXIMO_RESPUESTA, limpiarRespuesta, type Nivel } from '@/lib/ensayo'
import type { ResultadoDeTema } from '@/lib/autodidacta'
import { sinTildesYEspacios } from '@/lib/texto-comparable'

export const MINIMO_CONSIGNAS = 2
export const MAXIMO_CONSIGNAS = 4
export const MINIMO_RESPUESTA = 20
export const LARGO_MAXIMO_TEXTO = 600
/** Cuántas respuestas de cuestionario vale cada consigna. */
export const PESO_DE_LA_CONSIGNA = 2
export const MAXIMO_TEMAS = 12
/** BK2: el enunciado del comentario trae un fragmento breve (hasta ~700) más la consigna. */
export const LARGO_MAXIMO_ENUNCIADO_COMENTARIO = 1800

/**
 * BK2: a los cuatro de BI3 se suman `planificacion` (planificar una actividad), `procedimiento` (resolver con el
 * procedimiento a la vista: la rúbrica mira cómo se llegó, no sólo el resultado) y `comentario` (comentar un texto
 * o una fuente breve que escribe la IA). El análisis de un caso didáctico es `caso`.
 */
export const TIPOS_DE_CONSIGNA = ['explicar', 'justificar', 'resolver', 'caso', 'planificacion', 'procedimiento', 'comentario'] as const
export type TipoDeConsigna = (typeof TIPOS_DE_CONSIGNA)[number]

/**
 * BK2 · El TIPO DE TRABAJO que elige el alumno (un nivel arriba de la consigna): condiciona todas las consignas
 * del trabajo. `variado` es el de BI3 (la IA mezcla explicar, justificar, resolver y caso); los otros cuatro piden
 * consignas de un solo tipo de consigna, el que se llama igual.
 */
export const TIPOS_DE_TRABAJO = ['variado', 'caso', 'planificacion', 'procedimiento', 'comentario'] as const
export type TipoDeTrabajo = (typeof TIPOS_DE_TRABAJO)[number]
export const TIPO_DE_TRABAJO_POR_DEFECTO: TipoDeTrabajo = 'variado'

export function esTipoDeTrabajo(valor: unknown): valor is TipoDeTrabajo {
  return (TIPOS_DE_TRABAJO as readonly unknown[]).includes(valor)
}

/** Lo que llega del navegador: un tipo conocido, o el de siempre. */
export function tipoDeTrabajoDelPedido(valor: unknown): TipoDeTrabajo {
  return esTipoDeTrabajo(valor) ? valor : TIPO_DE_TRABAJO_POR_DEFECTO
}

/** Qué tipo se sugiere según el área de la materia (null: ninguno en particular, queda «variado»). */
export function tipoDeTrabajoSugerido(area: string | null | undefined): TipoDeTrabajo {
  switch (area) {
    case 'matematica':
    case 'estadistica':
    case 'fisica':
    case 'quimica':
      return 'procedimiento'
    case 'sociales':
    case 'lengua':
      return 'comentario'
    case 'educacion':
      return 'caso'
    default:
      return TIPO_DE_TRABAJO_POR_DEFECTO
  }
}

/** BK2 · Qué mira además la corrección en cada tipo de consigna (va al prompt de corrección). */
export function criterioDelTipo(tipo: TipoDeConsigna): string {
  switch (tipo) {
    case 'procedimiento':
      return 'Mirá el PROCEDIMIENTO, no sólo el resultado: un resultado correcto sin los pasos que lo justifican no alcanza para "logrado"; un procedimiento correcto con un error de cuenta menor no baja de "parcial".'
    case 'planificacion':
      return 'Es una planificación: tiene que tener propósito o aprendizaje esperado, secuencia de momentos, consigna o actividad concreta para los alumnos y alguna forma de ver si aprendieron. Una lista de ideas sueltas es "parcial" como mucho.'
    case 'comentario':
      return 'Es un comentario del fragmento de la consigna: tiene que apoyarse en lo que dice el fragmento (idea central, contexto, intención) y relacionarlo con el tema. Un resumen sin análisis o un comentario que ignora el fragmento es "parcial" como mucho.'
    case 'caso':
      return 'Es el análisis de un caso: tiene que describir con precisión lo que ocurre en el caso, interpretarlo con los conceptos del tema y proponer una intervención.'
    default:
      return ''
  }
}

export const NIVELES_TP = ['logrado', 'en_proceso', 'inicial'] as const
export type NivelTP = (typeof NIVELES_TP)[number]

const DEL_NIVEL_DE_ENSAYO: Record<Nivel, NivelTP> = { logrado: 'logrado', parcial: 'en_proceso', no_logrado: 'inicial' }
export const aNivelTP = (nivel: Nivel): NivelTP => DEL_NIVEL_DE_ENSAYO[nivel]

const PUNTOS: Record<NivelTP, number> = { logrado: 2, en_proceso: 1, inicial: 0 }

export interface Consigna {
  id: string
  /** Uno de los temas del programa. */
  tema: string
  tipo: TipoDeConsigna
  enunciado: string
  /** Lo que tendría una respuesta completa; la usa la corrección, no se le muestra al alumno. */
  guia: string
  /** De 2 a 4 criterios con los que se corrige. */
  criterios: string[]
}

export interface RespuestaTP {
  consignaId: string
  texto: string
}

export interface CorreccionDeConsigna {
  consignaId: string
  tema: string
  nivel: NivelTP
  bien: string
  falto: string
  sugerencia: string
}

const normal = sinTildesYEspacios

const recortar = (v: unknown, max = LARGO_MAXIMO_TEXTO) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** Los temas pedidos, sin vacíos ni repetidos y con tope. */
export function limpiarTemas(crudos: unknown): string[] {
  if (!Array.isArray(crudos)) return []
  const vistos = new Set<string>()
  const salida: string[] = []
  for (const c of crudos) {
    const t = recortar(c, 300)
    if (!t || vistos.has(normal(t))) continue
    vistos.add(normal(t))
    salida.push(t)
    if (salida.length === MAXIMO_TEMAS) break
  }
  return salida
}

/**
 * Cuántas consignas y sobre qué temas: una por tema hasta 4 (repartidas parejo si hay más temas
 * que consignas) y, con un solo tema, dos sobre ese tema.
 */
export function temasParaLasConsignas(temas: readonly string[]): string[] {
  if (temas.length === 0) return []
  if (temas.length === 1) return [temas[0], temas[0]]
  if (temas.length <= MAXIMO_CONSIGNAS) return [...temas]
  return Array.from({ length: MAXIMO_CONSIGNAS }, (_, i) => temas[Math.floor((i * temas.length) / MAXIMO_CONSIGNAS)])
}

/** Lo que devolvió la IA al generar, ya validado contra los temas pedidos. Los ids los pone el código. */
export function consignasValidas(crudas: unknown, temasPedidos: readonly string[], tipoForzado?: TipoDeConsigna): Consigna[] | null {
  if (!Array.isArray(crudas)) return null
  const permitidos = new Map(temasPedidos.map((t) => [normal(t), t]))
  const salida: Consigna[] = []
  for (const c of crudas as Record<string, unknown>[]) {
    const tema = permitidos.get(normal(String(c?.tema ?? '')))
    const tipo = tipoForzado ?? ((TIPOS_DE_CONSIGNA as readonly string[]).includes(String(c?.tipo)) ? (c.tipo as TipoDeConsigna) : 'explicar')
    // El comentario lleva el fragmento adentro del enunciado: tiene más lugar para que no quede cortado.
    const enunciado = recortar(c?.enunciado, tipo === 'comentario' ? LARGO_MAXIMO_ENUNCIADO_COMENTARIO : 1200)
    const criterios = (Array.isArray(c?.criterios) ? c.criterios : []).map((x) => recortar(x, 200)).filter((x) => x.length >= 3).slice(0, 4)
    if (!tema || enunciado.length < 20 || criterios.length < 2) continue
    salida.push({ id: `c${salida.length + 1}`, tema, tipo, enunciado, guia: recortar(c?.guia, 1200), criterios })
    if (salida.length === MAXIMO_CONSIGNAS) break
  }
  return salida.length >= MINIMO_CONSIGNAS ? salida : null
}

/** Las consignas que vuelven del navegador: se revalidan igual. Los temas tienen que ser del programa. */
export function consignasDelPedido(crudas: unknown, temasDelPrograma: readonly string[]): Consigna[] | null {
  if (!Array.isArray(crudas) || crudas.length > MAXIMO_CONSIGNAS) return null
  const revisadas = consignasValidas(crudas, temasDelPrograma)
  if (!revisadas || revisadas.length !== crudas.length) return null
  // consignasValidas renumera: se respetan los ids que vinieron, si son únicos.
  const ids = (crudas as { id?: unknown }[]).map((c) => String(c?.id ?? ''))
  return new Set(ids).size === ids.length && ids.every((i) => i.length > 0 && i.length <= 20) ? revisadas.map((c, i) => ({ ...c, id: ids[i] })) : null
}

export type ProblemaDeRespuesta = 'faltan' | 'corta' | 'larga'

/**
 * Una respuesta por consigna, ni vacía ni de una línea, ni más larga que el tope.
 * `texto` sale limpio. null si no hay problema.
 */
export function revisarRespuestas(consignas: readonly Consigna[], respuestas: unknown): { respuestas: RespuestaTP[]; problema: null } | { respuestas: null; problema: ProblemaDeRespuesta; consignaId?: string } {
  if (!Array.isArray(respuestas)) return { respuestas: null, problema: 'faltan' }
  const por = new Map<string, string>()
  for (const r of respuestas as { consignaId?: unknown; texto?: unknown }[]) {
    if (typeof r?.consignaId === 'string' && typeof r?.texto === 'string') {
      if (r.texto.length > LARGO_MAXIMO_RESPUESTA + 200) return { respuestas: null, problema: 'larga', consignaId: r.consignaId }
      por.set(r.consignaId, r.texto)
    }
  }
  const salida: RespuestaTP[] = []
  for (const c of consignas) {
    const bruto = por.get(c.id)
    if (bruto === undefined) return { respuestas: null, problema: 'faltan', consignaId: c.id }
    if (bruto.trim().length > LARGO_MAXIMO_RESPUESTA) return { respuestas: null, problema: 'larga', consignaId: c.id }
    const texto = limpiarRespuesta(bruto)
    if (texto.length < MINIMO_RESPUESTA) return { respuestas: null, problema: 'corta', consignaId: c.id }
    salida.push({ consignaId: c.id, texto })
  }
  return { respuestas: salida, problema: null }
}

/** Lo que devolvió la IA al corregir, validado: una por consigna, en orden, con un nivel válido. */
export function correccionesValidas(cruda: unknown, consignas: readonly Consigna[]): CorreccionDeConsigna[] | null {
  if (!Array.isArray(cruda) || cruda.length !== consignas.length) return null
  const salida: CorreccionDeConsigna[] = []
  for (const [i, c] of (cruda as Record<string, unknown>[]).entries()) {
    const nivel = String(c?.nivel)
    if (!(NIVELES_TP as readonly string[]).includes(nivel)) return null
    salida.push({
      consignaId: consignas[i].id,
      tema: consignas[i].tema,
      nivel: nivel as NivelTP,
      bien: recortar(c.bien),
      falto: recortar(c.falto),
      sugerencia: recortar(c.sugerencia),
    })
  }
  return salida
}

/** Lo que suma una consigna al progreso: `{correctas, total}`. */
export function puntosDelNivel(nivel: NivelTP): { correctas: number; total: number } {
  return { correctas: PUNTOS[nivel], total: PESO_DE_LA_CONSIGNA }
}

/** El `por_tema` del TP: las consignas de un mismo tema se suman. */
export function porTemaDelTP(correcciones: readonly Pick<CorreccionDeConsigna, 'tema' | 'nivel'>[]): ResultadoDeTema[] {
  const suma = new Map<string, ResultadoDeTema>()
  for (const c of correcciones) {
    const clave = normal(c.tema)
    const actual = suma.get(clave) ?? { tema: c.tema, correctas: 0, total: 0 }
    const p = puntosDelNivel(c.nivel)
    suma.set(clave, { tema: actual.tema, correctas: actual.correctas + p.correctas, total: actual.total + p.total })
  }
  return [...suma.values()]
}

/** CQ3 (D5) · Cuánto vale una consigna firmada para corregir: 7 días, porque se revoca al entregar (migración 078). */
export const VIGENCIA_DE_LA_FIRMA_MS = 7 * 24 * 60 * 60 * 1000

/** CQ3 · La válvula: sin la 078 no se recuerda qué se entregó, así que la firma no se puede alargar y vale lo de antes (24 h). */
export const VIGENCIA_SIN_REVOCAR_MS = 24 * 60 * 60 * 1000

/** Lo que se firma: JSON canónico (claves en orden fijo) de quién, qué materia, las consignas y cuándo. */
export function contenidoFirmado(userId: string, programId: number, consignas: readonly Consigna[], emitidoEn: number): string {
  return JSON.stringify({
    userId,
    programId,
    consignas: consignas.map((c) => ({ id: c.id, tema: c.tema, tipo: c.tipo, enunciado: c.enunciado, guia: c.guia, criterios: c.criterios })),
    emitidoEn,
  })
}

export const vigente = (emitidoEn: unknown, ahora = Date.now(), vigenciaMs = VIGENCIA_DE_LA_FIRMA_MS): boolean =>
  typeof emitidoEn === 'number' && Number.isFinite(emitidoEn) && emitidoEn <= ahora + 60_000 && ahora - emitidoEn < vigenciaMs

/** Los triples de comillas del alumno o de la consigna no pueden cerrar el bloque del prompt. */
export const sinTripleComilla = (t: string): string => t.replace(/"{3,}/g, '“”')
