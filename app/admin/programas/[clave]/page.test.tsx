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
  estado: 'publicado' as 'borrador' | 'publicado' | 'archivado',
  perfil: null as Record<string, unknown> | null,
  portal: vi.fn(),
  editor: vi.fn(),
  cursosAbiertos: vi.fn(),
  capturar: vi.fn(),
}))
vi.mock('@/lib/cerrar-cursos-server', () => ({ cursosAbiertosPorPrograma: m.cursosAbiertos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.capturar }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3000' }) }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'admin@ejemplo.test' }) }))
vi.mock('@/lib/codigos-descuento-server', () => ({ listarCodigos: async () => [] }))
vi.mock('@/components/admin/editor-de-programa', () => ({
  EditorDePrograma: (props: unknown) => {
    m.editor(props)
    return null
  },
}))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDelPrograma: m.portal }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  obtenerPrograma: async () => ({
    id: 7, slug: 'ficticio', estado: m.estado, nombre: 'Materia ficticia', carrera: 'C', anio: 1, nivel: 'Superior', archivoNombre: null, version: 'v1', perfil: m.perfil,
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
import { BANCO_DEL_PROGRAMA as T, PROGRAMAS_ADMIN } from '@/lib/textos'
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
  m.estado = 'publicado'
  m.perfil = null
  m.cursosAbiertos.mockResolvedValue({})
  m.portal.mockResolvedValue({ instituto: null })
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

describe('/admin/programas/[clave]: en qué portal está (L19-d)', () => {
  const P = PROGRAMAS_ADMIN.portal
  const enDemo = (portalActivo: boolean) => m.portal.mockResolvedValue({ instituto: { id: 3, nombre: 'Instituto Demo', portalActivo } })
  const linea = () => document.querySelector('[data-portal-del-programa]')
  const enlace = () => linea()?.querySelector('a')
  const portalDelEditor = () => (m.editor.mock.calls.at(-1)?.[0] as { portal?: unknown }).portal

  beforeEach(() => vi.stubEnv('MAESTRIA_PORTAL_INSTITUCION', '1'))

  it('sin instituto lo dice y lleva a asignarlo', async () => {
    await pagina()
    expect(linea()?.textContent).toContain(P.sinInstituto)
    expect(enlace()?.textContent).toBe(P.asignar)
    expect(enlace()?.getAttribute('href')).toBe('/admin/instituciones')
    expect(portalDelEditor()).toBeNull()
    expect(m.portal).toHaveBeenCalledWith(7)
  })

  it('publicado y con el portal prendido: se ve', async () => {
    enDemo(true)
    await pagina()
    expect(linea()?.textContent).toContain(P.seVe('Instituto Demo'))
    expect(enlace()?.textContent).toBe(P.ver('Instituto Demo'))
    expect(enlace()?.getAttribute('href')).toBe('/admin/instituciones/3')
    expect(portalDelEditor()).toEqual({ nombre: 'Instituto Demo', visible: true })
  })

  it.each(['borrador', 'archivado'] as const)('%s con el portal prendido: todavía no se ve', async (estado) => {
    m.estado = estado
    enDemo(true)
    await pagina()
    expect(linea()?.textContent).toContain(P.sinPublicar('Instituto Demo'))
  })

  it('con el portal del instituto apagado: no se ve', async () => {
    enDemo(false)
    await pagina()
    expect(linea()?.textContent).toContain(P.apagado('Instituto Demo'))
    expect(portalDelEditor()).toEqual({ nombre: 'Instituto Demo', visible: false })
  })

  it('con la variable global apagada tampoco se ve', async () => {
    vi.stubEnv('MAESTRIA_PORTAL_INSTITUCION', '')
    enDemo(true)
    await pagina()
    expect(linea()?.textContent).toContain(P.apagado('Instituto Demo'))
    expect(portalDelEditor()).toEqual({ nombre: 'Instituto Demo', visible: false })
  })

  it('una falla real de la lectura se registra; la falta de la migración no', async () => {
    m.portal.mockResolvedValue(null)
    await pagina()
    expect(m.capturar).not.toHaveBeenCalled()
    cleanup()
    const falla = new Error('se cayó la base')
    m.portal.mockRejectedValue(falla)
    await pagina()
    expect(m.capturar).toHaveBeenCalledWith(falla, { endpoint: '/admin/programas/[clave]', operation: 'portal-del-programa' })
  })

  it.each([
    ['sin la 074', () => m.portal.mockResolvedValue(null)],
    ['si la lectura falla', () => m.portal.mockRejectedValue(new Error('se cayó la base'))],
  ])('%s la página se dibuja sin la línea', async (_caso, preparar) => {
    preparar()
    await pagina()
    expect(screen.getByRole('heading', { level: 1, name: 'Materia ficticia' })).toBeTruthy()
    expect(linea()).toBeNull()
    expect(portalDelEditor()).toBeNull()
  })
})

describe('L37-a · C509: la página le pasa al editor los cursos abiertos del programa', () => {
  it('la cuenta del programa', async () => {
    m.cursosAbiertos.mockResolvedValue({ 7: 4 })
    await pagina()
    expect(m.cursosAbiertos).toHaveBeenCalledWith([7])
    expect(m.editor.mock.calls[0][0]).toMatchObject({ cursosAbiertos: 4 })
  })

  it('si la lectura falla, la página sale igual y se registra', async () => {
    m.cursosAbiertos.mockRejectedValue(new Error('x'))
    await pagina()
    // L37-d (C519): sin la cuenta va null, no cero: el diálogo lo dice igual.
    expect(m.editor.mock.calls[0][0]).toMatchObject({ cursosAbiertos: null })
    expect(m.capturar).toHaveBeenCalled()
  })
})

describe('L39-b · C525: el ancla al banco en el encabezado', () => {
  const ancla = () => screen.queryByRole('link', { name: 'Ir al banco de preguntas' })

  it('lleva a la sección del banco', async () => {
    await pagina()
    const href = ancla()?.getAttribute('href') as string
    expect(href.startsWith('#')).toBe(true)
    expect(document.querySelector(href)?.hasAttribute('data-banco-del-programa')).toBe(true)
    expect(ancla()?.closest('header')).not.toBeNull()
  })

  it('sin la sección no hay ancla', async () => {
    m.institucionId = null
    await pagina()
    expect(ancla()).toBeNull()
  })
})

describe('L39-b · C528: el detalle de un borrador pedido', () => {
  const pedido = { pedidoDeAlumno: { fecha: '2026-12-21T15:00:00.000Z', anio: 2, carrera: 'C', nombre: 'Materia' } }
  const linea = () => document.querySelector('[data-pedido-de-alumno]')

  it('dice que lo pidió un alumno, cuándo y de qué año', async () => {
    m.estado = 'borrador'
    m.perfil = pedido
    await pagina()
    expect(linea()?.textContent).toContain('Lo pidió un alumno el 21/12/2026')
    expect(linea()?.textContent).toContain('2.º año')
  })

  it('un borrador que no pidió nadie, o uno ya publicado, no lo dice', async () => {
    m.estado = 'borrador'
    await pagina()
    expect(linea()).toBeNull()
    cleanup()
    m.estado = 'publicado'
    m.perfil = pedido
    await pagina()
    expect(linea()).toBeNull()
  })
})
