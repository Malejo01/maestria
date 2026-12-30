import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { gruposDelCursoDeLaDocente } from '@/lib/grupo-del-curso-server'
import { asegurarGrupoDe, grupoAbiertoDe } from '@/lib/onboarding-docente-server'
import { bloqueoParaCrearGrupo, bloqueoParaGenerar, resumenDelPlan } from '@/lib/planes-server'
import { leerBloqueo } from '@/lib/planes'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
import { lugaresDeLosCursos } from '@/lib/alumnos-docente-server'
import { otrosCursosConAlumnos, recibePorLink } from '@/lib/recibe-por-link'
import { CURSO_DEL_INSTITUTO, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** C447 · Si la materia es del programa de un curso del instituto abierto de esta docente. Sin las migraciones (o si falla), false. */
async function esDeUnCursoDelInstituto(teacherId: string, teacherProgramId: number): Promise<boolean> {
  try {
    const cursos = (await cursosDisponibles()) ? await cursosDeLaDocente(teacherId) : []
    if (cursos.length === 0) return false
    const [materia] = (await sql`
      SELECT programa_compartido_id FROM teacher_programs
      WHERE id = ${teacherProgramId} AND user_id = ${teacherId} AND personal = FALSE
    `) as { programa_compartido_id: number | null }[]
    const programaId = Number(materia?.programa_compartido_id)
    return cursos.some((curso) => curso.programaId === programaId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/onboarding/grupo', operation: 'GET' })
    return false
  }
}

/**
 * Lo que diría el POST, sin escribir: el texto del 402 (`bloqueo`) y, si el grupo todavía no existe, si el nuevo recibiría
 * alumnos por link (EQB28.2; solo viaja cuando no). Si la lectura falla, nada: el POST vuelve a mirar al confirmar.
 */
async function loQueDiriaElPost(teacher: { id: string; email?: string | null }, teacherProgramId: number): Promise<{ bloqueo?: string; limite?: unknown; recibePorLink?: false }> {
  const texto = async (respuesta: Response) => {
    const cuerpo = (await respuesta.json()) as { error?: unknown }
    // C597: con el cuerpo entero, el diálogo de mandar muestra la pantalla de límite.
    return typeof cuerpo.error === 'string' && cuerpo.error.trim() ? { bloqueo: cuerpo.error, ...(leerBloqueo(cuerpo) ? { limite: cuerpo } : {}) } : {}
  }
  try {
    const curso = { materiaId: teacherProgramId }
    const vencido = await bloqueoParaGenerar(teacher.id, teacher.email ?? null, {}, { curso })
    if (vencido) return texto(vencido)
    const previo = await grupoAbiertoDe(teacher.id, teacherProgramId)
    if (!previo.materia || previo.grupo) return {}
    const sinCursos = await bloqueoParaCrearGrupo(teacher.id, teacher.email ?? null, curso)
    if (sinCursos) return texto(sinCursos)
    const delInstituto = await cursosSinPlan(teacher.id)
    if (delInstituto.materias.includes(teacherProgramId)) return {} // L40-c: recibe por link siempre.
    const { porCodigo } = await lugaresDeLosCursos(teacher.id)
    // El grupo nuevo no tiene alumnos y todavía no tiene id: cuentan todos los demás.
    const otros = otrosCursosConAlumnos(new Map([...porCodigo].filter(([id]) => !delInstituto.grupos.includes(id))), 0)
    if (otros === 0) return {}
    const plan = await resumenDelPlan(teacher.id, teacher.email ?? null)
    const recibe = recibePorLink({ estado: plan.estado, tipo: plan.tipo, modalidad: plan.modalidad ?? null, enEsteCurso: 0, otrosCursosConAlumnos: otros })
    return recibe ? {} : { recibePorLink: false }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/onboarding/grupo', operation: 'GET' })
    return {}
  }
}

/**
 * GET /api/teacher/onboarding/grupo?teacherProgramId=N — { cursoDelInstituto, bloqueo?, limite?, recibePorLink? }
 *
 * C447 · Solo lee: lo que el diálogo de mandar tiene que decir antes de confirmar.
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
  const [cursoDelInstituto, delPost] = await Promise.all([
    esDeUnCursoDelInstituto(teacher.id, teacherProgramId),
    loQueDiriaElPost(teacher, teacherProgramId),
  ])
  return NextResponse.json({ cursoDelInstituto, ...delPost })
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

  // Plan vencido: modo solo lectura (lib/planes.ts). L40-c: la materia se lee de una copia, solo si el plan frenaría.
  const curso = async () => {
    const cuerpo = (await req.clone().json().catch(() => null)) as { teacherProgramId?: unknown } | null
    return { materiaId: Number(cuerpo?.teacherProgramId) }
  }
  const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email, {}, { curso })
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
    // ux74 · Un grupo aparte en la materia de un curso frena a quien no vino por su link (K9): no se crea uno vacío.
    if ((await gruposDelCursoDeLaDocente(teacher.id)).materias.includes(teacherProgramId)) {
      return NextResponse.json({ error: CURSO_DEL_INSTITUTO.sinGrupoAparte, soloPorElInstituto: true }, { status: 409 })
    }
    const sinCursos = await bloqueoParaCrearGrupo(teacher.id, teacher.email, curso)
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
