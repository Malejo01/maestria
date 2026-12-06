import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { leerEnVivo } from '@/lib/en-vivo-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/** La huella del cuerpo: si nada cambió, es la misma y el navegador recibe 304. */
export function etagDe(cuerpo: string): string {
  return `"${createHash('sha1').update(cuerpo).digest('base64url')}"`
}

/** ¿El `If-None-Match` del pedido incluye esta huella (o `*`)? */
function coincide(cabecera: string | null, etag: string): boolean {
  if (!cabecera) return false
  return cabecera.split(',').some((v) => {
    const limpio = v.trim().replace(/^W\//, '')
    return limpio === '*' || limpio === etag
  })
}

/**
 * GET — AO1: lo que rinde cada alumno de UNA tarea o diagnóstico, en vivo.
 * Sólo el docente dueño del grupo. El cuerpo no lleva la hora del servidor (los
 * «hace cuánto» los calcula el navegador con fechas absolutas): así, si nadie
 * hizo nada entre dos lecturas, el cuerpo es idéntico y responde 304 sin cuerpo.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Solo docentes pueden ver el seguimiento' }, { status: 403 })

  const { id, assignmentId } = await params
  const classroomId = Number(id)
  const tareaId = Number(assignmentId)
  if (!Number.isInteger(classroomId) || classroomId <= 0 || !Number.isInteger(tareaId) || tareaId <= 0) {
    return NextResponse.json({ error: 'Asignación no encontrada' }, { status: 404 })
  }

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: 'Asignación no encontrada' }, { status: 404 })

    const enVivo = await leerEnVivo(classroomId, tareaId)
    if (!enVivo) return NextResponse.json({ error: 'Asignación no encontrada' }, { status: 404 })

    const cuerpo = JSON.stringify(enVivo)
    const etag = etagDe(cuerpo)
    const cabeceras = { ETag: etag, 'Cache-Control': 'private, no-cache' }
    if (coincide(req.headers.get('if-none-match'), etag)) return new Response(null, { status: 304, headers: cabeceras })
    return new Response(cuerpo, { status: 200, headers: { ...cabeceras, 'Content-Type': 'application/json' } })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]/en-vivo', operation: 'GET' })
    return NextResponse.json({ error: 'No se pudo leer el seguimiento en vivo' }, { status: 500 })
  }
}
