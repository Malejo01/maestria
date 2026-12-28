// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const { nulo } = vi.hoisted(() => ({ nulo: () => null }))
vi.mock('next/dynamic', () => ({ default: () => nulo }))
vi.mock('@/components/docente/materia-de-ejemplo', () => ({ AvisoDeEjemplo: nulo }))
vi.mock('@/components/docente/primeros-pasos', async () => {
  const { useEffect } = await import('react')
  return {
    PrimerosPasos: ({ alMostrar, alContar }: { alMostrar: (m: 'lista') => void; alContar: (c: { hechos: number; total: number; mandada: boolean }) => void }) => {
      useEffect(() => {
        alMostrar('lista')
        alContar({ hechos: 0, total: 5, mandada: false })
      }, [alMostrar, alContar])
      return null
    },
  }
})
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
vi.mock('@/components/docente/accesos-grandes', async () => {
  const { createElement } = await import('react')
  return { AccesosGrandes: () => createElement('div', { 'data-accesos-grandes': '' }) }
})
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

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})
const coordinacion = () => document.querySelector('[data-acceso-coordinacion]') as HTMLAnchorElement | null
const cursos = () => document.querySelector('[data-acceso-cursos-del-instituto]') as HTMLAnchorElement | null
const accesos = () => document.querySelector('[data-accesos-grandes]')!
const guia = () => document.getElementById('primeros-pasos-plegable')!
const botonDeLaGuia = () => screen.getByRole('button', { name: /Tus primeros pasos/ })
const antes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('C448 · «Coordinación de tu instituto» en «Hoy»', () => {
  it('con coordinación: lleva a /teacher/institucion, con el estilo de la otra tarjeta y va antes', () => {
    render(<PanelDelDocente coordinacion cursosDelInstituto />)
    const a = coordinacion()!
    expect(a.getAttribute('href')).toBe('/teacher/institucion')
    expect(a.textContent?.startsWith('Coordinación de tu instituto')).toBe(true)
    expect(a.className).toBe(cursos()!.className)
    expect(a.className).toContain('min-h-11')
    expect(antes(a, cursos()!)).toBe(true)
  })
  it('sin los cursos disponibles, la coordinación aparece igual', () => {
    render(<PanelDelDocente coordinacion />)
    expect(coordinacion()).toBeTruthy()
    expect(cursos()).toBeNull()
  })
  it('sin ese rol no aparece', () => {
    render(<PanelDelDocente cursosDelInstituto />)
    expect(coordinacion()).toBeNull()
  })
})

describe('C449 · la docente con un curso del instituto', () => {
  it('la guía va plegada y la tarjeta del instituto va primera', () => {
    render(<PanelDelDocente cursosDelInstituto conCursoDelInstituto />)
    expect(botonDeLaGuia().getAttribute('aria-expanded')).toBe('false')
    expect(guia().hidden).toBe(true)
    expect(guia().className).not.toContain('min-h-72')
    expect(antes(cursos()!, accesos())).toBe(true)
    expect(document.querySelectorAll('[data-acceso-cursos-del-instituto]')).toHaveLength(1)
  })
  it('la guía se puede abrir, y la elección se recuerda', () => {
    render(<PanelDelDocente cursosDelInstituto conCursoDelInstituto />)
    fireEvent.click(botonDeLaGuia())
    expect(botonDeLaGuia().getAttribute('aria-expanded')).toBe('true')
    expect(guia().hidden).toBe(false)
    cleanup()
    render(<PanelDelDocente cursosDelInstituto conCursoDelInstituto />)
    expect(botonDeLaGuia().getAttribute('aria-expanded')).toBe('true')
  })
  it('coordinación con curso: coordinación, cursos y después los accesos', () => {
    render(<PanelDelDocente coordinacion cursosDelInstituto conCursoDelInstituto />)
    expect(antes(coordinacion()!, cursos()!)).toBe(true)
    expect(antes(cursos()!, accesos())).toBe(true)
  })
  it('sin cursos del instituto queda igual: accesos primero y la guía desplegada', () => {
    render(<PanelDelDocente cursosDelInstituto />)
    expect(botonDeLaGuia().getAttribute('aria-expanded')).toBe('true')
    expect(guia().hidden).toBe(false)
    expect(antes(accesos(), cursos()!)).toBe(true)
    expect(antes(cursos()!, botonDeLaGuia())).toBe(true)
  })
})
