/**
 * Ronda V · V4 — El informe para el alumno y la familia.
 *
 * Desde la ficha, "Compartir informe" arma un link de sólo lectura, sin login,
 * que vence a los 30 días y se puede revocar. Muestra lo que practicó, los
 * temas que domina, los que tiene que reforzar y los próximos pasos que
 * escribe el docente. **Nunca** muestra notas de otros alumnos, datos de
 * contacto, ni lo que el docente escribió en la ficha.
 *
 * Esto es puro: arma el informe con lo que ya calculó la ficha.
 */
import { hayVariasMaterias, temasDeLaMateria, type TemaDeAlumno } from '@/lib/alumnos-docente'
import { separar } from '@/lib/dos-poblaciones'
import { diasHastaElExamen } from '@/lib/autodidacta'
import { tokenConForma } from '@/lib/token-con-forma'
import { sinControles } from '@/lib/texto-de-campo'
export { tokenConForma }

export const DIAS_DEL_LINK = 30
export const LARGO_MAXIMO_PROXIMOS_PASOS = 800

export interface DatosParaElInforme {
  nombre: string
  materias: string[]
  temas: TemaDeAlumno[]
  /**
   * `deTarea`/`diagnostico`/`ejercicios` son de AK3: sin ellos un intento cuenta
   * como práctica. Tareas y práctica nunca se promedian juntas.
   */
  intentos: { completadoEl: string; correctas: number; calificadas: number; deTarea?: boolean; diagnostico?: boolean; ejercicios?: number; asignacionId?: number | null; nota?: number }[]
}

export interface InformeParaLaFamilia {
  /** El nombre como lo cargó el docente, sin el apellido completo: "Camila R." */
  nombre: string
  materias: string[]
  /** EQB39.3 · Tareas distintas que entregó y veces que practicó por su cuenta: nunca sumadas. */
  tareas: number
  practicas: number
  ultimaVez: string | null
  /** AK3 · La nota de las tareas de los últimos 30 días, sobre 10, o null si no entregó. */
  notaDeTareas: number | null
  /** EQB37.1b · Tareas de los últimos 30 días entregadas y sin nada calificado todavía: no entran en la nota. */
  porCorregir: number
  /** EQB40.1b · Respuestas sin corregir que pueden cambiar la nota; solo si hay. */
  respuestasPorCorregir?: number
  /** AK3 · Ejercicios de práctica (sin tarea) de los últimos 30 días y cuánto mejoró (puntos; sólo si se pudo medir). */
  practica: { ejercicios: number; mejora: number | null }
  dominados: string[]
  aReforzar: string[]
  /** Practicados, pero con pocas respuestas para decir que los domina. */
  enCamino: string[]
  /** EQD1.3 · Solo con más de una materia: las mismas tres listas, por materia. `materia` null: no se sabe de cuál. */
  porMateria?: ListasDeMateria[]
  proximosPasos: string
}

export interface ListasDeMateria {
  materia: string | null
  dominados: string[]
  aReforzar: string[]
  enCamino: string[]
}

function listasDe(temas: readonly TemaDeAlumno[]): Omit<ListasDeMateria, 'materia'> {
  const porEstado = (e: TemaDeAlumno['estado']) => temas.filter((t) => t.estado === e).map((t) => t.tema)
  return {
    dominados: porEstado('dominado'),
    aReforzar: porEstado('flojo'),
    enCamino: temas.filter((t) => t.estado === 'sin_datos' && t.calificadas > 0).map((t) => t.tema),
  }
}

/** En el orden de las materias del alumno; al final, lo que no se sabe de cuál es. Las que no tienen nada no salen. */
function porMateria(materias: readonly string[], temas: readonly TemaDeAlumno[]): ListasDeMateria[] {
  const nombres: string[] = []
  for (const m of [...materias, ...temas.flatMap((t) => (t.materia ? [t.materia] : []))]) if (!nombres.some((n) => !hayVariasMaterias([n, m]))) nombres.push(m)
  const conNombre = temas.filter((t) => t.materia)
  return [
    ...nombres.map((materia) => ({ materia: materia as string | null, ...listasDe(temasDeLaMateria(conNombre, materia)) })),
    { materia: null, ...listasDe(temas.filter((t) => !t.materia)) },
  ].filter((m) => m.dominados.length + m.aReforzar.length + m.enCamino.length > 0)
}

/** "Camila Ríos" → "Camila R."; un solo nombre queda igual. */
export function nombreCorto(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean)
  if (partes.length <= 1) return partes[0] ?? ''
  return `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`
}

/** Los próximos pasos que escribió el docente, limpios y con tope. */
export function limpiarProximosPasos(texto: unknown): string {
  return sinControles(String(texto ?? '').replace(/\r\n/g, '\n'), true)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, LARGO_MAXIMO_PROXIMOS_PASOS)
}

export function armarInforme(datos: DatosParaElInforme, proximosPasos: string, ahora: Date): InformeParaLaFamilia {
  const desde = ahora.getTime() - DIAS_DEL_LINK * 86_400_000
  const delMes = datos.intentos.filter((i) => new Date(i.completadoEl).getTime() >= desde)
  const poblaciones = separar(
    delMes.map((i) => ({
      deTarea: i.deTarea === true,
      diagnostico: i.diagnostico === true,
      asignacionId: i.asignacionId ?? null,
      ejercicios: i.ejercicios ?? i.calificadas,
      correctas: i.correctas,
      calificadas: i.calificadas,
      // EQE2.1: sin ella, un ensayo de 7,5 se contaría entero.
      nota: i.nota,
      completadoEl: i.completadoEl,
    })),
  )
  // EQB37.1b · Por tarea: si algún intento de esa tarea tiene algo calificado, ya no espera.
  const tareas = delMes.filter((i) => i.deTarea === true && i.diagnostico !== true)
  const clave = (i: (typeof tareas)[number]) => i.asignacionId ?? i
  const conNota = new Set(tareas.filter((i) => i.calificadas > 0).map(clave))
  const porCorregir = new Set(tareas.map(clave).filter((c) => !conNota.has(c))).size
  const ultima = [...datos.intentos].sort((a, b) => (a.completadoEl < b.completadoEl ? 1 : -1))[0]
  return {
    nombre: nombreCorto(datos.nombre),
    materias: datos.materias,
    // Un diagnóstico no es tarea ni práctica: no se cuenta. Dos intentos de la misma tarea son una.
    tareas: new Set(datos.intentos.filter((i) => i.deTarea === true && i.diagnostico !== true).map((i) => i.asignacionId ?? i)).size,
    practicas: datos.intentos.filter((i) => i.deTarea !== true && i.diagnostico !== true).length,
    ultimaVez: ultima?.completadoEl ?? null,
    notaDeTareas: poblaciones.tareas.nota,
    porCorregir,
    ...(poblaciones.tareas.porCorregir ? { respuestasPorCorregir: poblaciones.tareas.porCorregir } : {}),
    practica: { ejercicios: poblaciones.practica.ejercicios, mejora: poblaciones.practica.mejora },
    ...listasDe(datos.temas),
    ...(hayVariasMaterias([...datos.materias, ...datos.temas.map((t) => t.materia)]) ? { porMateria: porMateria(datos.materias, datos.temas) } : {}),
    proximosPasos: limpiarProximosPasos(proximosPasos),
  }
}

/** Si el link sigue valiendo: no revocado y no vencido. */
export function linkVigente(link: { venceEl: string | Date; revocadoEl: string | Date | null }, ahora: Date): boolean {
  return !link.revocadoEl && new Date(link.venceEl).getTime() > ahora.getTime()
}

/** Un token de link con la forma que se genera (43 caracteres base64url). Lo demás ni se busca. */

/** AO6 · El examen que se muestra en el informe: fecha, materia y cuántos días faltan. */
export interface ExamenParaLaFamilia {
  fecha: string
  materia: string | null
  dias: number
}

/**
 * El examen más cercano que todavía no pasó, de ese alumno. Sin fecha o con
 * todas vencidas: nada (no se inventa ni se muestra un examen que ya fue).
 */
export function examenParaElInforme(examenes: { fecha: string | null; materia?: string | null }[], ahora: Date): ExamenParaLaFamilia | null {
  const porVenir = examenes
    .filter((e): e is { fecha: string; materia?: string | null } => typeof e.fecha === 'string' && /^\d{4}-\d{2}-\d{2}/.test(e.fecha))
    .map((e) => ({ fecha: e.fecha.slice(0, 10), materia: e.materia ?? null, dias: diasHastaElExamen(ahora, e.fecha) }))
    .filter((e) => e.dias >= 0)
    .sort((a, b) => a.dias - b.dias)
  return porVenir[0] ?? null
}

/** AO7 · Hasta cuántos temas de «Lo que falta» se ven de entrada; el resto va plegado. */
export const MAX_TEMAS_VISIBLES = 5

/** AO7 · Parte una lista larga de temas en los que se ven y los que van en «Ver los otros N». */
export function partirTemas<T>(temas: readonly T[], maximo = MAX_TEMAS_VISIBLES): { visibles: T[]; resto: T[] } {
  return { visibles: temas.slice(0, maximo), resto: temas.slice(maximo) }
}

/** AO7 · Las primeras palabras de un texto («Repasar ecuaciones antes del…»), para distinguir un link de otro. Vacío si no hay texto. */
export function primerasPalabras(texto: string, palabras = 6): string {
  const lista = texto.trim().split(/\s+/).filter(Boolean)
  if (lista.length === 0) return ''
  return lista.length <= palabras ? lista.join(' ') : `${lista.slice(0, palabras).join(' ')}…`
}
