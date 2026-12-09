/**
 * Guest sessions for students who join an aula without a Google account.
 *
 * A guest is a real row in `users` (is_guest = true, email NULL) so every
 * existing foreign key — quiz_attempts, topic_mastery, student tips — keeps
 * working with zero special-casing. What identifies them across requests is
 * this cookie: the user id plus an HMAC of it, signed with AUTH_SECRET.
 *
 * Web Crypto (not node:crypto) so the same helpers work in Route Handlers and,
 * if needed later, in edge middleware.
 */
import { firmar, verificar } from '@/lib/firma'

const GUEST_COOKIE_NAME = 'maestria_guest'

/** Six months — long enough that a student's term doesn't outlive their session. */
const GUEST_COOKIE_MAX_AGE = 60 * 60 * 24 * 180

export { GUEST_COOKIE_NAME, GUEST_COOKIE_MAX_AGE }

export function newGuestId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `guest_${hex}`
}

export async function signGuestToken(guestId: string): Promise<string> {
  return `${guestId}.${await firmar(guestId)}`
}

/** Returns the guest id when the signature checks out, null otherwise. */
export async function verifyGuestToken(token: string | undefined | null): Promise<string | null> {
  if (!token) return null

  const separator = token.lastIndexOf('.')
  if (separator <= 0) return null

  const guestId = token.slice(0, separator)
  const signature = token.slice(separator + 1)
  if (!guestId.startsWith('guest_')) return null

  return (await verificar(guestId, signature)) ? guestId : null
}

export function guestCookieOptions(maxAge: number = GUEST_COOKIE_MAX_AGE) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  }
}
