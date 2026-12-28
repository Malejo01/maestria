// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const { nulo, estado } = vi.hoisted(() => ({
  nulo: () => null,
  estado: {
    materias: [] as unknown[],
    leidas: true,
    conError: false,
    demoDisponible: true,
    arrancar: vi.fn(),
    esperandoPasos: undefined as boolean | undefined,
  },
}))
vi.mock('next/dynamic', () => ({ default: () => nulo }))
vi.mock('@/components/docente/materia-de-ejemplo', () => ({
  AvisoDeEjemplo: nulo,
  useMateriaDeEjemplo: () => ({ disponible: estado.demoDisponible, ejemplos: [] }),
}))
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
vi.mock('@/components/docente/demo-guiada', () => ({
  AccionesDeLaDemo: nulo,
  DemoGuiada: ({ esperandoPasos }: { esperandoPasos?: boolean }) => {
    estado.esperandoPasos = esperandoPasos
    return null
  },
  useDemo: () => ({ arrancar: estado.arrancar, creando: false, error: null }),
}))
vi.mock('@/components/docente/esta-semana', () => ({ EstaSemana: nulo }))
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
    teacherPrograms: estado.materias,
    materiasLeidas: estado.leidas,
    materiasConError: estado.conError,
    teacherQuizzes: [],
    userProfile: { id: 'd' },
    tareasLeidas: true,
    version: 0,
  }),
}))

import { PanelDelDocente } from './panel-del-docente'

beforeEach(() => {
  Object.assign(estado, { materias: [], leidas: true, conError: false, demoDisponible: true, esperandoPasos: undefined })
  estado.arrancar.mockClear()
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})
const accesos = () => document.querySelector('[data-accesos-grandes]')
const cargar = () => screen.queryByRole('link', { name: 'Creá tu materia con su temario' })
const demo = () => screen.queryByRole('button', { name: 'Ver la demo' })
const guia = () => document.getElementById('primeros-pasos-plegable')!

describe('C495 · sin materia, un solo camino', () => {
  it('el único principal es el del paso 1, que lleva a Mis materias', () => {
    render(<PanelDelDocente />)
    expect(cargar()!.getAttribute('href')).toBe('/teacher?seccion=materias')
    const principales = [...document.querySelectorAll('.bg-accion')].filter((b) => !b.closest('[hidden]'))
    expect(principales.map((b) => b.textContent)).toEqual(['Creá tu materia con su temario'])
  })

  it('no muestra los cuatro accesos', () => {
    render(<PanelDelDocente />)
    expect(accesos()).toBeNull()
  })

  it('«Ver la demo» va como secundario y arranca la demo; la oferta grande no aparece', () => {
    render(<PanelDelDocente />)
    expect(demo()!.classList.contains('bg-accion')).toBe(false)
    fireEvent.click(demo()!)
    expect(estado.arrancar).toHaveBeenCalledOnce()
    expect(estado.esperandoPasos).toBe(true)
  })

  it('sin la demo disponible, sólo el principal', () => {
    estado.demoDisponible = false
    render(<PanelDelDocente />)
    expect(cargar()).toBeTruthy()
    expect(demo()).toBeNull()
  })

  it('la guía arranca plegada (su «Mostrame dónde» es otro principal); se puede abrir', () => {
    render(<PanelDelDocente />)
    expect(guia().hidden).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Tus primeros pasos/ }))
    expect(guia().hidden).toBe(false)
  })

  it.each([
    ['con una materia', { materias: [{ id: 1 }] }],
    ['mientras las materias no se leyeron', { leidas: false }],
    ['si la lectura de materias falló', { conError: true }],
  ])('%s, todo como antes', (_n, cambios) => {
    Object.assign(estado, cambios)
    render(<PanelDelDocente />)
    expect(accesos()).toBeTruthy()
    expect(cargar()).toBeNull()
    expect(guia().hidden).toBe(false)
  })

  it('con un curso del instituto no hace falta temario propio: como antes', () => {
    render(<PanelDelDocente cursosDelInstituto conCursoDelInstituto />)
    expect(accesos()).toBeTruthy()
    expect(cargar()).toBeNull()
  })
})
