/**
 * AL0 · El secreto con que el servidor firma veredictos y siembra los
 * barajados. Es el mismo AUTH_SECRET que usa la cookie del invitado. En
 * producción, sin secreto se corta: una clave escrita en el código no es secreta.
 */
export function secretoDelServidor(): string {
  const secreto = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (secreto) return secreto
  if (process.env.NODE_ENV === 'production') throw new Error('Falta AUTH_SECRET: no se puede firmar ni barajar sin un secreto del servidor.')
  return 'maestria-fallback-secret-key-2026'
}

/**
 * LS285 · El `secret` de Auth.js. Igual que arriba, pero sin lanzar al importar (el build no tiene por qué tener la
 * variable): en producción sin secreto devuelve undefined y Auth.js corta cada pedido con MissingSecret, en vez de
 * firmar sesiones con una clave que está escrita en el repositorio.
 */
export function secretoDeAuth(): string | undefined {
  const secreto = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET
  if (secreto) return secreto
  return process.env.NODE_ENV === 'production' ? undefined : 'maestria-fallback-secret-key-2026'
}
