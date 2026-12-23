/** EQB4.2 · Una fila de la consulta de «mejor nota de cada alumno en cada tarea» (el driver entrega numéricos como texto). */
export interface FilaDeNotaPorTarea {
  user_id: string
  assignment_id: number | string
  mejor: number | string | null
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
