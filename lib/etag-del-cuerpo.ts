import { createHash } from 'node:crypto'

/** La huella del cuerpo: si nada cambió, es la misma y el navegador recibe 304. */
export function etagDe(cuerpo: string): string {
  return `"${createHash('sha1').update(cuerpo).digest('base64url')}"`
}
