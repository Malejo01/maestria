import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth-session'
import { cookies } from 'next/headers'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { nombresParaElTraspaso, reclamarInvitado } from '@/lib/reclamar-invitado-server'
import { algunNombreCoincide, parDelTraspaso } from '@/lib/mismo-nombre'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { borradoresDe } from '@/lib/borradores-del-traspaso'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API, TRASPASO_COMPARTIDO } from '@/lib/textos'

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
 *
 * CZ1 (C203) · En una compu compartida la cookie puede ser de OTRA persona. Si el nombre de la invitada (de la cookie, o el de la vigente
 * si hubo salto) no coincide con el de la cuenta, y el cuerpo no trae `{ confirmado: true }`, no se mueve nada, la cookie queda y la
 * respuesta es un 409 `{ claimed: false, reason: 'preguntar', nombre }` (solo el nombre que ya ve quien está en ese navegador). Los tres
 * caminos del traspaso (portada, «Sumarme» y /aulas) pasan por acá o por la ruta del curso, que tiene la misma regla.
 */
export async function POST(req?: Request) {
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

  const cuerpo = req ? await leerCuerpoJson(req) : null
  const confirmado = cuerpo?.confirmado === true

  try {
    if (!confirmado) {
      const nombres = await nombresParaElTraspaso(guestId, userId)
      if (nombres && !algunNombreCoincide(nombres)) {
        return NextResponse.json({ claimed: false, reason: 'preguntar', nombre: nombres.invitada?.trim() || TRASPASO_COMPARTIDO.sinNombre, par: parDelTraspaso(guestId, userId) }, { status: 409 })
      }
    }
    const r = await reclamarInvitado(userId, guestId, session?.user?.name ?? null)
    const response = NextResponse.json(r.claimed ? { claimed: true, movedAttempts: r.movedAttempts, movedMemberships: r.movedMemberships, movedResults: r.movedResults, borradores: borradoresDe(guestId, userId, r.vigente, r.materias) } : { claimed: false, reason: r.reason })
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
