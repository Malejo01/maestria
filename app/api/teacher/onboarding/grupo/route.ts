import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { asegurarGrupoDe, grupoAbiertoDe } from '@/lib/onboarding-docente-server'
import { bloqueoParaCrearGrupo, bloqueoParaGenerar } from '@/lib/planes-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/onboarding/grupo?teacherProgramId=N — { cursoDelInstituto }
 *
 * C447 · Solo lee: si la materia es del programa de un curso del instituto abierto de esta docente, lo que se mande desde
 * ella no llega a ese curso, y el diálogo de mandar lo dice. Sin las migraciones (o si falla), false: todo como antes.
 */
export async function GET(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  }
  const teacherProgramId = Number(new URL(req.url).searchParams.get('teacherProgramId'))
  if (!esIdDeLaBase(teacherProgramId)) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
  }
  try {
    const cursos = (await cursosDisponibles()) ? await cursosDeLaDocente(teacher.id) : []
    if (cursos.length === 0) return NextResponse.json({ cursoDelInstituto: false })
    const [materia] = (await sql`
      SELECT programa_compartido_id FROM teacher_programs
      WHERE id = ${teacherProgramId} AND user_id = ${teacher.id} AND personal = FALSE
    `) as { programa_compartido_id: number | null }[]
    const programaId = Number(materia?.programa_compartido_id)
    return NextResponse.json({ cursoDelInstituto: cursos.some((curso) => curso.programaId === programaId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/onboarding/grupo', operation: 'GET' })
    return NextResponse.json({ cursoDelInstituto: false })
  }
}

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
