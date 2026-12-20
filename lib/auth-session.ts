/**
 * Shared helpers for server-side session access in API Route Handlers.
 * Import `getUserId` or `getSession` instead of calling auth() directly
 * to reduce boilerplate and keep the Clerk→NextAuth migration surface small.
 */
import { cache } from 'react'
import { cookies } from 'next/headers'
import { auth } from '@/auth'
import { sql } from '@/lib/db'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import type { UserRole } from '@/lib/types'

/**
 * LS423 · `getSession`, `getViewer` y `getTeacherViewer` van en `React.cache()`: dentro de UN mismo render de servidor (layout,
 * página y `generateMetadata` del mismo pedido) comparten una sola lectura, así un invitado no paga dos veces el `SELECT users`
 * ni se decodifica dos veces la sesión. El caché vive en el pedido (React lo guarda en el `request` del render y lo descarta al
 * terminar): no hay estado de módulo, así que un cambio de rol, un cierre de sesión o un invitado reclamado se ven en el pedido
 * siguiente. Fuera de un render (route handlers, tests) `cache` no memoriza: cada llamada lee, como antes.
 */

/** Returns the full NextAuth session, or null if unauthenticated. */
export const getSession = cache(async () => auth())

/** Returns the current user's stable ID (Google sub), or null. */
export async function getUserId(): Promise<string | null> {
  const session = await auth()
  return session?.user?.id ?? null
}

/** Returns true if the session role is DOCENTE. */
export function isDocente(role: string | null | undefined): boolean {
  return role === 'DOCENTE'
}

/**
 * Whoever is making the request: a signed-in Google user or a guest student
 * who joined an aula by code. Both map to a row in `users`, so callers can
 * write quiz_attempts, memberships and tips without branching — the only
 * differences that matter downstream are the AI rate limit and the
 * "sin verificar" badge on the teacher's roster.
 */
export interface Viewer {
  id: string
  role: UserRole | null
  isGuest: boolean
  displayName: string
  /** Null para invitados: no tienen cuenta. Sólo se usa para la allowlist de admin. */
  email: string | null
}

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await getSession()
  if (session?.user?.id) {
    return {
      id: session.user.id,
      role: session.user.role ?? null,
      isGuest: false,
      displayName: session.user.name ?? '',
      email: session.user.email ?? null,
    }
  }

  const cookieStore = await cookies()
  const guestId = await verifyGuestToken(cookieStore.get(GUEST_COOKIE_NAME)?.value)
  if (!guestId) return null

  // A valid signature isn't enough: the row may have been deleted, or already
  // absorbed into a real account (claimed_by_user_id), in which case the guest
  // identity is retired and the student continues as their signed-in self.
  // `claimed_by_user_id` tiene DOS usos, que se distinguen por `is_guest` del destino: (a) el invitado pasó a una CUENTA (el destino no
  // es invitado: la identidad de invitado se retira y devuelve null) y (b) la docente UNIÓ dos invitados (el destino es invitado y
  // sin reclamar: se sigue UN solo salto). Nunca se encadena más allá.
  // BS0b2: un invitado que la docente UNIÓ con otro («es la misma persona») queda reclamado por el invitado viejo, no por una
  // cuenta: la cookie del navegador nuevo sigue funcionando y entra como el invitado viejo (con todo lo que ya tenía).
  const rows = (await sql`
    SELECT g.id, g.name, g.claimed_by_user_id, s.id AS sucesor_id, s.name AS sucesor_name
    FROM users g
    LEFT JOIN users s ON s.id = g.claimed_by_user_id AND s.is_guest = true AND s.claimed_by_user_id IS NULL
    WHERE g.id = ${guestId} AND g.is_guest = true
    LIMIT 1
  `) as { id: string; name: string | null; claimed_by_user_id: string | null; sucesor_id?: string | null; sucesor_name?: string | null }[]

  const guest = rows[0]
  if (!guest) return null
  if (guest.claimed_by_user_id) {
    if (!guest.sucesor_id) return null
    return { id: guest.sucesor_id, role: 'ALUMNO', isGuest: true, displayName: guest.sucesor_name ?? 'Invitado', email: null }
  }

  return { id: guest.id, role: 'ALUMNO', isGuest: true, displayName: guest.name ?? 'Invitado', email: null }
})

/**
 * Viewer restricted to teachers. Re-reads the role from the DB because the JWT
 * caches it — a teacher who just switched roles shouldn't have to sign out.
 */
export const getTeacherViewer = cache(async (): Promise<Viewer | null> => {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return null

  const rows = (await sql`
    SELECT COALESCE(role, 'ALUMNO') AS role FROM users WHERE id = ${viewer.id} LIMIT 1
  `) as { role: string }[]

  return isDocente(rows[0]?.role) ? { ...viewer, role: 'DOCENTE' } : null
})

/**
 * Viewer restringido a la allowlist de `ADMIN_EMAILS`.
 *
 * A propósito NO es un rol nuevo: agregar 'ADMIN' a `UserRole` obligaría a
 * tocar el JWT, el onboarding, el middleware y cada chequeo de rol existente,
 * y todavía no hay ningún caso de uso más allá de mirar el gasto antes de
 * lanzar. Una variable de entorno alcanza y se migra a un rol de verdad el día
 * que haga falta, sin deshacer nada de esto.
 */
export async function getAdminViewer(): Promise<Viewer | null> {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return null

  return isAdminEmail(viewer.email) ? viewer : null
}
