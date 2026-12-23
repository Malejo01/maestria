// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import GuiaPage from './page'

/** LS497 · «Otras guías» es un extra: si el listado falla, la guía se lee igual. */
const m = vi.hoisted(() => ({ guia: vi.fn(), guias: vi.fn(), fallo: vi.fn(), docente: vi.fn(), modalidad: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.docente }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: m.modalidad }))
vi.mock('@/lib/ayuda-server', () => ({ leerGuia: m.guia, leerGuias: m.guias }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.fallo }))
vi.mock('@/components/explicacion-markdown', () => ({ ExplicacionMarkdown: () => <p>cuerpo de la guía</p> }))
vi.mock('next/image', () => ({ default: () => null }))

const GUIA = { slug: 'diagnostico', titulo: 'Armar un diagnóstico', resumen: 'Paso a paso.', partes: [{ tipo: 'texto', markdown: 'x' }], accion: null, accionTexto: null }
const pagina = () => GuiaPage({ params: Promise.resolve({ slug: 'diagnostico' }) })

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('/ayuda/[slug] · LS497', () => {
  it('si el listado de otras guías falla, la guía se ve entera y el fallo se avisa', async () => {
    m.guia.mockResolvedValue(GUIA)
    m.guias.mockRejectedValue(new Error('no se pudo leer la carpeta'))
    render(await pagina())
    expect(screen.getByRole('heading', { level: 1, name: GUIA.titulo })).toBeTruthy()
    expect(m.fallo).toHaveBeenCalledTimes(1)
  })

  it('si la guía misma no se puede leer, sigue siendo lo principal: la página cae', async () => {
    m.guia.mockRejectedValue(new Error('no se pudo leer'))
    await expect(pagina()).rejects.toThrow('no se pudo leer')
  })
})

describe('/ayuda/[slug] · EQB29.2', () => {
  const conGrupo = { ...GUIA, titulo: 'Grupos y alumnos', resumen: 'Se suman al grupo.', accion: '/teacher?vista=grupos', accionTexto: 'Ir a Grupos' }
  it.each([
    ['curso', 'Cursos y alumnos', 'Ir a Cursos', '/teacher?vista=grupos'],
    // EQB31.2 · La particular no tiene «Grupos»: el botón va a su «Alumnos».
    ['particular', 'Grupos y alumnos', 'Ir a Alumnos', '/teacher?seccion=alumnos&vista=alumnos'],
  ])('modalidad %s: título, botón y link', async (modalidad, titulo, boton, href) => {
    m.guia.mockResolvedValue(conGrupo)
    m.guias.mockResolvedValue([])
    m.docente.mockResolvedValue({ id: 'd1' })
    m.modalidad.mockResolvedValue(modalidad)
    render(await pagina())
    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeTruthy()
    expect(screen.getByRole('link', { name: boton }).getAttribute('href')).toBe(href)
  })
})
