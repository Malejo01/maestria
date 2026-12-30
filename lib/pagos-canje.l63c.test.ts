import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * L63-5 (§29, punto 0) · Borrar la cuenta y volver no deja canjear de nuevo el código del 100 %. En la cuenta nueva no hay filas en
 * `pagos`; la 088 deja el uso del código con `canjeado_antes`.
 */
const { sqlMock, buscarCodigo, reservarUso, liberarUso, acreditarPaseHasta } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  buscarCodigo: vi.fn(),
  reservarUso: vi.fn(),
  liberarUso: vi.fn(),
  acreditarPaseHasta: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/codigos-descuento-server', () => ({ buscarCodigo, reservarUso, liberarUso, registrarUso: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ acreditarPase: vi.fn(), acreditarPaseHasta, materiaParaElPase: vi.fn(async () => null) }))
vi.mock('@/lib/planes-server', () => ({ acreditarPlan: vi.fn(), marcarFundadora: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ premiarReferidos: vi.fn(), validarCodigoDeReferido: vi.fn(async () => null) }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { iniciarCheckout, resumenDelPago } from './pagos-server'
import { PAGAR } from './textos'

const CODIGO = { id: 9, codigo: 'INSTITUTO-27', porcentaje: 100, aplica: 'pase_alumno', forma: 'pase', meses: null, usosMaximos: 50, usosHechos: 0, venceEl: null, fundadora: false, activo: true, nota: null }
const PEDIDO = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as const
const pedir = () => iniciarCheckout({ userId: 'volvio', email: null, pedido: PEDIDO, textoDelCodigo: 'INSTITUTO-27', urlBase: 'http://localhost:3000', materia: 'Didáctica' })

/** Lo que hay en la base: la marca del uso del código (null: la columna no existe o no está marcada). */
let marcado: boolean | null
let lecturas: { q: string; v: unknown[] }[]
beforeEach(() => {
  vi.clearAllMocks()
  marcado = null
  lecturas = []
  vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '6000')
  // Con cómo cobrar: se puede escribir para sacar el pase.
  vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '5493511234567')
  buscarCodigo.mockResolvedValue({ codigo: CODIGO, primerUsoDeLaPersona: null })
  // La cuenta nueva ya tiene la fila del uso (la repone la 088 al volver), o la crea acá.
  reservarUso.mockImplementation(async () => (marcado ? 'ya_estaba' : 'nuevo'))
  acreditarPaseHasta.mockResolvedValue(true)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('INSERT INTO pagos')) return [{ id: 77, user_id: 'volvio', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 0, codigo_id: 9, detalle: {} }]
    if (q.includes("detalle ->> 'canje'")) {
      lecturas.push({ q, v })
      return marcado && q.includes('canjeado_antes') ? [{ id: 0, materia: null }] : []
    }
    return []
  })
})
afterEach(() => vi.unstubAllEnvs())

describe('L63-5 · el código del 100 % ya canjeado con una cuenta borrada', () => {
  it('el resumen no ofrece el canje, lo dice sin prometer un pase y deja el precio para sacarlo', async () => {
    marcado = true
    const r = await resumenDelPago('volvio', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(false)
    expect(r.codigo).toEqual({ texto: 'INSTITUTO-27', ok: false, motivo: 'Ya usaste este código antes. Si querés seguir, podés sacar el pase.' })
    // Sin el descuento del código: si no, el total quedaría en $0 con el botón de pagar apagado.
    expect(r.cobro?.monto).toBe(6000)
  })

  it('sin cómo cobrar, no invita a sacar el pase', async () => {
    marcado = true
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    expect((await resumenDelPago('volvio', PEDIDO, 'INSTITUTO-27', 'Didáctica')).codigo).toMatchObject({ motivo: 'Ya usaste este código antes.' })
    expect(await pedir()).toEqual({ ok: false, error: 'Ya usaste este código antes.' })
  })

  it('canjear tampoco: ni fila de pago ni pase', async () => {
    marcado = true
    expect(await pedir()).toEqual({ ok: false, error: PAGAR.canje.yaUsadoAntes })
    expect(acreditarPaseHasta).not.toHaveBeenCalled()
    expect(sqlMock.mock.calls.some(([p]) => (p as string[]).join('?').includes('INSERT INTO pagos'))).toBe(false)
    // El uso repuesto no se libera: si se borrara, volvería a canjear.
    expect(liberarUso).not.toHaveBeenCalled()
  })

  it('la marca se lee del uso de esta persona y este código, y anda sin la columna', async () => {
    await resumenDelPago('volvio', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(lecturas).toHaveLength(1)
    expect(lecturas[0].q).toMatch(/FROM codigos_descuento_usos u/)
    expect(lecturas[0].q).toMatch(/to_jsonb\(u\) ->> 'canjeado_antes'/)
    expect(lecturas[0].v).toEqual(['volvio', 9, 'volvio', 9])
  })

  it('sin la marca (o sin la 088) se canjea como siempre', async () => {
    expect(await pedir()).toEqual({ ok: true, url: '/autodidacta/57', pagoId: 77, canje: true })
  })
})
