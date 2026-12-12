import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { asegurarGrupoDe } from '@/lib/onboarding-docente-server'
import { bloqueoParaCrearGrupo, bloqueoParaGenerar } from '@/lib/planes-server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/teacher/onboarding/grupo — { teacherProgramId }
 *
 * El grupo automático. Devuelve el grupo de esa materia y, si todavía no
 * existe, lo crea. El docente no ve un botón "crear aula": pide el link para
 * su primer alumno y el grupo aparece detrás. Es idempotente, así que apretar
 * dos veces no crea dos grupos.
 */
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  }

  // Plan vencido: modo solo lectura (lib/planes.ts).
  const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email)
  if (bloqueo) return bloqueo
  // B1: en el plan Aula, hasta los cursos pagos.
  const sinCursos = await bloqueoParaCrearGrupo(teacher.id, teacher.email)
  if (sinCursos) return sinCursos

  try {
    const body = (await req.json().catch(() => null)) as { teacherProgramId?: unknown } | null
    const teacherProgramId = Number(body?.teacherProgramId)

    if (!esIdDeLaBase(teacherProgramId)) {
      return NextResponse.json({ error: 'No reconocemos esa materia. Elegí otra y probá de nuevo.' }, { status: 400 })
    }

    const grupo = await asegurarGrupoDe(teacher.id, teacherProgramId)
    if (!grupo) {
      return NextResponse.json({ error: 'Esa materia no es tuya o ya no existe' }, { status: 404 })
    }

    return NextResponse.json({ grupo })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/onboarding/grupo', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos preparar el grupo. Probá de nuevo en un momento.' },
      { status: 500 },
    )
  }
}
