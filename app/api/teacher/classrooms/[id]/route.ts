import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { LARGO_MAXIMO_NOMBRE_DE_GRUPO } from '@/lib/classrooms'
import { leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import { getTeacherViewer } from '@/lib/auth-session'
import { createUniqueJoinCode, getOwnedClassroom } from '@/lib/classrooms-server'
import { captureRouteFailure } from '@/lib/observability'
import { bloqueoParaCrearGrupo } from '@/lib/planes-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { ERRORES_API, ERRORES_API_CON_DATO } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

// Reading an aula lives in ./report, which returns everything this route used
// to plus the marks and topic accuracy the dashboard needs. Keeping a second,
// thinner read here would only let the two shapes drift apart.

function parseClassroomId(raw: string): number | null {
  const parsed = Number(raw)
  return esIdDeLaBase(parsed) ? parsed : null
}

/** `to_jsonb` para que sin la columna `ejemplo` dé «no» y no un error. */
async function esDeEjemplo(classroomId: number): Promise<boolean> {
  const [fila] = (await sql`SELECT to_jsonb(c) ->> 'ejemplo' AS ejemplo FROM classrooms c WHERE id = ${classroomId}`) as { ejemplo: string | null }[]
  return fila?.ejemplo === 'true'
}

/**
 * PATCH — rename, open/close, or regenerate the join code.
 *
 * Regenerating is the revoke mechanism: students already enrolled keep their
 * membership, but the old code stops working for anyone new. Closing the aula
 * is the stronger action — it makes every assignment unavailable.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEditarGrupos }, { status: 403 })
  }

  const { id } = await params
  const classroomId = parseClassroomId(id)
  if (!classroomId) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    }

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()

    // LS404: si viene, tiene que ser texto y sin caracteres de control (antes un objeto se guardaba como «[object Object]»).
    // LS404b: el nombre guardado se puede reenviar igual aunque traiga controles de antes.
    const mismoNombre = typeof body?.name === 'string' && body.name.trim() === String(classroom.name).trim()
    const nombreLeido = body?.name === undefined || mismoNombre ? ({ ok: true, valor: String(classroom.name) } as const) : leerCampo(body.name, { max: Infinity })
    if (!nombreLeido.ok) {
      return NextResponse.json({ error: mensajeDeCampo(nombreLeido.motivo, LARGO_MAXIMO_NOMBRE_DE_GRUPO) }, { status: 400 })
    }
    const name = nombreLeido.valor
    if (!name) {
      return NextResponse.json({ error: ERRORES_API.elNombreDelGrupoNoPuede }, { status: 400 })
    }
    if (!mismoNombre && name.length > LARGO_MAXIMO_NOMBRE_DE_GRUPO) {
      return NextResponse.json({ error: ERRORES_API_CON_DATO.nombreDeGrupoMuyLargo(LARGO_MAXIMO_NOMBRE_DE_GRUPO) }, { status: 400 })
    }

    const status =
      body?.status === 'open' || body?.status === 'closed' ? body.status : classroom.status

    // EQE5.7 · Reabrir ocupa un curso pago, igual que crear uno (B1, plan Aula). El de ejemplo no cuenta en el tope.
    if (status === 'open' && classroom.status === 'closed') {
      const bloqueo = await bloqueoParaCrearGrupo(teacher.id, teacher.email, { grupoId: classroomId, materiaId: Number(classroom.teacher_program_id) })
      if (bloqueo && !(await esDeEjemplo(classroomId))) return bloqueo
    }

    const joinCode = body?.regenerateCode === true ? await createUniqueJoinCode() : classroom.join_code

    const rows = await sql`
      UPDATE classrooms
      SET name = ${name}, status = ${status}, join_code = ${joinCode}, updated_at = NOW()
      WHERE id = ${classroomId} AND teacher_id = ${teacher.id}
      RETURNING id, teacher_program_id, name, join_code, status, created_at
    `

    return NextResponse.json({ classroom: rows[0] })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]', operation: 'PATCH' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosActualizarElGrupoProba },
      { status: 500 }
    )
  }
}

// DELETE — removes the aula, its roster and its assignments (ON DELETE CASCADE).
// Students' quiz_attempts survive with classroom_id set to NULL, so nobody
// loses their practice history because a teacher tidied up.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEliminarGrupos }, { status: 403 })
  }

  const { id } = await params
  const classroomId = parseClassroomId(id)
  if (!classroomId) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const deleted = await sql`
      DELETE FROM classrooms
      WHERE id = ${classroomId} AND teacher_id = ${teacher.id}
      RETURNING id
    `

    if (deleted.length === 0) {
      return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]', operation: 'DELETE' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosEliminarElGrupoProba },
      { status: 500 }
    )
  }
}
