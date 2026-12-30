import { sql } from '@/lib/db'
import { diaArgentino } from '@/lib/autodidacta'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { tieneLa076 } from '@/lib/cursos-institucion-server'
import { tieneLa079 } from '@/lib/valvulas-institucion'
import { esFaltaDeMigracion, recordarElSi } from '@/lib/valvula-de-migracion'
import { tieneLa080 } from '@/lib/programas-compartidos-banco-server'
import { tieneLa082 } from '@/lib/resultados-de-examen-server'

/**
 * L0 en el servidor: si está la 028, y el traspaso del destinatario cuando una
 * invitación se usa. La regla de quién ve qué es lib/destinatario.ts.
 */

/** Postgres: tabla o columna inexistente. */
function faltaElEsquema(error: unknown): boolean {
  return esFaltaDeMigracion(error)
}

/** ¿Están las columnas de la 028? Sin ellas no hay dónde guardar un destinatario individual. Solo se recuerda el sí (EQB7.2). */
export const destinatarioDisponible = recordarElSi(async () => {
  try {
    await sql`SELECT solo_user_id, solo_invitacion_id FROM classroom_assignments LIMIT 0`
    await sql`SELECT user_id, invitation_id FROM diagnosticos LIMIT 0`
    return true
  } catch (error) {
    if (faltaElEsquema(error)) return false
    throw error
  }
})

/**
 * Las consultas que pasan lo individual de una invitación a su alumno: las
 * asignaciones (`solo_invitacion_id` → `solo_user_id`) y los diagnósticos.
 * Van SIN await, para meterlas en la misma transacción que la ficha; y antes
 * de borrar la invitación, que se llevaría todo en cascada.
 */
export function consultasDeTraspaso(invitacionId: number, userId: string) {
  return [
    sql`
      UPDATE classroom_assignments SET solo_user_id = ${userId}, solo_invitacion_id = NULL, updated_at = NOW()
      WHERE solo_invitacion_id = ${invitacionId}
    `,
    sql`
      UPDATE diagnosticos SET user_id = ${userId}, invitation_id = NULL
      WHERE invitation_id = ${invitacionId}
    `,
  ]
}

/**
 * Las válvulas que deciden qué sentencias lleva el traspaso de una invitada: 076 (cursos), 079 (resultados), 052 (listas), 028 (individual)
 * y 080 (COM2e: lo que le salió del banco del programa). `la080` ausente es lo mismo que falso: sin la 080 no hay sentencia nueva.
 */
export interface ValvulasDelTraspaso {
  la076: boolean
  la079: boolean
  la052: boolean
  la028: boolean
  la080?: boolean
  /** COM6a (082): las respuestas de «¿Cómo te fue?». Ausente es lo mismo que falso. */
  la082?: boolean
}

type Paso = () => ReturnType<typeof sql>

/** DC1 · Las sentencias de las materias personales, en el orden del traspaso. Perezosas: quien las llama decide cuándo salen. */
function pasosDeMaterias(guestId: string, userId: string, conCursos: boolean, conResultados: boolean): Paso[] {
  const pasos: Paso[] = []
  // L59 (K4) · El día de hoy en Argentina: de la práctica de invitada solo cuenta la de hoy.
  const hoy = `${diaArgentino(new Date())}T00:00:00-03:00`
  if (conCursos) {
    pasos.push(
      () => sql`
        UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END, updated_at = NOW()
        WHERE user_id = ${guestId} AND personal = TRUE AND curso_id IS NOT NULL
      `,
    )
  }
  if (conResultados) {
    pasos.push(
      () => sql`
        UPDATE autodidacta_resultados r SET program_id = e.id, movido_de = g.id
        FROM teacher_programs g, teacher_programs e
        WHERE r.user_id = ${guestId} AND r.program_id = g.id
          AND g.user_id = ${guestId} AND g.personal = TRUE AND g.programa_compartido_id IS NOT NULL
          AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id AND e.id <> g.id
          AND (e.user_id = ${userId} OR (e.user_id = ${guestId} AND NOT EXISTS (
            SELECT 1 FROM teacher_programs y
            WHERE y.user_id = ${userId} AND y.personal = TRUE AND y.status = 'active' AND y.programa_compartido_id = g.programa_compartido_id
          )))
      `,
    )
  }
  // L54: el cobro del diagnóstico sigue a la materia, como los resultados; así el guardado de uno empezado como invitada lo
  // encuentra y no cobra otra vez. Si la cuenta ya tiene uno igual (hora), no se duplica. Práctica y simulacro no se mudan: su
  // cupo queda como antes. `g` sin filtro de estado: la unión de dos invitadas deja archivada una materia con su cobro.
  pasos.push(
    () => sql`
      UPDATE autodidacta_usos u SET program_id = e.id
      FROM teacher_programs g, teacher_programs e
      WHERE u.user_id = ${guestId} AND (u.tipo = 'diagnostico' OR u.creado_el >= ${hoy}::timestamptz) AND u.program_id = g.id
        AND g.user_id = ${guestId} AND g.personal = TRUE AND g.programa_compartido_id IS NOT NULL
        AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id AND e.id <> g.id
        AND (e.user_id = ${userId} OR (e.user_id = ${guestId} AND NOT EXISTS (
          SELECT 1 FROM teacher_programs y
          WHERE y.user_id = ${userId} AND y.personal = TRUE AND y.status = 'active' AND y.programa_compartido_id = g.programa_compartido_id
        )))
        AND NOT EXISTS (
          SELECT 1 FROM autodidacta_usos x
          WHERE x.user_id = e.user_id AND x.program_id = e.id AND x.tipo = u.tipo AND x.creado_el = u.creado_el
        )
    `,
  )
  pasos.push(() =>
    conCursos
      ? sql`
      UPDATE teacher_programs g SET status = 'archived', curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END, updated_at = NOW()
      WHERE g.user_id = ${guestId} AND g.personal = TRUE AND g.status = 'active' AND g.programa_compartido_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM teacher_programs e
          WHERE e.user_id = ${userId} AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id
        )
    `
      : sql`
      UPDATE teacher_programs g SET status = 'archived', updated_at = NOW()
      WHERE g.user_id = ${guestId} AND g.personal = TRUE AND g.status = 'active' AND g.programa_compartido_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM teacher_programs e
          WHERE e.user_id = ${userId} AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id
        )
    `,
  )
  pasos.push(() => sql`UPDATE teacher_programs SET user_id = ${userId}, updated_at = NOW() WHERE user_id = ${guestId} AND personal = TRUE`)
  pasos.push(() => sql`UPDATE autodidacta_resultados SET user_id = ${userId} WHERE user_id = ${guestId}`)
  // L59 (K4): las prácticas y simulacros de días anteriores no cuentan en el cupo de la cuenta (quedan sin mover).
  pasos.push(() => sql`UPDATE autodidacta_usos SET user_id = ${userId} WHERE user_id = ${guestId} AND (tipo = 'diagnostico' OR creado_el >= ${hoy}::timestamptz)`)
  pasos.push(() => sql`UPDATE trabajos_entregados SET user_id = ${userId} WHERE user_id = ${guestId}`)
  pasos.push(() => sql`UPDATE opiniones_materia SET user_id = ${userId} WHERE user_id = ${guestId}`)
  return pasos
}

/** LS290: las listas de «tarea para varios» (052). Si la fila quedara con el invitado, la cuenta nueva dejaría de ver la tarea. */
function pasosDeListas(guestId: string, userId: string): Paso[] {
  return [
    () => sql`
        UPDATE classroom_assignment_alumnos g SET user_id = ${userId}
        WHERE g.user_id = ${guestId}
          AND NOT EXISTS (SELECT 1 FROM classroom_assignment_alumnos e WHERE e.assignment_id = g.assignment_id AND e.user_id = ${userId})
      `,
    () => sql`DELETE FROM classroom_assignment_alumnos WHERE user_id = ${guestId}`,
  ]
}

/**
 * COM2e (080) · Lo que le salió a la invitada del banco del programa pasa a la cuenta, para que no vuelva a ver las mismas preguntas.
 * Si la cuenta ya tenía alguna, queda una sola fila (`ON CONFLICT DO NOTHING`); después se borra lo del invitado.
 */
function pasosDelBanco(guestId: string, userId: string): Paso[] {
  return [
    () => sql`
        INSERT INTO banco_programa_servidas (user_id, pregunta_id, servida_el)
        SELECT ${userId}, pregunta_id, servida_el FROM banco_programa_servidas WHERE user_id = ${guestId}
        ON CONFLICT (user_id, pregunta_id) DO NOTHING
      `,
    () => sql`DELETE FROM banco_programa_servidas WHERE user_id = ${guestId}`,
  ]
}

/**
 * COM6a (082) · Las respuestas de «¿Cómo te fue?» siguen a la materia, que cambia de dueña. Si la cuenta ya tenía la misma (materia, turno),
 * queda una sola fila (`ON CONFLICT DO NOTHING`); después se borra lo del invitado.
 */
function pasosDeRespuestasDeExamen(guestId: string, userId: string): Paso[] {
  return [
    () => sql`
        INSERT INTO resultados_de_examen (user_id, materia_id, turno, resultado, creado_el)
        SELECT ${userId}, materia_id, turno, resultado, creado_el FROM resultados_de_examen WHERE user_id = ${guestId}
        ON CONFLICT (user_id, materia_id, turno) DO NOTHING
      `,
    () => sql`DELETE FROM resultados_de_examen WHERE user_id = ${guestId}`,
  ]
}

/** Lo individual (028): tareas y diagnósticos de la invitada. */
function pasosIndividuales(guestId: string, userId: string): Paso[] {
  return [
    () => sql`UPDATE classroom_assignments SET solo_user_id = ${userId}, updated_at = NOW() WHERE solo_user_id = ${guestId}`,
    () => sql`UPDATE diagnosticos SET user_id = ${userId} WHERE user_id = ${guestId}`,
  ]
}

/**
 * DC1 · Las mismas sentencias que `traspasarDeInvitadoACuenta`, en el mismo orden, armadas SIN await para meterlas en la transacción del
 * traspaso (`reclamarInvitado`). Las válvulas ya vienen resueltas: lo que no está, no se arma.
 */
export function consultasDelTraspasoDeInvitado(guestId: string, userId: string, valvulas: ValvulasDelTraspaso) {
  return [
    ...pasosDeMaterias(guestId, userId, valvulas.la076, valvulas.la079),
    ...(valvulas.la052 ? pasosDeListas(guestId, userId) : []),
    ...(valvulas.la080 ? pasosDelBanco(guestId, userId) : []),
    ...(valvulas.la082 ? pasosDeRespuestasDeExamen(guestId, userId) : []),
    ...(valvulas.la028 ? pasosIndividuales(guestId, userId) : []),
  ].map((paso) => paso())
}

/**
 * Un invitado que crea su cuenta se lleva lo individual que tenía. Sin la 028
 * no hay nada que llevar. Es el camino paso a paso: el de respaldo cuando falta una migración (DC1).
 */
export async function traspasarDeInvitadoACuenta(guestId: string, userId: string): Promise<void> {
  await traspasarMateriasPersonales(guestId, userId)
  if (await tieneLa052()) {
    await sql.transaction(pasosDeListas(guestId, userId).map((paso) => paso()) as never)
  }
  if (await tieneLa080()) {
    await sql.transaction(pasosDelBanco(guestId, userId).map((paso) => paso()) as never)
  }
  if (await tieneLa082()) {
    await sql.transaction(pasosDeRespuestasDeExamen(guestId, userId).map((paso) => paso()) as never)
  }
  if (!(await destinatarioDisponible())) return
  await sql.transaction(pasosIndividuales(guestId, userId).map((paso) => paso()) as never)
}

/** Corre un paso del traspaso de las materias; sin la migración que lo habilita (falta una tabla o columna), no hace nada. */
async function sinFaltarLaMigracion(paso: () => PromiseLike<unknown>): Promise<void> {
  try {
    await paso()
  } catch (error) {
    if (!faltaElEsquema(error)) throw error
  }
}

/**
 * BV5 · Las materias personales del invitado del portal pasan a la cuenta, con lo que tienen colgado. Cada paso se puede repetir
 * (si el traspaso se corta, el siguiente intento sigue donde quedó) y cada uno tiene su válvula.
 *
 * 1. Se ARCHIVAN primero las materias del invitado cuyo programa compartido ya tiene la cuenta activa: el índice único de la 073
 *    (una materia activa por persona y programa) haría fallar el traspaso entero. Archivadas, ya no cuentan para el índice.
 * 2. Se mueven las `teacher_programs` personales, y con ellas `autodidacta_resultados`, `autodidacta_usos` y `opiniones_materia`.
 *    Los `quiz_attempts.materia_personal_id` ya viajan con los intentos (se mueven por `user_id` en el claim).
 *
 * CZ2 (079) · Antes de archivar, los RESULTADOS de cada materia duplicada pasan a la materia activa de la cuenta (mismo programa) y la
 * fila anota `movido_de` para poder deshacerlo. La duplicada se archiva ya vacía. De los usos solo se mueven los de diagnóstico (L54, para no cobrarlo dos veces); los de práctica
 * y simulacro, los TP, las opiniones y los intentos no cambian de materia. Sin la
 * 079, el traspaso es el de siempre: la duplicada se archiva con lo que tenía.
 *
 * Ya en la cuenta, las materias siguen las reglas de siempre: lo gratis y el pase.
 *
 * BZ1 (076) · Un invitado no debería tener curso (solo las cuentas se suman), pero si lo tuviera: antes de mover, sus materias con
 * `curso_id` lo sueltan y apagan el consentimiento (`curso_id = NULL, compartir_con_profe = FALSE`); la cuenta se suma de nuevo y
 * decide de nuevo. El consentimiento de BR3 de un invitado sin curso (hacia el admin) NO se toca. Archivar una duplicada también
 * suelta el curso (archivar es salir).
 */
async function traspasarMateriasPersonales(guestId: string, userId: string): Promise<void> {
  const conCursos = await tieneLa076()
  const conResultados = await tieneLa079()
  for (const paso of pasosDeMaterias(guestId, userId, conCursos, conResultados)) await sinFaltarLaMigracion(paso)
}
