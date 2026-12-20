/**
 * CO5 · Dónde dejan sus capturas los e2e.
 *
 * Por defecto, en `test-results/capturas/<nombre>` (ignorada por git). Solo con `CAPTURAS_VERSIONADAS=1`
 * van a `docs/capturas/<nombre>`, que es lo que se commitea a propósito (por ejemplo, BV7).
 * Ningún spec escribe `docs/capturas` a mano: lo impide `tests/capturas-fuera-de-docs.test.ts`.
 */
export function carpetaDeCapturas(nombre: string, entorno: Record<string, string | undefined> = process.env): string {
  const limpio = nombre.replace(/^\/+/, '')
  return entorno.CAPTURAS_VERSIONADAS === '1' ? `docs/capturas/${limpio}` : `test-results/capturas/${limpio}`
}
