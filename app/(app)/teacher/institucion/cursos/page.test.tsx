import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  disponibles: vi.fn(),
  getTeacherViewer: vi.fn(),
  miInstitucion: vi.fn(),
  cursos: vi.fn(),
  programas: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos, programasParaCurso: m.programas }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.miInstitucion }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/institucion/cursos-docente', () => ({ CursosDocente: () => null }))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'

beforeEach(() => {
  vi.clearAllMocks()
  m.disponibles.mockResolvedValue(true)
  m.getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'Instituto Demo', rol: 'docente' })
  m.cursos.mockResolvedValue([{ id: 4 }])
  m.programas.mockResolvedValue([{ id: 5 }])
})

describe('/teacher/institucion/cursos (BZ2)', () => {
  it('sin las llaves o sin la 076: 404 sin leer nada', async () => {
    m.disponibles.mockResolvedValue(false)
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.getTeacherViewer).not.toHaveBeenCalled()
  })
  it('quien no es docente, no integra un instituto o es coordinación: 404', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    m.getTeacherViewer.mockResolvedValue({ id: 'x' })
    m.miInstitucion.mockResolvedValue(null)
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.cursos).not.toHaveBeenCalled()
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
  })
})
