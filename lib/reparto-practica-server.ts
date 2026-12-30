import { sql } from '@/lib/db'
import { crearTareaParaAlumnos, tieneLa052 } from '@/lib/destinatarios-server'
import { tieneLa057 } from '@/lib/respuestas-reveladas-server'
import { parametrosDeGeneracion } from '@/lib/diagnostico-server'
import { grupoPropio, leerSeguimientoDelGrupo } from '@/lib/diagnostico-grupo-server'
import type { CuestionarioPlaneado } from '@/lib/diagnostico'
import type { QuizRequestParams } from '@/lib/quiz-generation'
import {
  accionAlDeshacer,
  planDePractica,
  proponerReparto,
  puedeDeshacer,
  tituloDePractica,
  type PropuestaDeReparto,
} from '@/lib/reparto-practica'
import type { GrupoDelDiagnostico } from '@/lib/diagnostico-server'

/**
 * AD3 · El lado del servidor de «Mandar la práctica que le corresponde a cada
 * uno». La regla (qué práctica va a quién) es lib/reparto-practica.ts.
 *
 * El recorrido: la docente confirma la vista previa → `crearReparto` guarda una
 * práctica por unidad con sus alumnos → cada una se genera (queda `pending_share`,
 * «Sin aprobar») → «Revisá y aprobá» (AC2) → `aprobarPractica` la manda, con
 * `crearTareaParaAlumnos`, SÓLO a esos alumnos → «Deshacer» durante 24 h.
 *
 * LA VÁLVULA: sin la 053 (o la 052, que guarda las tareas para varios) el
 * reparto no está disponible: `tieneLa053()` en falso y el botón no aparece.
 */

type Fila = Record<string, unknown>

let confirmada = false

/** Si están las tablas de la 053 y la 052 (las tareas para varios). Recuerda sólo el sí. */
export async function tieneLa053(): Promise<boolean> {
  if (confirmada) return true
  if (!(await tieneLa052())) return false
  // Las dos tablas Y la reserva de la generación (se agregó a la 053 después de correrla en staging).
  const filas = (await sql`
    SELECT to_regclass('repartos_de_practica') AS reparto, to_regclass('reparto_practicas') AS practicas,
           EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'reparto_practicas' AND column_name = 'generando_desde') AS reserva
  `) as Fila[]
  confirmada = Boolean(filas[0]?.reparto) && Boolean(filas[0]?.practicas) && filas[0]?.reserva === true
  return confirmada
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa053(): void {
  confirmada = false
}

export interface DatosParaProponer {
  grupo: GrupoDelDiagnostico
  propuesta: PropuestaDeReparto
}

/** La propuesta para el diagnóstico de un grupo de este docente; null si el grupo o el diagnóstico no son suyos. */
export async function proponerDelDiagnostico(teacherId: string, classroomId: number, diagnosticoId: number): Promise<DatosParaProponer | null> {
  const grupo = await grupoPropio(teacherId, classroomId)
  if (!grupo) return null
  const diagnostico = (await leerSeguimientoDelGrupo(teacherId, grupo)).find((d) => d.id === diagnosticoId)
  if (!diagnostico) return null
  return { grupo, propuesta: proponerReparto(diagnostico.alumnos, grupo.unidades) }
}

export type EstadoDePractica = 'sin_generar' | 'por_aprobar' | 'mandada' | 'retirada'

export interface PracticaDelReparto {
  id: number
  unidadId: string | null
  titulo: string
  plan: CuestionarioPlaneado
  userIds: string[]
  teacherQuizId: number | null
  assignmentId: number | null
  asignadaEl: string | null
  estado: EstadoDePractica
  /** Corre todavía su «Deshacer» de 24 h. */
  puedeDeshacer: boolean
}

export interface RepartoGuardado {
  id: number
  classroomId: number
  diagnosticoId: number | null
  creadoEl: string
  deshechoEl: string | null
  practicas: PracticaDelReparto[]
}

function iso(valor: unknown): string | null {
  if (!valor) return null
  const fecha = new Date(valor as string)
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString()
}

/**
 * Guarda el reparto confirmado: una fila por práctica, con su plan y sus
 * alumnos. Todavía no genera nada (eso cuesta, y se hace de a una).
 */
export async function crearReparto(params: {
  teacherId: string
  classroomId: number
  diagnosticoId: number
  propuesta: PropuestaDeReparto
}): Promise<number> {
  const { teacherId, classroomId, diagnosticoId, propuesta } = params
  const filas = (await sql`
    INSERT INTO repartos_de_practica (teacher_id, classroom_id, diagnostico_id)
    VALUES (${teacherId}, ${classroomId}, ${diagnosticoId})
    RETURNING id
  `) as Fila[]
  const repartoId = Number(filas[0].id)
  try {
    for (const practica of propuesta.practicas) {
      const plan = planDePractica(practica)
      if (!plan) continue
      await sql`
        INSERT INTO reparto_practicas (reparto_id, unidad_id, titulo, plan, user_ids)
        VALUES (${repartoId}, ${practica.unidadId}, ${practica.unidad}, ${JSON.stringify(plan)}::jsonb, ${practica.alumnos.map((a) => a.userId)}::text[])
      `
    }
  } catch (error) {
    // Un reparto a medias no se deja: nada se generó todavía, se borra entero.
    await sql`DELETE FROM repartos_de_practica WHERE id = ${repartoId}`
    throw error
  }
  return repartoId
}

function estadoDe(fila: Fila, deshecho: boolean): EstadoDePractica {
  if (deshecho) return 'retirada'
  if (fila.assignment_id !== null && fila.assignment_id !== undefined) return 'mandada'
  return fila.teacher_quiz_id !== null && fila.teacher_quiz_id !== undefined ? 'por_aprobar' : 'sin_generar'
}

async function practicasDe(repartoIds: number[], deshechos: Set<number>, ahora: Date): Promise<Map<number, PracticaDelReparto[]>> {
  const filas = (await sql`
    SELECT id, reparto_id, unidad_id, titulo, plan, user_ids, teacher_quiz_id, assignment_id, asignada_el
    FROM reparto_practicas WHERE reparto_id = ANY(${repartoIds}) ORDER BY id ASC
  `) as Fila[]
  const porReparto = new Map<number, PracticaDelReparto[]>()
  for (const f of filas) {
    const repartoId = Number(f.reparto_id)
    const asignadaEl = iso(f.asignada_el)
    const lista = porReparto.get(repartoId) ?? []
    lista.push({
      id: Number(f.id),
      unidadId: (f.unidad_id as string | null) ?? null,
      titulo: String(f.titulo),
      plan: f.plan as CuestionarioPlaneado,
      userIds: ((f.user_ids as string[] | null) ?? []).map(String),
      teacherQuizId: f.teacher_quiz_id === null || f.teacher_quiz_id === undefined ? null : Number(f.teacher_quiz_id),
      assignmentId: f.assignment_id === null || f.assignment_id === undefined ? null : Number(f.assignment_id),
      asignadaEl,
      estado: estadoDe(f, deshechos.has(repartoId)),
      puedeDeshacer: !deshechos.has(repartoId) && puedeDeshacer(asignadaEl, ahora),
    })
    porReparto.set(repartoId, lista)
  }
  return porReparto
}

/** Un reparto de este docente, con sus prácticas; null si no es suyo. */
export async function leerReparto(teacherId: string, repartoId: number, ahora: Date = new Date()): Promise<RepartoGuardado | null> {
  const filas = (await sql`
    SELECT id, classroom_id, diagnostico_id, creado_el, deshecho_el
    FROM repartos_de_practica WHERE id = ${repartoId} AND teacher_id = ${teacherId} LIMIT 1
  `) as Fila[]
  const f = filas[0]
  if (!f) return null
  const deshechos = new Set<number>(f.deshecho_el ? [repartoId] : [])
  const practicas = (await practicasDe([repartoId], deshechos, ahora)).get(repartoId) ?? []
  return {
    id: Number(f.id),
    classroomId: Number(f.classroom_id),
    diagnosticoId: f.diagnostico_id === null ? null : Number(f.diagnostico_id),
    creadoEl: iso(f.creado_el)!,
    deshechoEl: iso(f.deshecho_el),
    practicas,
  }
}

/** El último reparto en pie de ese diagnóstico, para que la pantalla retome (aprobar lo que falta, o deshacer). */
export async function ultimoReparto(teacherId: string, classroomId: number, diagnosticoId: number, ahora: Date = new Date()): Promise<RepartoGuardado | null> {
  const filas = (await sql`
    SELECT id FROM repartos_de_practica
    WHERE teacher_id = ${teacherId} AND classroom_id = ${classroomId} AND diagnostico_id = ${diagnosticoId} AND deshecho_el IS NULL
    ORDER BY creado_el DESC, id DESC LIMIT 1
  `) as Fila[]
  return filas[0] ? leerReparto(teacherId, Number(filas[0].id), ahora) : null
}

/** La nota que lleva la generación de una práctica: es de refuerzo, no un diagnóstico. */
export const NOTA_DE_PRACTICA = `ES UNA PRÁCTICA DE REFUERZO, no un diagnóstico:
- Los temas son los que el alumno resolvió mal en su diagnóstico: practicalos, con ejercicios parecidos pero NO iguales a los de un diagnóstico.
- Dificultad intermedia, de a poco más difícil: empezá por lo básico del tema y subí.
- Los distractores son los errores típicos de ese tema: son lo que el alumno tiene que aprender a evitar.
- En el feedback explicá el paso donde suele fallar, sin retar.`

/** Los parámetros de generación de una práctica (los del diagnóstico, con la nota de refuerzo). */
export async function parametrosDePractica(teacherId: string, grupo: GrupoDelDiagnostico, plan: CuestionarioPlaneado): Promise<QuizRequestParams> {
  const base = await parametrosDeGeneracion(teacherId, grupo, plan)
  return { ...base, pedagogyContext: [grupo.pedagogia, NOTA_DE_PRACTICA].filter(Boolean).join('\n\n') }
}

/**
 * Guarda el cuestionario generado de una práctica como `teacher_quizzes` SIN
 * asignarlo: `pending_share` es el estado «Sin aprobar» de AC2, y nada le llega
 * a nadie hasta que la docente lo apruebe. A diferencia del diagnóstico es de
 * tipo `tarea` y no cuelga de ningún diagnóstico: así `aprobarYAsignar` (que lo
 * mandaría al grupo ENTERO) nunca lo toca.
 */
export async function guardarPracticaParaAprobar(params: {
  teacherId: string
  practicaId: number
  grupo: GrupoDelDiagnostico
  plan: CuestionarioPlaneado
  preguntas: unknown[]
}): Promise<number> {
  const { teacherId, practicaId, grupo, plan, preguntas } = params
  const temas = plan.temas.map((t) => ({ id: t.id, name: t.nombre }))
  const filas = (await sql`
    INSERT INTO teacher_quizzes (
      user_id, teacher_program_id, title, subject_name, mode, status, selected_topics,
      question_count, questions, pedagogy_context, created_at, updated_at
    ) VALUES (
      ${teacherId}, ${grupo.materiaId}, ${tituloDePractica(plan.titulo)}, ${grupo.materia}, 'practico', 'pending_share',
      ${JSON.stringify(temas)}, ${preguntas.length}, ${JSON.stringify(preguntas)}, NULL, NOW(), NOW()
    )
    RETURNING id
  `) as Fila[]
  const quizId = Number(filas[0].id)
  // Sólo si nadie la llenó antes y el reparto sigue en pie (si se deshizo mientras se generaba, o si otro
  // pedido ganó, este cuestionario sobra): no queda huérfano ni atado a un reparto deshecho.
  const vinculada = (await sql`
    UPDATE reparto_practicas SET teacher_quiz_id = ${quizId}, generando_desde = NULL
    WHERE id = ${practicaId} AND teacher_quiz_id IS NULL
      AND EXISTS (SELECT 1 FROM repartos_de_practica r WHERE r.id = reparto_practicas.reparto_id AND r.deshecho_el IS NULL)
    RETURNING id
  `) as Fila[]
  if (vinculada.length === 0) {
    await sql`DELETE FROM teacher_quizzes WHERE id = ${quizId} AND user_id = ${teacherId} AND status = 'pending_share'`
    throw new Error('Esa práctica ya se armó en otro pedido, o el reparto se deshizo')
  }
  return quizId
}

/** Minutos que dura la reserva de una generación en curso. */
export const MINUTOS_DE_RESERVA = 5

/**
 * Reserva la generación de una práctica ANTES de gastar: false si otro pedido
 * ya la está armando (hace menos de 5 minutos) o si ya está armada. Sin la
 * reserva, dos pedidos a la vez gastarían dos veces y dejarían un cuestionario
 * sin aprobar huérfano.
 */
export async function reservarGeneracion(practicaId: number): Promise<boolean> {
  const filas = (await sql`
    UPDATE reparto_practicas SET generando_desde = NOW()
    WHERE id = ${practicaId} AND teacher_quiz_id IS NULL
      AND (generando_desde IS NULL OR generando_desde < NOW() - make_interval(mins => ${MINUTOS_DE_RESERVA}))
    RETURNING id
  `) as Fila[]
  return filas.length > 0
}

/** Suelta la reserva si la generación falló: que se pueda volver a pedir enseguida. */
export async function liberarGeneracion(practicaId: number): Promise<void> {
  await sql`UPDATE reparto_practicas SET generando_desde = NULL WHERE id = ${practicaId} AND teacher_quiz_id IS NULL`
}

export type ResultadoDeAprobarPractica = 'mandada' | 'ya_mandada' | 'no_es_tuyo' | 'sin_generar' | 'sin_aprobar' | 'sin_alumnos' | 'no_se_pudo' | 'fuera_del_cupo'

/**
 * La tarea, recién cuando la docente aprobó el cuestionario: se vuelve a
 * comprobar acá, no se confía en el cliente. Va SÓLO a los alumnos de la
 * práctica que siguen en el grupo. Repetirla no duplica la tarea.
 */
export async function aprobarPractica(
  teacherId: string,
  repartoId: number,
  practicaId: number,
  /** L59 (O3): los del grupo que quedan fuera del cupo, y a cuántos de esta práctica se dejó afuera. */
  cupo?: { fuera: string[]; alDejarAfuera?: (n: number) => void },
): Promise<ResultadoDeAprobarPractica> {
  const filas = (await sql`
    SELECT p.id, p.user_ids, p.teacher_quiz_id, p.assignment_id, r.classroom_id
    FROM reparto_practicas p JOIN repartos_de_practica r ON r.id = p.reparto_id
    WHERE p.id = ${practicaId} AND r.id = ${repartoId} AND r.teacher_id = ${teacherId} AND r.deshecho_el IS NULL
    LIMIT 1
  `) as Fila[]
  const f = filas[0]
  if (!f) return 'no_es_tuyo'
  if (f.assignment_id !== null && f.assignment_id !== undefined) return 'ya_mandada'
  if (f.teacher_quiz_id === null || f.teacher_quiz_id === undefined) return 'sin_generar'

  const quiz = (await sql`SELECT status FROM teacher_quizzes WHERE id = ${Number(f.teacher_quiz_id)} AND user_id = ${teacherId} LIMIT 1`) as Fila[]
  if (!quiz[0]) return 'no_es_tuyo'
  // Sólo `saved`, como aprobarYAsignar: cualquier otro estado es «sin aprobar».
  if (quiz[0].status !== 'saved') return 'sin_aprobar'

  // Los que siguen en el grupo: alguno puede haberse ido entre generar y aprobar.
  const quedan = (await sql`
    SELECT m.user_id FROM classroom_members m
    WHERE m.classroom_id = ${Number(f.classroom_id)} AND m.status = 'active' AND m.user_id <> (SELECT teacher_id FROM classrooms WHERE id = m.classroom_id) AND m.user_id = ANY(${(f.user_ids as string[]) ?? []}::text[])
  `) as Fila[]
  if (quedan.length === 0) return 'sin_alumnos'
  const reciben = quedan.filter((q) => !cupo?.fuera.includes(String(q.user_id)))
  if (reciben.length === 0) return 'fuera_del_cupo'

  const resultado = await crearTareaParaAlumnos(
    teacherId,
    Number(f.classroom_id),
    { teacherQuizId: Number(f.teacher_quiz_id) },
    reciben.map((q) => ({ userId: String(q.user_id) })),
  )
  if (!resultado.ok) return resultado.motivo === 'yaAsignada' ? 'ya_mandada' : 'no_se_pudo'
  if (reciben.length < quedan.length) cupo?.alDejarAfuera?.(quedan.length - reciben.length)
  await sql`UPDATE reparto_practicas SET assignment_id = ${resultado.assignmentId}, asignada_el = NOW() WHERE id = ${practicaId}`
  return 'mandada'
}

export interface ResultadoDeDeshacer {
  /** Tareas sin intentos que se borraron. */
  retiradas: number
  /** Tareas con intentos: se cerraron, no se borraron. */
  cerradas: number
  /** Prácticas que nunca se mandaron (y su cuestionario sin aprobar). */
  descartadas: number
  /** Tareas de hace más de 24 h: no se tocan. */
  fueraDePlazo: number
  /** Tareas a las que la docente sumó a alguien aparte: siguen en pie; sólo salen los del reparto. */
  compartidas: number
}

/**
 * «Deshacer»: retira las tareas de este reparto que se mandaron hace menos de
 * 24 h. Una tarea con intentos ya hechos se CIERRA (fecha límite ahora) y no se
 * borra: borrarla dejaría esos intentos sin tarea (`assignment_id` NULL) y el
 * reporte del grupo los sumaría al promedio. Null si el reparto no es suyo o ya
 * se deshizo.
 *
 * EQB19.2: si la docente sumó a alguien desde la ficha (EQB14.3), la tarea no se
 * borra ni se cierra: se sacan de la lista sólo los del reparto que no la
 * hicieron. «Sumado aparte» es todo destinatario que no está en los `user_ids`
 * de la práctica (una invitación nunca lo está). Un invitado del reparto que
 * creó su cuenta sigue siendo del reparto (`claimed_by_user_id`).
 */
export async function deshacerReparto(teacherId: string, repartoId: number, ahora: Date = new Date()): Promise<ResultadoDeDeshacer | null> {
  const reparto = await leerReparto(teacherId, repartoId, ahora)
  if (!reparto || reparto.deshechoEl) return null
  // Se marca PRIMERO: un «aprobar» que llegue en el medio ve el reparto deshecho y no crea nada.
  // Si dos «deshacer» llegan juntos, sólo uno gana (el otro no encuentra fila).
  const marcado = (await sql`
    UPDATE repartos_de_practica SET deshecho_el = NOW() WHERE id = ${repartoId} AND teacher_id = ${teacherId} AND deshecho_el IS NULL RETURNING id
  `) as Fila[]
  if (marcado.length === 0) return null
  const resultado: ResultadoDeDeshacer = { retiradas: 0, cerradas: 0, descartadas: 0, fueraDePlazo: 0, compartidas: 0 }

  // LS484 · Los intentos de todas las tareas en una sola consulta (antes, una por práctica).
  const tareas = reparto.practicas.flatMap((p) => (p.assignmentId === null ? [] : [p.assignmentId]))
  const intentosPorTarea = new Map<number, number>()
  let destinatarios: Fila[] = []
  // El traspaso de un invitado mueve su fila de la lista al id nuevo, pero no toca los `user_ids` de la práctica.
  const pasoA = new Map<string, string>()
  if (tareas.length > 0) {
    destinatarios = (await sql`
      SELECT assignment_id, user_id FROM classroom_assignment_alumnos WHERE assignment_id = ANY(${tareas}::int[])
    `) as Fila[]
    const cuentas = (await sql`
      SELECT assignment_id, COUNT(*)::int AS total FROM quiz_attempts WHERE assignment_id = ANY(${tareas}::int[]) GROUP BY assignment_id
    `) as Fila[]
    for (const c of cuentas) intentosPorTarea.set(Number(c.assignment_id), Number(c.total ?? 0))
    const reclamados = (await sql`
      SELECT id, claimed_by_user_id FROM users
      WHERE id = ANY(${reparto.practicas.flatMap((p) => p.userIds)}::text[]) AND claimed_by_user_id IS NOT NULL
    `) as Fila[]
    for (const u of reclamados) pasoA.set(String(u.id), String(u.claimed_by_user_id))
  }

  const con057 = tareas.length > 0 && (await tieneLa057())
  for (const practica of reparto.practicas) {
    const intentos = practica.assignmentId === null ? 0 : (intentosPorTarea.get(practica.assignmentId) ?? 0)
    const accion = accionAlDeshacer({ assignmentId: practica.assignmentId, asignadaEl: practica.asignadaEl, intentos }, ahora)
    const delReparto = practica.userIds.flatMap((id) => {
      const nuevo = pasoA.get(id)
      return nuevo ? [id, nuevo] : [id]
    })
    const haySumados =
      (accion === 'cerrar' || accion === 'retirar') &&
      destinatarios.some((d) => Number(d.assignment_id) === practica.assignmentId && (d.user_id === null || !delReparto.includes(String(d.user_id))))
    if (accion === 'dejar') resultado.fueraDePlazo++
    else if (haySumados) {
      // Quien ya la hizo se queda en la lista: su intento cuelga de esta tarea.
      await consultaDeSacar(practica.assignmentId!, delReparto, reparto.classroomId, con057)
      resultado.compartidas++
    } else if (accion === 'cerrar') {
      // EQD6.2: a quien no la empezó se le retira; si no, después lee que no la entregó.
      // Juntos: con el borrado solo quedaría abierta para quien sigue; con el cierre solo, los demás leen que no la entregaron.
      await sql.transaction([
        consultaDeSacar(practica.assignmentId!, delReparto, reparto.classroomId, con057),
        sql`UPDATE classroom_assignments SET due_at = NOW(), updated_at = NOW() WHERE id = ${practica.assignmentId} AND classroom_id = ${reparto.classroomId}`,
      ])
      resultado.cerradas++
    } else if (accion === 'retirar') {
      await sql`DELETE FROM classroom_assignments WHERE id = ${practica.assignmentId} AND classroom_id = ${reparto.classroomId}`
      resultado.retiradas++
    } else {
      // Nunca se mandó: si el cuestionario sigue sin aprobar, se va con ella.
      if (practica.teacherQuizId !== null) {
        await sql`DELETE FROM teacher_quizzes WHERE id = ${practica.teacherQuizId} AND user_id = ${teacherId} AND status = 'pending_share'`
      }
      resultado.descartadas++
    }
  }
  // Lo que pasó de las 24 h queda como una tarea más.
  return resultado
}

/** De la lista de una tarea, solo los de esta práctica que no la entregaron ni la empezaron (057: la primera corrección). */
function consultaDeSacar(assignmentId: number, userIds: string[], classroomId: number, con057: boolean) {
  if (con057) {
    return sql`
      DELETE FROM classroom_assignment_alumnos d
      WHERE d.assignment_id = ${assignmentId} AND d.user_id = ANY(${userIds}::text[])
        AND EXISTS (SELECT 1 FROM classroom_assignments a WHERE a.id = d.assignment_id AND a.classroom_id = ${classroomId})
        AND NOT EXISTS (SELECT 1 FROM quiz_attempts q WHERE q.assignment_id = d.assignment_id AND q.user_id = d.user_id)
        AND NOT EXISTS (SELECT 1 FROM respuestas_reveladas r WHERE r.assignment_id = d.assignment_id AND r.user_id = d.user_id)
    `
  }
  return sql`
    DELETE FROM classroom_assignment_alumnos d
    WHERE d.assignment_id = ${assignmentId} AND d.user_id = ANY(${userIds}::text[])
      AND EXISTS (SELECT 1 FROM classroom_assignments a WHERE a.id = d.assignment_id AND a.classroom_id = ${classroomId})
      AND NOT EXISTS (SELECT 1 FROM quiz_attempts q WHERE q.assignment_id = d.assignment_id AND q.user_id = d.user_id)
  `
}
