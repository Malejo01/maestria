import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { quienesErraronLaPregunta } from '@/lib/quienes-erraron-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/** Posiciones válidas de una pregunta: el cuestionario más largo que se arma tiene muchas menos de 500. */
const INDICE_MAXIMO = 499

/**
 * GET — CQ5 (D7): los nombres de quienes erraron UNA pregunta de la tarea (el primer intento). Solo la docente dueña del
 * grupo; lo ajeno es 404 y no se lee ninguna respuesta. Es la única ruta que lleva nombres: la lista general no.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; assignmentId: string; indice: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesSeguimiento }, { status: 403 })

  const { id, assignmentId, indice } = await params
  const classroomId = Number(id)
  const tareaId = Number(assignmentId)
  const posicion = /^\d+$/.test(indice) ? Number(indice) : NaN
  if (!esIdDeLaBase(classroomId) || !esIdDeLaBase(tareaId) || !Number.isInteger(posicion) || posicion < 0 || posicion > INDICE_MAXIMO) {
    return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
  }

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })

    const nombres = await quienesErraronLaPregunta(teacher.id, classroomId, tareaId, posicion)
    if (!nombres) return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })

    return NextResponse.json({ nombres }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]/preguntas/[indice]', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerLaTareaProba }, { status: 500 })
  }
}
