/**
 * LS171 · Qué aviso de estado muestra /cuenta/avisos arriba de los interruptores. Uno solo, nunca dos seguidos:
 * con los mails apagados y el email sin verificar, el aviso de «Por ahora no mandamos mails» lleva también lo del email.
 */
export type AvisoDeLaCuenta = 'no-disponible' | 'apagados' | 'apagados-y-sin-verificar' | 'sin-verificar' | null

export function avisoDeLaCuenta(p: { conMigracion: boolean; enviando: boolean; verificado: boolean }): AvisoDeLaCuenta {
  if (!p.conMigracion) return 'no-disponible'
  if (!p.enviando && !p.verificado) return 'apagados-y-sin-verificar'
  if (!p.enviando) return 'apagados'
  if (!p.verificado) return 'sin-verificar'
  return null
}
