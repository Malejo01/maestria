import type { IntentoDeAlumno } from '@/lib/alumnos-docente-server'

/** BM2e · «Lo que hizo» por tarea: 50 filas casi iguales pasan a una por tarea, con su último intento y cuántos hubo. */
export interface GrupoDeIntentos {
  clave: string
  /** El intento más reciente del grupo: de ahí salen la fecha y el resultado. */
  ultimo: IntentoDeAlumno
  cantidad: number
  /** Los temas de todos los intentos, sin repetir, en el orden en que aparecieron. */
  temas: string[]
}

/** Intentos de más reciente a más viejo (como los trae la ficha). La tarea se reconoce por su asignación o su tarea guardada; la práctica libre, por materia. */
export function agruparIntentos(intentos: IntentoDeAlumno[]): GrupoDeIntentos[] {
  const grupos = new Map<string, GrupoDeIntentos>()
  for (const intento of intentos) {
    const clave =
      intento.asignacionId !== null
        ? `asignacion:${intento.asignacionId}`
        : intento.tareaId !== null
          ? `tarea:${intento.tareaId}`
          : // EQD2.6: un diagnóstico que se quedó sin su tarea no es práctica.
            `${intento.diagnostico ? 'diagnostico' : 'practica'}:${intento.materia}`
    const grupo = grupos.get(clave)
    if (!grupo) {
      grupos.set(clave, { clave, ultimo: intento, cantidad: 1, temas: [...new Set(intento.temas)] })
      continue
    }
    grupo.cantidad += 1
    for (const tema of intento.temas) if (!grupo.temas.includes(tema)) grupo.temas.push(tema)
    if (intento.completadoEl > grupo.ultimo.completadoEl) grupo.ultimo = intento
  }
  return [...grupos.values()]
}
