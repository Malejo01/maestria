import { rutaNormalizada } from '@/lib/ruta-normalizada'

/**
 * CW2 · La pantalla donde una docente nueva (cuenta sin rol, sin bienvenida terminada) acepta la invitación a un instituto:
 * `/teacher/institucion/unirse/<token>`, un solo segmento de token y nada más. Pura y sin dependencias del servidor, para que
 * la use el `OnboardingGate` (cliente). La página decide por su cuenta quién puede sumarse; esto sólo evita taparla con la bienvenida.
 */
export function esLinkDeInvitacionDeInstituto(pathname: string): boolean {
  return /^\/teacher\/institucion\/unirse\/[^/]+\/?$/.test(rutaNormalizada(pathname))
}
