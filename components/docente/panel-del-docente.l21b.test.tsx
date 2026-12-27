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

describe('L21-b · el acceso avisa que el link de un curso vence', () => {
  const pronto = { cursoId: 4, curso: 'Análisis I', estado: 'vencePronto' as const, venceEl: '2026-12-30T15:00:00.000Z' }
  const vencido = { cursoId: 5, curso: 'Álgebra', estado: 'vencido' as const, venceEl: '2026-12-25T15:00:00.000Z' }

  it('por vencer: marcado, nombra el curso y la fecha, y va a su seguimiento', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[pronto]} />)
    const a = acceso()!
    expect(a.getAttribute('href')).toBe('/teacher/institucion/seguimiento?curso=4')
    expect(screen.getByText('El link de Análisis I vence el 30 de diciembre.').className).not.toContain('text-texto-suave')
    expect(a.querySelector('[data-icono-urgente]')).toBeTruthy()
    expect(a.className).toContain('bg-flojo-fondo')
    expect(a.hasAttribute('data-con-urgente')).toBe(true)
    expect(a.textContent?.startsWith('Cursos del instituto')).toBe(true)
  })
  it('vencido: lo dice y nombra el curso', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[vencido]} />)
    expect(screen.getByText('El link de Álgebra venció.')).toBeTruthy()
  })
  it('con dos: los cuenta', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[pronto, vencido]} />)
    expect(screen.getByText('Revisá los links de 2 cursos: vencieron o están por vencer.')).toBeTruthy()
  })
  it('L22-c · con sugerencia vencida además, nombra las dos (primero el link) y va a la lista', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[vencido]} sugerenciasVencidas={[{ cursoId: 4, curso: 'Análisis I' }]} />)
    const link = screen.getByText('El link de Álgebra venció.')
    const sugerencia = screen.getByText('La sugerencia de temas a Análisis I venció.')
    for (const linea of [link, sugerencia]) expect(linea.className.split(' ')).toEqual(expect.arrayContaining(['nota', 'block', 'text-texto']))
    expect(link.compareDocumentPosition(sugerencia) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(acceso()?.getAttribute('href')).toBe('/teacher/institucion/cursos')
  })
  it('L22-c · con dos sugerencias vencidas además del link, las cuenta en la segunda línea', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[pronto]} sugerenciasVencidas={[{ cursoId: 4, curso: 'A' }, { cursoId: 5, curso: 'B' }]} />)
    expect(screen.getByText('El link de Análisis I vence el 30 de diciembre.')).toBeTruthy()
    expect(screen.getByText('Venció la sugerencia de temas de 2 cursos.')).toBeTruthy()
  })
  it('L23-a (C427) · el link y la sugerencia del mismo curso: a su seguimiento', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[pronto]} sugerenciasVencidas={[{ cursoId: 4, curso: 'Análisis I' }]} />)
    expect(acceso()?.getAttribute('href')).toBe('/teacher/institucion/seguimiento?curso=4')
  })
  it('L23-a (C427) · el link de un curso y la sugerencia de otro: a la lista', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[pronto]} sugerenciasVencidas={[{ cursoId: 5, curso: 'Álgebra' }]} />)
    expect(acceso()?.getAttribute('href')).toBe('/teacher/institucion/cursos')
  })
  it('L23-a (C427) · links de dos cursos: a la lista', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[pronto, vencido]} />)
    expect(acceso()?.getAttribute('href')).toBe('/teacher/institucion/cursos')
  })
  it('sin links por vencer: el acceso de siempre; sin cursosDelInstituto, nada', () => {
    render(<PanelDelDocente cursosDelInstituto linksPorVencer={[]} />)
    expect(screen.getByText('Tus cursos, sus links y el avance de quienes lo comparten.')).toBeTruthy()
    expect(acceso()?.className).not.toContain('bg-flojo-fondo')
    cleanup()
    render(<PanelDelDocente linksPorVencer={[pronto]} />)
    expect(acceso()).toBeNull()
  })
})
