import { pendientesDeFila } from '@/lib/nota-parcial'

/** EQB4.2 · Una fila de la consulta de «mejor nota de cada alumno en cada tarea» (el driver entrega numéricos como texto). */
export interface FilaDeNotaPorTarea {
  user_id: string
  assignment_id: number | string
  mejor: number | string | null
  /** EQB39.2: respuestas todavía sin corregir en los intentos de esa tarea. */
  sin_calificar?: number | string | null
  mejor_completo?: number | string | null
  tope_pendiente?: number | string | null
}

/**
 * De las filas, para cada alumno un `{ idDeLaTarea: mejorNota }`. `null`: la hizo y no tiene nada calificado (EQB36.1b).
 * Lo que no es número se omite.
 */
export function notasPorTareaDeAlumno(filas: readonly FilaDeNotaPorTarea[]): Map<string, Record<string, number | null>> {
  const porAlumno = new Map<string, Record<string, number | null>>()
  for (const fila of filas) {
    if (fila.mejor === undefined) continue
    const nota = fila.mejor === null ? null : Number(fila.mejor)
    if (nota !== null && !Number.isFinite(nota)) continue
    const alumno = String(fila.user_id)
    const notas = porAlumno.get(alumno) ?? {}
    notas[String(fila.assignment_id)] = nota
    porAlumno.set(alumno, notas)
  }
  return porAlumno
}

/** EQB39.2 · Por alumno, `{ idDeLaTarea: cuántas faltan corregir }`, solo de las que tienen algo pendiente. */
export function porCorregirPorTareaDeAlumno(filas: readonly FilaDeNotaPorTarea[]): Map<string, Record<string, number>> {
  const porAlumno = new Map<string, Record<string, number>>()
  for (const fila of filas) {
    // EQB40.1: solo si todavía pueden cambiar la nota.
    const faltan = pendientesDeFila(fila)
    if (!(faltan > 0)) continue
    const alumno = String(fila.user_id)
    porAlumno.set(alumno, { ...porAlumno.get(alumno), [String(fila.assignment_id)]: faltan })
  }
  return porAlumno
}
