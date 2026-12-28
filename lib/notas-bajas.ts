/**
 * L14-d · Las notas bajas que van a «Para hoy». Puro: de cada alumno en cada tarea que entregó en los últimos 7 días, si su MEJOR intento
 * quedó debajo de la nota de aprobación, juntadas por tarea. El mejor intento y el «Debajo de 6» son los de la planilla
 * de la tarea; si lo que falta corregir todavía puede cambiar esa nota (lib/nota-parcial.ts), no entra.
 */
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { etiquetarNombres } from '@/lib/nombres-cortos'
import { pendientesQueCambian } from '@/lib/nota-parcial'
import { DIAS_DE_LA_SEMANA } from '@/lib/esta-semana'

/** Más que esto es una lista, no un vistazo. */
export const MAXIMO_DE_TAREAS_CON_NOTA_BAJA = 3

export interface IntentoDeTarea {
  /** `classroom_assignments.id`. */
  asignacionId: number
  grupoId: number
  tarea: string
  alumnoId: string
  alumno: string
  nota: number | null
  correctas: number
  total: number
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

export function armarNotasBajas(intentos: readonly IntentoDeTarea[], ahora: Date): TareaConNotaBaja[] {
  const desde = ahora.getTime() - DIAS_DE_LA_SEMANA * 24 * 60 * 60 * 1000
  const porAlumnoYTarea = new Map<string, IntentoDeTarea[]>()
  for (const i of intentos) {
    const clave = `${i.asignacionId}|${i.alumnoId}`
    porAlumnoYTarea.set(clave, [...(porAlumnoYTarea.get(clave) ?? []), i])
  }
  const bajas = [...porAlumnoYTarea.values()]
    .flatMap((suyos) => {
      const entregada = Math.max(...suyos.map((i) => Date.parse(i.entregada)))
      // La mejor nota como en la planilla: sin nada calificado, el 0 guardado no es una nota.
      const notas = suyos.filter((i) => i.total > i.sinCorregir && i.nota !== null).map((i) => i.nota as number)
      const nota = notas.length > 0 ? Math.max(...notas) : null
      const pendientes = pendientesQueCambian(suyos.map((i) => ({ correctas: i.correctas, calificadas: i.total - i.sinCorregir, sinCalificar: i.sinCorregir, ...(i.nota === null ? {} : { nota: i.nota }) })))
      return nota !== null && nota < NOTA_DE_APROBACION && pendientes === 0 && entregada >= desde ? [{ ...suyos[0], nota, entregada }] : []
    })
    .sort((a, b) => b.entregada - a.entregada || b.asignacionId - a.asignacionId)
  // Dos con el mismo nombre de pila se distinguen («Ana P.»); la misma persona en dos tareas se llama igual.
  const personas = [...new Map(bajas.map((e) => [e.alumnoId, { nombre: e.alumno, clave: e.alumnoId }])).values()]
  const nombreDe = new Map(etiquetarNombres(personas, { juntar: false }).map((x, i) => [personas[i].clave, x.etiqueta]))
  const porTarea = new Map<number, TareaConNotaBaja>()
  for (const e of bajas) {
    const tarea = porTarea.get(e.asignacionId) ?? { asignacionId: e.asignacionId, grupoId: e.grupoId, tarea: e.tarea, alumnos: [] }
    tarea.alumnos.push({ id: e.alumnoId, nombre: nombreDe.get(e.alumnoId) ?? e.alumno, nota: e.nota })
    porTarea.set(e.asignacionId, tarea)
  }
  return [...porTarea.values()].slice(0, MAXIMO_DE_TAREAS_CON_NOTA_BAJA)
}
