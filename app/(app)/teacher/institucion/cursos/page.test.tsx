import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  disponibles: vi.fn(),
  getTeacherViewer: vi.fn(),
  miInstitucion: vi.fn(),
  cursos: vi.fn(),
  programas: vi.fn(),
  sugerencias: vi.fn(),
  capturar: vi.fn(),
  anterior: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos, cursosCerradosDeLaDocente: async () => [], programasParaCurso: m.programas, sugerenciasDeMisCursos: m.sugerencias }))
vi.mock('@/lib/solo-imprimir-server', () => ({ programasSoloImprimir: async () => [] }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.miInstitucion }))
vi.mock('@/lib/institucion-anterior-server', () => ({ institucionDeLaQueSalio: m.anterior }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.capturar }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/institucion/cursos-docente', () => ({ CursosDocente: () => null }))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'
import { INSTITUCION } from '@/lib/textos'

beforeEach(() => {
  vi.clearAllMocks()
  m.disponibles.mockResolvedValue(true)
  m.getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'Instituto Demo', rol: 'docente' })
  m.cursos.mockResolvedValue([{ id: 4 }])
  m.programas.mockResolvedValue([{ id: 5 }])
  m.anterior.mockResolvedValue(null)
  m.sugerencias.mockResolvedValue(new Map([[4, { estado: 'vencida', vencioEl: '2026-12-18T12:00:00.000Z' }]]))
})

describe('/teacher/institucion/cursos (BZ2)', () => {
  it('sin las llaves o sin la 076: 404 sin leer nada', async () => {
    m.disponibles.mockResolvedValue(false)
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.getTeacherViewer).not.toHaveBeenCalled()
  })
  it('quien no es docente o no integra un instituto: 404', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    m.getTeacherViewer.mockResolvedValue({ id: 'x' })
    m.miInstitucion.mockResolvedValue(null)
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.cursos).not.toHaveBeenCalled()
  })
  it('E11: la coordinación entra a la misma pantalla y lee SUS cursos', async () => {
    m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    await expect(Pagina()).resolves.toBeTruthy()
    expect(m.cursos).toHaveBeenCalledWith('doc-1')
  })
  it('BZ5: el título es «Cursos del instituto» y el subtítulo dice «Docente en {instituto}», no «Coordinación de…»', async () => {
    const html = renderToStaticMarkup((await Pagina()) as never)
    expect(html).toContain('Cursos del instituto')
    expect(html).toContain('Docente en Instituto Demo')
    expect(html).not.toContain('Coordinación de')
  })
  it('lee los cursos y programas de ESTA docente', async () => {
    const el = await Pagina()
    expect(el).toBeTruthy()
    expect(m.cursos).toHaveBeenCalledWith('doc-1')
    expect(m.programas).toHaveBeenCalledWith('doc-1')
    expect(m.sugerencias).toHaveBeenCalledWith('doc-1')
  })
  it('CR2: pasa la sugerencia de cada curso como objeto plano por id', async () => {
    const el = (await Pagina()) as { props: { children: { props?: { sugerencias?: unknown } }[] } }
    const lista = el.props.children.find((h) => h?.props && 'sugerencias' in h.props)
    expect(lista?.props?.sugerencias).toEqual({ 4: { estado: 'vencida', vencioEl: '2026-12-18T12:00:00.000Z' } })
  })
  it('L21-b: pasa la hora del servidor para el aviso del link', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-12-27T15:00:00.000Z'))
      const el = (await Pagina()) as { props: { children: { props?: { ahoraDelServidor?: string } }[] } }
      expect(el.props.children.find((h) => h?.props && 'ahoraDelServidor' in h.props)?.props?.ahoraDelServidor).toBe('2026-12-27T15:00:00.000Z')
    } finally {
      vi.useRealTimers()
    }
  })
  it('CR2: si la lectura de sugerencias falla, la página sale igual', async () => {
    m.sugerencias.mockRejectedValue(new Error('x'))
    await expect(Pagina()).resolves.toBeTruthy()
    expect(m.capturar).toHaveBeenCalledTimes(1)
  })
})

describe('L37 (C516) · la docente que ya no es del instituto', () => {
  it('ve el texto y un camino a Cursos, no un 404, y no se leen cursos', async () => {
    m.miInstitucion.mockResolvedValue(null)
    m.anterior.mockResolvedValue({ nombre: 'Instituto Demo' })
    const html = renderToStaticMarkup((await Pagina()) as never)
    expect(html).toContain(INSTITUCION.yaNoEsDocente.detalle('Instituto Demo'))
    expect(html).toContain('href="/teacher?seccion=alumnos&amp;vista=grupos"')
    expect(m.anterior).toHaveBeenCalledWith('doc-1')
    expect(m.cursos).not.toHaveBeenCalled()
  })
  it('con las llaves apagadas sigue siendo 404 y ni pregunta', async () => {
    m.disponibles.mockResolvedValue(false)
    m.miInstitucion.mockResolvedValue(null)
    m.anterior.mockResolvedValue({ nombre: 'Instituto Demo' })
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.anterior).not.toHaveBeenCalled()
  })
})
