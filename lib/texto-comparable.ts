/**
 * LS335 · Las dos formas de «el mismo texto» que estaban copiadas en una docena de archivos de lib/ y app/api/.
 * Se quitan las marcas combinantes (U+0300 a U+036F) tras descomponer en NFD.
 */

/** Sin tildes y en minúscula; los espacios quedan como están. */
export function sinTildesEnMinuscula(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Sin tildes ni mayúsculas, con los espacios juntos y sin los de los bordes: para comparar texto. */
export function sinTildesYEspacios(t: string): string {
  return sinTildesEnMinuscula(t).replace(/\s+/g, ' ').trim()
}
