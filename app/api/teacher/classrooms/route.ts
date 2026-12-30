import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { LARGO_MAXIMO_NOMBRE_DE_GRUPO } from '@/lib/classrooms'
import { leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import { getTeacherViewer } from '@/lib/auth-session'
import { createUniqueJoinCode } from '@/lib/classrooms-server'
import { captureRouteFailure } from '@/lib/observability'
import { classroomDailyNewGuestLimit, countNewGuestsInClassroom } from '@/lib/classroom-guest-cap'
import { lugaresDeLosCursos } from '@/lib/alumnos-docente-server'
import { otrosCursosConAlumnos, recibePorLink } from '@/lib/recibe-por-link'
import { bloqueoParaCrearGrupo, bloqueoParaGenerar, resumenDelPlan } from '@/lib/planes-server'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { ERRORES_API, ERRORES_API_CON_DATO, MATERIA_DEL_INSTITUTO } from '@/lib/textos'
import { esMateriaDelInstituto } from '@/lib/materia-del-instituto-server'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/**
 * EQB28.2 · Los cursos abiertos cuyo link hoy no recibe. El plan se lee solo si alguno puede estar en ese caso
 * (sin alumnos por código y con otro que sí los tiene). Si la lectura falla, ninguno: la pantalla queda como antes.
 */
async function cursosSinLink(teacher: { id: string; email?: string | null }, abiertos: number[], porCodigo: Map<number, number>): Promise<Set<number>> {
  const enDuda = abiertos.filter((id) => !porCodigo.get(id) && otrosCursosConAlumnos(porCodigo, id) > 0)
  if (enDuda.length === 0) return new Set()
  try {
    const plan = await resumenDelPlan(teacher.id, teacher.email ?? null)
    return new Set(
      enDuda.filter(
        (id) =>
          !recibePorLink({
            estado: plan.estado,
            tipo: plan.tipo,
            modalidad: plan.modalidad ?? null,
            enEsteCurso: 0,
            otrosCursosConAlumnos: otrosCursosConAlumnos(porCodigo, id),
          }),
      ),
    )
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms', operation: 'recibePorLink' })
    return new Set()
  }
}

// GET /api/teacher/classrooms — every aula of the signed-in teacher, with the
// two counts the dashboard cards show, plus how close each aula is to today's
// cap of new guests so the teacher finds out before a student is turned away.
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenVerGrupos }, { status: 403 })
  }

  try {
    const rows = await sql`
      SELECT c.id,
             c.teacher_program_id,
             c.name,
             c.join_code,
             c.status,
             c.created_at,
             p.subject_name,
             p.nivel,
             p.grado,
             p.icon_name,
             p.color_name,
             (SELECT COUNT(*)::int FROM classroom_members m
               WHERE m.classroom_id = c.id AND m.status = 'active' AND m.user_id <> c.teacher_id) AS member_count,
             -- L0: las tareas del grupo; lo armado para un solo alumno no cuenta.
             (SELECT COUNT(*)::int FROM classroom_assignments a
               WHERE a.classroom_id = c.id
                 AND COALESCE(to_jsonb(a) ->> 'solo_user_id', to_jsonb(a) ->> 'solo_invitacion_id') IS NULL) AS assignment_count
      FROM classrooms c
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.teacher_id = ${teacher.id}
      ORDER BY c.created_at DESC
    `

    // La misma función que usa el join para decidir el corte, no una copia
    // del SQL: lo que ve el docente tiene que ser exactamente lo que se aplica.
    // Una consulta por aula, en paralelo; un docente tiene un puñado.
    const guestJoinLimit = classroomDailyNewGuestLimit()
    const newGuestCounts = await Promise.all(rows.map((row) => countNewGuestsInClassroom(Number(row.id))))

    // AT3: los alumnos de cada grupo se cuentan como el cupo del plan (con los invitados que no entraron).
    // Si la lectura falla, la tarjeta vuelve a mostrar sólo a los que entraron (`member_count`).
    const lugares = await lugaresDeLosCursos(teacher.id).catch((error) => {
      captureRouteFailure(error, { endpoint: '/api/teacher/classrooms', operation: 'lugares' })
      return null
    })
    // L40-c: los grupos de un curso del instituto siempre reciben por link y no le ocupan el curso gratis a los demás.
    const delInstituto = (await cursosSinPlan(teacher.id)).grupos
    const abiertos = rows.filter((row) => row.status === 'open').map((row) => Number(row.id)).filter((id) => !delInstituto.includes(id))
    const porCodigo = lugares ? new Map([...lugares.porCodigo].filter(([id]) => !delInstituto.includes(id))) : null
    const sinLink = porCodigo ? await cursosSinLink(teacher, abiertos, porCodigo) : new Set<number>()

    return NextResponse.json({
      classrooms: rows.map((row, index) => ({
        ...row,
        invited_count: lugares?.porGrupo.get(Number(row.id))?.invitados ?? 0,
        student_count: lugares?.porGrupo.get(Number(row.id))?.total ?? Number(row.member_count ?? 0),
        recibePorLink: !sinLink.has(Number(row.id)),
        ...(lugares ? {} : { sinContarInvitados: true }),
        new_guests_today: newGuestCounts[index],
        guest_join_limit: guestJoinLimit,
      })),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLosGruposProba },
      { status: 500 }
    )
  }
}

// POST /api/teacher/classrooms — create an aula for one of the teacher's own
// programs. The join code is generated here; the teacher never picks it.
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenCrearGrupos }, { status: 403 })
  }

  // Plan vencido: modo solo lectura (lib/planes.ts).
  // L40-c: la materia se lee de una copia del pedido, y solo si el plan frenaría.
  const curso = async () => {
    const cuerpo = (await req.clone().json().catch(() => null)) as { teacherProgramId?: unknown } | null
    return { materiaId: Number(cuerpo?.teacherProgramId) }
  }
  const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email, {}, { curso })
  if (bloqueo) return bloqueo
  // B1: en el plan Aula, hasta los cursos pagos.
  const sinCursos = await bloqueoParaCrearGrupo(teacher.id, teacher.email, curso)
  if (sinCursos) return sinCursos

  try {
    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    const teacherProgramId = Number(body?.teacherProgramId)
    // LS404: texto y sin caracteres de control. El vacío y el largo los siguen diciendo los mensajes de abajo.
    const nombreLeido = leerCampo(body?.name, { max: Infinity })
    const name = nombreLeido.ok ? nombreLeido.valor : ''

    if (!esIdDeLaBase(teacherProgramId)) {
      return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
    }

    if (!nombreLeido.ok) {
      return NextResponse.json({ error: mensajeDeCampo(nombreLeido.motivo, LARGO_MAXIMO_NOMBRE_DE_GRUPO) }, { status: 400 })
    }

    if (!name) {
      return NextResponse.json({ error: ERRORES_API.poneUnNombreAlGrupoPor }, { status: 400 })
    }
    if (name.length > LARGO_MAXIMO_NOMBRE_DE_GRUPO) {
      return NextResponse.json({ error: ERRORES_API_CON_DATO.nombreDeGrupoMuyLargo(LARGO_MAXIMO_NOMBRE_DE_GRUPO) }, { status: 400 })
    }

    const programRows = await sql`
      SELECT id, subject_name, nivel, grado
      FROM teacher_programs
      WHERE id = ${teacherProgramId} AND user_id = ${teacher.id} AND status = 'active'
      LIMIT 1
    `

    if (programRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.esaMateriaNoEsTuya }, { status: 403 })
    }

    // L48-6 (J3): el grupo del curso lo arma mandar la tarea (onboarding/grupo); acá no se suman otros.
    if (await esMateriaDelInstituto(teacher.id, teacherProgramId)) {
      return NextResponse.json({ error: MATERIA_DEL_INSTITUTO.sinGrupos }, { status: 403 })
    }

    const joinCode = await createUniqueJoinCode()

    const rows = await sql`
      INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status, created_at, updated_at)
      VALUES (${teacher.id}, ${teacherProgramId}, ${name}, ${joinCode}, 'open', NOW(), NOW())
      RETURNING id, teacher_program_id, name, join_code, status, created_at
    `

    return NextResponse.json({
      classroom: {
        ...rows[0],
        subject_name: programRows[0].subject_name,
        nivel: programRows[0].nivel,
        grado: programRows[0].grado,
        member_count: 0,
        assignment_count: 0,
      },
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosCrearElGrupoProba },
      { status: 500 }
    )
  }
}
