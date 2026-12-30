/**
 * L60-7 · El navegador interno de Instagram y Facebook. Ahí Google rechaza el ingreso (`disallowed_useragent`), y es donde
 * cae quien toca el anuncio. Se reconoce por las marcas que esas apps suman al user agent.
 */
export function enAppDeMeta(userAgent: string | null | undefined): boolean {
  return /FBAN|FBAV|Instagram/.test(userAgent ?? '')
}
