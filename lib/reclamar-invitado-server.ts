import { sql } from '@/lib/db'
import { pasarRachaDeInvitado } from '@/lib/racha-server'
import { consultasDelTraspasoDeInvitado, destinatarioDisponible, traspasarDeInvitadoACuenta } from '@/lib/destinatario-server'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { tieneLa076 } from '@/lib/cursos-institucion-server'
import { tieneLa079 } from '@/lib/valvulas-institucion'
import { tieneLa080 } from '@/lib/programas-compartidos-banco-server'
import { tieneLa082 } from '@/lib/resultados-de-examen-server'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import type { NombresDelTraspaso } from '@/lib/mismo-nombre'

export type ResultadoDelReclamo =
  | { claimed: false; reason: 'ya_reclamado' }
  /** L53: `vigente` solo si la cookie era de un invitado unido a otro (el traspaso siguió ese salto). */
  | { claimed: true; movedAttempts: number; movedMemberships: number; movedResults: number; vigente?: string; /** L53-r2: materia del invitado que quedó archivada -> la de la cuenta. */ materias?: Record<string, number> }

/**
 * CX1 · El traspaso de lo que un invitado practicó a la cuenta con la que entró. Es el cuerpo de `POST /api/student/guest/claim`,
 * movido tal cual para que lo use también «Sumarme» al curso (antes de sumar, así la materia del invitado no queda archivada).
 * No lee cookies ni arma respuestas: quien llama decide qué hacer con la cookie. Si algo falla, lanza (el invitado queda sin reclamar
 * y se puede reintentar).
 *
 * Everything is moved by re-pointing user_id, so nothing is copied or lost:
 *  - quiz_attempts    → straight UPDATE (no uniqueness to worry about)
 *  - misconceptions   → straight UPDATE
 *  - memberships      → moved, upgrading the row to verified; if the account was already in that aula, the guest row is dropped
 * The guest row is then marked as claimed (never deleted, so the merge stays auditable).
 */
export async function reclamarInvitado(userId: string, guestIdInicial: string, nombreDeLaCuenta: string | null): Promise<ResultadoDelReclamo> {
  let guestId = guestIdInicial
  // BS0b2: una cookie de un invitado que la docente UNIÓ con otro sigue UN solo salto hasta el invitado vigente (que tiene todo lo
  // de los dos); más allá no se encadena (el destino tiene que ser un invitado sin reclamar).
  const guestRows = (await sql`
    SELECT g.id, g.claimed_by_user_id, s.id AS sucesor_id
    FROM users g
    LEFT JOIN users s ON s.id = g.claimed_by_user_id AND s.is_guest = true AND s.claimed_by_user_id IS NULL
    WHERE g.id = ${guestId} AND g.is_guest = true
    LIMIT 1
  `) as { id: string; claimed_by_user_id: string | null; sucesor_id?: string | null }[]

  if (guestRows[0]?.claimed_by_user_id && guestRows[0].sucesor_id && guestRows[0].sucesor_id !== userId) {
    guestId = guestRows[0].sucesor_id
    guestRows[0] = { id: guestId, claimed_by_user_id: null }
  }

  if (guestRows.length === 0 || guestRows[0].claimed_by_user_id) {
    return { claimed: false, reason: 'ya_reclamado' }
  }

  // DC1 · Las válvulas, para saber qué sentencias van. Las lecturas no escriben; si una falla, el error sube y no se movió nada.
  const [la052, la076, la079, la028, la080, la082] = await Promise.all([tieneLa052(), tieneLa076(), tieneLa079(), destinatarioDisponible(), tieneLa080(), tieneLa082()])

  // DC1 · Todo lo que escribe va en UNA transacción, en el orden de siempre y con `claimed_by_user_id` al final: o se mueve todo o nada.
  // Las consultas se arman sin await (patrón L0): salen en un solo pedido.
  let movedAttempts: number
  let movedMemberships: number
  let movedResults: number
  // L53 (C653): los resultados de «Me preparo solo» también son progreso. Se cuentan antes de moverlos.
  // L53-r2: en la misma lectura, y antes de archivarlas, las materias del invitado que la cuenta ya tiene (el navegador guarda el
  // cuestionario a medias bajo el id viejo y lo pasa al de la cuenta).
  // L54: también las ya archivadas (la unión de dos invitadas archiva la repetida y le pasa la materia a la que queda). Van a la activa
  // de la cuenta o, si no tiene ese programa, a la activa de la invitada, que pasa a la cuenta.
  const contarResultados = () => sql`
    SELECT COUNT(*)::int AS n, (
      SELECT json_object_agg(g.id, e.id)
      FROM teacher_programs g
      JOIN teacher_programs e ON e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id AND e.id <> g.id
        AND (e.user_id = ${userId} OR (e.user_id = ${guestId} AND NOT EXISTS (
          SELECT 1 FROM teacher_programs x
          WHERE x.user_id = ${userId} AND x.personal = TRUE AND x.status = 'active' AND x.programa_compartido_id = g.programa_compartido_id
        )))
      WHERE g.user_id = ${guestId} AND g.personal = TRUE
    ) AS materias
    FROM autodidacta_resultados WHERE user_id = ${guestId}
  `
  type Conteo = { n?: number; materias?: Record<string, number> | null }
  let materias: Record<string, number> = {}
  try {
    const resultados = (await sql.transaction([
      sql`UPDATE quiz_attempts SET user_id = ${userId} WHERE user_id = ${guestId} RETURNING id`,
      // AM12: topic_mastery ya no se usa (el dominio por tema sale de quiz_attempts, que ya se movió).
      sql`UPDATE student_misconceptions SET user_id = ${userId} WHERE user_id = ${guestId}`,
      // O4: la racha del invitado pasa a la cuenta, si la cuenta no tenía (misma sentencia que `pasarRachaDeInvitado`).
      sql`
        INSERT INTO rachas_alumno (user_id, racha, mejor, migrada_de_local, actualizada_el)
        SELECT ${userId}, racha, mejor, migrada_de_local, NOW() FROM rachas_alumno WHERE user_id = ${guestId}
        ON CONFLICT (user_id) DO NOTHING
      `,
      // Memberships the account already has win; the guest's duplicates go away.
      sql`
        DELETE FROM classroom_members g
        WHERE g.user_id = ${guestId}
          AND EXISTS (
            SELECT 1 FROM classroom_members existing
            WHERE existing.classroom_id = g.classroom_id AND existing.user_id = ${userId}
          )
      `,
      sql`
        UPDATE classroom_members
        SET user_id = ${userId},
            -- EQD8.2: en un grupo propio no queda como alumna (la fila no se borra).
            status = CASE WHEN classroom_id IN (SELECT id FROM classrooms WHERE teacher_id = ${userId}) THEN 'removed' ELSE status END,
            is_verified = true,
            display_name = COALESCE(${nombreDeLaCuenta}, display_name),
            updated_at = NOW()
        WHERE user_id = ${guestId}
        RETURNING id
      `,
      // El consumo de IA del invitado se muda a la cuenta real: si no, crear cuenta sería la forma de resetear el contador.
      sql`UPDATE ai_usage_log SET user_id = ${userId}, is_guest = false WHERE user_id = ${guestId}`,
      contarResultados(),
      // L0: las asignaciones y los diagnósticos que eran sólo para el invitado (y las materias del portal).
      ...consultasDelTraspasoDeInvitado(guestId, userId, { la052, la076, la079, la028, la080, la082 }),
      // Con `claimed_by_user_id IS NULL`: dos pedidos a la vez con cuentas distintas no se pisan (el que llega segundo no la reescribe).
      sql`UPDATE users SET claimed_by_user_id = ${userId}, updated_at = NOW() WHERE id = ${guestId} AND claimed_by_user_id IS NULL`,
    ])) as { id: unknown }[][]
    // Índices de `resultados`: [0] es `UPDATE quiz_attempts … RETURNING id` y [4] es `UPDATE classroom_members … RETURNING id`
    // (los otros no devuelven filas). El test 2 de reclamar-invitado-server.test.ts fija el orden de la transacción: si se mueve, se rompe.
    movedAttempts = resultados[0].length
    movedMemberships = resultados[4].length
    const conteo = (resultados[6] as unknown as Conteo[])[0]
    movedResults = Number(conteo?.n ?? 0)
    materias = conteo?.materias ?? {}
  } catch (error) {
    // Falta una migración (tabla o columna): la transacción no hizo nada; se hace el camino paso a paso de siempre, cada paso con su válvula.
    if (!esFaltaDeMigracion(error)) throw error
    const intentos = await sql`
      UPDATE quiz_attempts SET user_id = ${userId} WHERE user_id = ${guestId} RETURNING id
    `
    await sql`UPDATE student_misconceptions SET user_id = ${userId} WHERE user_id = ${guestId}`
    await pasarRachaDeInvitado(guestId, userId)
    await sql`
      DELETE FROM classroom_members g
      WHERE g.user_id = ${guestId}
        AND EXISTS (
          SELECT 1 FROM classroom_members existing
          WHERE existing.classroom_id = g.classroom_id AND existing.user_id = ${userId}
        )
    `
    const membresias = await sql`
      UPDATE classroom_members
      SET user_id = ${userId},
          -- EQD8.2: en un grupo propio no queda como alumna (la fila no se borra).
          status = CASE WHEN classroom_id IN (SELECT id FROM classrooms WHERE teacher_id = ${userId}) THEN 'removed' ELSE status END,
          is_verified = true,
          display_name = COALESCE(${nombreDeLaCuenta}, display_name),
          updated_at = NOW()
      WHERE user_id = ${guestId}
      RETURNING id
    `
    await sql`UPDATE ai_usage_log SET user_id = ${userId}, is_guest = false WHERE user_id = ${guestId}`
    try {
      const conteo = ((await contarResultados()) as Conteo[])[0]
      movedResults = Number(conteo?.n ?? 0)
      materias = conteo?.materias ?? {}
    } catch (falta) {
      if (!esFaltaDeMigracion(falta)) throw falta
      movedResults = 0
    }
    await traspasarDeInvitadoACuenta(guestId, userId)
    await sql`
      UPDATE users SET claimed_by_user_id = ${userId}, updated_at = NOW() WHERE id = ${guestId} AND claimed_by_user_id IS NULL
    `
    movedAttempts = intentos.length
    movedMemberships = membresias.length
  }

  // BJ3: sus grupos pasaron a la cuenta: la barra del alumno se recalcula para ella.
  await escribirContextoDelAlumno(userId)

  return { claimed: true, movedAttempts, movedMemberships, movedResults, ...(guestId !== guestIdInicial ? { vigente: guestId } : {}), ...(Object.keys(materias).length > 0 ? { materias } : {}) }
}

/**
 * CZ1 · Los nombres para decidir si el traspaso se hace solo o se pregunta (C203). Los tres salen de la base, no del JWT (un nombre viejo
 * en el token no puede dejar pasar práctica ajena). Es una sola lectura, no escribe. Devuelve `null` cuando no hay nada que pasar: la
 * cookie no es de una invitada, o ya está reclamada sin invitada vigente (el mismo criterio de `reclamarInvitado`, que ahí responde
 * `ya_reclamado`). `vigente` es la invitada a la que la docente unió a la de la cookie (BS0b2), si la hay.
 */
export async function nombresParaElTraspaso(guestId: string, userId: string): Promise<NombresDelTraspaso | null> {
  const filas = (await sql`
    SELECT g.name AS invitada, g.claimed_by_user_id, v.id AS vigente_id, v.name AS vigente, u.name AS cuenta
    FROM users g
    LEFT JOIN users v ON v.id = g.claimed_by_user_id AND v.is_guest = true AND v.claimed_by_user_id IS NULL
    LEFT JOIN users u ON u.id = ${userId}
    WHERE g.id = ${guestId} AND g.is_guest = true
    LIMIT 1
  `) as { invitada: string | null; claimed_by_user_id: string | null; vigente_id: string | null; vigente: string | null; cuenta: string | null }[]
  const f = filas[0]
  if (!f) return null
  if (f.claimed_by_user_id && !(f.vigente_id && f.vigente_id !== userId)) return null
  return { invitada: f.invitada ?? null, vigente: f.vigente_id ? (f.vigente ?? null) : null, cuenta: f.cuenta ?? null }
}
