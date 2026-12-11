/**
 * AL0 · El secreto con que el servidor firma veredictos y siembra los
 * barajados. Es el mismo AUTH_SECRET que usa la cookie del invitado. En
 * producción, sin secreto se corta: una clave escrita en el código no es secreta.
 */
export const SECRETO_DE_RESPALDO = 'maestria-fallback-secret-key-2026'

type Entorno = Record<string, string | undefined>

/**
 * LS285b · LA lectura del secreto: AUTH_SECRET o, si no, NEXTAUTH_SECRET. Con `||`: una variable vacía no cuenta como
 * secreto (con `??` un `AUTH_SECRET=""` se leía como secreto vacío y las lecturas se comportaban distinto). Fuera de
 * producción cae al respaldo de desarrollo; en producción, undefined. Las demás lecturas parten de acá.
 */
export function secretoBase(env: Entorno = process.env): string | undefined {
  const secreto = env.AUTH_SECRET || env.NEXTAUTH_SECRET
  if (secreto) return secreto
  return env.NODE_ENV === 'production' ? undefined : SECRETO_DE_RESPALDO
}

/** Igual que `secretoBase`, pero en producción sin secreto lanza con `motivo`. */
export function secretoOCorta(motivo: string, env: Entorno = process.env): string {
  const secreto = secretoBase(env)
  if (secreto === undefined) throw new Error(`Falta AUTH_SECRET: ${motivo}`)
  return secreto
}

export function secretoDelServidor(env: Entorno = process.env): string {
  return secretoOCorta('no se puede firmar ni barajar sin un secreto del servidor.', env)
}

/**
 * LS285 · El `secret` de Auth.js. Igual que arriba, pero sin lanzar al importar (el build no tiene por qué tener la
 * variable): en producción sin secreto devuelve undefined y Auth.js corta cada pedido con MissingSecret, en vez de
 * firmar sesiones con una clave que está escrita en el repositorio.
 */
export function secretoDeAuth(env: Entorno = process.env): string | undefined {
  return secretoBase(env)
}
