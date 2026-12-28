/**
 * La raíz que necesita turbopack cuando `next dev` corre sobre un worktree: su `node_modules` es una
 * junction a la carpeta principal y turbopack no sigue enlaces que salgan de su raíz.
 * La usa scripts/dev-staging.mjs para definir `MAESTRIA_TURBOPACK_ROOT`, que lee next.config.mjs.
 */
import { execFileSync } from 'node:child_process'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Opciones de `next dev` cuyo valor va en el argumento siguiente. */
const CON_VALOR = new Set([
  '-p',
  '--port',
  '-H',
  '--hostname',
  '--experimental-https-key',
  '--experimental-https-cert',
  '--experimental-https-ca',
  '--experimental-upload-trace',
])

/** La carpeta sobre la que va a correr `next dev`: el argumento posicional o la actual. */
export function carpetaPedida(argumentos, actual) {
  const posicional = argumentos.find((a, i) => !a.startsWith('-') && !CON_VALOR.has(argumentos[i - 1]))
  return resolve(actual, posicional ?? '.')
}

/** La carpeta principal del repo, también si este script es la copia de un worktree. */
export function carpetaPrincipal() {
  const aqui = dirname(fileURLToPath(import.meta.url))
  try {
    const comun = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: aqui, encoding: 'utf8' })
    return dirname(resolve(aqui, comun.trim()))
  } catch {
    return null
  }
}

/**
 * El valor para `MAESTRIA_TURBOPACK_ROOT`, o `null` si no hay que definirla.
 * @param {{ carpeta: string, principal: string | null, yaDefinida?: string }} datos
 */
export function raizTurbopack({ carpeta, principal, yaDefinida }) {
  // `relative` da '' para la misma carpeta, y en Windows sin distinguir mayúsculas.
  if (yaDefinida || !principal || relative(principal, carpeta) === '') return null
  return principal.replace(/\\/g, '/')
}
