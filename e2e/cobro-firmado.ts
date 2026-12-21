import { createHmac } from 'node:crypto'
import { contenidoDelCobro, type CobroDelDiagnostico } from '../lib/cobro-del-diagnostico'
import { secretoBase } from '../lib/secreto-servidor'

/**
 * CS2 (C146) · Firma el cobro del diagnóstico igual que el servidor (`firmarCobro`, lib/cobro-del-diagnostico-server.ts):
 * HMAC-SHA256 sobre `contenidoDelCobro`, en base64url sin relleno (lib/firma.ts). Sin Playwright ni base: se prueba en vitest.
 *
 * El secreto entra por parámetro, se usa y no sale: lo único que devuelve es `{ emitidoEn, firma }`, que es lo que viaja
 * en la respuesta simulada. Nunca se imprime ni se escribe.
 */
export function firmarCobroConSecreto(secreto: string, userId: string, programId: number, emitidoEn: number = Date.now()): CobroDelDiagnostico {
  const firma = createHmac('sha256', secreto).update(contenidoDelCobro(userId, programId, emitidoEn)).digest('base64url')
  return { emitidoEn, firma }
}

/**
 * El secreto que usa :3100, a partir del texto de `.env.staging.local` (el mismo orden que el servidor: AUTH_SECRET, si no
 * NEXTAUTH_SECRET, si no el de respaldo de desarrollo). El mensaje de error no incluye el contenido del archivo.
 */
export function secretoDeStaging(textoDelEnv: string): string {
  const leer = (nombre: string) => textoDelEnv.match(new RegExp(`^${nombre}=(.*)$`, 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '')
  const secreto = secretoBase({ AUTH_SECRET: leer('AUTH_SECRET'), NEXTAUTH_SECRET: leer('NEXTAUTH_SECRET'), NODE_ENV: 'development' })
  if (!secreto) throw new Error('Falta AUTH_SECRET en .env.staging.local')
  return secreto
}
