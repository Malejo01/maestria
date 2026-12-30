import { sql } from '@/lib/db'
import { ERRORES_API, vocabularioDe } from '@/lib/textos'
import { getViewer } from '@/lib/auth-session'
import { isValidJoinCode, normalizeJoinCode } from '@/lib/classrooms'
import { captureRouteFailure } from '@/lib/observability'
import { pendientesDelGrupo, type InvitacionPendiente } from '@/lib/invitacion-al-entrar-server'

/**
 * Lo que ve quien llega por un link de grupo antes de que se le pida nada:
 * de qué materia y de qué docente es, quién es él (si ya tiene identidad) y qué
 * alumnos sumó el docente por nombre y todavía no entraron.
 *
 * AM8: vive acá y no dentro de la ruta para que la página lo lea en el servidor
 * y llegue dibujada en el primer HTML, sin esperar a que el navegador baje el
 * JavaScript y pida `/api/classrooms/join`. La ruta (GET) devuelve lo mismo.
 */
export interface VistaDelGrupo {
  classroom: {
    id: number
    name: string
    status: string
    subject_name: string
    nivel: string | null
    grado: string | null
    icon_name: string | null
    color_name: string | null
    teacher_name: string
    /** EQB28.3 · Cómo da clases quien invita (null: sin dato o sin la 050). */
    modalidad?: string | null
  }
  /** EQC6.1 · `sinGrupo`: un invitado que no es miembro de ningún grupo abierto (portal, o lo sacaron): nadie le puede dar un link personal. */
  viewer: { id: string; displayName: string; isGuest: boolean; sinGrupo?: boolean } | null
  /** EQC1.7 · Quien mira ya está en el grupo: no se le pide entrar otra vez. */
  yaEsta: boolean
  /** EQF5 · Quien mira es la docente del grupo. */
  esSuyo?: true
  pendientes: InvitacionPendiente[]
}

export type ResultadoVistaDelGrupo =
  | { ok: true; vista: VistaDelGrupo }
  /** `eraParte` (EQD8.1): el grupo está cerrado y quien pregunta estaba en él. Sobre nadie más se dice nada. */
  | { ok: false; status: number; error: string; eraParte?: true }

/**
 * K5: la lista de "¿Sos alguno de estos?" es un extra: si falla (o falta la
 * migración que la sostiene), se entra como siempre.
 */
export async function pendientesSinRomper(classroomId: number): Promise<InvitacionPendiente[]> {
  try {
    return await pendientesDelGrupo(classroomId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'pendientes' })
    return []
  }
}

async function estabaEnElGrupo(classroomId: number): Promise<true | undefined> {
  try {
    const viewer = await getViewer()
    if (!viewer) return undefined
    const filas = (await sql`
      SELECT 1 FROM classroom_members
      WHERE classroom_id = ${classroomId} AND user_id = ${viewer.id} AND status = 'active'
      LIMIT 1
    `) as unknown[]
    return filas.length > 0 ? true : undefined
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'eraParte' })
    return undefined
  }
}

export async function vistaDelGrupo(codigoCrudo: string): Promise<ResultadoVistaDelGrupo> {
  const code = normalizeJoinCode(codigoCrudo)

  if (!isValidJoinCode(code)) {
    return { ok: false, status: 400, error: ERRORES_API.elCodigoTiene6Caracteres }
  }

  try {
    const rows = await sql`
      SELECT c.id, c.name, c.status, c.teacher_id, p.subject_name, p.nivel, p.grado, p.icon_name, p.color_name,
             COALESCE(t.name, 'Docente') AS teacher_name,
             to_jsonb(t) ->> 'modalidad' AS modalidad
      FROM classrooms c
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      JOIN users t ON t.id = c.teacher_id
      WHERE c.join_code = ${code}
      LIMIT 1
    `

    if (rows.length === 0) {
      return { ok: false, status: 404, error: ERRORES_API.noEncontramosNingunGrupoConEse }
    }

    if (rows[0].status === 'closed') {
      // EQB31.1 · En un curso se lee «curso».
      const eraParte = await estabaEnElGrupo(Number(rows[0].id))
      return { ok: false, status: 403, error: vocabularioDe(rows[0].modalidad as 'curso' | null)(ERRORES_API.eseGrupoEstaCerradoPorEl), ...(eraParte ? { eraParte } : {}) }
    }

    const viewer = await getViewer()
    // El id de la docente no sale de acá: solo si es quien mira.
    const { teacher_id: docenteId, ...classroom } = rows[0]
    const esSuyo = viewer !== null && !viewer.isGuest && viewer.id === docenteId

    // K5: los alumnos que el docente ya sumó por nombre y todavía no entraron,
    // para que quien llega pueda decir "soy yo". No a quien ya está en el grupo.
    let pendientes: InvitacionPendiente[] = []
    const yaEsMiembro = viewer
      ? ((await sql`
          SELECT 1 FROM classroom_members
          WHERE classroom_id = ${rows[0].id} AND user_id = ${viewer.id} AND status = 'active'
          LIMIT 1
        `) as unknown[]).length > 0
      : false
    if (!yaEsMiembro && !esSuyo) pendientes = await pendientesSinRomper(Number(rows[0].id))
    const sinGrupo =
      viewer?.isGuest && !yaEsMiembro
        ? ((await sql`
            SELECT 1 FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
            WHERE m.user_id = ${viewer.id} AND m.status = 'active' AND c.status <> 'closed'
            LIMIT 1
          `) as unknown[]).length === 0
        : false

    return {
      ok: true,
      vista: {
        classroom: classroom as VistaDelGrupo['classroom'],
        viewer: viewer ? { id: viewer.id, displayName: viewer.displayName, isGuest: viewer.isGuest, ...(sinGrupo ? { sinGrupo } : {}) } : null,
        yaEsta: yaEsMiembro,
        ...(esSuyo ? { esSuyo } : {}),
        pendientes,
      },
    }
  } catch (error) {
    // Camino de invitado sin cuenta: si esto falla, el alumno no reporta nada
    // — se va. Que por lo menos quede el evento.
    captureRouteFailure(error, { endpoint: '/api/classrooms/join', operation: 'GET' })
    return {
      ok: false,
      status: 500,
      error: ERRORES_API.noPudimosBuscarElGrupo,
    }
  }
}
