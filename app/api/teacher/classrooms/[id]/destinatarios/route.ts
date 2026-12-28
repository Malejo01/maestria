import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { pendientesDelGrupo } from '@/lib/invitacion-al-entrar-server'
import { claveDeInvitacion, claveDeMiembro, clavesDeDestinatarios, conContextoDeActividad, type AlumnoElegible } from '@/lib/elegir-alumnos'
import { leerTemas } from '@/lib/alumnos-docente-server'
import { temasDeMateria, type TemaDeAlumno } from '@/lib/alumnos-docente'
import { bloqueoIndividual } from '@/lib/planes-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/** EQD1.3 · La tarea que se manda es de la materia de este grupo: lo flojo en otra no cuenta. */
function soloDeLaMateria(temas: ReadonlyMap<string, TemaDeAlumno[]>, grupo: { teacher_program_id: number; subject_name: string }) {
  return new Map([...temas].map(([userId, suyos]) => [userId, temasDeMateria(suyos, Number(grupo.teacher_program_id), grupo.subject_name)]))
}

/**
 * GET /api/teacher/classrooms/[id]/destinatarios
 *
 * AS2 · A quién se le puede mandar una tarea dentro de este grupo: los miembros
 * activos y las invitaciones que todavía no entraron. Sólo del docente dueño.
 * `disponible` es falso sin la migración 052 (la opción «Elegir alumnos» no
 * aparece); `permitido` es falso en el plan Aula (se muestra con su aviso).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const { id } = await params
  const classroomId = Number(id)
  if (!esIdDeLaBase(classroomId)) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })

    if (!(await tieneLa052())) return NextResponse.json({ disponible: false, permitido: false, alumnos: [] })

    const [miembros, pendientes, bloqueo] = await Promise.all([
      sql`
        SELECT user_id, display_name FROM classroom_members
        WHERE classroom_id = ${classroomId} AND status = 'active' AND user_id <> ${teacher.id}
        ORDER BY display_name ASC, id ASC
      ` as Promise<Record<string, unknown>[]>,
      pendientesDelGrupo(classroomId),
      bloqueoIndividual(teacher.id, teacher.email, { grupoId: classroomId }),
    ])

    // CE4 · Su tema flojo y su última actividad, solo de los miembros de ESTE grupo y leídos de una vez (sin una consulta por alumno).
    // Si algo falla se avisa y la lista sale sin eso.
    const idsDelGrupo = miembros.map((m) => String(m.user_id))
    const [temas, ultimas] =
      idsDelGrupo.length === 0
        ? [new Map(), [] as Record<string, unknown>[]]
        : await Promise.all([
            leerTemas(teacher.id, null, idsDelGrupo).catch((error) => {
              captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/destinatarios', operation: 'GET temas' })
              return new Map()
            }),
            (sql`
              SELECT att.user_id, MAX(att.completed_at) AS ultima_vez
              FROM quiz_attempts att
              JOIN classrooms c ON c.id = att.classroom_id
              WHERE c.teacher_id = ${teacher.id} AND c.status = 'open' AND att.user_id = ANY(${idsDelGrupo}::text[])
              GROUP BY att.user_id
            ` as Promise<Record<string, unknown>[]>).catch((error) => {
              captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/destinatarios', operation: 'GET ultima actividad' })
              return [] as Record<string, unknown>[]
            }),
          ])
    const ultimaVezPorAlumno = new Map<string, string>(
      ultimas.filter((fila) => fila.ultima_vez).map((fila) => [String(fila.user_id), new Date(fila.ultima_vez as string).toISOString()]),
    )

    const alumnos: AlumnoElegible[] = conContextoDeActividad([
      ...miembros.map((m) => ({
        clave: claveDeMiembro(String(m.user_id)),
        userId: String(m.user_id),
        invitacionId: null,
        nombre: String(m.display_name),
        pendiente: false,
      })),
      ...pendientes.map((i) => ({
        clave: claveDeInvitacion(i.id),
        userId: null,
        invitacionId: i.id,
        nombre: i.nombre,
        pendiente: true,
      })),
    ].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), soloDeLaMateria(temas, grupo), ultimaVezPorAlumno)

    // CE7b · Con `?tarea=ID`: a quiénes se les mandó esa tarea en este grupo (una sola asignación por tarea y grupo; solo si fue «para varios»).
    // Una lectura barata, de este grupo (que es de la docente). Si falla, el selector abre como siempre.
    const tareaId = Number(new URL(req.url).searchParams.get('tarea'))
    const anteriores = esIdDeLaBase(tareaId)
      ? await (
          sql`
            SELECT d.user_id, d.invitation_id
            FROM classroom_assignments a
            JOIN classroom_assignment_alumnos d ON d.assignment_id = a.id
            WHERE a.classroom_id = ${classroomId} AND a.teacher_quiz_id = ${tareaId} AND a.para_varios = TRUE
            ORDER BY d.id ASC
            LIMIT 500
          ` as Promise<Record<string, unknown>[]>
        )
          .then(clavesDeDestinatarios)
          .catch((error) => {
            captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/destinatarios', operation: 'GET anteriores' })
            return [] as string[]
          })
      : []

    return NextResponse.json({ disponible: true, permitido: bloqueo === null, alumnos, anteriores })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/destinatarios', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerLaListaDe }, { status: 500 })
  }
}
