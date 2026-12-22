import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { asegurarGrupoDe, grupoAbiertoDe } from '@/lib/onboarding-docente-server'
import { bloqueoParaCrearGrupo, bloqueoParaGenerar } from '@/lib/planes-server'
import { ERRORES_API } from '@/lib/textos'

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
    return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  }

  // Plan vencido: modo solo lectura (lib/planes.ts).
  const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email)
  if (bloqueo) return bloqueo
  try {
    const body = (await req.json().catch(() => null)) as { teacherProgramId?: unknown } | null
    const teacherProgramId = Number(body?.teacherProgramId)

    if (!esIdDeLaBase(teacherProgramId)) {
      return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
    }

    // B1: el cupo de cursos se mira solo si hay que crear el grupo; si ya existe, se devuelve.
    const previo = await grupoAbiertoDe(teacher.id, teacherProgramId)
    if (!previo.materia) {
      return NextResponse.json({ error: ERRORES_API.esaMateriaNoEsTuyaO }, { status: 404 })
    }
    if (previo.grupo) return NextResponse.json({ grupo: previo.grupo })
    const sinCursos = await bloqueoParaCrearGrupo(teacher.id, teacher.email)
    if (sinCursos) return sinCursos

    const grupo = await asegurarGrupoDe(teacher.id, teacherProgramId)
    if (!grupo) {
      return NextResponse.json({ error: ERRORES_API.esaMateriaNoEsTuyaO }, { status: 404 })
    }

    return NextResponse.json({ grupo })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/onboarding/grupo', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosPrepararElGrupoProba },
      { status: 500 },
    )
  }
}
