/** Un id de ruta válido es un entero positivo escrito solo con dígitos ("abc", "1.5", "-3" o "0" no lo son). */
export function idPositivoDeRuta(valor: string): number | null {
  if (!/^\d+$/.test(valor)) return null
  const n = Number(valor)
  return esIdDeLaBase(n) ? n : null
}

/**
 * LS298 · Los ids de la base son int4: uno más grande no puede existir, y mandarlo a una consulta da un error de
 * Postgres («out of range for type integer») que la ruta devolvía como 500. Se corta antes: 400 o 404.
 */
export const ID_MAXIMO_DE_LA_BASE = 2_147_483_647

/** Un entero positivo que entra en un int4. Lo usan las rutas en vez de `Number.isInteger(n) && n > 0`. */
export function esIdDeLaBase(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= ID_MAXIMO_DE_LA_BASE
}
