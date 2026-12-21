// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { nulo } = vi.hoisted(() => ({ nulo: () => null }))
vi.mock('next/dynamic', () => ({ default: () => nulo }))
vi.mock('@/components/docente/materia-de-ejemplo', () => ({ AvisoDeEjemplo: nulo }))
vi.mock('@/components/docente/primeros-pasos', () => ({ PrimerosPasos: nulo }))
vi.mock('@/components/docente/demo-guiada', () => ({ AccionesDeLaDemo: nulo, DemoGuiada: nulo }))
vi.mock('@/components/docente/esta-semana', async () => {
  const { createElement } = await import('react')
  return { EstaSemana: () => createElement('div', { 'data-esta-semana': '' }) }
})
vi.mock('@/components/docente/entro-de-nuevo', () => ({ EntroDeNuevo: nulo }))
vi.mock('@/components/docente/inicio-del-docente', () => ({ InicioDelDocente: nulo }))
vi.mock('@/components/docente/use-esta-semana', () => ({ useEstaSemana: () => ({ datos: null, fallo: false }) }))
vi.mock('@/components/docente/copiar-tu-link', () => ({ CopiarTuLink: nulo }))
vi.mock('@/components/docente/esqueletos', () => ({ EsqueletoPanel: nulo }))
vi.mock('@/components/docente/aviso-de-prueba', () => ({ AvisoDePrueba: nulo }))
vi.mock('@/components/docente/estado-del-plan', () => ({ EstadoDelPlan: nulo }))
vi.mock('@/components/docente/contador-del-plan', () => ({ ContadorDelPlan: nulo }))
vi.mock('@/components/docente/accesos-grandes', () => ({ AccesosGrandes: nulo }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: nulo }))
vi.mock('@/components/docente/use-plan-docente', () => ({ usePlanDocente: () => ({ datos: null, recargar: () => {}, cargado: true }) }))
vi.mock('@/components/docente/use-panel-docente', () => ({
  usePanelDocente: () => ({
    isSignedIn: true,
    router: { refresh: () => {} },
    isTeacher: true,
    sesionCargando: false,
    seccionDeLaBarra: 'hoy',
    seccionLista: false,
    teacherPrograms: [],
    teacherQuizzes: [],
    userProfile: { id: 'd' },
    tareasLeidas: true,
    version: 0,
  }),
}))

import { PanelDelDocente } from './panel-del-docente'

afterEach(cleanup)
const acceso = () => document.querySelector('[data-acceso-cursos-del-instituto]') as HTMLAnchorElement | null

describe('CR2 · el acceso a «Cursos del instituto» en «Hoy»', () => {
  it('sin vencidas: el detalle de siempre y la lista de cursos', () => {
    render(<PanelDelDocente cursosDelInstituto />)
    expect(acceso()?.getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(screen.getByText('Tus cursos, sus links y el avance de quienes lo comparten.')).toBeTruthy()
  })
  it('con una vencida: nombra el curso y va a su seguimiento con #sugerir; el nombre accesible empieza por el título', () => {
    render(<PanelDelDocente cursosDelInstituto sugerenciasVencidas={[{ cursoId: 4, curso: 'Análisis I' }]} />)
    expect(acceso()?.getAttribute('href')).toBe('/teacher/institucion/seguimiento?curso=4#sugerir')
    expect(screen.getByText('La sugerencia de temas a Análisis I venció.')).toBeTruthy()
    expect(acceso()?.textContent?.startsWith('Cursos del instituto')).toBe(true)
  })
  it('con dos: cuenta los cursos y va a la lista', () => {
    render(<PanelDelDocente cursosDelInstituto sugerenciasVencidas={[{ cursoId: 4, curso: 'A' }, { cursoId: 5, curso: 'B' }]} />)
    expect(acceso()?.getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(screen.getByText('Venció la sugerencia de temas de 2 cursos.')).toBeTruthy()
  })
  it('sin cursosDelInstituto no hay acceso, aunque lleguen vencidas', () => {
    render(<PanelDelDocente sugerenciasVencidas={[{ cursoId: 4, curso: 'A' }]} />)
    expect(acceso()).toBeNull()
  })
  it('CR6b · con vencida: ícono, fondo de «flojo», texto fuerte y va antes de «Esta semana» (y, desde CW7, de «Tus primeros pasos»)', () => {
    render(<PanelDelDocente cursosDelInstituto sugerenciasVencidas={[{ cursoId: 4, curso: 'Análisis I' }]} />)
    const a = acceso()!
    expect(a.querySelector('[data-icono-vencida]')).toBeTruthy()
    expect(a.className).toContain('bg-flojo-fondo')
    expect(a.className).toContain('border-flojo/40')
    expect(screen.getByText('La sugerencia de temas a Análisis I venció.').className).toContain('text-texto')
    expect(screen.getByText('La sugerencia de temas a Análisis I venció.').className).not.toContain('text-texto-suave')
    const semana = document.querySelector('[data-esta-semana]')!
    expect(a.compareDocumentPosition(semana) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const pasos = document.getElementById('primeros-pasos-plegable')!
    expect(a.compareDocumentPosition(pasos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('CW7 · sin vencida: discreto, sin ícono de vencida y antes de «Tus primeros pasos» y de «Esta semana»', () => {
    render(<PanelDelDocente cursosDelInstituto />)
    const a = acceso()!
    expect(a.querySelector('[data-icono-vencida]')).toBeNull()
    expect(a.className).not.toContain('bg-flojo-fondo')
    const semana = document.querySelector('[data-esta-semana]')!
    const pasos = document.getElementById('primeros-pasos-plegable')!
    expect(a.compareDocumentPosition(semana) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(a.compareDocumentPosition(pasos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('CW7 · quien no integra un instituto no ve el acceso ni cambia nada de lo demás', () => {
    render(<PanelDelDocente />)
    expect(acceso()).toBeNull()
    expect(document.getElementById('primeros-pasos-plegable')).toBeTruthy()
  })
})
