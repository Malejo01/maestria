/**
 * EQB40.1 · Cuándo una nota es parcial: hay respuestas sin corregir Y corregirlas puede cambiar la nota que se ve
 * (la del mejor intento). Si el mejor intento completo ya llega a lo máximo que podría sumar cualquier intento con
 * pendientes (todas bien), la nota no puede moverse. Puro.
 */

/** La nota se guarda con dos decimales: 6,67 alcanza a 2 de 3. */
const TOLERANCIA = 0.005

export interface IntentoConPendientes {
  correctas: number
  calificadas: number
  sinCalificar?: number
  /** EQE2.1: la nota guardada del intento (`score`). Con puntajes parciales no sale de los aciertos. */
  nota?: number
}

/** Cuántas respuestas faltan corregir en los intentos de UNA tarea, o 0 si ya no pueden cambiar la nota. */
export function pendientesQueCambian(intentos: readonly IntentoConPendientes[]): number {
  let mejorCompleto: number | null = null
  let tope = 0
  let pendientes = 0
  for (const i of intentos) {
    const sin = i.sinCalificar ?? 0
    // Los puntos de lo corregido: con `nota`, los que dice la nota; sin ella, los aciertos.
    const puntos = i.nota === undefined ? i.correctas : (i.nota * i.calificadas) / 10
    if (sin > 0) {
      pendientes += sin
      tope = Math.max(tope, (10 * (puntos + sin)) / (i.calificadas + sin))
    } else if (i.calificadas > 0) {
      mejorCompleto = Math.max(mejorCompleto ?? 0, i.nota ?? (10 * i.correctas) / i.calificadas)
    }
  }
  return mejorCompleto !== null && mejorCompleto >= tope - TOLERANCIA ? 0 : pendientes
}

/** Las columnas de la consulta agrupada por alumno y tarea (el driver entrega numéricos como texto). */
export interface FilaDePendientes {
  sin_calificar?: number | string | null
  /** La mejor nota guardada entre los intentos sin nada pendiente. */
  mejor_completo?: number | string | null
  /** La nota más alta que podría quedar en un intento con pendientes. */
  tope_pendiente?: number | string | null
}

/** Lo mismo que `pendientesQueCambian`, sobre una fila ya agrupada por la base. */
export function pendientesDeFila(fila: FilaDePendientes): number {
  const pendientes = Number(fila.sin_calificar ?? 0)
  if (!(pendientes > 0)) return 0
  if (fila.mejor_completo === null || fila.mejor_completo === undefined) return pendientes
  return Number(fila.mejor_completo) >= Number(fila.tope_pendiente ?? 10) - TOLERANCIA ? 0 : pendientes
}

/**
 * Las respuestas que faltan corregir detrás de la nota de tareas del informe: las de las tareas que esa nota cuenta
 * (las del grupo; a la particular también las sueltas; nunca diagnósticos).
 */
export function pendientesDelInforme(
  alumnos: readonly { porCorregirPorTarea?: Record<string, number> }[],
  tareas: readonly { id: number; individual?: boolean; deVarios?: boolean; tipo?: string }[],
  particular: boolean,
): number {
  const contadas = tareas.filter((t) => t.tipo !== 'diagnostico' && (particular || (!t.individual && !t.deVarios)))
  return alumnos.reduce((total, a) => total + contadas.reduce((n, t) => n + (a.porCorregirPorTarea?.[String(t.id)] ?? 0), 0), 0)
}

/**
 * EQB40.1b · El promedio junta todos los intentos: con cualquier respuesta pendiente puede cambiar, aunque la mejor
 * nota ya no.
 */
export function pendientesDelPromedio(fila: FilaDePendientes): number {
  return Math.max(0, Number(fila.sin_calificar ?? 0) || 0)
}
