import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { aprueba, puntajeDe } from '@/lib/answer-grading'
import { recalcularIntentoEnTransaccion } from '@/lib/recalcular-intento-server'
import { limpiarRubrica, rubricaValida, type CriterioDeRubrica, type Correccion } from '@/lib/ensayo'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import type { FiltroDeRevision } from '@/lib/revision-del-alumno'

/**
 * Ronda W · W5 — La corrección de los ensayos: la cola del docente, la
 * sugerencia guardada y la confirmación, que recién ahí cambia la respuesta
 * (`is_correct`, la corrección en `answer_payload`) y la nota del intento.
 *
 * Válvula: sin la 048 (la tabla), `disponible: false` y no se guarda nada.
 */
const faltaLaMigracion = (e: unknown) => esFaltaDeMigracion(e)

export interface EnsayoParaCorregir {
  respuestaId: number
  intentoId: number
  /** L17-a · Para no mezclar homónimos en el aviso de nota parcial. */
  alumnoId: string
  /** L17-a · Cortas sin revisar de ese alumno en esa tarea: también pueden cambiar la nota. */
  cortasEnEspera: number
  alumno: string
  grupo: string
  /** EQB3.3b · Para juntar por pregunta sin mezclar homónimos. */
  grupoId: number
  tareaId: number
  tarea: string
  consigna: string
  guia: string
  rubrica: CriterioDeRubrica[]
  respuesta: string
  materia: string
  sugerencia: Correccion | null
  respondidaEl: string
}

type Fila = Record<string, unknown>

/**
 * Las filas de ensayo del docente (todas, una, o las de un alumno en una tarea), sin confirmar.
 * L44 · C568: las de un intento comparten la hora; el desempate del ORDER BY las deja como en la tarea.
 */
async function filasDeEnsayos(teacherId: string, respuestaId?: number, filtro?: FiltroDeRevision | null): Promise<Fila[]> {
  const alumnoId = filtro?.alumnoId ?? null
  const asignacionId = filtro?.asignacionId ?? null
  return (await sql`
    SELECT a.id AS respuesta_id, a.question_index, a.question_text, a.answer_payload, a.created_at,
           att.id AS intento_id, att.user_id,
           COALESCE(m.display_name, u.name, 'Alumno') AS alumno, c.name AS grupo, c.id AS grupo_id, asg.id AS tarea_id,
           q.title, q.questions, q.subject_name,
           ce.sugerencia
    FROM quiz_answers a
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    JOIN teacher_quizzes q ON q.id = asg.teacher_quiz_id
    -- EQB39.1: sólo de miembros activos.
    JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id AND m.status = 'active' AND m.user_id <> c.teacher_id
    LEFT JOIN users u ON u.id = att.user_id
    LEFT JOIN correcciones_ensayo ce ON ce.quiz_answer_id = a.id
    WHERE (a.question_type = 'essay' OR a.answer_payload ->> 'tipo' = 'essay')
      AND a.is_correct IS NULL
      AND a.answer_payload -> 'noCuenta' IS NULL
      AND ce.confirmada_el IS NULL
      AND (${respuestaId ?? null}::int IS NULL OR a.id = ${respuestaId ?? null}::int)
      -- EQB37.2: dentro de la consulta, para que el tope se aplique después del filtro.
      AND (${alumnoId}::text IS NULL OR att.user_id = ${alumnoId})
      AND (${asignacionId}::int IS NULL OR asg.id = ${asignacionId})
    ORDER BY a.created_at ASC, att.id, a.question_index
    LIMIT 200
  `) as Fila[]
}

function armar(f: Fila): EnsayoParaCorregir {
  const payload = (f.answer_payload ?? {}) as { selectedText?: string; rubrica?: unknown }
  const preguntas = Array.isArray(f.questions) ? (f.questions as Record<string, unknown>[]) : []
  const pregunta = preguntas[Number(f.question_index)] ?? {}
  const rubrica = limpiarRubrica(rubricaValida(payload.rubrica) ? payload.rubrica : pregunta.rubrica)
  return {
    respuestaId: Number(f.respuesta_id),
    intentoId: Number(f.intento_id),
    alumnoId: String(f.user_id),
    cortasEnEspera: 0,
    alumno: String(f.alumno),
    grupo: String(f.grupo),
    grupoId: Number(f.grupo_id),
    tareaId: Number(f.tarea_id),
    tarea: String(f.title),
    consigna: String(f.question_text ?? pregunta.question ?? ''),
    guia: String(pregunta.explanation ?? ''),
    rubrica,
    respuesta: String(payload.selectedText ?? ''),
    materia: String(f.subject_name ?? ''),
    sugerencia: (f.sugerencia as Correccion | null) ?? null,
    respondidaEl: new Date(f.created_at as string).toISOString(),
  }
}

/**
 * L17-a · Las cortas en espera de cada (alumno, tarea) de la lista, en una sola lectura. La condición es `CONDICION_ESPERA`
 * de `cortas-revisadas-server.ts`, escrita acá porque en la plantilla `sql` no se interpola texto; el test las cruza.
 */
async function conCortasEnEspera(teacherId: string, ensayos: EnsayoParaCorregir[]): Promise<EnsayoParaCorregir[]> {
  if (ensayos.length === 0) return ensayos
  try {
    const filas = (await sql`
      SELECT att.user_id, asg.id AS tarea_id, COUNT(*)::int AS n
      FROM quiz_answers a
      JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
      JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
      JOIN classroom_assignments asg ON asg.id = att.assignment_id
      JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id AND m.status = 'active'
      WHERE a.question_type = 'short_answer'
        AND a.answer_payload ->> 'tipo' IS NULL
        AND (a.is_correct IS NOT TRUE OR COALESCE(a.answer_payload->'correccionIa'->'parcial' = 'true'::jsonb AND jsonb_typeof(a.answer_payload->'puntaje') = 'number', false)) AND NOT COALESCE(jsonb_typeof(a.answer_payload->'corregidaPorDocente') = 'object' AND a.answer_payload->'corregidaPorDocente'->>'valoracion' IN ('bien','parcial','mal'), false) AND a.answer_payload->'noCuenta' IS NULL
        AND (att.user_id, asg.id) IN (SELECT u.alumno, u.tarea FROM unnest(${ensayos.map((e) => e.alumnoId)}::text[], ${ensayos.map((e) => e.tareaId)}::int[]) AS u(alumno, tarea))
      GROUP BY att.user_id, asg.id
      LIMIT 200
    `) as Fila[]
    const cuantas = new Map(filas.map((f) => [`${f.user_id}|${f.tarea_id}`, Number(f.n ?? 0)]))
    return ensayos.map((e) => ({ ...e, cortasEnEspera: cuantas.get(`${e.alumnoId}|${e.tareaId}`) ?? 0 }))
  } catch (error) {
    // La lista de largas no se cae por este dato: el aviso queda sin contar las cortas.
    captureRouteFailure(error, { endpoint: 'lib/correcciones-server', operation: 'cortas-en-espera' })
    return ensayos
  }
}

export async function ensayosParaCorregir(teacherId: string, filtro?: FiltroDeRevision | null): Promise<{ disponible: boolean; ensayos: EnsayoParaCorregir[] }> {
  try {
    return { disponible: true, ensayos: await conCortasEnEspera(teacherId, (await filasDeEnsayos(teacherId, undefined, filtro)).map(armar)) }
  } catch (error) {
    if (faltaLaMigracion(error)) return { disponible: false, ensayos: [] }
    throw error
  }
}

/**
 * BM2a · Cuántas respuestas largas esperan corrección (para «Para hoy»). Cuenta con COUNT(*) y NO trae los ensayos
 * (preguntas y respuestas enteras) sólo para contarlos: corre en cada carga de «Hoy». El filtro es el MISMO que el de
 * `filasDeEnsayos` (la lista de «Corregir respuestas»); el test compara los dos textos para que no se separen.
 * Sin tope: cuenta todos los pendientes, aunque la lista muestre hasta 200. Sin la migración, 0.
 */
export async function contarParaCorregir(teacherId: string): Promise<number> {
  try {
    const [fila] = (await sql`
      SELECT COUNT(*)::int AS n
      FROM quiz_answers a
      JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
      JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
      JOIN classroom_assignments asg ON asg.id = att.assignment_id
      JOIN teacher_quizzes q ON q.id = asg.teacher_quiz_id
      -- EQB39.1: sólo de miembros activos.
      JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id AND m.status = 'active' AND m.user_id <> c.teacher_id
      LEFT JOIN correcciones_ensayo ce ON ce.quiz_answer_id = a.id
      WHERE (a.question_type = 'essay' OR a.answer_payload ->> 'tipo' = 'essay')
        AND a.is_correct IS NULL
        AND a.answer_payload -> 'noCuenta' IS NULL
        AND ce.confirmada_el IS NULL
    `) as Fila[]
    return Number(fila?.n ?? 0)
  } catch (error) {
    if (faltaLaMigracion(error)) return 0
    throw error
  }
}

/** Uno, sólo si es de un grupo del docente y sigue sin confirmar. */
export async function ensayoDelDocente(teacherId: string, respuestaId: number): Promise<EnsayoParaCorregir | null> {
  const [f] = await filasDeEnsayos(teacherId, respuestaId)
  return f ? armar(f) : null
}

/**
 * EQD5.1 · La corrección que ESTA docente ya confirmó en un grupo suyo, o null. Para el reintento de quien no recibió la
 * respuesta: lo ajeno (otra docente, otro grupo) no aparece, y la ruta contesta lo mismo que si no existiera.
 */
export async function correccionYaConfirmada(teacherId: string, respuestaId: number): Promise<{ correccion: Correccion; nota: number } | null> {
  const [f] = (await sql`
    SELECT ce.correccion, att.score
    FROM correcciones_ensayo ce
    JOIN quiz_answers a ON a.id = ce.quiz_answer_id
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    WHERE ce.quiz_answer_id = ${respuestaId}
      AND ce.teacher_id = ${teacherId}
      AND ce.confirmada_el IS NOT NULL
    LIMIT 1
  `) as Fila[]
  return f?.correccion ? { correccion: f.correccion as Correccion, nota: Number(f.score) } : null
}

export async function guardarSugerencia(teacherId: string, respuestaId: number, sugerencia: Correccion): Promise<void> {
  await sql`
    INSERT INTO correcciones_ensayo (quiz_answer_id, teacher_id, sugerencia, sugerida_el)
    VALUES (${respuestaId}, ${teacherId}, ${JSON.stringify(sugerencia)}, NOW())
    ON CONFLICT (quiz_answer_id) DO UPDATE SET sugerencia = EXCLUDED.sugerencia, sugerida_el = NOW()
  `
}

/**
 * Confirma la corrección (EQD5.1: la primera que llega; otra a la vez no pisa nada): la guarda, marca la respuesta (aprobada si la nota
 * aprueba, igual que un intento) con la corrección en el payload, y vuelve a
 * calcular el intento (las sin calificar no cuentan, como siempre).
 */
export async function confirmarCorreccion(teacherId: string, ensayo: EnsayoParaCorregir, correccion: Correccion): Promise<{ score: number; passed: boolean }> {
  const aprobada = aprueba(correccion.nota)
  // EQE2.1: el ensayo suma su nota sobre 10 (7,5 vale 0,75).
  const enPayload = { estadoDeCorreccion: 'corregida', correccion, puntaje: puntajeDe({ puntaje: correccion.nota / 10 }) }
  return recalcularIntentoEnTransaccion(teacherId, ensayo.intentoId, () => [
    sql`
      INSERT INTO correcciones_ensayo (quiz_answer_id, teacher_id, correccion, nota, confirmada_el)
      VALUES (${ensayo.respuestaId}, ${teacherId}, ${JSON.stringify(correccion)}, ${correccion.nota}, NOW())
      ON CONFLICT (quiz_answer_id) DO UPDATE SET correccion = EXCLUDED.correccion, nota = EXCLUDED.nota, confirmada_el = NOW()
      WHERE correcciones_ensayo.confirmada_el IS NULL
    `,
    sql`
      UPDATE quiz_answers
      SET is_correct = ${aprobada}, answer_payload = COALESCE(answer_payload, '{}'::jsonb) || ${JSON.stringify(enPayload)}::jsonb
      WHERE id = ${ensayo.respuestaId}
        AND quiz_attempt_id = ${ensayo.intentoId}
        -- Solo si esta transacción escribió la corrección: NOW() es el suyo.
        AND EXISTS (SELECT 1 FROM correcciones_ensayo ce WHERE ce.quiz_answer_id = quiz_answers.id AND ce.confirmada_el = NOW())
        AND EXISTS (SELECT 1 FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId} WHERE att.id = quiz_answers.quiz_attempt_id)
    `,
  ])
}
