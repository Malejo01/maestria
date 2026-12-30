import { copiarDeDondeVino } from '@/lib/de-donde-vino'

/**
 * L61-4 (M2) · El botón de /cursos: el alta de docente, como /profes, con `origen=cursos`. No es un canal (`origenDeLaUrl` lo
 * ignora): si la URL trae el canal de verdad (`meta`, `ig`…), manda ese.
 */
export function linkParaElCurso(params: URLSearchParams | null | undefined): string {
  const destino = new URLSearchParams({ rol: 'docente', callbackUrl: '/teacher', origen: 'cursos' })
  copiarDeDondeVino(params, destino)
  return `/sign-in?${destino.toString()}`
}
