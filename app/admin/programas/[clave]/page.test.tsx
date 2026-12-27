// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const m = vi.hoisted(() => ({
  con080: true,
  institucionId: 3 as number | null,
  stock: vi.fn(),
  preguntas: vi.fn(),
  costos: vi.fn(),
  gasto: vi.fn(),
  lotes: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3000' }) }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'admin@ejemplo.test' }) }))
vi.mock('@/lib/codigos-descuento-server', () => ({ listarCodigos: async () => [] }))
vi.mock('@/components/admin/editor-de-programa', () => ({ EditorDePrograma: () => null }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  obtenerPrograma: async () => ({
    id: 7, slug: 'ficticio', estado: 'publicado', nombre: 'Materia ficticia', carrera: 'C', anio: 1, nivel: 'Superior', archivoNombre: null, version: 'v1',
    temario: [{ id: 'u-1', name: 'Límites', topics: [{ id: 'u-1-t-1', name: 'Tema A' }] }],
  }),
}))
vi.mock('@/lib/ai-usage', () => ({ readDailySpend: m.gasto, dailyBudgetUsd: () => 15 }))
vi.mock('@/lib/programas-compartidos-banco-server', async (importar) => ({
  ...(await importar<typeof import('@/lib/programas-compartidos-banco-server')>()),
  tieneLa080: async () => m.con080,
  institucionDelPrograma: async () => m.institucionId,
  stockCompletoDelPrograma: m.stock,
  preguntasActivasDelPrograma: m.preguntas,
  preguntasRetiradasDelPrograma: async () => [],
  costosDelBanco: m.costos,
  ultimosLotesDelPrograma: m.lotes,
}))

import ProgramaAdminPage from './page'
import { BANCO_DEL_PROGRAMA as T } from '@/lib/textos'
import { formatearUsd } from '@/lib/gasto-ia'

const pagina = async () => render(await ProgramaAdminPage({ params: Promise.resolve({ clave: 'ficticio' }) }))

beforeEach(() => {
  vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '1')
  vi.stubEnv('MAESTRIA_BANCO_TOPE_USD_POR_LOTE', '0.5')
  m.con080 = true
  m.institucionId = 3
  m.stock.mockResolvedValue([{ temaClave: 'tema a', temaNombre: 'Tema A', unidadClave: 'limites', activas: 12, retiradas: 0 }])
  m.preguntas.mockResolvedValue([])
  m.costos.mockResolvedValue({ generacion: { mediana: 0.02, p90: 0.04 }, verificador: { mediana: 0.01, p90: 0.02 }, verificacionesPorGeneracion: 1 })
  m.gasto.mockResolvedValue({ totalUsd: 1.25, guestUsd: 0 })
  m.lotes.mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('/admin/programas/[clave]: la sección «Banco de preguntas» (COM2g)', () => {
  it('con el instituto, la 080 y la variable: muestra el stock y el botón «Armar banco» (hay tope)', async () => {
    await pagina()
    expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy()
    expect(screen.getByText(T.stock(12, 0))).toBeTruthy()
    expect(screen.getByRole('button', { name: T.armarUnidad(1) })).toBeTruthy()
  })

  it('sin la variable del tope muestra el stock y no el botón', async () => {
    vi.stubEnv('MAESTRIA_BANCO_TOPE_USD_POR_LOTE', '')
    await pagina()
    expect(screen.getByText(T.stock(12, 0))).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Armar banco/ })).toBeNull()
    // Ni siquiera se lee el costo ni el gasto: no hay nada que mostrar.
    expect(m.costos).not.toHaveBeenCalled()
    expect(m.gasto).not.toHaveBeenCalled()
  })

  it('sin MAESTRIA_BANCO_DEL_PROGRAMA la sección no aparece y no se lee el banco', async () => {
    vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '')
    await pagina()
    expect(screen.queryByRole('heading', { name: T.titulo })).toBeNull()
    expect(m.stock).not.toHaveBeenCalled()
  })

  it('sin la 080 la sección no aparece', async () => {
    m.con080 = false
    await pagina()
    expect(screen.queryByRole('heading', { name: T.titulo })).toBeNull()
    expect(m.stock).not.toHaveBeenCalled()
  })

  it('un programa sin instituto no muestra la sección', async () => {
    m.institucionId = null
    await pagina()
    expect(screen.queryByRole('heading', { name: T.titulo })).toBeNull()
    expect(m.stock).not.toHaveBeenCalled()
  })

  const lote = (extra: Record<string, unknown>) => ({ unidadClave: 'limites', estado: 'terminado', gastadoUsd: 0.31, preguntasNuevas: 4, empezadoEl: '2026-12-26T17:18:00.000Z', terminadoEl: null, ...extra })

  it('L9-1: cada unidad muestra su último lote, en hora argentina', async () => {
    m.lotes.mockResolvedValue([lote({})])
    await pagina()
    expect(screen.getByText(T.ultimoLote.linea('terminado', 4, formatearUsd(0.31, 4), '26 dic · 14:18'))).toBeTruthy()
  })

  it('L9-1: con un lote corriendo (aunque sea de todo el programa) no hay «Armar banco»', async () => {
    m.lotes.mockResolvedValue([lote({ unidadClave: null, estado: 'corriendo' })])
    await pagina()
    expect(screen.getByText(T.ultimoLote.corriendo('14:18'))).toBeTruthy()
    expect(screen.queryByRole('button', { name: T.armarUnidad(1) })).toBeNull()
  })

  it('L9-1: si la lectura de los lotes falla, la sección se arma igual', async () => {
    m.lotes.mockRejectedValue(new Error('se cayó la base'))
    await pagina()
    expect(screen.getByRole('button', { name: T.armarUnidad(1) })).toBeTruthy()
  })

  it('si leer el banco falla, la página se arma igual y sin la sección', async () => {
    m.stock.mockRejectedValue(new Error('se cayó la base'))
    await pagina()
    expect(screen.queryByRole('heading', { name: T.titulo })).toBeNull()
  })
})
