/**
 * Ronda W · W1 — El banco de preguntas del docente: todas las preguntas de
 * sus cuestionarios, para buscarlas por texto, materia, unidad, tema, tipo y
 * valoración (los pulgares de O8), y sumarlas a una tarea nueva.
 *
 * Sale de `teacher_quizzes.questions`: no hace falta migración. La misma
 * pregunta repetida en varios cuestionarios aparece una vez (la más nueva).
 *
 * Todo esto es puro.
 */
import { contenidoParaComparar, normalizeQuestionText } from '@/lib/question-dedup'
import type { QuestionType } from '@/lib/types'
import { sinTildesEnMinuscula } from '@/lib/texto-comparable'
import { avisosDeClave } from '@/lib/avisos-de-clave'

export type Valoracion = 'arriba' | 'abajo' | 'sin'

/**
 * L69-6 · Cuántas preguntas de las tareas lee el banco de una (las más nuevas) y hasta cuántas con «Ver más». Cada una viaja
 * con todo su JSON desde la base: leer las 3.000 en cada apertura era tráfico de sobra.
 */
export const LEER_DEL_BANCO = 300
export const MAX_LEER_DEL_BANCO = 3000

/** El tope pedido en la URL, entre el de arranque y el máximo. */
export function leerDeLaUrl(crudo: string | null): number {
  const n = Math.trunc(Number(crudo))
  return Number.isFinite(n) ? Math.min(MAX_LEER_DEL_BANCO, Math.max(LEER_DEL_BANCO, n)) : LEER_DEL_BANCO
}

/** Una fila cruda: una pregunta de un cuestionario, con su materia y su pulgar. */
export interface FilaDelBanco {
  quizId: number
  indice: number
  titulo: string
  materiaId: number | null
  materia: string
  creadoEl: string
  pregunta: Record<string, unknown>
  /** 1, -1 o null. */
  valor: number | null
  /** AP3: viene de `banco_guardadas` (id de la fila); quizId/indice no cuentan. */
  guardadaId?: number
}

export interface PreguntaDelBanco {
  /** "quizId:indice": de dónde sale. */
  clave: string
  quizId: number
  indice: number
  cuestionario: string
  materiaId: number | null
  materia: string
  unidad: string | null
  tema: string
  tipo: QuestionType
  valoracion: Valoracion
  creadoEl: string
  pregunta: Record<string, unknown>
  /** AP3: si es una guardada, su id; editarla o borrarla sólo toca esa copia. */
  guardadaId?: number
  /** CO4: si tiene aviso de clave; se calcula una sola vez, al armar el banco. */
  conAviso?: boolean
  /** CR4 · Si un alumno la reportó y el reporte sigue abierto: cuántos y cuándo fue el último. Sin quién ni el texto. */
  reportada?: { veces: number; ultimoEl: string }
}

/** CR4 · Reportes abiertos agrupados por pregunta de un cuestionario (lo único que sale de `feedback_reports`). */
export interface ReporteDeLaPregunta {
  quizId: number
  /** Base 0, como `indice` del Banco. */
  indice: number | null
  /** `question_id` del reporte, si lo trae. */
  preguntaId: string | null
  veces: number
  ultimoEl: string
}

/**
 * CR4 · Marca las preguntas que un alumno reportó. Primero cruza por id de la pregunta; si el reporte no trae id (o la
 * pregunta no lo tiene), por cuestionario e índice. Las guardadas no se marcan: son una copia. No muta la entrada.
 *
 * Límite conocido: el cruce por índice mira la posición ACTUAL. Si la docente editó o reordenó el cuestionario después del reporte,
 * un reporte sin id puede quedar sobre otra pregunta. Con id no pasa. Se acepta porque las preguntas viejas no tienen id y la marca
 * es solo una pista (no cambia notas ni borra nada). Caso fijado en test: pregunta con id y reporte sin id cruzan por índice, aunque
 * hoy en esa posición esté otra pregunta. Si ambos traen id y no coinciden, no se marca.
 */
export function marcarReportadas(preguntas: readonly PreguntaDelBanco[], reportes: readonly ReporteDeLaPregunta[]): PreguntaDelBanco[] {
  if (reportes.length === 0) return [...preguntas]
  return preguntas.map((p) => {
    if (p.guardadaId !== undefined) return p
    const id = typeof p.pregunta?.id === 'string' ? p.pregunta.id : null
    const propios = reportes.filter((r) =>
      r.quizId === p.quizId && (r.preguntaId && id ? r.preguntaId === id : r.indice === p.indice),
    )
    // Por id: el id solo es único dentro de su cuestionario, así que se pide también el mismo cuestionario.
    if (propios.length === 0) return p
    const veces = propios.reduce((n, r) => n + r.veces, 0)
    const ultimoEl = propios.reduce((m, r) => (r.ultimoEl > m ? r.ultimoEl : m), propios[0].ultimoEl)
    return { ...p, reportada: { veces, ultimoEl } }
  })
}

/** CU2 · La huella con la que el Banco decide que dos preguntas son la misma. */
export const huellaDelBanco = (p: Record<string, unknown>): string => normalizeQuestionText(contenidoParaComparar(p as never))

/**
 * CU2 · La clave de las marcas de reportada: la huella más fina. Suma tipo, opciones normalizadas y respuesta correcta,
 * así una copia a la que la docente le corrigió la clave u las opciones (mismo enunciado) no hereda la marca.
 * La deduplicación sigue por `huellaDelBanco`.
 */
export const claveDeMarca = (p: Record<string, unknown>): string => {
  const huella = huellaDelBanco(p)
  if (!huella) return ''
  const opciones = Array.isArray(p.options) ? p.options.map((o) => normalizeQuestionText(String(o))) : []
  return JSON.stringify([huella, String(p.type ?? ''), opciones, p.correctAnswer ?? null, p.correctAnswers ?? null, p.pairs ?? null])
}

export type MarcasPorHuella = ReadonlyMap<string, { veces: number; ultimoEl: string }>

/**
 * CU2 · Las marcas de reportada agrupadas por huella. Cada reporte se cruza con SU fila de tarea como en `marcarReportadas`
 * (por id dentro del mismo cuestionario; sin id, por índice) y se suma a la huella de esa pregunta. Así la marca sobrevive
 * a la deduplicación: la guardada sin editar y la tarea más nueva heredan los reportes de la copia que se descarta.
 * Las guardadas no entran en `filasDeTareas`: un reporte es de una pregunta de una tarea. Cada reporte cuenta una sola vez.
 */
export function marcasPorHuella(filasDeTareas: readonly FilaDelBanco[], reportes: readonly ReporteDeLaPregunta[]): Map<string, { veces: number; ultimoEl: string }> {
  const marcas = new Map<string, { veces: number; ultimoEl: string }>()
  if (reportes.length === 0) return marcas
  const usados = new Set<ReporteDeLaPregunta>()
  for (const f of filasDeTareas) {
    if (f.guardadaId !== undefined || typeof f.pregunta?.question !== 'string') continue
    const huella = claveDeMarca(f.pregunta)
    if (!huella) continue
    const id = typeof f.pregunta.id === 'string' ? f.pregunta.id : null
    for (const r of reportes) {
      if (usados.has(r)) continue
      if (r.quizId !== f.quizId || !(r.preguntaId && id ? r.preguntaId === id : r.indice === f.indice)) continue
      usados.add(r)
      const m = marcas.get(huella)
      marcas.set(huella, m ? { veces: m.veces + r.veces, ultimoEl: r.ultimoEl > m.ultimoEl ? r.ultimoEl : m.ultimoEl } : { veces: r.veces, ultimoEl: r.ultimoEl })
    }
  }
  return marcas
}

export interface FiltrosDelBanco {
  texto?: string
  materiaId?: number | null
  unidad?: string | null
  tema?: string | null
  tipo?: QuestionType | null
  valoracion?: Valoracion | null
  /** AP3: sólo las que se guardaron en el banco. */
  soloGuardadas?: boolean
  /** CO4: sólo las que tienen algún aviso de clave (CF1, CL4). */
  conAviso?: boolean
  /** BO5: sólo estas (las que el Banco manda a Armar). Una lista vacía no deja pasar ninguna. */
  claves?: readonly string[]
}

/** Las unidades de cada materia: id o nombre del tema → nombre de la unidad. */
export type UnidadesPorMateria = Map<number, Map<string, string>>

export function unidadesDelPrograma(units: unknown): Map<string, string> {
  const mapa = new Map<string, string>()
  if (!Array.isArray(units)) return mapa
  for (const u of units as { name?: unknown; topics?: { id?: unknown; name?: unknown }[] }[]) {
    const unidad = typeof u?.name === 'string' ? u.name : null
    if (!unidad || !Array.isArray(u.topics)) continue
    for (const t of u.topics) {
      if (typeof t?.id === 'string') mapa.set(t.id, unidad)
      if (typeof t?.name === 'string') mapa.set(t.name, unidad)
    }
  }
  return mapa
}

const sinTildes = sinTildesEnMinuscula

/** El tema sin mayúsculas, tildes ni espacios de más: para no listarlo dos veces. */
const claveDeTema = (s: string) => sinTildes(s).replace(/\s+/g, ' ').trim().toLowerCase()

/**
 * El banco: sin repetidas (la más nueva gana), filtrado y de lo más nuevo a lo más viejo.
 * `valoradas` (L69-6d): las copias valoradas de la más nueva a la más vieja, para cuando `filas` no trae todas las tareas.
 */
export function armarBanco(filas: readonly FilaDelBanco[], unidades: UnidadesPorMateria, filtros: FiltrosDelBanco = {}, marcas?: MarcasPorHuella, valoradas?: readonly FilaDelBanco[]): PreguntaDelBanco[] {
  const vistas = new Set<string>()
  const salida: PreguntaDelBanco[] = []
  // Las guardadas van primero: si la misma pregunta está en una tarea y en el banco, gana la copia guardada (la editada).
  const ordenadas = [...filas].sort((a, b) => {
    const ga = a.guardadaId !== undefined ? 0 : 1
    const gb = b.guardadaId !== undefined ? 0 : 1
    if (ga !== gb) return ga - gb
    return a.creadoEl < b.creadoEl ? 1 : a.creadoEl > b.creadoEl ? -1 : a.indice - b.indice
  })
  const buscado = filtros.texto ? sinTildes(filtros.texto.trim()) : ''
  const huellaDe = huellaDelBanco
  // Lo que la guardada no tiene (materia, valoración) lo toma de la derivada con la misma huella (la más nueva).
  const herencia = new Map<string, { materia?: FilaDelBanco; valor?: FilaDelBanco }>()
  for (const f of ordenadas) {
    if (f.guardadaId !== undefined || typeof f.pregunta?.question !== 'string') continue
    const h = huellaDe(f.pregunta)
    if (!h) continue
    const e = herencia.get(h) ?? {}
    if (!e.materia && f.materiaId !== null) e.materia = f
    if (!valoradas && !e.valor && f.valor !== null) e.valor = f
    herencia.set(h, e)
  }
  for (const f of valoradas ?? []) {
    if (typeof f.pregunta?.question !== 'string') continue
    const h = huellaDe(f.pregunta)
    if (!h) continue
    const e = herencia.get(h) ?? {}
    if (!e.valor && f.valor !== null) e.valor = f
    herencia.set(h, e)
  }
  for (const f of ordenadas) {
    const p = f.pregunta
    if (typeof p?.question !== 'string' || typeof p.type !== 'string') continue
    const huella = huellaDe(p)
    if (!huella || vistas.has(huella)) continue
    let materiaId = f.materiaId
    let materia = f.materia
    let valor = f.valor
    if (f.guardadaId !== undefined) {
      const h = herencia.get(huella)
      if (materiaId === null && h?.materia) {
        materiaId = h.materia.materiaId
        materia = h.materia.materia
      }
      if (valor === null && h?.valor) valor = h.valor.valor
    }
    const tema = typeof p.topicName === 'string' ? p.topicName : ''
    const deLaMateria = materiaId !== null ? unidades.get(materiaId) : undefined
    const unidad = deLaMateria?.get(String(p.topic ?? '')) ?? deLaMateria?.get(tema) ?? null
    const valoracion: Valoracion = valor === 1 ? 'arriba' : valor === -1 ? 'abajo' : 'sin'
    const item: PreguntaDelBanco = {
      clave: f.guardadaId !== undefined ? `g:${f.guardadaId}` : `${f.quizId}:${f.indice}`,
      quizId: f.quizId,
      indice: f.indice,
      cuestionario: f.titulo,
      materiaId,
      materia,
      unidad,
      tema,
      tipo: p.type as QuestionType,
      valoracion,
      creadoEl: f.creadoEl,
      pregunta: p,
      conAviso: avisosDeClave(p).length > 0,
      ...(f.guardadaId !== undefined ? { guardadaId: f.guardadaId } : {}),
      ...(marcas?.get(claveDeMarca(p)) ? { reportada: marcas.get(claveDeMarca(p)) } : {}),
    }
    if (filtros.claves && !filtros.claves.includes(item.clave)) continue
    if (filtros.materiaId && item.materiaId !== filtros.materiaId) continue
    if (filtros.unidad && item.unidad !== filtros.unidad) continue
    if (filtros.tema && claveDeTema(item.tema) !== claveDeTema(filtros.tema)) continue
    if (filtros.tipo && item.tipo !== filtros.tipo) continue
    if (filtros.soloGuardadas && item.guardadaId === undefined) continue
    if (filtros.conAviso && !item.conAviso) continue
    if (filtros.valoracion && item.valoracion !== filtros.valoracion) continue
    if (buscado && !sinTildes(contenidoParaComparar(p as never)).includes(buscado)) continue
    vistas.add(huella)
    salida.push(item)
  }
  return salida
}

/** Lo que se puede elegir en cada filtro, con lo que hay en el banco (sin filtrar). */
export function facetasDelBanco(banco: readonly PreguntaDelBanco[], acotar: { materiaId?: number | null; unidad?: string | null } = {}) {
  const unicos = <T,>(xs: (T | null)[]) => [...new Set(xs.filter((x): x is T => x !== null && x !== ''))]
  // Las unidades se acotan por materia; los temas, por materia y unidad.
  const deLaMateria = acotar.materiaId ? banco.filter((b) => b.materiaId === acotar.materiaId) : banco
  const deLaUnidad = acotar.unidad ? deLaMateria.filter((b) => b.unidad === acotar.unidad) : deLaMateria
  // Un tema escrito con otra mayúscula, tilde o espacio no se lista dos veces.
  const temas = new Map<string, string>()
  for (const b of deLaUnidad) {
    const k = claveDeTema(b.tema)
    if (k && !temas.has(k)) temas.set(k, b.tema.trim())
  }
  return {
    materias: [...new Map(banco.filter((b) => b.materiaId !== null).map((b) => [b.materiaId as number, b.materia])).entries()].map(([id, nombre]) => ({ id, nombre })),
    unidades: unicos(deLaMateria.map((b) => b.unidad)).sort((a, b) => a.localeCompare(b, 'es')),
    temas: [...temas.values()].sort((a, b) => a.localeCompare(b, 'es')),
    tipos: unicos(banco.map((b) => b.tipo)),
    /** CO4: cuántas del banco sin filtrar tienen aviso de clave. */
    /** CO6b · Cuántas guardadas hay en el banco sin filtrar. */
    guardadas: banco.filter((b) => b.guardadaId !== undefined).length,
    conAviso: banco.reduce((n, b) => ((b.conAviso ?? avisosDeClave(b.pregunta).length > 0) ? n + 1 : n), 0),
  }
}

/**
 * Lo que se manda a la tarea: las preguntas elegidas del banco, con un id
 * nuevo, y cuántas tiene que completar la IA.
 */
export function sumarDelBanco<T extends { id?: unknown }>(elegidas: readonly Record<string, unknown>[], generadas: readonly T[]): (Record<string, unknown> | T)[] {
  return [...elegidas, ...generadas].map((q, i) => ({ ...q, id: `q${i + 1}` }))
}

export function cuantasGenerar(total: number, delBanco: number): number {
  return Math.max(0, total - delBanco)
}

/**
 * BM2c · Si la unidad o el tema (por ejemplo, llegados por la URL) no están entre lo que se puede elegir,
 * se limpian: un filtro que el selector no muestra dejaría la lista vacía sin que se vea por qué.
 * Devuelve el mismo objeto si no hay nada que limpiar.
 */
export function filtrosDentroDeLasFacetas<F extends { unidad: string; tema: string }>(filtros: F, facetas: { unidades: readonly string[]; temas: readonly string[] }): F {
  const unidadFuera = Boolean(filtros.unidad) && !facetas.unidades.includes(filtros.unidad)
  const temaFuera = Boolean(filtros.tema) && (unidadFuera || !facetas.temas.some((t) => claveDeTema(t) === claveDeTema(filtros.tema)))
  if (!unidadFuera && !temaFuera) return filtros
  return { ...filtros, ...(unidadFuera ? { unidad: '' } : {}), ...(temaFuera ? { tema: '' } : {}) }
}
