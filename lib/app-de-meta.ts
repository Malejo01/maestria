/**
 * L60-7 · El navegador interno de Instagram, Facebook y TikTok. Ahí Google rechaza el ingreso (`disallowed_useragent`), y es donde
 * cae quien toca el anuncio. Se reconoce por las marcas que esas apps suman al user agent.
 */
export function enAppDeMeta(userAgent: string | null | undefined): boolean {
  // TikTok (musical_ly, trill, BytedanceWebview) también cuenta; WhatsApp no: abre el navegador del sistema.
  return /FBAN|FBAV|Instagram|musical_ly|BytedanceWebview|trill_/.test(userAgent ?? '')
}

/** L60-7b · Cómo ofrecer el ingreso: `null` afuera de esas apps (nada cambia); adentro, según haya ingreso por email o no. */
export type IngresoEnApp = 'con-email' | 'sin-email' | null

/** El ingreso de alumno que vuelve a `callbackUrl`: ahí el email va primero y Google queda como alternativa. */
export function linkAlIngreso(callbackUrl: string): string {
  return `/sign-in?rol=alumno&callbackUrl=${encodeURIComponent(callbackUrl)}`
}
