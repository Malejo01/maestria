import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { masErradasDeLaTarea } from '@/lib/preguntas-de-la-tarea-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/**
 * GET — CL3: las preguntas que más erró el grupo en UNA tarea (el primer intento de cada alumno), sin nombres.
 * Solo la docente dueña del grupo; lo ajeno es 404 y no se lee nada. No se agregó al GET de la tarea porque lo usa también «Quién falta».
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesSeguimiento }, { status: 403 })

  const { id, assignmentId } = await params
  const classroomId = Number(id)
  const tareaId = Number(assignmentId)
  if (!esIdDeLaBase(classroomId) || !esIdDeLaBase(tareaId)) {
    return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
  }

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })

    const resultado = await masErradasDeLaTarea(teacher.id, classroomId, tareaId)
    if (!resultado) return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })

    return NextResponse.json({ preguntas: resultado.preguntas, porLaMitad: resultado.porLaMitad, repaso: resultado.repaso })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]/preguntas', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerLaTareaProba }, { status: 500 })
  }
}
