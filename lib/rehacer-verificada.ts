/**
 * LS3 · «Rehacer» una pregunta pasa por el verificador de claves.
 *
 * Genera una, la verifica; si la clave sale `mal`, un segundo intento; si vuelve a salir `mal`,
 * no se entrega una clave dudosa. Si el verificador no responde (`sin_verificar`), la pregunta
 * sale igual, marcada. Sin verificador (válvula `ninguno`) sale sin marca, como antes.
 * Sin red: la generación y la verificación se inyectan.
 */
import type { ResultadoDeVerificacion } from '@/lib/verificar-pregunta'

export type ResultadoDeRehacer<Q> =
  | { tipo: 'ok'; pregunta: Q; sinVerificar: boolean }
  | { tipo: 'clave_dudosa' }
  | { tipo: 'sin_pregunta'; mensaje: string }

export async function rehacerVerificada<Q>(opciones: {
  generar: () => Promise<{ ok: true; pregunta: Q } | { ok: false; mensaje: string }>
  /** Sin esto no se verifica (válvula apagada o sin modelo). */
  verificar: ((pregunta: Q) => Promise<ResultadoDeVerificacion>) | null
  intentos?: number
}): Promise<ResultadoDeRehacer<Q>> {
  const intentos = opciones.intentos ?? 2
  for (let i = 0; i < intentos; i++) {
    const g = await opciones.generar()
    if (!g.ok) return { tipo: 'sin_pregunta', mensaje: g.mensaje }
    if (!opciones.verificar) return { tipo: 'ok', pregunta: g.pregunta, sinVerificar: false }
    const v = await opciones.verificar(g.pregunta)
    if (v.estado === 'mal') continue
    return { tipo: 'ok', pregunta: g.pregunta, sinVerificar: v.estado === 'sin_verificar' }
  }
  return { tipo: 'clave_dudosa' }
}
