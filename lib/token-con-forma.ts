/** LS335 · Un token de link con la forma que se genera (43 caracteres base64url). Lo demás ni se busca. Lo usaban igual el informe a la familia y las invitaciones. */
export function tokenConForma(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
}
