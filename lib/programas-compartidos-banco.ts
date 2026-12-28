import type { CostosPorUso } from '@/lib/capacidad-del-piloto'
import { BANCO_DEL_PROGRAMA } from '@/lib/textos'
import type { Question } from '@/lib/types'
import { avisosDeClave } from '@/lib/avisos-de-clave'
import { problemaDeFormato } from '@/lib/consigna-sin-formato'
import { pideMasDeUnValor } from '@/lib/consigna-multiple'
import { opcionesEquivalentes } from '@/lib/opciones-equivalentes'
import { normalizeQuestionText } from '@/lib/question-dedup'
import { isConceptualNumericQuestion } from '@/lib/quiz-scope'
import { problemaDeTipoMoodle } from '@/lib/tipos-moodle'
import { problemaDeCalidad } from '@/lib/validar-tipos-moodle'

/**
 * COM2a · El banco de preguntas por programa compartido: la parte pura (sin base ni IA).
 * Arquitectura en docs/decisiones/com2-banco-por-programa.md. La parte con base está en `programas-compartidos-banco-server.ts`.
 */

/**
 * C263 · La clave de un tema es su NOMBRE normalizado, nunca su id: el temario renumera los ids (`u-1-t-1`) en cada edición
 * (`validarTemario`). Es la misma normalización que la dedup de la generación.
 */
export function claveDeTema(nombre: string): string {
  return normalizeQuestionText(String(nombre ?? ''))
}

export interface TemaDelBanco {
  unidadClave: string
  unidadNombre: string
  temaClave: string
  temaNombre: string
}

const texto = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

/**
 * Los temas de un temario (`programas_compartidos.temario`, o el de la copia de una alumna) como filas con clave por nombre.
 * Tolera un temario roto (devuelve lo que se pueda) y descarta el tema repetido dentro de la misma unidad.
 */
export function temasDelPrograma(temario: unknown): TemaDelBanco[] {
  if (!Array.isArray(temario)) return []
  const salida: TemaDelBanco[] = []
  for (const cruda of temario) {
    const u = (cruda ?? {}) as { name?: unknown; topics?: unknown }
    const unidadNombre = texto(u.name)
    const unidadClave = claveDeTema(unidadNombre)
    if (!unidadClave || !Array.isArray(u.topics)) continue
    const vistos = new Set<string>()
    for (const t of u.topics) {
      const temaNombre = texto((t as { name?: unknown } | null)?.name)
      const temaClave = claveDeTema(temaNombre)
      if (!temaClave || vistos.has(temaClave)) continue
      vistos.add(temaClave)
      salida.push({ unidadClave, unidadNombre, temaClave, temaNombre })
    }
  }
  return salida
}

export type MotivoDeNoApta = 'forma' | 'formato' | 'tipo' | 'calidad' | 'numerica-conceptual' | 'mas-de-un-valor' | 'opciones-equivalentes' | 'corta-abierta' | 'clave'

/**
 * L31 (C465) · Consignas de respuesta corta con más de una respuesta posible: piden un ejemplo, una de varias, una definición
 * abierta o una explicación. Se comparan sin tildes y en minúsculas.
 */
const VERBO_DE_PEDIR = String.raw`(?:nombr[ae]|mencion[ae]|cit[ae]|indic[ae]|da|de|escrib[ie]|propon[e]?|brinda|senal[ae])`
/** El principio de la consigna o de una oración: ahí va el imperativo o la pregunta. */
const AL_EMPEZAR = String.raw`(?:^|[.:;!?]\s+)`
const CORTA_ABIERTA: readonly RegExp[] = [
  // «Nombrá una…», «Mencioná algún…», «Citá dos…» (no «Nombrá el…»)
  /\b(?:nombr[ae]|mencion[ae]|cit[ae])\s+(?:al menos\s+)?(?:un|una|uno|dos|tres|algun[oa]?)\b/u,
  // «Dá un ejemplo», «¿Cuál es un ejemplo…?»
  new RegExp(String.raw`\b(?:${VERBO_DE_PEDIR}|cual (?:es|seria))\s+(?:al menos\s+)?(?:un|algun)\s+ejemplo\b`, 'u'),
  // «Indicá uno de los…», «¿Cuál es una de las…?»
  new RegExp(String.raw`\b(?:${VERBO_DE_PEDIR}|cual (?:es|seria))\s+(?:uno|una|alguno|alguna)\s+de\s+(?:los|las)\b`, 'u'),
  // «¿Qué es la erosión?», «¿Qué significa…?». Con números es una cuenta, no una definición.
  /(?:¿\s*|^)que (?:es (?:un|una|el|la|los|las) |son (?:los|las) |significa )[^?\d]*(?:\?|$)/u,
  new RegExp(String.raw`(?:${AL_EMPEZAR}|¿\s*)(?:explic(?:a|ar|que)|describ(?:i|e|a|ir)|justific(?:a|ar)|justifique|argument(?:a|e|ar))\b`, 'u'),
  // «¿Por qué flota…?» (no «¿Por qué número…?»)
  /(?:¿\s*|^)por que (?!(?:numero|valor|factor|potencia|cifra)\b)/u,
]

function esCortaAbierta(consigna: string): boolean {
  const t = consigna.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
  return CORTA_ABIERTA.some((patron) => patron.test(t))
}

/**
 * C270 · ¿La pregunta puede entrar al banco, o seguir sirviéndose desde él? `null` si sí; si no, el primer motivo.
 * Son las mismas funciones que usa la generación (`lib/quiz-generation.ts`), no una copia de sus reglas:
 *  - BW0, `problemaDeFormato`: nada de formato invisible ni de lo que la pantalla no muestra;
 *  - los validadores de tipo de hoy (`problemaDeTipoMoodle`, `problemaDeCalidad`, numérica conceptual, más de un valor, opciones equivalentes);
 *  - CO4, `avisosDeClave`, vacío;
 *  - L31 (C465), una respuesta corta que admite varias respuestas (`corta-abierta`).
 * La dedup del tema (huella, firma numérica) es de `sumarAlBanco`, porque necesita lo que ya hay en el banco.
 */
export function motivoDeNoAptaParaElBanco(pregunta: unknown): MotivoDeNoApta | null {
  if (!pregunta || typeof pregunta !== 'object' || Array.isArray(pregunta)) return 'forma'
  const q = pregunta as Record<string, unknown>
  if (typeof q.type !== 'string' || !q.type) return 'forma'
  if (typeof q.question !== 'string' || !q.question.trim()) return 'forma'

  if (problemaDeFormato(q.question)) return 'formato'
  if (problemaDeTipoMoodle(q)) return 'tipo'
  if (problemaDeCalidad(q)) return 'calidad'
  if (isConceptualNumericQuestion(q)) return 'numerica-conceptual'
  if (pideMasDeUnValor(q)) return 'mas-de-un-valor'
  if (q.type === 'multiple_choice' && opcionesEquivalentes(q.options, q.question)) return 'opciones-equivalentes'
  if (q.type === 'short_answer' && esCortaAbierta(q.question)) return 'corta-abierta'
  if (avisosDeClave(q).length > 0) return 'clave'
  return null
}

export function aptaParaElBanco(pregunta: unknown): boolean {
  return motivoDeNoAptaParaElBanco(pregunta) === null
}

/** Cuántas preguntas por tema arma un lote (ADR, punto 2). */
export const PREGUNTAS_POR_TEMA_DEL_BANCO = 15

export type OrigenDeBanco = 'lote' | 'reposicion' | 'pase'
export type VerificacionDeBanco = 'ok' | 'no_aplica'

// ─── COM2c · Cuánto cuesta armar el banco ─────────────────────────────────────────────────────────────────────

/** Cuántas preguntas pide una llamada de generación. */
export const PREGUNTAS_POR_GENERACION = 10
/** L12.1 · Qué parte de lo generado se descarta (verificador, dedup del tema, BW0), observada en los lotes de producción. */
export const TASA_DE_DESCARTE_POR_DEFECTO = 0.28
/** Las generaciones de más: tandas rehechas, reposiciones y reintentos. */
export const FACTOR_DE_REINTENTOS_DEL_BANCO = 1.5
/** `verificarPregunta` hace dos llamadas por pregunta: la resuelve a ciegas y revisa la explicación. */
export const LLAMADAS_DEL_VERIFICADOR_POR_PREGUNTA = 2
/**
 * L31 (C466) · La de una respuesta corta es una sola. La estimación sin lotes supone las dos de arriba para TODAS las preguntas,
 * así que ya la cuenta (por arriba). Con lotes medidos, entra en el gasto real de los que se corran desde ahora.
 */
export const LLAMADAS_DEL_VERIFICADOR_POR_CORTA = 1
/** Un lote con menos preguntas nuevas que esto no sirve para calibrar (su costo por pregunta es ruido). */
export const MINIMO_DE_PREGUNTAS_PARA_CALIBRAR = 10
/** El «caso caro» calibrado nunca queda más cerca del típico que esto. */
export const FACTOR_CARO_MINIMO = 1.2

/** Un lote ya corrido, como lo guarda `banco_programa_lotes`. */
export interface LoteMedido {
  programaId: number
  gastadoUsd: number
  preguntasNuevas: number
}

/** Lo gastado por pregunta que entró al banco: ya trae los descartes, las dos llamadas del verificador y los reintentos. */
export interface CalibracionDelBanco {
  porPregunta: { mediana: number; p90: number }
}

/**
 * L12.1 · Con los lotes del programa; si no tiene ninguno que sirva, con los de todos. `null` sin ninguno.
 * El típico es el gasto total sobre las preguntas totales; el caro, el percentil 90 de los lotes.
 */
export function calibracionDeLotes(lotes: readonly LoteMedido[], programaId: number): CalibracionDelBanco | null {
  const sirven = lotes.filter((l) => l.gastadoUsd > 0 && l.preguntasNuevas >= MINIMO_DE_PREGUNTAS_PARA_CALIBRAR)
  const propios = sirven.filter((l) => l.programaId === programaId)
  const usados = propios.length > 0 ? propios : sirven
  if (usados.length === 0) return null
  const tipico = usados.reduce((s, l) => s + l.gastadoUsd, 0) / usados.reduce((s, l) => s + l.preguntasNuevas, 0)
  const razones = usados.map((l) => l.gastadoUsd / l.preguntasNuevas).sort((a, b) => a - b)
  const p90 = razones[Math.ceil(razones.length * 0.9) - 1]
  return { porPregunta: { mediana: tipico, p90: Math.max(p90, tipico * FACTOR_CARO_MINIMO) } }
}

/** Los costos por uso (los de CX4, medidos en `ai_usage_log`) y si salen de una medición o de la tarifa. */
export type CostosDelBanco = CostosPorUso & { sinMedir?: boolean; calibracion?: CalibracionDelBanco | null }

export interface EstimacionDelBanco {
  /** ⌈⌈preguntas ÷ (1 − descarte) ÷ 10⌉ × 1,5⌉. */
  generaciones: number
  /** USD de una generación con sus verificaciones (calibrado: el total repartido entre las generaciones). */
  porGeneracion: { mediana: number; p90: number }
  medianaUsd: number
  p90Usd: number
  /** Los costos no se midieron: salen de la tarifa con tokens estimados. */
  sinMedir: boolean
}

/**
 * C266 · Lo que va a costar un lote, ANTES de gastar nada. Pura: los costos entran por parámetro (de `costosDeFilas` sobre
 * `CONSULTA_DE_COSTOS`, o de `costosPorTarifa`). Ningún precio vive acá.
 * `preguntas` son las que faltan; sin él, `temas × porTema`.
 * L12.1 · Con lotes ya corridos (`costos.calibracion`) manda lo gastado por pregunta que entró; sin ellos, el modelo.
 */
export function estimarCostoDelBanco(params: { temas: number; porTema: number; preguntas?: number; costos: CostosDelBanco }): EstimacionDelBanco {
  const { costos } = params
  const temas = Math.max(0, Math.floor(Number(params.temas) || 0))
  const porTema = Math.max(0, Math.floor(Number(params.porTema) || 0))
  const preguntas = Math.max(0, Math.floor(Number(params.preguntas ?? temas * porTema) || 0))
  const generadas = Math.ceil(preguntas / (1 - TASA_DE_DESCARTE_POR_DEFECTO))
  const generaciones = Math.ceil(Math.ceil(generadas / PREGUNTAS_POR_GENERACION) * FACTOR_DE_REINTENTOS_DEL_BANCO)
  if (costos.calibracion) {
    const { mediana, p90 } = costos.calibracion.porPregunta
    const medianaUsd = preguntas * mediana
    const p90Usd = preguntas * p90
    const n = Math.max(1, generaciones)
    return { generaciones, porGeneracion: { mediana: medianaUsd / n, p90: p90Usd / n }, medianaUsd, p90Usd, sinMedir: false }
  }
  const verificaciones = Math.max(costos.verificacionesPorGeneracion, PREGUNTAS_POR_GENERACION * LLAMADAS_DEL_VERIFICADOR_POR_PREGUNTA)
  const porGeneracion = {
    mediana: costos.generacion.mediana + verificaciones * costos.verificador.mediana,
    p90: costos.generacion.p90 + verificaciones * costos.verificador.p90,
  }
  return {
    generaciones,
    porGeneracion,
    medianaUsd: generaciones * porGeneracion.mediana,
    p90Usd: generaciones * porGeneracion.p90,
    sinMedir: Boolean(costos.sinMedir),
  }
}

/** Tokens supuestos de UNA generación de 10 preguntas y de UNA verificación (no son precios). Solo para cuando no hay filas medidas. */
export const TOKENS_SUPUESTOS = {
  generacion: { entrada: 3000, salida: 4000 },
  verificacion: { entrada: 800, salida: 600 },
  verificacionesPorGeneracion: 8,
  /** El p90 se supone este múltiplo de la mediana. */
  factorP90: 1.5,
}

/**
 * Sin filas en `ai_usage_log`: los costos salen de la tarifa (`precio`, que es `estimateCostUsd`) con los tokens supuestos.
 * Quedan marcados `sinMedir`.
 */
export function costosPorTarifa(precio: (modelo: string, entrada: number, salida: number) => number, modeloGeneracion: string, modeloVerificador: string): CostosDelBanco {
  const gen = precio(modeloGeneracion, TOKENS_SUPUESTOS.generacion.entrada, TOKENS_SUPUESTOS.generacion.salida)
  const ver = precio(modeloVerificador, TOKENS_SUPUESTOS.verificacion.entrada, TOKENS_SUPUESTOS.verificacion.salida)
  const f = TOKENS_SUPUESTOS.factorP90
  return {
    generacion: { mediana: gen, p90: gen * f },
    verificador: { mediana: ver, p90: ver * f },
    verificacionesPorGeneracion: TOKENS_SUPUESTOS.verificacionesPorGeneracion,
    sinMedir: true,
  }
}

// ─── COM2g · Lo que muestra «Banco de preguntas» en /admin/programas/[clave] ─────────────────────────────────────

/** Las preguntas activas y retiradas de un tema (de `stockCompletoDelPrograma`). */
export interface StockCompletoDeTema {
  temaClave: string
  temaNombre: string
  unidadClave: string
  activas: number
  retiradas: number
}

/**
 * Una pregunta del banco para la lista del admin (activa o retirada): el enunciado, la clave y, solo para el admin (COM9d),
 * la respuesta correcta ya escrita en texto. Nunca viaja a la alumna.
 */
export interface PreguntaParaAdmin {
  id: number
  temaClave: string
  tipo: string
  texto: string
  huella: string
  /** COM9d · La respuesta correcta en texto; vacía si el tipo no la tiene a mano. */
  respuesta?: string
  /** L39-b (C527) · Solo en las retiradas: el motivo legible, vacío si no está anotado. */
  motivo?: string
  /** L12.2 · La pregunta guardada entera (opciones, clave, explicación, gráfico), para «Ver completa». Solo la lee el admin. */
  completa?: Question
}

/** L12.2 · Los motivos del retiro en tanda. La columna `retirada_motivo` de la 080 es texto libre, sin CHECK. */
export const MOTIVOS_DE_RETIRO = ['clave', 'confusa', 'repetida', 'tema', 'otro'] as const
export type MotivoDeRetiro = (typeof MOTIVOS_DE_RETIRO)[number]
export const MAXIMO_DE_IDS_POR_RETIRO = 200
export const MAXIMO_DEL_DETALLE_DE_RETIRO = 200
const PREFIJO_DEL_RETIRO = 'Retirada por el admin: '
/** Lo que guardaba el retiro de a una antes de pedir el motivo (L39-b): no dice por qué. */
const RETIRO_SIN_MOTIVO = 'Retirada por el admin desde la pantalla del programa'

/** L39-b (C527) · El motivo de `retirada_motivo` sin el prefijo; vacío si no hay ninguno anotado. */
export function motivoDelRetiro(guardado: string | null | undefined): string {
  const texto = guardado?.trim() ?? ''
  if (texto === RETIRO_SIN_MOTIVO) return ''
  return texto.startsWith(PREFIJO_DEL_RETIRO) ? texto.slice(PREFIJO_DEL_RETIRO.length) : texto
}

/** L12.2 · Lo que se guarda en `retirada_motivo`, o `null` si el motivo no vale («otro» exige el texto). */
export function textoDelRetiro(motivo: unknown, detalle: unknown): string | null {
  const elegido = MOTIVOS_DE_RETIRO.find((m) => m === motivo)
  if (!elegido) return null
  if (elegido !== 'otro') return `${PREFIJO_DEL_RETIRO}${BANCO_DEL_PROGRAMA.varias.motivos[elegido]}`
  const texto = typeof detalle === 'string' ? detalle.trim() : ''
  return texto && texto.length <= MAXIMO_DEL_DETALLE_DE_RETIRO ? `${PREFIJO_DEL_RETIRO}${texto}` : null
}

/** COM9d · La respuesta correcta de una pregunta guardada, en texto, para que el admin decida con ella a la vista. */
export function respuestaCorrectaLegible(pregunta: unknown): string {
  if (!pregunta || typeof pregunta !== 'object') return ''
  const q = pregunta as Record<string, unknown>
  const opciones = Array.isArray(q.options) ? q.options.map(String) : []
  if (typeof q.correctAnswer === 'boolean') return q.correctAnswer ? BANCO_DEL_PROGRAMA.preguntas.verdadero : BANCO_DEL_PROGRAMA.preguntas.falso
  if (typeof q.correctAnswer === 'number') {
    // Un tipo de opción (con `options`) devuelve la opción; sin `options` el número solo vale si la pregunta es numérica (no trae `options` ni `correctAnswers`).
    if ('options' in q || q.type === 'multiple_choice') return opciones[q.correctAnswer] ?? ''
    return String(q.correctAnswer)
  }
  if (Array.isArray(q.correctAnswers)) return q.correctAnswers.map((i) => opciones[Number(i)] ?? '').filter(Boolean).join(' · ')
  // short_answer: el generador guarda las respuestas aceptadas como lista de textos.
  if (Array.isArray(q.acceptedAnswers)) return q.acceptedAnswers.map(String).join(' · ')
  return ''
}

export interface TemaDeLaVista {
  clave: string
  nombre: string
  activas: number
  retiradas: number
  preguntas: PreguntaParaAdmin[]
  /** COM9d · Las retiradas del tema, para poder reactivarlas. */
  listaRetiradas: PreguntaParaAdmin[]
}

export interface UnidadDeLaVista {
  /** Desde 1, en el orden del temario: es el `--unidad` del script y el `unidad` de la API. */
  numero: number
  nombre: string
  /** Cuántas preguntas faltan para que cada tema llegue a `PREGUNTAS_POR_TEMA_DEL_BANCO`. */
  faltan: number
  /** Lo que costaría completarla (mediana y p90). `null` si no hay costos o no se arma desde acá. */
  estimado: { medianaUsd: number; p90Usd: number; sinMedir: boolean } | null
  temas: TemaDeLaVista[]
}

export interface VistaDelBanco {
  unidades: UnidadDeLaVista[]
  /** Lo que quedó guardado de un tema que ya no está en el temario (se renombró o se quitó). */
  sinTema: TemaDeLaVista[]
}

/**
 * Junta el temario del programa con el stock del banco. El stock se ancla por la clave del NOMBRE del tema (C263), así que un
 * tema renombrado deja sus preguntas en `sinTema` y el tema nuevo arranca en 0. Pura: nada de base ni de IA.
 */
export function armarVistaDelBanco(params: {
  temario: unknown
  stock: readonly StockCompletoDeTema[]
  preguntas: readonly PreguntaParaAdmin[]
  /** COM9d · Las retiradas (opcional: sin ellas la lista de retiradas sale vacía). */
  retiradas?: readonly PreguntaParaAdmin[]
  costos: CostosDelBanco | null
}): VistaDelBanco {
  const temas = temasDelPrograma(params.temario)
  const porClave = new Map(params.stock.map((s) => [s.temaClave, s]))
  const preguntasDe = (clave: string) => params.preguntas.filter((p) => p.temaClave === clave)
  const retiradasDe = (clave: string) => (params.retiradas ?? []).filter((p) => p.temaClave === clave)

  const claves = [...new Set(temas.map((t) => t.unidadClave))]
  const unidades: UnidadDeLaVista[] = claves.map((unidadClave, i) => {
    const deLaUnidad = temas.filter((t) => t.unidadClave === unidadClave)
    const vista: TemaDeLaVista[] = deLaUnidad.map((t) => {
      const s = porClave.get(t.temaClave)
      return { clave: t.temaClave, nombre: t.temaNombre, activas: s?.activas ?? 0, retiradas: s?.retiradas ?? 0, preguntas: preguntasDe(t.temaClave), listaRetiradas: retiradasDe(t.temaClave) }
    })
    const faltan = vista.reduce((suma, t) => suma + Math.max(0, PREGUNTAS_POR_TEMA_DEL_BANCO - t.activas), 0)
    const estimacion = params.costos ? estimarCostoDelBanco({ temas: deLaUnidad.length, porTema: PREGUNTAS_POR_TEMA_DEL_BANCO, preguntas: faltan, costos: params.costos }) : null
    return {
      numero: i + 1,
      nombre: deLaUnidad[0].unidadNombre,
      faltan,
      estimado: estimacion ? { medianaUsd: estimacion.medianaUsd, p90Usd: estimacion.p90Usd, sinMedir: estimacion.sinMedir } : null,
      temas: vista,
    }
  })

  const delTemario = new Set(temas.map((t) => t.temaClave))
  const sinTema = params.stock
    .filter((s) => !delTemario.has(s.temaClave))
    .map((s) => ({ clave: s.temaClave, nombre: s.temaNombre, activas: s.activas, retiradas: s.retiradas, preguntas: preguntasDe(s.temaClave), listaRetiradas: retiradasDe(s.temaClave) }))
  return { unidades, sinTema }
}

/** La variable que prende el banco: servir, reponer y sumar (todo apagado sin ella). */
export const VARIABLE_DEL_BANCO = 'MAESTRIA_BANCO_DEL_PROGRAMA'

export function bancoDelProgramaPrendido(env: Record<string, string | undefined> = process.env): boolean {
  return env[VARIABLE_DEL_BANCO] === '1'
}

export interface DatosDeLaFuente {
  variablePrendida: boolean
  tiene080: boolean
  /** `programa_compartido_id` de la materia personal. */
  programaId: number | null
  /** El programa tiene `institucion_id`. */
  programaConInstituto: boolean
  tipo: 'diagnostico' | 'practica' | 'simulacro'
  esInvitadoDelPortal: boolean
  /** Una cuenta con pase vigente en esa materia. */
  paseVigente: boolean
}

/**
 * COM2d (C265) · De dónde sale la práctica gratis: del banco del programa o de la generación de siempre.
 * Banco solo para práctica y diagnóstico, en una materia con programa de un instituto, para el invitado del portal o una cuenta sin pase.
 */
export function fuenteDeLaPractica(d: DatosDeLaFuente): 'banco' | 'generar' {
  if (!d.variablePrendida || !d.tiene080) return 'generar'
  if (d.programaId == null || !d.programaConInstituto) return 'generar'
  if (d.tipo !== 'practica' && d.tipo !== 'diagnostico') return 'generar'
  if (!d.esInvitadoDelPortal && d.paseVigente) return 'generar'
  return 'banco'
}
