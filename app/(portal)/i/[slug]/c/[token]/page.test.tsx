import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  disponibles: vi.fn(),
  cursoDelLink: vi.fn(),
  anterior: vi.fn(),
  enElCurso: vi.fn(),
  getViewer: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursoDelLink: m.cursoDelLink, cursoAnteriorDe: m.anterior, materiaEnElCurso: m.enElCurso }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/portal/sumarse-al-curso', () => ({ SumarseAlCurso: () => null }))

import Pagina, { generateMetadata } from './page'

const TOKEN = 'a'.repeat(43)
const props = { params: Promise.resolve({ slug: 'demo', token: TOKEN }) }
const curso = { id: 4, nombre: 'Análisis I', docenteId: 'doc-1', docente: 'Ana Docente', institucion: 'Instituto Demo', programaId: 5, programa: 'Análisis Matemático I' }

beforeEach(() => {
  vi.clearAllMocks()
  m.disponibles.mockResolvedValue(true)
  m.cursoDelLink.mockResolvedValue(curso)
  m.getViewer.mockResolvedValue({ id: 'alu-1', isGuest: false })
  m.anterior.mockResolvedValue(null)
  m.enElCurso.mockResolvedValue(null)
})

describe('/i/[slug]/c/[token] (BZ2)', () => {
  it('no manda el link como Referer a nadie, y no se indexa', async () => {
    const metadata = await generateMetadata(props)
    expect(metadata.referrer).toBe('no-referrer')
    expect(metadata.robots).toEqual({ index: false, follow: false })
    expect(JSON.stringify(metadata)).not.toContain(TOKEN)
  })
  it('sin las llaves o sin la 076: la 404 de siempre, sin buscar el curso', async () => {
    m.disponibles.mockResolvedValue(false)
    await expect(Pagina(props)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.cursoDelLink).not.toHaveBeenCalled()
  })
  it('link vencido, renovado, de un curso cerrado o inventado: la misma 404, sin leer quién mira', async () => {
    m.cursoDelLink.mockResolvedValue(null)
    await expect(Pagina(props)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.getViewer).not.toHaveBeenCalled()
  })
  it('no depende de portal_activo: solo mira el curso', async () => {
    await Pagina(props)
    expect(m.cursoDelLink).toHaveBeenCalledWith('demo', TOKEN)
  })
  it('según quién mira: sin cuenta, invitado, con cuenta y la docente del curso', async () => {
    m.getViewer.mockResolvedValue(null)
    expect((await Pagina(props)).props.estado).toBe('sin_cuenta')
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true })
    expect((await Pagina(props)).props.estado).toBe('sin_cuenta')
    m.getViewer.mockResolvedValue({ id: 'alu-1', isGuest: false })
    expect((await Pagina(props)).props).toMatchObject({ estado: 'con_cuenta', curso: 'Análisis I', docente: 'Ana Docente', slug: 'demo', token: TOKEN })
    m.getViewer.mockResolvedValue({ id: 'doc-1', isGuest: false })
    expect((await Pagina(props)).props.estado).toBe('propio')
  })
  it('L28-c (C451): sin cuenta, el nombre de la docente no viaja a la pantalla; la materia sí', async () => {
    for (const viewer of [null, { id: 'guest_1', isGuest: true }]) {
      m.getViewer.mockResolvedValue(viewer)
      const el = await Pagina(props)
      expect(el.props).toMatchObject({ estado: 'sin_cuenta', docente: '', curso: 'Análisis I', materia: 'Análisis Matemático I' })
      expect(JSON.stringify(el.props)).not.toContain('Ana Docente')
    }
  })
  it('P1-3: si su materia ya está en ESTE curso, estado «ya_esta» con su materia, y no consulta el curso anterior', async () => {
    m.enElCurso.mockResolvedValue(70)
    const el = await Pagina(props)
    expect(el.props).toMatchObject({ estado: 'ya_esta', materiaId: 70 })
    expect(m.enElCurso).toHaveBeenCalledWith('alu-1', 4)
    expect(m.anterior).not.toHaveBeenCalled()
    m.enElCurso.mockRejectedValue(new Error('x'))
    expect((await Pagina(props)).props.estado).toBe('con_cuenta')
  })
  it('si ya está en otro curso de ese programa, se lo pasa a la pantalla; si el aviso falla, la pantalla sigue', async () => {
    m.anterior.mockResolvedValue('Análisis I, comisión A')
    expect((await Pagina(props)).props.cursoAnterior).toBe('Análisis I, comisión A')
    expect(m.anterior).toHaveBeenCalledWith('alu-1', 5, 4)
    m.anterior.mockRejectedValue(new Error('x'))
    expect((await Pagina(props)).props.cursoAnterior).toBeNull()
  })
})
