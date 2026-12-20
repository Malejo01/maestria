import { NextResponse } from 'next/server'
import { pasarRachaDeInvitado } from '@/lib/racha-server'
import { sql } from '@/lib/db'
import { traspasarDeInvitadoACuenta } from '@/lib/destinatario-server'
import { getSession } from '@/lib/auth-session'
import { cookies } from 'next/headers'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * POST /api/student/guest/claim
 *
 * Absorbs the progress a student made as a guest into the Google account they
 * just signed in with. Requires BOTH identities in the same request: a valid
 * NextAuth session and a valid guest cookie — which is exactly the state right
 * after "entré como invitado, después me creé la cuenta".
 *
 * Everything is moved by re-pointing user_id, so nothing is copied or lost:
 *  - quiz_attempts    → straight UPDATE (no uniqueness to worry about)
 *  - misconceptions   → straight UPDATE
 *  - memberships      → moved, upgrading the row to verified; if the account
 *                       was already in that aula, the guest row is dropped
 *
 * The guest row is then marked as claimed (never deleted, so the merge stays
 * auditable) and its cookie cleared, which retires that identity for good.
 */
export async function POST() {
  // `getSession()` y no `getViewer()`: necesita la sesión real (no la de invitado) para reclamar los datos del invitado.
  const session = await getSession()
  const userId = session?.user?.id ?? null

  if (!userId) {
    return NextResponse.json({ error: ERRORES_API.iniciaSesionParaConservarTuProgreso }, { status: 401 })
  }

  const cookieStore = await cookies()
  let guestId = await verifyGuestToken(cookieStore.get(GUEST_COOKIE_NAME)?.value)

  if (!guestId || guestId === userId) {
    return NextResponse.json({ claimed: false, reason: 'sin_invitado' })
  }

  try {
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
      const alreadyDone = NextResponse.json({ claimed: false, reason: 'ya_reclamado' })
      alreadyDone.cookies.delete(GUEST_COOKIE_NAME)
      return alreadyDone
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
          display_name = COALESCE(${session?.user?.name ?? null}, display_name),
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

    const response = NextResponse.json({
      claimed: true,
      movedAttempts: movedAttempts.length,
      movedMemberships: movedMemberships.length,
    })
    response.cookies.delete(GUEST_COOKIE_NAME)
    return response
  } catch (error) {
    // Si el claim falla a mitad de camino el progreso del invitado queda en el
    // limbo y el alumno no tiene forma de contarlo: este evento es la única señal.
    captureRouteFailure(error, { endpoint: '/api/student/guest/claim', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosTransferirTuProgresoProba },
      { status: 500 }
    )
  }
}
