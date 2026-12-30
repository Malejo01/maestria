import { copiarDeDondeVino } from '@/lib/de-donde-vino'

/**
 * L61-3 (M2) · El botón de /institutos cuando no hay número de WhatsApp: el alta de docente, con `origen=institutos`. No es un
 * canal (`origenDeLaUrl` lo ignora): si la URL trae el canal de verdad, manda ese.
 */
export function linkParaElInstituto(params: URLSearchParams | null | undefined): string {
  const destino = new URLSearchParams({ rol: 'docente', callbackUrl: '/teacher', origen: 'institutos' })
  copiarDeDondeVino(params, destino)
  return `/sign-in?${destino.toString()}`
}
