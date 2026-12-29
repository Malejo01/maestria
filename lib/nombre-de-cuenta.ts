import { leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import { DATOS_DE_LA_CUENTA as T } from '@/lib/textos'

export const NOMBRE_MINIMO = 2
export const NOMBRE_MAXIMO = 80

/** EQE2.2 · El nombre que se guarda en la cuenta: sin controles, sin espacios de más y de 2 a 80 caracteres. */
export function leerNombreDeCuenta(valor: unknown): { ok: true; nombre: string } | { ok: false; error: string } {
  const junto = typeof valor === 'string' ? valor.replace(/ {2,}/g, ' ') : valor
  const leido = leerCampo(junto, { max: NOMBRE_MAXIMO, obligatorio: true })
  if (!leido.ok) return { ok: false, error: mensajeDeCampo(leido.motivo, NOMBRE_MAXIMO) }
  if (leido.valor.length < NOMBRE_MINIMO) return { ok: false, error: T.corto(NOMBRE_MINIMO) }
  return { ok: true, nombre: leido.valor }
}
