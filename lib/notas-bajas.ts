/**
 * L14-d · Las notas bajas que van a «Para hoy». Puro: de la última entrega de cada alumno en cada tarea, cuáles quedaron
 * debajo de la nota de aprobación (la misma de «Debajo de 6» del grupo) en los últimos 7 días, juntadas por tarea.
 * Con respuestas sin corregir no entra: la nota todavía puede cambiar.
 */
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { etiquetarNombres } from '@/lib/nombres-cortos'
import { DIAS_DE_LA_SEMANA } from '@/lib/esta-semana'

/** Más que esto es una lista, no un vistazo. */
export const MAXIMO_DE_TAREAS_CON_NOTA_BAJA = 3

export interface UltimaEntregaDeAlumno {
  /** `classroom_assignments.id`. */
  asignacionId: number
  grupoId: number
  tarea: string
  alumnoId: string
  alumno: string
  nota: number | null
  sinCorregir: number
  /** ISO. */
  entregada: string
}

export interface TareaConNotaBaja {
  asignacionId: number
  grupoId: number
  tarea: string
  alumnos: { id: string; nombre: string; nota: number }[]
}

export function armarNotasBajas(entregas: readonly UltimaEntregaDeAlumno[], ahora: Date): TareaConNotaBaja[] {
  const desde = ahora.getTime() - DIAS_DE_LA_SEMANA * 24 * 60 * 60 * 1000
  const bajas = entregas
    .filter((e) => e.nota !== null && e.nota < NOTA_DE_APROBACION && e.sinCorregir === 0 && Date.parse(e.entregada) >= desde)
    .sort((a, b) => Date.parse(b.entregada) - Date.parse(a.entregada) || b.asignacionId - a.asignacionId)
  // Dos con el mismo nombre de pila se distinguen («Ana P.»); la misma persona en dos tareas se llama igual.
  const personas = [...new Map(bajas.map((e) => [e.alumnoId, { nombre: e.alumno, clave: e.alumnoId }])).values()]
  const nombreDe = new Map(etiquetarNombres(personas, { juntar: false }).map((x, i) => [personas[i].clave, x.etiqueta]))
  const porTarea = new Map<number, TareaConNotaBaja>()
  for (const e of bajas) {
    const tarea = porTarea.get(e.asignacionId) ?? { asignacionId: e.asignacionId, grupoId: e.grupoId, tarea: e.tarea, alumnos: [] }
    tarea.alumnos.push({ id: e.alumnoId, nombre: nombreDe.get(e.alumnoId) ?? e.alumno, nota: e.nota as number })
    porTarea.set(e.asignacionId, tarea)
  }
  return [...porTarea.values()].slice(0, MAXIMO_DE_TAREAS_CON_NOTA_BAJA)
}
