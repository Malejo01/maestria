/**
 * Ronda T · E1 — El alumno que se prepara solo para un examen (puro).
 *
 * Con el programa de su materia y la fecha del examen: un diagnóstico, lo que
 * ya sabe y lo que tiene que reforzar tema por tema, un plan hasta el examen
 * (los temas flojos repartidos en los días que quedan, con una práctica diaria
 * de 10 preguntas) y simulacros cronometrados.
 */
import { AUTODIDACTA } from '@/lib/textos'
import { humanizeRetryAfter } from '@/lib/ai-rate-limit'
import { sinTildesYEspacios } from '@/lib/texto-comparable'
import { diaDeSemanaCortoDeDiaAR, diaIsoAR } from '@/lib/fecha-ar'
import { esAreaId, perfilDeArea, tiposPermitidos } from '@/lib/areas'
import { caracterDeLaUnidad, type UnidadConCaracter } from '@/lib/area-del-programa'
import { questionTypesFromMix } from '@/lib/question-mix'
import type { QuestionType } from '@/lib/types'

/**
 * BI4 · El nivel de la materia para generar y repasar. La materia se crea en
 * «Superior» (adultos), pero si la fila trae otro nivel válido manda ése; con
 * un valor raro o vacío, «Superior».
 */
export function nivelDeLaMateria(nivel: unknown): 'Primario' | 'Secundario' | 'Superior' {
  return nivel === 'Primario' || nivel === 'Secundario' || nivel === 'Superior' ? nivel : 'Superior'
}

export type TipoDeResultado = 'diagnostico' | 'practica' | 'simulacro'

export interface ResultadoDeTema {
  tema: string
  correctas: number
  total: number
}

/** L53 (C655) · Cómo salió la última práctica. `fecha` en ISO, o null si no se sabe. */
export interface UltimaPractica {
  correctas: number
  total: number
  fecha: string | null
}

/**
 * El último resultado de práctica o simulacro con respuestas (`resultados` del más viejo al más nuevo). El diagnóstico no es una
 * práctica.
 */
export function ultimaPractica(resultados: readonly { tipo: string; por_tema: readonly ResultadoDeTema[]; creado_el?: Date | string | null }[]): UltimaPractica | null {
  for (let i = resultados.length - 1; i >= 0; i--) {
    const r = resultados[i]
    if (r.tipo === 'diagnostico') continue
    const total = r.por_tema.reduce((suma, t) => suma + t.total, 0)
    if (total === 0) continue
    const correctas = r.por_tema.reduce((suma, t) => suma + t.correctas, 0)
    return { correctas, total, fecha: r.creado_el ? new Date(r.creado_el).toISOString() : null }
  }
  return null
}

export type EstadoDelTema = 'sabido' | 'reforzar' | 'sin_datos'

/** Desde esta proporción de aciertos, el tema está sabido (con al menos 2 respuestas). */
export const UMBRAL_SABIDO = 0.7
export const PREGUNTAS_POR_DIA = 10
/** El diagnóstico: una pregunta por tema, entre 5 y 20. */
export const PREGUNTAS_DIAGNOSTICO = { min: 5, max: 20 }

const normal = sinTildesYEspacios

/**
 * El estado de cada tema del programa, sumando todo lo que hizo (diagnóstico,
 * prácticas y simulacros). Un tema sin respuestas queda "sin datos".
 */
export function estadoPorTema(
  temasDelPrograma: readonly string[],
  resultados: readonly { por_tema: readonly ResultadoDeTema[] }[],
): { tema: string; estado: EstadoDelTema; correctas: number; total: number }[] {
  const suma = new Map<string, { correctas: number; total: number }>()
  for (const r of resultados) {
    for (const t of r.por_tema) {
      const clave = normal(t.tema)
      const actual = suma.get(clave) ?? { correctas: 0, total: 0 }
      suma.set(clave, { correctas: actual.correctas + t.correctas, total: actual.total + t.total })
    }
  }
  return temasDelPrograma.map((tema) => {
    const s = suma.get(normal(tema)) ?? { correctas: 0, total: 0 }
    const estado: EstadoDelTema = s.total < 1 ? 'sin_datos' : s.correctas / s.total >= UMBRAL_SABIDO && s.total >= 2 ? 'sabido' : s.correctas / s.total >= UMBRAL_SABIDO ? 'sin_datos' : 'reforzar'
    return { tema, estado, ...s }
  })
}

/** Los resultados de un cuestionario, por tema (de las respuestas). */
export function resultadoPorTema(respuestas: readonly { topicName?: string; isCorrect?: boolean | null }[]): ResultadoDeTema[] {
  const suma = new Map<string, ResultadoDeTema>()
  for (const r of respuestas) {
    if (!r.topicName || r.isCorrect === null || r.isCorrect === undefined) continue
    const actual = suma.get(r.topicName) ?? { tema: r.topicName, correctas: 0, total: 0 }
    suma.set(r.topicName, { tema: r.topicName, correctas: actual.correctas + (r.isCorrect ? 1 : 0), total: actual.total + 1 })
  }
  return [...suma.values()]
}

const MS_POR_DIA = 24 * 60 * 60 * 1000

/** "YYYY-MM-DD" de una fecha en Argentina. */
export function diaArgentino(fecha: Date): string {
  return diaIsoAR(fecha)
}

/** Días que faltan desde hoy (en Argentina) hasta el examen. 0 = es hoy; negativo = ya pasó. */
export function diasHastaElExamen(hoy: Date, fechaExamen: string): number {
  const a = Date.parse(`${diaArgentino(hoy)}T00:00:00Z`)
  const b = Date.parse(`${fechaExamen.slice(0, 10)}T00:00:00Z`)
  return Math.round((b - a) / MS_POR_DIA)
}

/**
 * CK1 · El orden de «Me preparo solo»: primero el examen de hoy o el que viene (el más cercano antes),
 * después las que no tienen fecha (la más nueva primero) y al final las de examen pasado (la más reciente primero).
 * Cuenta con el día de Argentina. A igual fecha, gana el id más alto. No muta la lista que recibe.
 */
export function ordenarMateriasPersonales<T extends { id: number; fechaExamen: string | null }>(materias: readonly T[], hoy: Date): T[] {
  const dia = diaArgentino(hoy)
  const grupo = (m: T) => (m.fechaExamen === null ? 1 : m.fechaExamen.slice(0, 10) >= dia ? 0 : 2)
  return [...materias].sort((a, b) => {
    const ga = grupo(a)
    const gb = grupo(b)
    if (ga !== gb) return ga - gb
    if (ga !== 1 && a.fechaExamen !== b.fechaExamen) {
      const fa = a.fechaExamen!.slice(0, 10)
      const fb = b.fechaExamen!.slice(0, 10)
      if (fa !== fb) return ga === 0 ? (fa < fb ? -1 : 1) : fa < fb ? 1 : -1
    }
    return b.id - a.id
  })
}

export interface DiaDelPlan {
  fecha: string
  temas: string[]
  /** Los dos últimos días antes del examen: simulacro. En la semana del final, todos los días. */
  simulacro: boolean
  /** BK3 · Simulacro corto (`SIMULACRO_CORTO`): el de la semana del final. */
  corto?: boolean
}

/** BK3 · La semana del final: desde 7 días antes del examen (inclusive) hasta el día del examen. */
export const DIAS_DE_LA_SEMANA_DEL_FINAL = 7

/**
 * BK3 · El simulacro corto que se propone en la semana del final: 15 preguntas en 20 minutos. Entra
 * entre el de 10 (15 min) y el de 20 (30 min) de `SIMULACROS`, y se puede hacer todos los días sin
 * agotarse. «Simulacro de 20 minutos» es como se lo nombra en la pantalla.
 */
export const SIMULACRO_CORTO = { preguntas: 15, minutos: 20 } as const

/** BK3 · Los temas flojos que se miran cada día de la semana del final (más no entra en un día corto). */
export const TEMAS_POR_DIA_EN_LA_SEMANA_DEL_FINAL = 3

/** BK3 · ¿Estamos en la semana del final? De 0 (el día del examen) a 7 días. Negativo = ya pasó. */
export function enLaSemanaDelFinal(dias: number | null): boolean {
  return dias !== null && dias >= 0 && dias <= DIAS_DE_LA_SEMANA_DEL_FINAL
}

/** BK3 · El examen ya pasó: toca preguntar «¿Cómo te fue?». El mismo día del examen todavía no. */
export function examenYaPaso(dias: number | null): boolean {
  return dias !== null && dias < 0
}

/**
 * BK3 · Qué avisar arriba de la materia: «faltan N días» (1 a 7), «hoy es el examen» (0) o nada.
 * `dias` sale de `diasHastaElExamen(hoy, fecha)`: la fecha simulada se prueba pasando otro `hoy`.
 */
export function avisoDeLaSemanaDelFinal(dias: number | null): { tipo: 'faltan'; dias: number } | { tipo: 'hoy-es-el-examen' } | null {
  if (!enLaSemanaDelFinal(dias) || dias === null) return null
  return dias === 0 ? { tipo: 'hoy-es-el-examen' } : { tipo: 'faltan', dias }
}

/**
 * El plan hasta el examen: los temas a reforzar primero (después los sin
 * datos), repartidos parejo en los días que quedan antes del examen. Los dos
 * últimos días, simulacro (con los temas flojos que queden). Si todo está
 * sabido, se repasa todo. Sin días, el plan está vacío. BK3: con 7 días o
 * menos, todos los días son un simulacro corto con los temas flojos.
 */
export function planHastaElExamen(params: {
  temas: readonly { tema: string; estado: EstadoDelTema }[]
  hoy: Date
  fechaExamen: string
}): DiaDelPlan[] {
  const dias = diasHastaElExamen(params.hoy, params.fechaExamen)
  if (dias < 1) return []

  const flojos = params.temas.filter((t) => t.estado === 'reforzar').map((t) => t.tema)
  const sinDatos = params.temas.filter((t) => t.estado === 'sin_datos').map((t) => t.tema)
  const aRepasar = [...flojos, ...sinDatos]
  const lista = aRepasar.length > 0 ? aRepasar : params.temas.map((t) => t.tema)

  // BK3 · La semana del final (7 días o menos): cada día un simulacro corto, con los temas flojos del día.
  // Lo flojo rota de a `TEMAS_POR_DIA_EN_LA_SEMANA_DEL_FINAL` para que todo vuelva antes de la fecha.
  if (dias <= DIAS_DE_LA_SEMANA_DEL_FINAL) {
    const base = flojos.length > 0 ? flojos : lista
    const porDiaFinal = TEMAS_POR_DIA_EN_LA_SEMANA_DEL_FINAL
    const inicioFinal = Date.parse(`${diaArgentino(params.hoy)}T00:00:00Z`)
    return Array.from({ length: dias }, (_, i) => {
      const fecha = new Date(inicioFinal + i * MS_POR_DIA).toISOString().slice(0, 10)
      const desde = (i * porDiaFinal) % Math.max(1, base.length)
      const rotados = [...base.slice(desde), ...base.slice(0, desde)]
      return { fecha, temas: rotados.slice(0, porDiaFinal), simulacro: true, corto: true }
    })
  }

  const diasDeSimulacro = dias >= 4 ? 2 : dias >= 2 ? 1 : 0
  const diasDeEstudio = Math.max(1, dias - diasDeSimulacro)
  const porDia = Math.max(1, Math.ceil(lista.length / diasDeEstudio))
  const inicio = Date.parse(`${diaArgentino(params.hoy)}T00:00:00Z`)

  return Array.from({ length: dias }, (_, i) => {
    const fecha = new Date(inicio + i * MS_POR_DIA).toISOString().slice(0, 10)
    const simulacro = i >= dias - diasDeSimulacro
    // CI1 · Los días de estudio recorren la lista en rueda (índice módulo el largo): nunca vacío ni el
    // primer tema otra vez. Mientras entra sin dar la vuelta, es el mismo corte de siempre (`plan[0]` igual).
    const temas = simulacro
      ? flojos.slice(0, 5)
      : lista.length === 0
        ? []
        : Array.from({ length: Math.min(porDia, lista.length) }, (_, k) => lista[((i % diasDeEstudio) * porDia + k) % lista.length])
    return { fecha, temas: temas.length > 0 ? temas : lista.slice(0, porDia), simulacro }
  })
}

/**
 * CI2 · ¿Practicó hoy? Una práctica o un simulacro con `creado_el` del día argentino de `ahora`; el diagnóstico no cuenta.
 * No se guarda nada: se lee de los resultados que la materia ya trae.
 */
export function practicoHoy(resultados: readonly { tipo?: string | null; creado_el?: Date | string | null }[], ahora: Date): boolean {
  const hoy = diaArgentino(ahora)
  return resultados.some((r) => {
    if (r.tipo !== 'practica' && r.tipo !== 'simulacro') return false
    if (!r.creado_el) return false
    const fecha = new Date(r.creado_el)
    return !Number.isNaN(fecha.getTime()) && diaArgentino(fecha) === hoy
  })
}

/** CI2 · Qué toca mañana: los temas de `plan[1]`, un simulacro, o el examen (el plan de un solo día). Sin plan, null. */
export type MananaDelPlan = { tipo: 'temas'; temas: string[] } | { tipo: 'simulacro' } | { tipo: 'examen' }

export function mananaDelPlan(plan: readonly DiaDelPlan[]): MananaDelPlan | null {
  if (plan.length === 0) return null
  const manana = plan[1]
  if (!manana) return { tipo: 'examen' }
  if (manana.simulacro) return { tipo: 'simulacro' }
  const temas = manana.temas.filter(Boolean)
  return temas.length > 0 ? { tipo: 'temas', temas } : null
}

/** Cuántas preguntas tiene el diagnóstico: una por tema, entre 5 y 20. */
export function preguntasDelDiagnostico(temas: number): number {
  return Math.min(PREGUNTAS_DIAGNOSTICO.max, Math.max(PREGUNTAS_DIAGNOSTICO.min, temas))
}

/**
 * CD4 · Lo que de verdad pide el diagnóstico de una materia: cuántas preguntas y cuántos minutos
 * lleva (1,5 min por pregunta, la misma cuenta de los simulacros: 10 → 15, 20 → 30). Es la única fuente: el pedido y lo
 * que se le dice al alumno salen de acá.
 */
export function diagnosticoDeLaMateria(totalDeTemas: number): { preguntas: number; minutos: number } {
  // Sin temas no hay nada que evaluar: no se promete ninguna pregunta.
  if (totalDeTemas <= 0) return { preguntas: 0, minutos: 0 }
  const preguntas = preguntasDelDiagnostico(totalDeTemas)
  return { preguntas, minutos: Math.ceil(preguntas * 1.5) }
}

/** Posiciones repartidas parejo: `cuantas` índices de `0..largo-1`, crecientes y sin repetir. */
function posicionesRepartidas(largo: number, cuantas: number): number[] {
  return Array.from({ length: cuantas }, (_, i) => Math.floor(((i + 0.5) * largo) / cuantas))
}

/**
 * CD7 · Los temas que evalúa el diagnóstico: hasta `TEMAS_DEL_DIAGNOSTICO`, repartidos entre las unidades en proporción a
 * su tamaño, al menos uno por unidad si entran, en el orden del programa. Con ese total o menos, todos. Es la única fuente:
 * el pedido, `temasSinEvaluar` y `temasConPocasRespuestas` usan esta misma lista. Puro y determinista.
 */
export function temasDelDiagnostico<T>(unidades: readonly { topics: readonly T[] }[]): T[] {
  const con = unidades.filter((u) => u.topics.length > 0)
  const total = con.reduce((s, u) => s + u.topics.length, 0)
  const tope = TEMAS_DEL_DIAGNOSTICO
  if (total <= tope) return con.flatMap((u) => [...u.topics])

  // Más unidades que el tope: una por unidad en unidades repartidas por el programa.
  if (con.length >= tope) {
    return posicionesRepartidas(con.length, tope).flatMap((i) => {
      const t = con[i].topics
      return posicionesRepartidas(t.length, 1).map((j) => t[j])
    })
  }

  // Cuota de cada unidad: proporcional, con piso de 1 y techo de su tamaño; se ajusta a `tope` exacto.
  const ideal = con.map((u) => (u.topics.length * tope) / total)
  const cuota = ideal.map((x, i) => Math.min(con[i].topics.length, Math.max(1, Math.floor(x))))
  let suma = cuota.reduce((s, c) => s + c, 0)
  while (suma > tope) {
    // Saca de la unidad con más cuota (la primera si empatan) que tenga más de una.
    let k = -1
    cuota.forEach((c, i) => { if (c > 1 && (k < 0 || c - ideal[i] > cuota[k] - ideal[k])) k = i })
    cuota[k]--
    suma--
  }
  while (suma < tope) {
    // Suma a la unidad con más resto (ideal - cuota) que todavía tenga lugar.
    let k = -1
    cuota.forEach((c, i) => { if (c < con[i].topics.length && (k < 0 || ideal[i] - c > ideal[k] - cuota[k])) k = i })
    cuota[k]++
    suma++
  }
  return con.flatMap((u, i) => posicionesRepartidas(u.topics.length, cuota[i]).map((j) => u.topics[j]))
}

/** L59 (K1) · El tope diario de simulacros por cuenta durante el piloto. */
export const SIMULACROS_POR_DIA = 2

/** Los simulacros que se ofrecen: cantidad de preguntas y minutos. */
export const SIMULACROS = [
  { preguntas: 10, minutos: 15 },
  { preguntas: 20, minutos: 30 },
  { preguntas: 40, minutos: 60 },
] as const

/**
 * Ronda T · E2 — El pase por materia. Gratis: subir el programa, un
 * diagnóstico (L59, K2) y dos prácticas.
 * Con el pase de esa materia, todo hasta el examen + 7 días.
 */
export const GRATIS: Record<TipoDeResultado, number> = { diagnostico: 1, practica: 2, simulacro: 0 }

/** L59 (K3) · Sin pase no hay respuesta corta (la corrige la IA): solo estos tipos, en el pedido y en el banco. */
export const TIPOS_SIN_PASE: readonly QuestionType[] = ['multiple_choice', 'true_false', 'numeric']
export const DIAS_DE_GRACIA_DEL_PASE = 7

/** Hasta qué día vale un pase que se paga hoy: examen + 7 (si el examen ya pasó, hoy + 7). */
export function paseHastaPara(fechaExamen: string | null, hoy: Date): string {
  const hoyAr = diaArgentino(hoy)
  const examen = fechaExamen && fechaExamen.slice(0, 10) > hoyAr ? fechaExamen.slice(0, 10) : hoyAr
  return new Date(Date.parse(`${examen}T00:00:00Z`) + DIAS_DE_GRACIA_DEL_PASE * MS_POR_DIA).toISOString().slice(0, 10)
}

/**
 * Ronda U · U2 — Qué pasa con el pase cuando el alumno cambia la fecha del
 * examen. Con el pase vigente, se corre a la fecha nueva + 7 días, **una sola
 * vez por pase**, y **nunca se acorta**: si la fecha nueva lo dejaría más
 * corto (o igual), queda como estaba y la vez no se gasta.
 */
export type CorrimientoDelPase = 'corrido' | 'sin-pase' | 'ya-corrido' | 'no-acorta'

export function paseAlCambiarLaFecha(params: {
  paseHasta: string | null | undefined
  /** Cuándo se corrió este pase, si ya se corrió. */
  corridoEl: string | null | undefined
  fechaNueva: string
  hoy: Date
}): { paseHasta: string | null; resultado: CorrimientoDelPase } {
  const actual = params.paseHasta ? String(params.paseHasta).slice(0, 10) : null
  if (!actual || !paseVigente(actual, params.hoy)) return { paseHasta: actual, resultado: 'sin-pase' }
  if (params.corridoEl) return { paseHasta: actual, resultado: 'ya-corrido' }
  const nuevo = paseHastaPara(params.fechaNueva, params.hoy)
  if (nuevo <= actual) return { paseHasta: actual, resultado: 'no-acorta' }
  return { paseHasta: nuevo, resultado: 'corrido' }
}

/** Una fecha de examen válida: AAAA-MM-DD, real, de hoy en adelante y a menos de dos años. */
export function fechaDeExamenValida(fecha: unknown, hoy: Date): fecha is string {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false
  const ms = Date.parse(`${fecha}T00:00:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== fecha) return false
  const hoyAr = diaArgentino(hoy)
  return fecha >= hoyAr && ms - Date.parse(`${hoyAr}T00:00:00Z`) <= 730 * MS_POR_DIA
}

/**
 * Los límites del campo de fecha del examen (`min` y `max` del `<input type="date">`): los mismos que acepta
 * `fechaDeExamenValida`, en el mismo día de Argentina. LS270b.
 */
export function limitesDeLaFechaDeExamen(hoy: Date = new Date()): { min: string; max: string } {
  const min = diaArgentino(hoy)
  const max = new Date(Date.parse(`${min}T00:00:00Z`) + 730 * MS_POR_DIA).toISOString().slice(0, 10)
  return { min, max }
}

/** El pase vale hasta ese día inclusive (en Argentina). */
export function paseVigente(paseHasta: string | null | undefined, hoy: Date): boolean {
  return Boolean(paseHasta) && diaArgentino(hoy) <= String(paseHasta).slice(0, 10)
}

/**
 * COM4a · El piloto es gratis también para las cuentas (C276). `MAESTRIA_PILOTO_GRATIS_HASTA` es un día `AAAA-MM-DD` real: el
 * piloto vale hasta ese día inclusive (día argentino). SIN la variable, o con una fecha que no se entiende, el piloto sigue:
 * cobrar por una variable que se olvidó es peor que no cobrar.
 */
const VARIABLE_DEL_PILOTO = 'MAESTRIA_PILOTO_GRATIS_HASTA'

function diaRealDelPiloto(valor: string | undefined): string | null {
  const v = (valor ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null
}

/** true si la variable trae algo que no es un día real (para avisarlo; vacía o ausente no es «ilegible»). */
export function fechaDelPilotoIlegible(env: Record<string, string | undefined>): boolean {
  const v = (env[VARIABLE_DEL_PILOTO] ?? '').trim()
  return v !== '' && diaRealDelPiloto(v) === null
}

export function pilotoVigente(env: Record<string, string | undefined>, hoy: Date): boolean {
  const dia = diaRealDelPiloto(env[VARIABLE_DEL_PILOTO])
  if (!dia) return true
  return diaArgentino(hoy) <= dia
}

/**
 * COM5 · El tope mensual del básico gratis de la materia del instituto (apagado por defecto).
 * `MAESTRIA_BASICO_TOPE=1` lo prende. Los cupos por mes son los números que escribió Mauro el 21/12 (no son precios);
 * `MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES` y `MAESTRIA_BASICO_PRACTICAS_POR_MES` los cambian.
 */
export const CUPO_DEL_BASICO_POR_DEFECTO = { diagnostico: 1, practica: 4 } as const

export interface CupoDelBasico {
  diagnostico: number
  practica: number
}

export function topeDelBasicoPrendido(env: Record<string, string | undefined>): boolean {
  return (env.MAESTRIA_BASICO_TOPE ?? '').trim() === '1'
}

/** Un entero de 1 a 999; cualquier otra cosa («-1», «x», «0», «2.5», vacío) es el número por defecto. */
function cupoLeido(valor: string | undefined, porDefecto: number): number {
  const v = (valor ?? '').trim()
  if (!/^\d{1,3}$/.test(v)) return porDefecto
  const n = Number(v)
  return n >= 1 ? n : porDefecto
}

export function cupoDelBasico(env: Record<string, string | undefined>): CupoDelBasico {
  return {
    diagnostico: cupoLeido(env.MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES, CUPO_DEL_BASICO_POR_DEFECTO.diagnostico),
    practica: cupoLeido(env.MAESTRIA_BASICO_PRACTICAS_POR_MES, CUPO_DEL_BASICO_POR_DEFECTO.practica),
  }
}

/** COM5 (C285) · El primer instante del mes calendario argentino de `hoy`, con su desfase (Argentina no tiene horario de verano). */
export function inicioDelMesAR(hoy: Date): string {
  return `${diaArgentino(hoy).slice(0, 8)}01T00:00:00-03:00`
}

/** COM5 (C285) · El día en que se renueva el cupo: el 1.º del mes siguiente (AAAA-MM-DD, hora argentina). */
export function renuevaEl(hoy: Date): string {
  const [anio, mes] = diaArgentino(hoy).split('-').map(Number)
  return mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, '0')}-01`
}

/** COM5 · Cuántos quedan este mes, con lo que ya se usó desde el 1.º del mes argentino. Nunca negativo. */
export function accesoDelBasico(params: { usosDelMes: Partial<Record<TipoDeResultado, number>>; cupo: CupoDelBasico }): { diagnostico: number; practica: number } {
  return {
    diagnostico: Math.max(0, params.cupo.diagnostico - (params.usosDelMes.diagnostico ?? 0)),
    practica: Math.max(0, params.cupo.practica - (params.usosDelMes.practica ?? 0)),
  }
}

export interface Acceso {
  /** El día hasta el que vale el pase, si está vigente. */
  pase: string | null
  /** Cuántos quedan gratis de cada uno; null = sin límite (con pase). */
  quedan: Record<TipoDeResultado, number | null>
  /** COM5 · Con el tope del básico prendido: lo gratis es mensual (`quedan` es lo que resta del mes) y se renueva ese día. Ausente si no aplica. */
  basico?: { renuevaEl: string; cupo: CupoDelBasico }
}

export function accesoALaMateria(params: { paseHasta: string | null | undefined; usos: Partial<Record<TipoDeResultado, number>>; hoy: Date }): Acceso {
  if (paseVigente(params.paseHasta, params.hoy)) {
    return { pase: String(params.paseHasta).slice(0, 10), quedan: { diagnostico: null, practica: null, simulacro: null } }
  }
  const queda = (t: TipoDeResultado) => Math.max(0, GRATIS[t] - (params.usos[t] ?? 0))
  return { pase: null, quedan: { diagnostico: queda('diagnostico'), practica: queda('practica'), simulacro: queda('simulacro') } }
}

export function puedeGenerar(acceso: Acceso, tipo: TipoDeResultado): boolean {
  const q = acceso.quedan[tipo]
  return q === null || q > 0
}

/**
 * L40-a (H1, H2) · La única regla de «se ofrece el pase» de la materia: sin pase vigente, y sin fecha o hasta el día
 * del examen inclusive (hora de Argentina). Desde el día siguiente no se ofrece, quede cupo o no. Es solo la oferta:
 * pagar entrando por la dirección del pago sigue andando. Los pases por turno del instituto (L48-1, I1) aplican la misma
 * regla en `ofertasDelInstituto`, además de su calendario.
 */
export function seOfreceElPase({ acceso, fechaExamen, hoy }: { acceso: Acceso; fechaExamen: string | null; hoy: Date }): boolean {
  if (acceso.pase) return false
  return !examenYaPaso(fechaExamen ? diasHastaElExamen(hoy, fechaExamen) : null)
}

/** Ronda BI · BI1 — Cuántas preguntas se pueden pedir en una práctica a medida. */
export const CANTIDADES_DE_PRACTICA = [5, 10, 20] as const

/**
 * CC2 · Techos de lo que un envío puede traer. El máximo real de un cuestionario es el simulacro más largo (SIMULACROS),
 * y el diagnóstico y la práctica no lo pasan. El doble es solo margen (el TP, con 2 por consigna, llega a 8).
 * Por tema: en el peor caso, todo el cuestionario es de un solo tema.
 */
const PREGUNTAS_MAXIMAS_DE_UN_CUESTIONARIO = Math.max(
  ...SIMULACROS.map((s) => s.preguntas),
  PREGUNTAS_DIAGNOSTICO.max,
  ...CANTIDADES_DE_PRACTICA,
)
export const TOTAL_MAXIMO_POR_TEMA = PREGUNTAS_MAXIMAS_DE_UN_CUESTIONARIO * 2
export const TOTAL_MAXIMO_POR_ENVIO = PREGUNTAS_MAXIMAS_DE_UN_CUESTIONARIO * 2

export type DepuracionDeResultados =
  | { ok: true; validos: ResultadoDeTema[]; descartados: number }
  /** `sin-temas`: ningún tema coincide con el temario; `techo`: un total pasa el máximo real. */
  | { ok: false; motivo: 'sin-temas' | 'techo'; descartados: number }

/**
 * CC2 · Deja solo los temas del temario de la materia (misma comparación que `estadoPorTema`: sin tildes ni mayúsculas)
 * y revisa los techos. Con un total por encima del techo, o sin ningún tema válido, no se guarda nada.
 * Una materia sin temario no tiene temas válidos: da `sin-temas` (con ese resultado no se podría calcular ningún estado).
 */
export function depurarResultados(porTema: readonly ResultadoDeTema[], temasDelTemario: readonly string[]): DepuracionDeResultados {
  const permitidos = new Set(temasDelTemario.map((t) => normal(t)))
  const validos = porTema.filter((t) => permitidos.has(normal(t.tema)))
  const descartados = porTema.length - validos.length
  const porClave = new Map<string, number>()
  let totalDelEnvio = 0
  for (const t of porTema) {
    const clave = normal(t.tema)
    const suma = (porClave.get(clave) ?? 0) + t.total
    porClave.set(clave, suma)
    totalDelEnvio += t.total
    if (suma > TOTAL_MAXIMO_POR_TEMA) return { ok: false, motivo: 'techo', descartados }
  }
  if (totalDelEnvio > TOTAL_MAXIMO_POR_ENVIO) return { ok: false, motivo: 'techo', descartados }
  if (validos.length === 0) return { ok: false, motivo: 'sin-temas', descartados }
  return { ok: true, validos, descartados }
}

/** BW2 · Lo más que se puede pedir en una práctica a medida (el servidor acepta hasta ahí). */
export const MAXIMO_A_MEDIDA = 30

/** BW2 · El número escrito a mano: entero de 1 a `MAXIMO_A_MEDIDA`, o null si no sirve (vacío, con coma, 0, 31…). */
export function cantidadEscrita(texto: string): number | null {
  const t = texto.trim()
  if (!/^\d{1,3}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 && n <= MAXIMO_A_MEDIDA ? n : null
}

/**
 * BW2 · Los tipos que vienen tildados al abrir: la mezcla de la materia (`lib/areas.ts`, modo práctico),
 * con `numeric` solo si el área es cuantitativa, igual que al generar.
 */
export function tiposPorDefectoDeLaMateria(area: string | null | undefined): QuestionType[] {
  const perfil = perfilDeArea(area as Parameters<typeof perfilDeArea>[0])
  return tiposPermitidos(questionTypesFromMix(perfil.mezclaPorModo.practico), [perfil.caracter])
}

const PRIORIDAD_DEL_ESTADO: Record<EstadoDelTema, number> = { reforzar: 0, sin_datos: 1, sabido: 2 }

/**
 * Los temas a pedir para una práctica a medida. La prioridad es global y por niveles: primero
 * todos los flojos (`reforzar`), después los `sin_datos` y al final los sabidos,
 * hasta completar la cantidad. Dentro de cada nivel, el reparto es parejo entre
 * las unidades elegidas (de a un tema por unidad y vuelta). La salida va por
 * nivel y, dentro de cada uno, en el orden del programa. Con más temas que preguntas, elige; con menos, devuelve todos una
 * sola vez: la generación reparte las preguntas entre los temas que recibe
 * (`repartirTemas`), así que el reparto parejo lo hace ella.
 */
export function temasParaPracticar<T extends { id: string; name: string }>(params: {
  unidades: readonly { topics: readonly T[] }[]
  estados: readonly { tema: string; estado: EstadoDelTema }[]
  cantidad: number
}): T[] {
  const cantidad = Math.max(0, Math.floor(params.cantidad))
  const estadoDe = new Map(params.estados.map((e) => [normal(e.tema), e.estado]))
  const orden = new Map<string, number>()
  params.unidades.forEach((u) => u.topics.forEach((t) => orden.has(t.id) || orden.set(t.id, orden.size)))
  const nivelDe = (t: T) => PRIORIDAD_DEL_ESTADO[estadoDe.get(normal(t.name)) ?? 'sin_datos']

  const elegidos = new Map<string, T>()
  for (const nivel of [0, 1, 2]) {
    const colas = params.unidades.map((u) => u.topics.filter((t) => nivelDe(t) === nivel))
    const sig = colas.map(() => 0)
    let hubo = true
    while (elegidos.size < cantidad && hubo) {
      hubo = false
      colas.forEach((cola, i) => {
        if (elegidos.size >= cantidad) return
        // Salta lo ya elegido (un mismo tema en dos unidades no se pide dos veces).
        while (sig[i] < cola.length && elegidos.has(cola[sig[i]].id)) sig[i]++
        if (sig[i] < cola.length) {
          elegidos.set(cola[sig[i]].id, cola[sig[i]])
          sig[i]++
          hubo = true
        }
      })
    }
  }
  // Sale por nivel (flojos, sin datos, sabidos) y, dentro de cada uno, en el orden del programa.
  return [...elegidos.values()].sort((a, b) => nivelDe(a) - nivelDe(b) || (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0))
}

/** BI7d · Cuántos temas evalúa el diagnóstico como máximo; CD7: se reparten en todas las unidades (`temasDelDiagnostico`). */
export const TEMAS_DEL_DIAGNOSTICO = 20

/** BI7d · Cuántos días próximos muestra el plan antes de «Ver el plan completo». */
export const DIAS_VISIBLES_DEL_PLAN = 7

/**
 * BI7d · Qué filas del plan (sin la de hoy, que va aparte) se ven plegadas: los
 * próximos `dias` días y, además, todas las de simulacro (el cierre del plan).
 * Con `completo`, todas. `ocultas` es cuántas quedan sin mostrar.
 */
export function filasDelPlan<T extends { simulacro: boolean }>(resto: readonly T[], opciones: { completo?: boolean; dias?: number } = {}): { visibles: T[]; ocultas: number } {
  if (opciones.completo) return { visibles: [...resto], ocultas: 0 }
  const dias = opciones.dias ?? DIAS_VISIBLES_DEL_PLAN
  const visibles = resto.filter((d, i) => i < dias || d.simulacro)
  return { visibles, ocultas: resto.length - visibles.length }
}

const EMPIEZA_CON_UNIDAD = /^\s*unidad\s+(\d+|[ivxlc]+)\b/i

/** BI7d · «Unidad 2 · Geometría»; si el nombre ya empieza con «Unidad N», no se repite el rótulo. */
export function rotuloDeUnidad(n: number, nombre: string): string {
  return EMPIEZA_CON_UNIDAD.test(nombre) ? nombre.trim() : AUTODIDACTA.practicar.unidad(n, nombre)
}

/**
 * BI7e: el nombre que se propone para la materia. Si la lectura del programa
 * trajo un título o nombre de materia, ese; si no, el nombre del archivo sin
 * extensión, con guiones y guiones bajos como espacios y la primera en mayúscula.
 */
export function nombrePropuestoDeMateria(archivo: string, tituloLeido?: string | null): string {
  const titulo = (tituloLeido ?? '').replace(/\s+/g, ' ').trim()
  if (titulo) return titulo.slice(0, 120)
  const base = archivo
    .replace(/\.(?:pdf|docx?|odt|txt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return base ? (base.charAt(0).toLocaleUpperCase('es') + base.slice(1)).slice(0, 120) : ''
}

/** LS22 · La fecha de una fila del plan en corto y sin cortes: «jue 10/12». */
export function fechaDeFilaDelPlan(fecha: string): string {
  const [, mes, d] = fecha.split('-')
  return `${diaDeSemanaCortoDeDiaAR(fecha)} ${Number(d)}/${Number(mes)}`
}

/**
 * LS22 · Dónde va el renglón «Más cerca del examen» en el plan plegado: el
 * índice de la primera fila de la tanda de simulacros del final, o -1 si no
 * va (plan completo, nada oculto, o sin simulacros al final).
 */
export function indiceDelSeparadorDelPlan(visibles: readonly { simulacro: boolean }[], ocultas: number): number {
  if (ocultas <= 0) return -1
  let i = visibles.length
  while (i > 0 && visibles[i - 1].simulacro) i--
  return i < visibles.length && i > 0 ? i : -1
}

/** CY6 · «Algo abajo» para repasar: diagnóstico hecho o prácticas hechas; el diagnóstico mismo nunca. Vale igual en el portal. */
export function hayAlgoAbajoDe(tipo: string, materia: { hizoDiagnostico: boolean; practicas: number }): boolean {
  return tipo !== 'diagnostico' && (materia.hizoDiagnostico || materia.practicas > 0)
}

/** LS22 · Qué le decimos a quien apretó un botón y la generación falló. */
export function errorDeGeneracion(r: { status?: number; mensaje: string; rateLimited?: boolean; retryAfterSeconds?: number; hayAlgoAbajo?: boolean; guestBudgetExhausted?: boolean; motivo?: string }): { tipo: 'tope' | 'tope_basico' | 'otro'; texto: string; sinSalida?: true; segundos?: number } {
  // COM5: el 402 del tope mensual del básico trae su propio texto (con la fecha en que se renueva).
  if (r.status === 402 && r.motivo === 'tope_basico') return { tipo: 'tope_basico', texto: r.mensaje }
  if (r.status === 429 && r.rateLimited) {
    const seg = r.retryAfterSeconds
    const conTiempo = typeof seg === 'number' && seg > 0 ? seg : null
    // CY6: el pozo diario de invitados (`lib/ai-guard.ts`, `guestBudgetExhausted: true`) trae su propio texto («No hiciste nada mal: ingresá con
    // tu cuenta…»): se muestra tal cual, en vez de decirle «Por hoy ya armaste todas…» a quien no hizo nada.
    if (r.guestBudgetExhausted) return { tipo: 'otro', texto: r.mensaje }
    // BX1: sin nada para repasar abajo (diagnóstico, materia vacía) no se manda a «repasar»; se devuelve la espera para deshabilitar el botón.
    if (r.hayAlgoAbajo === false) {
      const textos = AUTODIDACTA.topeDeIA.sinSalida
      return { tipo: 'tope', texto: conTiempo !== null ? textos.conEspera(humanizeRetryAfter(conTiempo)) : textos.sinEspera, sinSalida: true, ...(conTiempo !== null ? { segundos: conTiempo } : {}) }
    }
    return { tipo: 'tope', texto: conTiempo !== null ? AUTODIDACTA.topeDeIA.conEspera(humanizeRetryAfter(conTiempo)) : AUTODIDACTA.topeDeIA.sinEspera }
  }
  return { tipo: 'otro', texto: r.mensaje }
}

/**
 * BW2 · ¿Se ofrece la numérica? Con el mismo criterio que el servidor (`tiposPermitidos`): solo si alguna
 * de las unidades con temas elegidos es cuantitativa (carácter manual, detectado o inferido del área).
 */
export function numericaDisponible(area: string | null | undefined, unidadesElegidas: readonly UnidadConCaracter[]): boolean {
  const id = area && esAreaId(area) ? area : 'otra'
  return unidadesElegidas.some((u) => caracterDeLaUnidad(u, id) === 'cuantitativo')
}

/** L63 · «Se vende un pase» en esta materia: con precio del pase de siempre o con alguna oferta del instituto. */
export const hayPaseALaVenta = (precioPase: number | null, ofertas?: readonly unknown[] | null): boolean => precioPase !== null || Boolean(ofertas?.length)
