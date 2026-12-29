// @vitest-environment jsdom
/** L57 · C685: al abrir un pedido, si a quien lo pidió se le avisa al publicar. Datos ficticios. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

const m = vi.hoisted(() => ({ sql: vi.fn(), sale: vi.fn(), perfil: null as unknown, estado: 'borrador' }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/pedido-de-materia-server', () => ({ elAvisoPuedeSalir: m.sale }))
vi.mock('@/lib/cerrar-cursos-server', () => ({ cursosAbiertosPorPrograma: async () => ({}) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3000' }) }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'admin@ejemplo.test' }) }))
vi.mock('@/lib/codigos-descuento-server', () => ({ listarCodigos: async () => [] }))
vi.mock('@/components/admin/editor-de-programa', () => ({ EditorDePrograma: () => null }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDelPrograma: async () => null }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ bancoDelProgramaPrendido: () => false }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  obtenerPrograma: async () => ({ id: 7, slug: null, estado: m.estado, nombre: 'Materia ficticia', carrera: 'C', anio: 1, nivel: 'Superior', archivoNombre: null, version: 1, temario: [], perfil: m.perfil }),
}))

import Pagina from './page'

const SIN = 'No dejó aviso: la materia va a aparecer en el portal cuando la publiques.'
const CON = 'Se le manda un mail al publicar.'
const PEDIDO = { pedidoDeAlumno: { fecha: '2026-12-28T12:00:00.000Z', anio: 1 } }

afterEach(() => {
  cleanup()
  m.sql.mockReset()
  m.sale.mockReset()
  m.perfil = null
  m.estado = 'borrador'
})

async function linea({ filas = [] as unknown[], sale = true, perfil = PEDIDO as unknown } = {}) {
  m.perfil = perfil
  m.sql.mockResolvedValue(filas)
  m.sale.mockResolvedValue(sale)
  const d = render(await Pagina({ params: Promise.resolve({ clave: '7' }) })).container
  return d.querySelector('[data-aviso-del-pedido]')?.textContent ?? null
}

describe('C685 · el aviso del pedido', () => {
  it('con email guardado y el aviso prendido', async () => {
    expect(await linea({ filas: [{ pendiente: true }] })).toBe(CON)
    const consulta = (m.sql.mock.calls[0][0] as string[]).join('?')
    expect(consulta).toContain('FROM avisos_de_pedido')
    expect(consulta).toContain("estado = 'pendiente'")
    expect(consulta).toContain('email IS NOT NULL')
    expect(consulta).not.toMatch(/SELECT\s+(a\.)?email\b|AS email/)
    expect(m.sql.mock.calls[0]).toContain(7)
  })

  it('sin email guardado', async () => {
    expect(await linea()).toBe(SIN)
  })

  it('sin la 083 y sin email en la marca', async () => {
    m.perfil = PEDIDO
    m.sql.mockRejectedValue(Object.assign(new Error('no existe'), { code: '42P01' }))
    const d = render(await Pagina({ params: Promise.resolve({ clave: '7' }) })).container
    expect(d.querySelector('[data-aviso-del-pedido]')?.textContent).toBe(SIN)
  })

  it('con email guardado y el aviso apagado no dice nada', async () => {
    expect(await linea({ filas: [{ pendiente: true }], sale: false })).toBeNull()
  })

  it('dejó aviso y la fila ya no está pendiente (enviado, u omitido por el barrido): no dice nada', async () => {
    expect(await linea({ filas: [{ pendiente: false }] })).toBeNull()
    expect((m.sql.mock.calls[0][0] as string[]).join('?')).not.toMatch(/WHERE[\s\S]*AND estado/)
  })

  it('un pedido viejo con el email en la marca no dice nada: ni se le manda ni es que no lo dejó', async () => {
    expect(await linea({ perfil: { pedidoDeAlumno: { ...PEDIDO.pedidoDeAlumno, email: 'a@ejemplo.test' } } })).toBeNull()
  })

  it('si la lectura falla, no dice nada', async () => {
    m.perfil = PEDIDO
    m.sql.mockRejectedValue(new Error('sin conexión'))
    const d = render(await Pagina({ params: Promise.resolve({ clave: '7' }) })).container
    expect(d.querySelector('[data-aviso-del-pedido]')).toBeNull()
  })

  it('lo que no es un pedido, o ya está publicado, no lee nada', async () => {
    expect(await linea({ perfil: null })).toBeNull()
    cleanup()
    m.estado = 'publicado'
    expect(await linea()).toBeNull()
    expect(m.sql).not.toHaveBeenCalled()
    expect(T.editor.avisoDelPedido).toEqual({ sinAviso: SIN, seManda: CON })
  })
})
