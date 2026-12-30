import { sql } from '@/lib/db'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { cuestionarioEsBorrador } from '@/lib/borrador-docente-server'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { pendientesDelGrupo } from '@/lib/invitaciones-pendientes-server'
import { captureRouteFailure } from '@/lib/observability'
import { estaCerrada } from '@/lib/classrooms'

/**
 * AD3a · Una tarea para varios alumnos del grupo (migración 052). La regla de
 * quién la ve es lib/destinatario.ts; esto es lo que toca la base.
 *
 * La marca `para_varios` (no las filas) es lo que hace a una tarea «para varios»;
 * ver lib/destinatario.ts.
 *
 * LA VÁLVULA: sin la 052 (`tieneLa052()` en falso) no se lee ni se escribe la
 * tabla `classroom_assignment_alumnos`: las filas quedan como vienen y toda
 * tarea es del grupo o de uno solo, como antes.
 */

type Fila = Record<string, unknown>

let confirmada = false

/** Si la 052 corrió en esta base. Recuerda sólo el sí: así, al correrla, se nota sin reiniciar. */
export async function tieneLa052(): Promise<boolean> {
  if (confirmada) return true
  // Si la consulta falla, el error sube y no se cachea nada: «no pude saberlo» no es «no hay 052».
  // La tabla Y la marca: una 052 a medias no cuenta.
  const filas = (await sql`
    SELECT to_regclass('classroom_assignment_alumnos') AS tabla,
           EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'classroom_assignments' AND column_name = 'para_varios') AS marca
  `) as Fila[]
  confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined && filas[0]?.marca === true
  return confirmada
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa052(): void {
  confirmada = false
}

/**
 * Le suma a cada fila (que trae `id`, el de la asignación) su `destinatarios`:
 * `[{ user_id, invitation_id }]`, lo que lee `destinatarioDeFila`. Una consulta
 * por llamada; sin la 052 devuelve las filas tal cual (todas del grupo o de uno).
 */
export async function conDestinatarios<T extends object>(filas: T[]): Promise<T[]> {
  if (filas.length === 0 || !(await tieneLa052())) return filas
  const idDe = (f: T) => Number((f as { id?: unknown }).id)
  const ids = filas.map(idDe)
  // La marca `para_varios` y la lista, juntas: una tarea marcada sin filas sale igual (con lista vacía).
  const destinos = (await sql`
    SELECT a.id AS assignment_id, d.user_id, d.invitation_id
    FROM classroom_assignments a
    LEFT JOIN classroom_assignment_alumnos d ON d.assignment_id = a.id
    WHERE a.id = ANY(${ids})
      AND (COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false) OR d.assignment_id IS NOT NULL)
  `) as Fila[]
  const porTarea = new Map<number, { user_id: unknown; invitation_id: unknown }[]>()
  for (const d of destinos) {
    const clave = Number(d.assignment_id)
    const lista = porTarea.get(clave) ?? []
    if (d.user_id !== null || d.invitation_id !== null) lista.push({ user_id: d.user_id, invitation_id: d.invitation_id })
    porTarea.set(clave, lista)
  }
  return filas.map((f) =>
    porTarea.has(idDe(f)) ? { ...f, para_varios: true, destinatarios: porTarea.get(idDe(f)) } : f,
  )
}

/** Los ids de las tareas de este grupo que van a varios alumnos (vacío sin la 052). */
export async function tareasConLista(classroomId: number): Promise<number[]> {
  if (!(await tieneLa052())) return []
  const filas = (await sql`
    SELECT a.id
    FROM classroom_assignments a
    WHERE a.classroom_id = ${classroomId}
      AND (COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false)
           OR EXISTS (SELECT 1 FROM classroom_assignment_alumnos d WHERE d.assignment_id = a.id))
  `) as Fila[]
  return filas.map((f) => Number(f.id))
}

/**
 * Cuando una invitación se usa, sus lugares en las listas pasan al alumno antes
 * de que la invitación se borre (el borrado se los llevaría en cascada y la
 * tarea podría quedar sin lista, o sea del grupo). Va SIN await, para la misma
 * transacción que `consultasDeTraspaso`; sólo si `tieneLa052()`.
 */
export function consultaDeTraspasoDeLista(invitacionId: number, userId: string) {
  return sql`
    INSERT INTO classroom_assignment_alumnos (assignment_id, user_id)
    SELECT assignment_id, ${userId} FROM classroom_assignment_alumnos WHERE invitation_id = ${invitacionId}
    ON CONFLICT DO NOTHING
  `
}

export interface DatosDeLaTarea {
  teacherQuizId: number
  opensAt?: Date | null
  dueAt?: Date | null
  maxAttempts?: number | null
  /** EQB14.3: si la tarea ya va a algunos alumnos del grupo, sumarlos a esa lista en vez de decir `yaAsignada`. */
  sumarSiYaEsta?: boolean
  /** L59 (O3): el cierre que quien llama le pone después a la que ya está; con esto se decide si «ya cerró». */
  cierreNuevo?: Date | null
}

export interface AlumnoDestinatario {
  userId?: string
  invitacionId?: number
}

export type MotivoSinTarea =
  | 'sin052'
  | 'sinAlumnos'
  | 'grupoAjeno'
  | 'sinPrograma'
  | 'cuestionarioAjeno'
  | 'otraMateria'
  | 'fechas'
  | 'alumnoAjeno'
  | 'yaAsignada'
  | 'yaCerro'
  | 'borrador'
  | 'sinAprobar'
  | 'sinChequeo'

export type ResultadoDeCrearTarea = { ok: true; assignmentId: number } | { ok: false; motivo: MotivoSinTarea }

/**
 * Crea UNA asignación con su lista de destinatarios. Cada alumno tiene que ser
 * miembro activo del grupo, o una invitación pendiente de ese grupo (que el
 * grupo es del docente). Todo en una sola sentencia: o está la tarea con su
 * lista entera, o nada.
 *
 * Una tarea por (grupo, cuestionario): si ese cuestionario ya está asignado en
 * el grupo, devuelve `yaAsignada` en vez de pisarla (la asignación del grupo
 * entero cambiaría de destinatarios sin que nadie lo pida).
 *
 * Decisión 17: con `sumarSiYaEsta`, si la que está es para algunos (`para_varios`) y el pedido no trae fechas
 * ni intentos propios (se perderían sin avisar), suma los alumnos a su lista sin tocar nada más. Si la que
 * está ya cerró, devuelve `yaCerro`: la recibirían sin poder hacerla.
 *
 * EQB17.4: si la que está es individual (028), se vuelve una lista con quien ya la tenía y los nuevos. No se le
 * saca a nadie: los intentos cuelgan de la asignación, que es la misma. Un diagnóstico no se convierte.
 */
export async function crearTareaParaAlumnos(
  teacherId: string,
  classroomId: number,
  datos: DatosDeLaTarea,
  alumnos: AlumnoDestinatario[],
): Promise<ResultadoDeCrearTarea> {
  if (!(await tieneLa052())) return { ok: false, motivo: 'sin052' }

  const userIds = [...new Set(alumnos.map((a) => a.userId).filter((id): id is string => typeof id === 'string' && id !== ''))]
  const invitacionIds = [
    ...new Set(alumnos.map((a) => a.invitacionId).filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0)),
  ]
  // Cada alumno tiene que traer un id válido: si alguno se descarta (un id inválido o repetido), no se crea
  // nada. Una tarea marcada «para varios» sin filas no la vería nadie.
  if (userIds.length + invitacionIds.length !== alumnos.length) return { ok: false, motivo: 'alumnoAjeno' }
  // Un alumno es una cosa o la otra; uno que trae las dos, o ninguna, no se puede ubicar.
  if (alumnos.length === 0 || alumnos.some((a) => (a.userId ? 1 : 0) + (a.invitacionId ? 1 : 0) !== 1)) {
    return { ok: false, motivo: alumnos.length === 0 ? 'sinAlumnos' : 'alumnoAjeno' }
  }

  // El grupo es del docente (no se importa getOwnedClassroom: classrooms-server importa este archivo).
  const grupos = (await sql`
    SELECT c.teacher_program_id, p.units
    FROM classrooms c JOIN teacher_programs p ON p.id = c.teacher_program_id
    WHERE c.id = ${classroomId} AND c.teacher_id = ${teacherId}
    LIMIT 1
  `) as Fila[]
  const grupo = grupos[0]
  if (!grupo) return { ok: false, motivo: 'grupoAjeno' }
  if (aulaSinPrograma(grupo.units)) return { ok: false, motivo: 'sinPrograma' }

  const cuestionario = (await sql`
    SELECT id, teacher_program_id, status, to_jsonb(teacher_quizzes) ->> 'tipo' AS tipo FROM teacher_quizzes WHERE id = ${datos.teacherQuizId} AND user_id = ${teacherId} LIMIT 1
  `) as Fila[]
  if (cuestionario.length === 0) return { ok: false, motivo: 'cuestionarioAjeno' }
  if (Number(cuestionario[0].teacher_program_id) !== Number(grupo.teacher_program_id)) return { ok: false, motivo: 'otraMateria' }
  // AM5: un borrador no se asigna.
  try {
    if (await cuestionarioEsBorrador(datos.teacherQuizId, teacherId)) return { ok: false, motivo: 'borrador' }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/destinatarios-server', status: 503, operation: 'esBorrador' }) // LS318
    return { ok: false, motivo: 'sinChequeo' }
  }
  // LS229c · AC2 en el servidor: una tarea sin aprobar no se asigna, y asignar ya no la pasa a «saved».
  if (cuestionario[0].status === 'pending_share') return { ok: false, motivo: 'sinAprobar' }

  const opensAt = datos.opensAt ?? null
  const dueAt = datos.dueAt ?? null
  if (opensAt && dueAt && opensAt >= dueAt) return { ok: false, motivo: 'fechas' }

  if (userIds.length > 0) {
    const miembros = (await sql`
      SELECT user_id FROM classroom_members
      WHERE classroom_id = ${classroomId} AND status = 'active' AND user_id = ANY(${userIds})
    `) as Fila[]
    if (miembros.length !== userIds.length) return { ok: false, motivo: 'alumnoAjeno' }
  }
  if (invitacionIds.length > 0) {
    const pendientes = new Set((await pendientesDelGrupo(classroomId)).map((i) => i.id))
    if (!invitacionIds.every((id) => pendientes.has(id))) return { ok: false, motivo: 'alumnoAjeno' }
  }

  const previa = (await sql`
    SELECT a.id, a.para_varios, a.due_at,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    WHERE a.classroom_id = ${classroomId} AND a.teacher_quiz_id = ${datos.teacherQuizId}
    LIMIT 1
  `) as Fila[]
  if (previa.length > 0) {
    const sinCondicionesPropias = !opensAt && !dueAt && (datos.maxAttempts ?? null) === null
    const soloUsuario = (previa[0].solo_user_id ?? null) as string | null
    const soloInvitacion = previa[0].solo_invitacion_id == null ? null : Number(previa[0].solo_invitacion_id)
    const esLista = previa[0].para_varios === true
    const convertible = (soloUsuario !== null || soloInvitacion !== null) && cuestionario[0].tipo !== 'diagnostico'
    if (!datos.sumarSiYaEsta || !(esLista || convertible) || !sinCondicionesPropias) return { ok: false, motivo: 'yaAsignada' }
    const vence = datos.cierreNuevo !== undefined ? datos.cierreNuevo : previa[0].due_at
    if (estaCerrada({ dueAt: vence ? new Date(vence as string | Date).toISOString() : null }, Date.now())) return { ok: false, motivo: 'yaCerro' }
    const assignmentId = Number(previa[0].id)
    if (!esLista) {
      // Sólo quien ya la tiene: no hay nada que convertir.
      if (userIds.every((id) => id === soloUsuario) && invitacionIds.every((id) => id === soloInvitacion)) return { ok: true, assignmentId }
      await convertirEnLista(assignmentId, userIds, invitacionIds)
      return { ok: true, assignmentId }
    }
    await sql`
      INSERT INTO classroom_assignment_alumnos (assignment_id, user_id, invitation_id)
      SELECT ${assignmentId}::int, u, NULL::int FROM unnest(${userIds}::text[]) AS u
      UNION ALL
      SELECT ${assignmentId}::int, NULL::text, i FROM unnest(${invitacionIds}::int[]) AS i
      ON CONFLICT DO NOTHING
    `
    return { ok: true, assignmentId }
  }

  const filas = (await sql`
    WITH nueva AS (
      INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, opens_at, due_at, max_attempts, para_varios, created_at, updated_at)
      VALUES (${classroomId}, ${datos.teacherQuizId}, ${opensAt}, ${dueAt}, ${datos.maxAttempts ?? null}, TRUE, NOW(), NOW())
      RETURNING id
    ),
    destinos AS (
      SELECT u AS user_id, NULL::int AS invitation_id FROM unnest(${userIds}::text[]) AS u
      UNION ALL
      SELECT NULL::text, i FROM unnest(${invitacionIds}::int[]) AS i
    )
    INSERT INTO classroom_assignment_alumnos (assignment_id, user_id, invitation_id)
    SELECT nueva.id, d.user_id, d.invitation_id FROM nueva CROSS JOIN destinos d
    RETURNING assignment_id
  `) as Fila[]
  if (filas.length === 0) throw new Error('No se pudo crear la tarea para los alumnos')

  marcarHitoDespues(teacherId, 'primera_tarea', { deGrupo: classroomId }) // AW1
  return { ok: true, assignmentId: Number(filas[0].assignment_id) }
}

/**
 * EQB17.4 · De individual a lista, en una sola sentencia: la marca, el vaciado de `solo_*` y las filas (las de
 * quien ya la tenía y las nuevas) pasan juntas o no pasa nada. El `FOR UPDATE` relee la fila si otro pedido la
 * convirtió antes (`solo_*` ya en NULL): entonces sólo se agregan los nuevos.
 */
async function convertirEnLista(assignmentId: number, userIds: string[], invitacionIds: number[]): Promise<void> {
  await sql`
    WITH previa AS (
      SELECT id, solo_user_id, solo_invitacion_id FROM classroom_assignments
      WHERE id = ${assignmentId}::int AND (para_varios OR solo_user_id IS NOT NULL OR solo_invitacion_id IS NOT NULL)
      FOR UPDATE
    ),
    convertida AS (
      UPDATE classroom_assignments a
      SET para_varios = TRUE, solo_user_id = NULL, solo_invitacion_id = NULL, updated_at = NOW()
      FROM previa p WHERE a.id = p.id
      RETURNING a.id, p.solo_user_id, p.solo_invitacion_id
    ),
    destinos AS (
      SELECT solo_user_id AS user_id, NULL::int AS invitation_id FROM convertida WHERE solo_user_id IS NOT NULL
      UNION ALL
      SELECT NULL::text, solo_invitacion_id FROM convertida WHERE solo_invitacion_id IS NOT NULL
      UNION ALL
      SELECT u, NULL::int FROM unnest(${userIds}::text[]) AS u
      UNION ALL
      SELECT NULL::text, i FROM unnest(${invitacionIds}::int[]) AS i
    )
    INSERT INTO classroom_assignment_alumnos (assignment_id, user_id, invitation_id)
    SELECT c.id, d.user_id, d.invitation_id FROM convertida c CROSS JOIN destinos d
    ON CONFLICT DO NOTHING
  `
}
