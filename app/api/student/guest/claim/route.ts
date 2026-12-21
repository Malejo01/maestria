import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth-session'
import { cookies } from 'next/headers'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { reclamarInvitado } from '@/lib/reclamar-invitado-server'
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
  const guestId = await verifyGuestToken(cookieStore.get(GUEST_COOKIE_NAME)?.value)

  if (!guestId || guestId === userId) {
    return NextResponse.json({ claimed: false, reason: 'sin_invitado' })
  }

  try {
    const r = await reclamarInvitado(userId, guestId, session?.user?.name ?? null)
    const response = NextResponse.json(r.claimed ? { claimed: true, movedAttempts: r.movedAttempts, movedMemberships: r.movedMemberships } : { claimed: false, reason: r.reason })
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
