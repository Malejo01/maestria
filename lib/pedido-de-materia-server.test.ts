import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), reservar: vi.fn(), cerrar: vi.fn(), tiene054: vi.fn(), acepta: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: vi.fn() }))
vi.mock('@/lib/email/enviar-server', () => ({ produccionRealAhora: async () => false }))
vi.mock('@/lib/email/preferencias-server', () => ({ tieneLa054: m.tiene054 }))
vi.mock('@/lib/email/registro-server', () => ({ reservarEnvio: m.reservar, cerrarEnvio: m.cerrar }))
vi.mock('@/lib/email/tipos-server', () => ({ elCheckAceptaElTipo: m.acepta }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/programas-compartidos-lectura-server', () => ({ DEPENDENCIAS_REALES_DE_LECTURA: {}, leerArchivoDePrograma: vi.fn() }))

import { armarMarca } from '@/lib/pedido-de-materia'
import { avisarDelPedido, contarPedidosDelDia, crearBorradorDelPedido, topeSuperado } from '@/lib/pedido-de-materia-server'

const marca = armarMarca({ nombre: 'Lengua', anio: 2, carrera: '', email: null, avisame: false }, 'guest_1', new Date('2026-12-21T15:00:00Z'))
const ENV = { MAESTRIA_MAILS_ACTIVOS: '1', AUTH_RESEND_KEY: 'k', AUTH_EMAIL_FROM: 'MaestrIA <a@b.co>', ADMIN_EMAILS: 'admin@ejemplo.com, otra@ejemplo.com' }

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.tiene054.mockResolvedValue(true)
  m.acepta.mockResolvedValue(true)
})

describe('topes', () => {
  it('3 por invitado y 10 por instituto', () => {
    expect(topeSuperado({ delInstituto: 2, delInvitado: 2 })).toBeNull()
    expect(topeSuperado({ delInstituto: 3, delInvitado: 3 })).toBe('invitado')
    expect(topeSuperado({ delInstituto: 10, delInvitado: 0 })).toBe('instituto')
  })
  it('cuenta sobre los borradores guardados; sin la 071 o la 074, null', async () => {
    m.sql.mockResolvedValueOnce([{ instituto: 4, invitado: 2 }])
    expect(await contarPedidosDelDia(1, 'g')).toEqual({ delInstituto: 4, delInvitado: 2 })
    const q = (m.sql.mock.calls[0][0] as TemplateStringsArray).join('?')
    expect(q).toMatch(/'invitadoId' = /) // antes de publicar
    expect(q).toMatch(/'invitadoHash' = md5\(/) // DA1 · después de publicar
    m.sql.mockRejectedValueOnce({ code: '42703' })
    expect(await contarPedidosDelDia(1, 'g')).toBeNull()
  })
})

describe('crearBorradorDelPedido', () => {
  it('guarda la marca en el perfil y asigna el instituto, como borrador', async () => {
    m.sql.mockResolvedValueOnce([{ id: 9 }])
    const r = await crearBorradorDelPedido({ institucionId: 3, unidades: [], perfil: { area: 'lengua' }, marca, archivoNombre: 'p.pdf', creadoPor: 'portal:x' })
    expect(r).toEqual({ id: 9 })
    const valores = m.sql.mock.calls[0].slice(1)
    expect(valores).toContain(3)
    expect(JSON.parse(valores.find((v: unknown) => typeof v === 'string' && v.includes('pedidoDeAlumno')) as string).pedidoDeAlumno.invitadoId).toBe('guest_1')
    expect(String(m.sql.mock.calls[0][0].join('?'))).toContain("'borrador'")
  })
})

describe('avisarDelPedido', () => {
  const datos = { programaId: 9, instituto: 'Instituto Demo', marca }
  it('apagado sin MAESTRIA_MAILS_ACTIVOS: no manda', async () => {
    const f = vi.fn()
    expect((await avisarDelPedido(datos, { ...ENV, MAESTRIA_MAILS_ACTIVOS: '0' }, f as never)).estado).toBe('apagado')
    expect(f).not.toHaveBeenCalled()
  })
  it('manda solo a las direcciones de ADMIN_EMAILS, con el asunto y el link, y registra al que es usuario', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'u1', email: 'admin@ejemplo.com' }])
    m.reservar.mockResolvedValue(5)
    const f = vi.fn(async (..._a: unknown[]) => new Response(JSON.stringify({ id: "r1" }), { status: 200 }))
    const r = await avisarDelPedido(datos, ENV, f as never)
    expect(r).toEqual({ estado: 'enviado', enviados: 2, sinRegistro: 1 })
    const cuerpos = f.mock.calls.map((c) => JSON.parse((c[1] as { body: string }).body))
    expect(cuerpos.map((c) => c.to[0]).sort()).toEqual(['admin@ejemplo.com', 'otra@ejemplo.com'])
    expect(cuerpos[0].subject).toBe('Pedido de materia: Lengua · 2.º año')
    expect(cuerpos[0].text).toContain('/admin/programas/9')
    expect(m.reservar).toHaveBeenCalledWith('u1', 'alerta_gasto', 'pedido-9')
  })
  it('un fallo de Resend no lanza', async () => {
    m.tiene054.mockResolvedValue(false)
    const f = vi.fn(async () => new Response('', { status: 500 }))
    expect((await avisarDelPedido(datos, ENV, f as never)).estado).toBe('error')
  })
})
