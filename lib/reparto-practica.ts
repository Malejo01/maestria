import type { ProgramUnit } from '@/lib/types'
import type { ResultadoDeAlumno } from '@/lib/diagnostico-alumnos'
import { MAX_POR_CUESTIONARIO, MIN_POR_CUESTIONARIO, type CuestionarioPlaneado, type TemaPlaneado } from '@/lib/diagnostico'

/**
 * AD3 · «Mandar la práctica que le corresponde a cada uno». Puro y con tests
 * (lib/reparto-practica.test.ts). Reemplaza al script de inscripción en masa:
 * del resultado del diagnóstico sale, por unidad, qué práctica va a qué alumnos.
 *
 * La regla: un tema es FLOJO para un alumno si acertó menos del 60 % de sus
 * preguntas. (`ResultadoDeAlumno.fallados` no sirve acá: dice «erró alguna
 * pregunta», y con 5 preguntas en el tema, errar una es acertar el 80 %.) Se
 * arma UNA práctica por unidad, con los temas flojos de los alumnos que la
 * necesitan; quien salió bien en todo no recibe nada, y quien no rindió se
 * muestra aparte (no hay con qué decidir).
 */

export const UMBRAL_POR_DEFECTO = 0.6

/** Cuántas horas corre el «Deshacer». */
export const HORAS_PARA_DESHACER = 24

export interface TemaFlojo {
  id: string
  nombre: string
}

export interface AlumnoDeUnaPractica {
  userId: string
  nombre: string
  /** Sus temas flojos de esa unidad. */
  temasFlojos: TemaFlojo[]
}

export interface PracticaPropuesta {
  /** Estable: el id de la unidad, o 'otros' para los temas que no son de ninguna. */
  clave: string
  unidadId: string | null
  unidad: string
  /** La unión de los temas flojos de sus alumnos, con cuántos alumnos lo tienen flojo. */
  temas: { id: string; nombre: string; alumnos: number }[]
  alumnos: AlumnoDeUnaPractica[]
}

export interface PropuestaDeReparto {
  practicas: PracticaPropuesta[]
  /** Rindieron y no les quedó nada flojo. */
  sinPractica: { userId: string; nombre: string }[]
  /** No rindieron nada: sin resultado no hay práctica que proponer. */
  noRindieron: { userId: string; nombre: string }[]
}

/** ¿Es flojo este resultado? Sin preguntas respondidas no hay dato: no es flojo. */
export function esTemaFlojo(bien: number, total: number, umbral = UMBRAL_POR_DEFECTO): boolean {
  return total > 0 && bien / total < umbral
}

/**
 * @param alumnos lo que devuelve `resultadosPorAlumno` (el reporte por alumno).
 * @param unidades las unidades del programa, para el orden y el nombre.
 */
export function proponerReparto(
  alumnos: readonly ResultadoDeAlumno[],
  unidades: readonly ProgramUnit[],
  umbral = UMBRAL_POR_DEFECTO,
): PropuestaDeReparto {
  const porClave = new Map<string, PracticaPropuesta>()
  const sinPractica: PropuestaDeReparto['sinPractica'] = []
  const noRindieron: PropuestaDeReparto['noRindieron'] = []

  for (const alumno of alumnos) {
    if (alumno.estado === 'no_rindio') {
      noRindieron.push({ userId: alumno.userId, nombre: alumno.nombre })
      continue
    }
    const flojosDelAlumno = new Map<string, AlumnoDeUnaPractica>()
    for (const tema of alumno.temas) {
      const r = tema.resultado
      if (!r || !esTemaFlojo(r.bien, r.total, umbral)) continue
      const unidad = tema.unidadId ? unidades.find((u) => u.id === tema.unidadId) : undefined
      const clave = unidad ? unidad.id : 'otros'
      const practica =
        porClave.get(clave) ??
        { clave, unidadId: unidad?.id ?? null, unidad: unidad?.name ?? 'Otros temas', temas: [], alumnos: [] }
      porClave.set(clave, practica)
      const existente = practica.temas.find((t) => t.id === tema.temaId)
      if (existente) existente.alumnos++
      else practica.temas.push({ id: tema.temaId, nombre: tema.nombre, alumnos: 1 })
      const propio = flojosDelAlumno.get(clave) ?? { userId: alumno.userId, nombre: alumno.nombre, temasFlojos: [] }
      propio.temasFlojos.push({ id: tema.temaId, nombre: tema.nombre })
      flojosDelAlumno.set(clave, propio)
    }
    if (flojosDelAlumno.size === 0) sinPractica.push({ userId: alumno.userId, nombre: alumno.nombre })
    for (const [clave, propio] of flojosDelAlumno) porClave.get(clave)!.alumnos.push(propio)
  }

  const orden = new Map(unidades.map((u, i) => [u.id, i]))
  const practicas = [...porClave.values()].sort((a, b) => (orden.get(a.unidadId ?? '') ?? 999) - (orden.get(b.unidadId ?? '') ?? 999))
  return { practicas, sinPractica, noRindieron }
}

/**
 * La docente destilda alumnos: se sacan de todas las prácticas, y la que se
 * queda sin alumnos desaparece. Los temas se recalculan con quienes quedan.
 */
export function sinLosExcluidos(propuesta: PropuestaDeReparto, excluidos: ReadonlySet<string>): PropuestaDeReparto {
  if (excluidos.size === 0) return propuesta
  const practicas: PracticaPropuesta[] = []
  for (const practica of propuesta.practicas) {
    const alumnos = practica.alumnos.filter((a) => !excluidos.has(a.userId))
    if (alumnos.length === 0) continue
    const temas = new Map<string, { id: string; nombre: string; alumnos: number }>()
    for (const alumno of alumnos) {
      for (const t of alumno.temasFlojos) {
        const actual = temas.get(t.id) ?? { id: t.id, nombre: t.nombre, alumnos: 0 }
        actual.alumnos++
        temas.set(t.id, actual)
      }
    }
    // El orden de la práctica original (el del programa), sólo con los que siguen.
    practicas.push({ ...practica, alumnos, temas: practica.temas.filter((t) => temas.has(t.id)).map((t) => temas.get(t.id)!) })
  }
  return { ...propuesta, practicas }
}

/** Alumnos distintos que reciben alguna práctica. */
export function alumnosQueRecibenAlgo(propuesta: PropuestaDeReparto): number {
  return new Set(propuesta.practicas.flatMap((p) => p.alumnos.map((a) => a.userId))).size
}

/** Cada práctica es un cuestionario generado: cuenta contra el tope del plan. */
export function cuestionariosNecesarios(propuesta: PropuestaDeReparto): number {
  return propuesta.practicas.length
}

/**
 * Cuántos cuestionarios le quedan a la docente este mes: null si el plan no
 * tiene tope. Un plan vencido no genera: 0.
 */
export function cuestionariosQueQuedan(plan: { estado: string; cuestionarios: number | null; topeCuestionarios: number }): number | null {
  if (plan.estado === 'vencido') return 0
  if (plan.cuestionarios === null) return null
  return Math.max(0, plan.topeCuestionarios - plan.cuestionarios)
}

/** ¿Entran todas las prácticas? Con `quedan` null no hay tope. Nunca se manda a medias. */
export function entranTodas(necesarios: number, quedan: number | null): boolean {
  return quedan === null || necesarios <= quedan
}

/** Los temas flojos que lleva una práctica de cada tipo de alumno: 2 por tema si son pocos, 1 si son muchos. */
const TEMAS_CON_DOS_PREGUNTAS = Math.floor(MAX_POR_CUESTIONARIO / 2)

/**
 * El cuestionario de una práctica, con el formato del diagnóstico
 * (`CuestionarioPlaneado`): los temas que más alumnos tienen flojos primero; 2
 * preguntas por tema (1 si son más de 7), hasta 15 en total y no menos de 5.
 */
export function planDePractica(practica: Pick<PracticaPropuesta, 'unidadId' | 'unidad' | 'temas'>): CuestionarioPlaneado | null {
  if (practica.temas.length === 0) return null
  const porTema = practica.temas.length <= TEMAS_CON_DOS_PREGUNTAS ? 2 : 1
  const elegidos = [...practica.temas]
    .map((t, i) => ({ t, i }))
    .sort((a, b) => b.t.alumnos - a.t.alumnos || a.i - b.i)
    .slice(0, Math.floor(MAX_POR_CUESTIONARIO / porTema))
    .sort((a, b) => a.i - b.i)
    .map(({ t }): TemaPlaneado => ({ id: t.id, nombre: t.nombre, preguntas: porTema }))
  const total = () => elegidos.reduce((suma, t) => suma + t.preguntas, 0)
  for (let i = 0; total() < MIN_POR_CUESTIONARIO; i++) elegidos[i % elegidos.length].preguntas++
  return { unidadId: practica.unidadId, titulo: practica.unidad, temas: elegidos, total: total() }
}

/** Cuántos caracteres lleva, como mucho, el nombre de la unidad en el título de una práctica. */
export const LARGO_DE_UNIDAD_EN_TITULO = 40

/**
 * La unidad entera es larga para la tarjeta del alumno («Reflexión sobre la
 * lengua (sistema, norma y uso) y los textos»): se corta en el primer «(» o «:»
 * y, si todavía pasa de 40 caracteres, en la última palabra que entra, con «…».
 */
export function nombreCortoDeUnidad(unidad: string, largo = LARGO_DE_UNIDAD_EN_TITULO): string {
  const limpio = unidad.replace(/\s+/g, ' ').trim()
  // Un «:» tan al principio es el de «Unidad II: Ecuaciones»: el nombre viene después, no se corta ahí.
  const dosPuntos = limpio.indexOf(':')
  const parentesis = limpio.indexOf('(')
  const cortes = [parentesis, dosPuntos > 12 ? dosPuntos : -1].filter((i) => i > 0)
  const corte = cortes.length > 0 ? Math.min(...cortes) : -1
  const base = (corte > 0 ? limpio.slice(0, corte) : limpio).trim().replace(/[\s,;.\-–—]+$/, '')
  if (base.length <= largo) return base
  const recortado = base.slice(0, largo - 1)
  const ultimoEspacio = recortado.lastIndexOf(' ')
  // Sin cortar una palabra a la mitad, salvo que sea una sola palabra enorme.
  return `${(ultimoEspacio > 0 ? recortado.slice(0, ultimoEspacio) : recortado).replace(/[\s,;.\-–—]+$/, '')}…`
}

/** El título del cuestionario de una práctica: «Práctica · Unidad II · Ecuaciones» (con la unidad abreviada si es larga). */
export function tituloDePractica(unidad: string): string {
  return `Práctica · ${nombreCortoDeUnidad(unidad)}`
}

/** ¿Corre todavía el «Deshacer» de una práctica que se aprobó en `asignadaEl`? */
export function puedeDeshacer(asignadaEl: Date | string | null, ahora: Date): boolean {
  if (!asignadaEl) return false
  const desde = (asignadaEl instanceof Date ? asignadaEl : new Date(asignadaEl)).getTime()
  if (Number.isNaN(desde)) return false
  return ahora.getTime() - desde < HORAS_PARA_DESHACER * 3_600_000
}

/**
 * Qué se hace con una práctica al deshacer el reparto:
 * - sin tarea todavía: se descarta (y su cuestionario sin aprobar, también);
 * - con tarea, sin intentos y en plazo: se retira (se borra);
 * - con tarea, con intentos y en plazo: se CIERRA, no se borra (borrarla dejaría
 *   los intentos sueltos, y el reporte del grupo los contaría en el promedio);
 * - con tarea fuera de plazo: no se toca.
 */
export type AccionAlDeshacer = 'descartar' | 'retirar' | 'cerrar' | 'dejar'

export function accionAlDeshacer(practica: { assignmentId: number | null; asignadaEl: Date | string | null; intentos: number }, ahora: Date): AccionAlDeshacer {
  if (practica.assignmentId === null) return 'descartar'
  if (!puedeDeshacer(practica.asignadaEl, ahora)) return 'dejar'
  return practica.intentos > 0 ? 'cerrar' : 'retirar'
}
