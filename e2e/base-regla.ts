/**
 * CJ1 · La dirección de los e2e se pide siempre, explícita.
 *
 * No hay valor por defecto: un `npx playwright test` sin `E2E_BASE` corta acá, antes de
 * abrir un navegador o levantar un servidor. :3000 solo se usa si lo escribís a mano
 * (`E2E_BASE=http://localhost:3000`), y es el único caso en que la configuración levanta
 * `npm run dev:staging`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/<spec>.spec.ts
 */
export const MENSAJE_FALTA_BASE =
  'Falta E2E_BASE: indicá la dirección del servidor, por ejemplo E2E_BASE=http://localhost:3100 para `loop6`; ' +
  ':3000 solo si lo escribís vos (E2E_BASE=http://localhost:3000). No hay valor por defecto.'

/** La única dirección contra la que la configuración levanta `npm run dev:staging`. */
export const BASE_QUE_LEVANTA_SERVIDOR = 'http://localhost:3000'

export function baseExplicita(entorno: Record<string, string | undefined> = process.env): string {
  const valor = entorno.E2E_BASE?.trim()
  if (!valor) throw new Error(MENSAJE_FALTA_BASE)
  return valor.replace(/\/+$/, '')
}

/** `true` solo si :3000 está escrito a mano en `E2E_BASE`. */
export function levantaServidor(base: string): boolean {
  return base.replace(/\/+$/, '') === BASE_QUE_LEVANTA_SERVIDOR
}
