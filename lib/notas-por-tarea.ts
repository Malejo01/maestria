/** EQB4.2 · Una fila de la consulta de «mejor nota de cada alumno en cada tarea» (el driver entrega numéricos como texto). */
export interface FilaDeNotaPorTarea {
  user_id: string
  assignment_id: number | string
  mejor: number | string | null
}

/** De las filas, para cada alumno un `{ idDeLaTarea: mejorNota }`. Las notas vacías o no numéricas se omiten. */
export function notasPorTareaDeAlumno(filas: readonly FilaDeNotaPorTarea[]): Map<string, Record<string, number>> {
  const porAlumno = new Map<string, Record<string, number>>()
  for (const fila of filas) {
    if (fila.mejor === null || fila.mejor === undefined) continue
    const nota = Number(fila.mejor)
    if (!Number.isFinite(nota)) continue
    const alumno = String(fila.user_id)
    const notas = porAlumno.get(alumno) ?? {}
    notas[String(fila.assignment_id)] = nota
    porAlumno.set(alumno, notas)
  }
  return porAlumno
}
