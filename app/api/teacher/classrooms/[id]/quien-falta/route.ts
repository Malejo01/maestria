import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { invitadosSinEntrarDelGrupo } from '@/lib/alumnos-docente-server'
import { destinatarioDeFila } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { faltanPorTarea } from '@/lib/quien-falta-grupo'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** Cuántas tareas se pueden pedir de una vez (las tarjetas visibles de la pestaña). */
const MAXIMO_DE_TAREAS = 12

type Fila = Record<string, unknown>

/**
 * GET — CE5: quién falta en cada tarea pedida (`?tareas=1,2,3`) de UN grupo, en un solo pedido liviano:
 * `{ tareas: [{ tareaId, faltan: [nombres], total }] }`. Sólo el docente dueño del grupo; las tareas que no son
 * de ese grupo no aparecen. Cuatro lecturas fijas, sin bucle.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesSeguimiento }, { status: 403 })

  const classroomId = Number((await params).id)
  if (!esIdDeLaBase(classroomId)) return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
  const ids = [
    ...new Set(
      (new URL(req.url).searchParams.get('tareas') ?? '')
        .split(',')
        .map((x) => Number(x))
        .filter(esIdDeLaBase),
    ),
  ].slice(0, MAXIMO_DE_TAREAS)

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
    if (ids.length === 0) return NextResponse.json({ tareas: [] })

    const [tareasCrudas, miembros, entregas, invitados] = await Promise.all([
      sql`
        SELECT a.id, a.due_at, to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
        FROM classroom_assignments a
        WHERE a.classroom_id = ${classroomId} AND a.id = ANY(${ids}::int[])
      ` as unknown as Promise<Fila[]>,
      sql`
        SELECT m.user_id, m.display_name, m.joined_at
        FROM classroom_members m
        WHERE m.classroom_id = ${classroomId} AND m.status = 'active' AND m.user_id <> (SELECT teacher_id FROM classrooms WHERE id = m.classroom_id)
        ORDER BY m.display_name
      ` as unknown as Promise<Fila[]>,
      sql`
        SELECT DISTINCT att.assignment_id, att.user_id
        FROM quiz_attempts att
        WHERE att.classroom_id = ${classroomId} AND att.assignment_id = ANY(${ids}::int[])
      ` as unknown as Promise<Fila[]>,
      invitadosSinEntrarDelGrupo(teacher.id, classroomId),
    ])
    const tareas = (await conDestinatarios(tareasCrudas)).map((t) => ({ id: Number(t.id), destinatario: destinatarioDeFila(t), venceEl: t.due_at }))
    return NextResponse.json({
      tareas: faltanPorTarea({
        tareas,
        // EQC8.2 · La docente probando su grupo no falta.
        miembros: miembros
          .filter((m) => String(m.user_id) !== teacher.id)
          .map((m) => ({ userId: String(m.user_id), nombre: String(m.display_name ?? ''), entro: m.joined_at })),
        entregas: entregas.map((e) => ({ assignmentId: Number(e.assignment_id), userId: String(e.user_id) })),
        invitados,
      }),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/quien-falta', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerElSeguimientoEn }, { status: 500 })
  }
}
