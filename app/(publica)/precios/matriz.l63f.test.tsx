// @vitest-environment jsdom
/**
 * L63 (ux83) · La matriz de /precios y /precios/pagar por forma de cobro, con y sin sesión: nunca se promete un pago que no hay y
 * siempre hay una vuelta. El resumen lo arma el servidor de verdad (`resumenDelPago`), sin base. Montos y enlaces ficticios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

const m = vi.hoisted(() => ({ docente: false, pedirJson: vi.fn() }))
const DOCENTE = { id: 'd1', role: 'DOCENTE', isGuest: false, email: 'd@x.test' }
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => (m.docente ? DOCENTE : null), getTeacherViewer: async () => (m.docente ? DOCENTE : null) }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: async () => ({ estado: 'gratis', tipo: 'particular', modalidad: 'particular' }), acreditarPlan: vi.fn(), marcarFundadora: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ codigoSugerido: async () => null, premiarReferidos: vi.fn(), validarCodigoDeReferido: async () => null }))
vi.mock('@/lib/autodidacta-server', () => ({ materiaParaElPase: async () => ({ fechaExamen: null }), acreditarPase: vi.fn(), acreditarPaseDelInstituto: vi.fn(), acreditarPaseHasta: vi.fn(), esDelPilotoGratis: async () => false, pasesVigentes: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: async () => [] }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: m.pedirJson }))

import PreciosPage from './page'
import PagarPage from './pagar/page'
import { resumenDelPago } from '@/lib/pagos-server'
import { leerPedido } from '@/lib/pagos'
import { PAGAR as T } from '@/lib/textos'

const WA = { MAESTRIA_WHATSAPP_CONTACTO: '5491100000000' }
const LINKS = { MAESTRIA_LINK_MENSUAL_1: 'https://mpago.test/mes', MAESTRIA_LINK_PASE_1: 'https://mpago.test/pase' }
const CHECKOUT = { MERCADOPAGO_ACCESS_TOKEN: 'TEST-falso' }
const MENSUAL = { MAESTRIA_PRECIO_MENSUAL_BLOQUE: '20000' }
const PASE = { MAESTRIA_PRECIO_PASE_BLOQUE: '50000' }
const TOPE = { MAESTRIA_PRECIO_MENSUAL_TOPE: '90000', MAESTRIA_PRECIO_PASE_TOPE: '200000' }
const RESTO = { MAESTRIA_PRECIO_AULA_CURSO: '6000', MAESTRIA_PRECIO_PASE_ALUMNO: '4500' }
const VACIAS = [WA, LINKS, CHECKOUT, MENSUAL, PASE, TOPE, RESTO].flatMap(Object.keys)

const PEDIDOS = {
  M1: { plan: 'particular', forma: 'mensual', cantidad: '1' },
  P1: { plan: 'particular', forma: 'pase', cantidad: '1' },
  M3: { plan: 'particular', forma: 'mensual', cantidad: '3' },
  MT: { plan: 'particular', forma: 'mensual', cantidad: '5' },
  PT: { plan: 'particular', forma: 'pase', cantidad: '5' },
  AU: { plan: 'aula', forma: 'mensual', cantidad: '1' },
  AL: { plan: 'pase_alumno', forma: 'pase', cantidad: '1', materia: '3' },
} as const
type Id = keyof typeof PEDIDOS
/** C: checkout · L: link fijo · W: WhatsApp · F: hay precio y ninguna forma de pagar · N: sin precio (no está a la venta). */
type Estado = 'C' | 'L' | 'W' | 'F' | 'N'
const IDS = Object.keys(PEDIDOS) as Id[]
const fila = (estados: string) => Object.fromEntries(IDS.map((id, i) => [id, estados.split(' ')[i] as Estado])) as Record<Id, Estado>

//                                                                    M1 P1 M3 MT PT AU AL
const CASOS: [string, Record<string, string>, Record<Id, Estado>][] = [
  ['solo WhatsApp', { ...WA, ...MENSUAL, ...RESTO }, fila('W N W N N W W')],
  ['link fijo', { ...LINKS, ...MENSUAL, ...PASE, ...RESTO }, fila('L L F N N F F')],
  ['checkout', { ...CHECKOUT, ...MENSUAL, ...PASE, ...RESTO }, fila('C C C N N C C')],
  ['sin ninguna forma', { ...MENSUAL, ...RESTO }, fila('F N F N N F F')],
  ['sin mensual, WhatsApp', { ...WA, ...PASE, ...RESTO }, fila('N W N N N W W')],
  ['sin mensual, link', { ...LINKS, ...PASE, ...RESTO }, fila('N L N N N F F')],
  ['sin mensual, checkout', { ...CHECKOUT, ...PASE, ...RESTO }, fila('N C N N N C C')],
  ['pase y tope, WhatsApp', { ...WA, ...MENSUAL, ...PASE, ...TOPE, ...RESTO }, fila('W W W W W W W')],
  ['pase y tope, link', { ...LINKS, ...MENSUAL, ...PASE, ...TOPE, ...RESTO }, fila('L L F F F F F')],
  ['pase y tope, checkout', { ...CHECKOUT, ...MENSUAL, ...PASE, ...TOPE, ...RESTO }, fila('C C C C C C C')],
  ['pase y tope, sin forma', { ...MENSUAL, ...PASE, ...TOPE, ...RESTO }, fila('F F F F F F F')],
]

const SE_PAGA: Estado[] = ['C', 'L', 'W']
const poner = (env: Record<string, string>) => {
  for (const clave of VACIAS) vi.stubEnv(clave, env[clave] ?? '')
}
const enlaces = (c: HTMLElement) => [...c.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '')
const volverAPrecios = () => screen.queryAllByRole('link', { name: T.gracias.volverAPrecios })

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe.each(CASOS)('%s', (_nombre, env, esperado) => {
  it.each([['sin sesión', false], ['con sesión de docente', true]])('/precios %s: solo enlaza lo que se puede pagar', async (_s, docente) => {
    poner(env)
    m.docente = docente
    const { container } = render(await PreciosPage({ searchParams: Promise.resolve({ camino: 'aula' }) }))
    const enlazados = enlaces(container)
      .filter((h) => h.startsWith('/precios/pagar'))
      .map((h) => leerPedido(Object.fromEntries(new URL(h, 'http://x').searchParams))!)
      .map((p) => `${p.plan}|${p.forma}|${p.cantidad}`)
    const deben = IDS.filter((id) => id !== 'AL' && SE_PAGA.includes(esperado[id])).map((id) => `${PEDIDOS[id].plan}|${PEDIDOS[id].forma}|${PEDIDOS[id].cantidad}`)
    // Los bloques que no están en la matriz (2, 4 y el pase de 3) siguen la misma regla que M3.
    const enLaMatriz = new Set(IDS.map((id) => `${PEDIDOS[id].plan}|${PEDIDOS[id].forma}|${PEDIDOS[id].cantidad}`))
    expect([...new Set(enlazados)].filter((p) => enLaMatriz.has(p)).sort()).toEqual(deben.sort())
  })

  it.each(IDS)('pagar sin sesión, %s', async (id) => {
    poner(env)
    m.docente = false
    const { container } = render(await PagarPage({ searchParams: Promise.resolve({ ...PEDIDOS[id] }) }))
    expect(volverAPrecios()).toHaveLength(1)
    const ingreso = enlaces(container).filter((h) => h.startsWith('/sign-in'))
    const e = esperado[id]
    // Se pide entrar solo si adentro hay algo: un pago, o (sin precio) a quién escribirle.
    const hayAlgo = SE_PAGA.includes(e) || (e === 'N' && Boolean(env.MAESTRIA_WHATSAPP_CONTACTO))
    expect(ingreso).toHaveLength(hayAlgo ? 1 : 0)
    if (hayAlgo) expect(decodeURIComponent(ingreso[0])).toContain(`plan=${PEDIDOS[id].plan}`)
  })

  it.each(IDS)('pagar con sesión, %s', async (id) => {
    poner(env)
    m.docente = true
    m.pedirJson.mockImplementation(async (_url: string, o: { body: string }) => ({ data: await resumenDelPago('d1', leerPedido(JSON.parse(o.body))!, JSON.parse(o.body).codigo) }))
    const { container } = render(await PagarPage({ searchParams: Promise.resolve({ ...PEDIDOS[id] }) }))
    const e = esperado[id]
    const checkout = () => screen.queryByRole('button', { name: T.pagarConMercadoPago })
    const externos = () => enlaces(container).filter((h) => h.startsWith('http'))
    await waitFor(() => expect(container.querySelector('[data-resumen-de-pago]')!.textContent).toMatch(e === 'N' ? /todavía no está a la venta/ : /Total/))
    expect(Boolean(checkout())).toBe(e === 'C')
    // El pase de alumno pide la declaración antes de soltar el enlace: queda el botón apagado.
    const conDeclaracion = id === 'AL' && e !== 'F'
    if (e === 'L') expect(externos()).toEqual([env[PEDIDOS[id].forma === 'mensual' ? 'MAESTRIA_LINK_MENSUAL_1' : 'MAESTRIA_LINK_PASE_1']])
    if (e === 'W' && !conDeclaracion) expect(externos()).toEqual([expect.stringContaining('wa.me/')])
    if (e === 'W' && conDeclaracion) expect(screen.getByRole('button', { name: T.escribile })).toHaveProperty('disabled', true)
    if (e === 'F' || e === 'C') expect(externos()).toEqual([])
    if (e === 'N') expect(externos()).toEqual(env.MAESTRIA_WHATSAPP_CONTACTO ? [expect.stringContaining('wa.me/')] : [])
    // Sin nada que apretar para pagar o escribir, hay una vuelta.
    if (e === 'F' || (e === 'N' && !env.MAESTRIA_WHATSAPP_CONTACTO)) expect(enlaces(container)).toContain(id === 'AL' ? '/autodidacta/3' : '/precios')
  })
})
