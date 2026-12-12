import { NextResponse } from 'next/server'
import { idDeTextoSchema } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { filtrarSinRespuestas, quitarAlumno } from '@/lib/alumnos-docente-server'

export const dynamic = 'force-dynamic'

const cuerpoSchema = z.object({ userIds: z.array(idDeTextoSchema).min(1).max(500) })

/**
 * POST /api/teacher/alumnos/quitar-sin-respuestas — { userIds }
 *
 * J1, la acción en lote de fin de cuatrimestre. El docente confirma la lista
 * que vio; acá se vuelve a mirar quién de esa lista sigue sin haber respondido
 * nada y sólo a ésos se los quita. Devuelve cuántos quitó.
 */
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })

  const datos = cuerpoSchema.safeParse(await req.json().catch(() => null))
  if (!datos.success) return NextResponse.json({ error: 'No pudimos entender eso. Revisá lo que cargaste y probá de nuevo.' }, { status: 400 })

  try {
    const aQuitar = await filtrarSinRespuestas(teacher.id, [...new Set(datos.data.userIds)])
    let quitados = 0
    for (const userId of aQuitar) {
      if ((await quitarAlumno(teacher.id, userId)) > 0) quitados++
    }
    return NextResponse.json({ quitados })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/quitar-sin-respuestas', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos quitarlo. Probá de nuevo en un momento.' },
      { status: 500 },
    )
  }
}
