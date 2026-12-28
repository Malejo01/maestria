import { createHmac } from 'node:crypto'
import { secretoDelServidor } from '@/lib/secreto-servidor'

/**
 * L40-f · La marca de una cuenta borrada: HMAC de su email con el secreto del servidor. Es la MISMA fórmula que
 * `marcaDeCuentaBorrada` de B (lib/consumo-de-cuentas-borradas-server.ts, 087): al juntar las ramas, B la importa de acá.
 */
export function marcaDeCuentaBorrada(email: string, secreto: string = secretoDelServidor()): string {
  return createHmac('sha256', secreto).update(`cuenta-borrada:${email.trim().toLowerCase()}`).digest('hex')
}
