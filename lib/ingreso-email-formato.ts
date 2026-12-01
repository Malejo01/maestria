/** Lo del ingreso con email que también usa el navegador (sin `node:crypto`). */
import { z } from 'zod'

export const EMAIL_PROVIDER_ID = 'email-codigo'
export const LARGO_DEL_CODIGO = 6

export const esquemaDelPedido = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
})

export function normalizarEmail(valor: unknown): string | null {
  const r = esquemaDelPedido.safeParse({ email: valor })
  return r.success ? r.data.email : null
}

/** Acepta "123 456" o "123-456": devuelve los 6 dígitos o null. */
export function normalizarCodigo(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const limpio = valor.replace(/[\s-]/g, '')
  return /^[0-9]{6}$/.test(limpio) ? limpio : null
}
