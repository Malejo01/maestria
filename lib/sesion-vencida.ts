/**
 * BJ5: el aviso global de «Tu sesión venció». Quien detecta el 401
 * `sesion_vencida` (pedirJson) dispara este evento en `window`; el componente
 * `AvisoSesionVencida`, montado una vez en el marco de la app, lo escucha.
 */
export const EVENTO_SESION_VENCIDA = 'maestria:sesion-vencida'
export const CODIGO_SESION_VENCIDA = 'sesion_vencida'

export function avisarSesionVencida(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA))
}

/** Adónde vuelve a entrar quien perdió la sesión: la cuenta, al ingreso; el invitado, a donde entra con su nombre. */
export function destinoParaVolverAEntrar(esInvitado: boolean, rutaActual: string): string {
  if (esInvitado) return '/aula'
  return `/sign-in?callbackUrl=${encodeURIComponent(rutaActual)}`
}
