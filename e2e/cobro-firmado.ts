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
 * NEXTAUTH_SECRET); sin ninguno de los dos falla en vez de caer al de respaldo. El mensaje de error no incluye el contenido del archivo.
 */
export function secretoDeStaging(textoDelEnv: string): string {
  // Acepta `export NOMBRE=…`, comillas y un comentario al final (` # …`) fuera de las comillas.
  const leer = (nombre: string) => {
    const valor = textoDelEnv.match(new RegExp(`^\\s*(?:export\\s+)?${nombre}\\s*=\\s*(.*)$`, 'm'))?.[1]?.trim()
    if (!valor) return undefined
    const entreComillas = valor.match(/^(["'])(.*)\1(?:\s+#.*)?$/)
    return (entreComillas ? entreComillas[2] : valor.replace(/\s+#.*$/, '')).trim() || undefined
  }
  const AUTH_SECRET = leer('AUTH_SECRET'), NEXTAUTH_SECRET = leer('NEXTAUTH_SECRET')
  // Sin ninguno de los dos no se cae al de respaldo: :3100 podría estar usando otro y el cobro fallaría con un 400 mudo.
  if (!AUTH_SECRET && !NEXTAUTH_SECRET) throw new Error('Falta AUTH_SECRET (o NEXTAUTH_SECRET) en .env.staging.local')
  return secretoBase({ AUTH_SECRET, NEXTAUTH_SECRET, NODE_ENV: 'development' }) as string // con uno de los dos, nunca undefined
}
