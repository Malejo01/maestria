import { sql } from '@/lib/db'
import { pasarRachaDeInvitado } from '@/lib/racha-server'
import { traspasarDeInvitadoACuenta } from '@/lib/destinatario-server'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import type { NombresDelTraspaso } from '@/lib/mismo-nombre'

export type ResultadoDelReclamo =
  | { claimed: false; reason: 'ya_reclamado' }
  | { claimed: true; movedAttempts: number; movedMemberships: number }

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

  const movedAttempts = await sql`
    UPDATE quiz_attempts SET user_id = ${userId} WHERE user_id = ${guestId} RETURNING id
  `

  // AM12: topic_mastery ya no se usa (el dominio por tema sale de quiz_attempts, que ya se movió).

  await sql`UPDATE student_misconceptions SET user_id = ${userId} WHERE user_id = ${guestId}`

  // O4: la racha del invitado pasa a la cuenta, si la cuenta no tenía.
  await pasarRachaDeInvitado(guestId, userId)

  // Memberships the account already has win; the guest's duplicates go away.
  await sql`
    DELETE FROM classroom_members g
    WHERE g.user_id = ${guestId}
      AND EXISTS (
        SELECT 1 FROM classroom_members existing
        WHERE existing.classroom_id = g.classroom_id AND existing.user_id = ${userId}
      )
  `
  const movedMemberships = await sql`
    UPDATE classroom_members
    SET user_id = ${userId},
        is_verified = true,
        display_name = COALESCE(${nombreDeLaCuenta}, display_name),
        updated_at = NOW()
    WHERE user_id = ${guestId}
    RETURNING id
  `

  // El consumo de IA del invitado se muda a la cuenta real: si no, crear
  // cuenta sería la forma de resetear el contador, y el gasto quedaría
  // huérfano en el dashboard.
  await sql`UPDATE ai_usage_log SET user_id = ${userId}, is_guest = false WHERE user_id = ${guestId}`

  // L0: las asignaciones y los diagnósticos que eran sólo para el invitado.
  await traspasarDeInvitadoACuenta(guestId, userId)

  await sql`
    UPDATE users SET claimed_by_user_id = ${userId}, updated_at = NOW() WHERE id = ${guestId}
  `

  // BJ3: sus grupos pasaron a la cuenta: la barra del alumno se recalcula para ella.
  await escribirContextoDelAlumno(userId)

  return { claimed: true, movedAttempts: movedAttempts.length, movedMemberships: movedMemberships.length }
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
