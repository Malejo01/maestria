/**
 * BD4 · Lo que la sección Diagnóstico de la ficha necesita, leído en un solo lugar:
 * lo usan la ruta `GET /api/teacher/diagnosticos` (para volver a leer) y la página de
 * la ficha en el servidor (para que la sección esté desde el primer pintado y no
 * aparezca un segundo después empujando lo de abajo).
 */

import { diagnosticoDisponible, grupoDe, temasDificilesDe } from '@/lib/diagnostico-server'
import { leerResultados } from '@/lib/diagnostico-resultados-server'
import { destinatarioDisponible } from '@/lib/destinatario-server'
import type { Destino } from '@/lib/fichas-server'

/** `{ disponible: false }` sin la 027; null si el alumno no está en los grupos del docente. */
export async function leerEstadoDelDiagnostico(teacherId: string, destino: Destino) {
  if (!(await diagnosticoDisponible())) return { disponible: false as const }
  const dificiles = await temasDificilesDe(teacherId, destino)
  const grupo = await grupoDe(teacherId, destino, dificiles.materiaId)
  if (!grupo) return null
  // EQB7.2: lo individual y los resultados no dependen uno del otro.
  const [individualDisponible, diagnosticos] = await Promise.all([destinatarioDisponible(), leerResultados(teacherId, grupo, destino)])
  return {
    disponible: true as const,
    // L0: sin la 028 no hay dónde guardar que es sólo para este alumno, y
    // armarlo lo asignaría al grupo entero. El botón queda deshabilitado.
    individualDisponible,
    grupo: { classroomId: grupo.classroomId, materiaId: grupo.materiaId, materia: grupo.etiqueta, unidades: grupo.unidades },
    // Los temas que le cuestan sólo cuentan si la ficha es de esta materia.
    temasDificiles: dificiles.materiaId === grupo.materiaId ? dificiles.temas : [],
    // J6: cada diagnóstico con el resultado de ESTE alumno.
    diagnosticos,
  }
}
