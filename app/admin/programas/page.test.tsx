/**
 * LS263 · Las dos páginas de /admin/programas que no tenían prueba de permisos: quien no es admin recibe 404 y no se lee nada
 * (ni la lista, ni un programa por slug —publicado o no—, ni los códigos de descuento).
 */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { admin, listarProgramas, obtenerPrograma, listarCodigos, institutoDeLosProgramas, capturar } = vi.hoisted(() => ({
  institutoDeLosProgramas: vi.fn(),
  capturar: vi.fn(),
  admin: { actual: { email: 'a@x' } as { email: string } | null },
  listarProgramas: vi.fn(),
  obtenerPrograma: vi.fn(),
  listarCodigos: vi.fn(),
}))
vi.mock('@/lib/portal-institucion-server', () => ({ institutoDeLosProgramas, portalDelPrograma: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: capturar }))
vi.mock('@/components/admin/subir-programas', () => ({ SubirProgramas: () => null }))
vi.mock('@/components/admin/cargar-a-mano', () => ({ CargarAMano: () => null }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/programas-compartidos-server', () => ({ listarProgramas, obtenerPrograma }))
vi.mock('@/lib/codigos-descuento-server', () => ({ listarCodigos }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

import Lista from './page'
import Editor from './[clave]/page'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = null
})

describe('/admin/programas · permisos (LS263)', () => {
  it('la lista: quien no es admin recibe 404 y no se lee nada', async () => {
    await expect(Lista()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(listarProgramas).not.toHaveBeenCalled()
    expect(institutoDeLosProgramas).not.toHaveBeenCalled()
  })

  it('el editor: quien no es admin recibe 404 y no se lee el programa (publicado, borrador o archivado) ni los códigos', async () => {
    await expect(Editor({ params: Promise.resolve({ clave: 'abcdefg' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(obtenerPrograma).not.toHaveBeenCalled()
    expect(listarCodigos).not.toHaveBeenCalled()
  })
})

describe('/admin/programas · el portal en la lista (L19-d)', () => {
  const fila = (id: number) => ({ id, slug: null, nombre: `Materia ${id}`, carrera: '', anio: null, nivel: 'Superior', estado: 'borrador', unidades: 1, temas: 1, alumnos: 0 })
  const lineaDe = (id: number) => document.querySelector(`[data-programa="${id}"] [data-portal-del-programa]`)

  beforeEach(() => {
    admin.actual = { email: 'a@x' }
    listarProgramas.mockResolvedValue([fila(1), fila(2), fila(3)])
  })
  afterEach(cleanup)

  it('dice el instituto de los asignados, con una sola lectura', async () => {
    institutoDeLosProgramas.mockResolvedValue({ 1: { institucionId: 4, nombre: 'Instituto Demo' }, 3: { institucionId: 4, nombre: 'Instituto Demo' } })
    render(await Lista())
    expect(lineaDe(1)?.textContent).toBe('Portal: Instituto Demo')
    expect(lineaDe(1)?.textContent).toBe(T.lista.portal('Instituto Demo'))
    expect(lineaDe(2)).toBeNull()
    expect(lineaDe(3)).not.toBeNull()
    expect(institutoDeLosProgramas).toHaveBeenCalledTimes(1)
  })

  it('si la lectura falla, las filas quedan sin línea', async () => {
    institutoDeLosProgramas.mockRejectedValue(new Error('se cayó la base'))
    render(await Lista())
    expect(document.querySelectorAll('[data-programa]')).toHaveLength(3)
    expect(document.querySelector('[data-portal-del-programa]')).toBeNull()
  })
  it('una falla real se registra; la falta de la migración no', async () => {
    institutoDeLosProgramas.mockRejectedValue(Object.assign(new Error('no existe la columna'), { code: '42703' }))
    render(await Lista())
    expect(capturar).not.toHaveBeenCalled()
    cleanup()
    const falla = new Error('se cayó la base')
    institutoDeLosProgramas.mockRejectedValue(falla)
    render(await Lista())
    expect(capturar).toHaveBeenCalledWith(falla, { endpoint: '/admin/programas', operation: 'portal-en-la-lista' })
  })
})

describe('/admin/programas · «Pedidos de materia» arriba (L39-b · C528)', () => {
  const fila = (id: number, extra: Record<string, unknown> = {}) => ({ id, slug: null, nombre: `Materia ${id}`, carrera: '', anio: null, nivel: 'Superior', estado: 'borrador', unidades: 1, temas: 1, alumnos: 0, ...extra })
  const pedido = { fecha: '2026-12-21T15:00:00.000Z', anio: 2 }
  const seccion = () => screen.queryByRole('region', { name: 'Pedidos de materia' })
  const ids = (nodo: Element | null | undefined) => [...(nodo?.querySelectorAll('[data-programa]') ?? [])].map((li) => li.getAttribute('data-programa'))
  const cargados = () => screen.queryByRole('region', { name: T.lista.titulo })

  beforeEach(() => {
    admin.actual = { email: 'a@x' }
    institutoDeLosProgramas.mockResolvedValue({})
  })
  afterEach(cleanup)

  it('los borradores pedidos van arriba de todo y no se repiten abajo; uno ya publicado queda en la lista', async () => {
    listarProgramas.mockResolvedValue([fila(1), fila(2, { pedido }), fila(3, { pedido, estado: 'publicado' })])
    render(await Lista())
    expect(ids(seccion())).toEqual(['2'])
    expect(ids(cargados())).toEqual(['1', '3'])
    expect(document.querySelectorAll('section')[0]).toBe(seccion())
  })

  it('sin pedidos no hay sección', async () => {
    listarProgramas.mockResolvedValue([fila(1)])
    render(await Lista())
    expect(seccion()).toBeNull()
  })

  it('si todo son pedidos, no dice que no cargaste ningún programa', async () => {
    listarProgramas.mockResolvedValue([fila(2, { pedido })])
    render(await Lista())
    expect(screen.queryByText(T.lista.vacia)).toBeNull()
    expect(cargados()).toBeNull()
  })
})
