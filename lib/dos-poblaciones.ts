/**
 * AK3 · Las dos poblaciones del reporte: lo que se evalúa y lo que se practica.
 *
 * Una tarea (`assignment_id` no nulo) es evaluación y tiene nota. La práctica del
 * temario o la práctica libre (`assignment_id` nulo) es entrenamiento, sin nota,
 * y se cuenta en ejercicios y en cómo mejora. Un diagnóstico es otra cosa (no es
 * una nota ni una práctica): queda aparte y no entra en ninguna de las dos.
 *
 * Regla: **nunca** un porcentaje que mezcle las dos poblaciones. Todo lo que
 * muestra el reporte (ficha, listado, «Esta semana», informe a la familia,
 * Mi progreso) sale de acá. Puro: los datos los traen los `*-server.ts`.
 */

import { pendientesQueCambian, type IntentoConPendientes } from '@/lib/nota-parcial'
import { notaConEscala } from '@/lib/nota'
import { DOS_POBLACIONES as T } from '@/lib/textos'

export type Poblacion = 'tarea' | 'practica' | 'diagnostico'

export interface IntentoParaSeparar {
  /** `assignment_id IS NOT NULL`. */
  deTarea: boolean
  /** La tarea (`assignment_id`): de cada una cuenta su mejor intento para la nota. */
  asignacionId?: number | null
  /** El cuestionario de la tarea es un diagnóstico (`teacher_quizzes.tipo`). */
  diagnostico?: boolean
  /** Ejercicios del intento (todas las preguntas). */
  ejercicios: number
  correctas: number
  /** Respuestas que se pudieron corregir. */
  calificadas: number
  /** Para ordenar la práctica y ver si mejora. */
  completadoEl?: string
}

export interface Medida {
  intentos: number
  ejercicios: number
  correctas: number
  calificadas: number
  /** 0 a 100, o null sin respuestas corregidas. */
  porcentaje: number | null
}

export interface DosPoblaciones {
  /** Lo evaluado: sólo tareas, sin diagnósticos. */
  /** EQB40.1: `porCorregir`, solo si hay respuestas sin corregir que pueden cambiar la nota. */
  tareas: Medida & { nota: number | null; porCorregir?: number }
  /** Lo practicado: sin tarea. `mejora`: puntos de porcentaje entre la primera y la segunda mitad; null si no se puede medir. */
  practica: Medida & { mejora: number | null }
  diagnosticos: { intentos: number }
}

export function poblacionDe(intento: Pick<IntentoParaSeparar, 'deTarea' | 'diagnostico'>): Poblacion {
  if (intento.diagnostico) return 'diagnostico'
  return intento.deTarea ? 'tarea' : 'practica'
}

export function porcentajeDe(correctas: number, calificadas: number): number | null {
  return calificadas > 0 ? Math.round((100 * correctas) / calificadas) : null
}

/** La nota sobre 10 con un decimal (la escala que el alumno ya conoce), o null sin respuestas corregidas. */
export function notaSobreDiez(correctas: number, calificadas: number): number | null {
  return calificadas > 0 ? Math.round((100 * correctas) / calificadas) / 10 : null
}

/**
 * LA nota de tareas, en todas las pantallas: el promedio del mejor intento de
 * cada tarea (por `assignment_id`), sobre 10 con un decimal. Un intento sin
 * respuestas corregidas no cuenta. Sin ninguno, null. Quien llama ya dejó afuera
 * los diagnósticos y la práctica.
 */
export function notaDeMejoresIntentos(
  intentos: readonly { asignacionId?: number | null; correctas: number; calificadas: number }[],
): number | null {
  const mejorPorTarea = new Map<string, number>()
  intentos.forEach((i, indice) => {
    if (i.calificadas <= 0) return
    const clave = i.asignacionId === null || i.asignacionId === undefined ? `solo-${indice}` : `t-${i.asignacionId}`
    const proporcion = i.correctas / i.calificadas
    if (proporcion > (mejorPorTarea.get(clave) ?? -1)) mejorPorTarea.set(clave, proporcion)
  })
  return notaDeProporciones([...mejorPorTarea.values()])
}

/** La nota sobre 10 (un decimal) del promedio de los mejores intentos de cada tarea, cada uno de 0 a 1. Sin ninguno, null. */
export function notaDeProporciones(mejores: readonly number[]): number | null {
  if (mejores.length === 0) return null
  return Math.round((mejores.reduce((s, x) => s + x, 0) / mejores.length) * 100) / 10
}

export function medir(intentos: readonly Pick<IntentoParaSeparar, 'ejercicios' | 'correctas' | 'calificadas'>[]): Medida {
  const correctas = intentos.reduce((s, i) => s + i.correctas, 0)
  const calificadas = intentos.reduce((s, i) => s + i.calificadas, 0)
  return {
    intentos: intentos.length,
    ejercicios: intentos.reduce((s, i) => s + i.ejercicios, 0),
    correctas,
    calificadas,
    porcentaje: porcentajeDe(correctas, calificadas),
  }
}

/**
 * Cuánto mejoró en la práctica: porcentaje de la segunda mitad menos el de la
 * primera, en puntos, con los intentos ordenados por fecha. Hacen falta al menos
 * dos intentos con respuestas corregidas y fechas; si no, null (no se inventa).
 */
export function mejoraEnPractica(intentos: readonly IntentoParaSeparar[]): number | null {
  const validos = intentos
    .filter((i) => i.calificadas > 0 && i.completadoEl)
    .sort((a, b) => (a.completadoEl! < b.completadoEl! ? -1 : a.completadoEl! > b.completadoEl! ? 1 : 0))
  if (validos.length < 2) return null
  const corte = Math.floor(validos.length / 2)
  const antes = medir(validos.slice(0, corte)).porcentaje
  const despues = medir(validos.slice(corte)).porcentaje
  return antes === null || despues === null ? null : despues - antes
}

export function separar(intentos: readonly IntentoParaSeparar[]): DosPoblaciones {
  const deTarea = intentos.filter((i) => poblacionDe(i) === 'tarea')
  const dePractica = intentos.filter((i) => poblacionDe(i) === 'practica')
  const tareas = medir(deTarea)
  const porTarea = new Map<string, IntentoConPendientes[]>()
  deTarea.forEach((i, indice) => {
    const clave = i.asignacionId === null || i.asignacionId === undefined ? `solo-${indice}` : `t-${i.asignacionId}`
    porTarea.set(clave, [...(porTarea.get(clave) ?? []), { correctas: i.correctas, calificadas: i.calificadas, sinCalificar: i.ejercicios - i.calificadas }])
  })
  const porCorregir = [...porTarea.values()].reduce((n, lista) => n + pendientesQueCambian(lista), 0)
  return {
    tareas: { ...tareas, nota: notaDeMejoresIntentos(deTarea), ...(porCorregir > 0 ? { porCorregir } : {}) },
    practica: { ...medir(dePractica), mejora: mejoraEnPractica(dePractica) },
    diagnosticos: { intentos: intentos.filter((i) => poblacionDe(i) === 'diagnostico').length },
  }
}

/** La nota de tareas, en todas las pantallas, con su escala: «1,7 de 10» (BD3, `lib/nota.ts`). */
export const formatearNotaDeTareas = (nota: number): string => notaConEscala(nota)

/** «Nota de tareas: 8,0 de 10», o «Sin tareas entregadas todavía». */
export function fraseDeNota(nota: number | null): string {
  return nota === null ? T.tareas.sin : T.tareas.nota(formatearNotaDeTareas(nota))
}

/** «Práctica: 14 ejercicios, mejora de 12 puntos» (la mejora sólo si es positiva), o «Sin práctica todavía». */
export function fraseDeEjercicios(ejercicios: number, mejora: number | null): string {
  if (ejercicios === 0) return T.practica.sin
  const base = T.practica.frase(T.practica.ejercicios(ejercicios))
  return mejora !== null && mejora > 0 ? `${base}, ${T.practica.mejora(mejora)}` : base
}

export const fraseDeTareas = (tareas: Pick<DosPoblaciones['tareas'], 'nota'>) => fraseDeNota(tareas.nota)
export const fraseDePractica = (practica: Pick<DosPoblaciones['practica'], 'ejercicios' | 'mejora'>) => fraseDeEjercicios(practica.ejercicios, practica.mejora)

export interface RespuestaDePractica {
  tema: string
  correcta: boolean
  completadoEl: string
}

/** Mínimo de respuestas de un tema, en total, para decir que mejoró (dos por mitad). */
export const RESPUESTAS_PARA_MEJORA = 4

/**
 * AK3 · El tema de la práctica en el que más mejoró: por tema, el porcentaje de
 * la segunda mitad de sus respuestas (por fecha) menos el de la primera. Sólo
 * cuenta una mejora positiva; sin tema que cumpla, null (no se inventa).
 */
export function temaQueMasMejoro(respuestas: readonly RespuestaDePractica[]): { tema: string; puntos: number } | null {
  const porTema = new Map<string, RespuestaDePractica[]>()
  for (const r of respuestas) porTema.set(r.tema, [...(porTema.get(r.tema) ?? []), r])
  let mejor: { tema: string; puntos: number } | null = null
  for (const [tema, lista] of porTema) {
    if (!tema.trim() || lista.length < RESPUESTAS_PARA_MEJORA) continue
    const orden = [...lista].sort((a, b) => (a.completadoEl < b.completadoEl ? -1 : a.completadoEl > b.completadoEl ? 1 : 0))
    const corte = Math.floor(orden.length / 2)
    const pct = (xs: RespuestaDePractica[]) => (100 * xs.filter((x) => x.correcta).length) / xs.length
    const puntos = Math.round(pct(orden.slice(corte)) - pct(orden.slice(0, corte)))
    if (puntos > 0 && (mejor === null || puntos > mejor.puntos)) mejor = { tema, puntos }
  }
  return mejor
}
