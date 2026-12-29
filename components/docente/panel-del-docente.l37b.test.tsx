// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { nulo, estado } = vi.hoisted(() => ({ nulo: () => null, estado: { seccion: 'hoy' } }))
vi.mock('next/dynamic', () => ({ default: () => nulo }))
vi.mock('@/components/docente/materia-de-ejemplo', () => ({ AvisoDeEjemplo: nulo, useMateriaDeEjemplo: () => ({ disponible: true, ejemplos: [] }) }))
vi.mock('@/components/docente/primeros-pasos', async () => {
  const { createElement, useEffect } = await import('react')
  return {
    PrimerosPasos: ({ alMostrar, alContar }: { alMostrar: (m: 'lista') => void; alContar: (c: { hechos: number; total: number; mandada: boolean }) => void }) => {
      useEffect(() => {
        alMostrar('lista')
        alContar({ hechos: 0, total: 5, mandada: false })
      }, [alMostrar, alContar])
      return createElement('div', { 'data-primeros-pasos': '' })
    },
  }
})
vi.mock('@/components/docente/demo-guiada', () => ({ AccionesDeLaDemo: nulo, DemoGuiada: nulo, useDemo: () => ({ arrancar: () => {}, creando: false, error: null }) }))
vi.mock('@/components/docente/esta-semana', () => ({ EstaSemana: nulo }))
vi.mock('@/components/docente/entro-de-nuevo', () => ({ EntroDeNuevo: nulo }))
vi.mock('@/components/docente/inicio-del-docente', () => ({ InicioDelDocente: nulo }))
vi.mock('@/components/docente/use-esta-semana', () => ({ useEstaSemana: () => ({ datos: null, fallo: false }) }))
vi.mock('@/components/docente/copiar-tu-link', () => ({ CopiarTuLink: nulo }))
vi.mock('@/components/docente/esqueletos', () => ({ EsqueletoPanel: nulo }))
vi.mock('@/components/docente/aviso-de-prueba', () => ({ AvisoDePrueba: nulo }))
vi.mock('@/components/docente/estado-del-plan', () => ({ EstadoDelPlan: nulo }))
vi.mock('@/components/docente/contador-del-plan', async () => {
  const { createElement } = await import('react')
  return { ContadorDelPlan: () => createElement('div', { 'data-contador': '' }) }
})
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: nulo }))
vi.mock('@/components/docente/use-plan-docente', () => ({ usePlanDocente: () => ({ datos: null, recargar: () => {}, cargado: true }) }))
vi.mock('@/components/docente/use-panel-docente', () => ({
  usePanelDocente: () => ({
    isSignedIn: true,
    router: { refresh: () => {} },
    isTeacher: true,
    sesionCargando: false,
    seccionDeLaBarra: estado.seccion,
    seccionLista: estado.seccion !== 'hoy',
    teacherPrograms: [],
    materiasLeidas: true,
    materiasConError: false,
    teacherQuizzes: [],
    userProfile: { id: 'd' },
    tareasLeidas: true,
    version: 0,
  }),
}))

import { PanelDelDocente } from './panel-del-docente'
import { INSTITUCION, PRIMEROS_PASOS } from '@/lib/textos'
import { useAppStore } from '@/lib/store'
import { RUTA_DEL_PASO } from '@/lib/onboarding-docente'

const coordinacion = () => document.querySelector('[data-acceso-coordinacion]')!
const antes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const darClases = () => screen.queryByRole('link', { name: INSTITUCION.enHoy.darClases })
const botonDeLaGuia = () => screen.queryByRole('button', { name: /Tus primeros pasos/ })
const conMaterias = (n: number | null) => useAppStore.setState({ materiasDelDocente: n })

beforeEach(() => {
  estado.seccion = 'hoy'
  conMaterias(0)
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('C512 · quien coordina y no tiene materias empieza por la coordinación', () => {
  it('la tarjeta va primera, sin contador, sin primeros pasos ni accesos, con el enlace para dar clases', () => {
    render(<PanelDelDocente coordinacion cursosDelInstituto />)
    const hoy = coordinacion().parentElement!
    expect(hoy.querySelector('a')).toBe(coordinacion())
    expect(document.querySelector('[data-contador]')).toBeNull()
    expect(document.querySelector('[data-primeros-pasos]')).toBeNull()
    expect(botonDeLaGuia()).toBeNull()
    expect(document.body.textContent).not.toContain('0 de 5')
    expect(document.querySelector('[data-sin-materia]')).toBeNull()
    expect(document.querySelector('[data-accesos-grandes]')).toBeNull()
    expect(darClases()!.getAttribute('href')).toBe(RUTA_DEL_PASO.temario)
    expect(darClases()!.textContent).toBe('Dar clases también: creá tu materia')
    expect(antes(coordinacion(), darClases()!)).toBe(true)
    expect(document.querySelectorAll('[data-acceso-coordinacion]')).toHaveLength(1)
  })

  it('con materias propias queda como antes', () => {
    conMaterias(1)
    render(<PanelDelDocente coordinacion />)
    expect(document.querySelector('[data-contador]')).not.toBeNull()
    expect(botonDeLaGuia()).not.toBeNull()
    expect(darClases()).toBeNull()
    expect(antes(document.querySelector('[data-accesos-grandes]')!, coordinacion())).toBe(true)
  })

  it('sin saber todavía cuántas materias hay, no cambia el orden', () => {
    conMaterias(null)
    render(<PanelDelDocente coordinacion />)
    expect(antes(document.querySelector('[data-accesos-leyendo]')!, coordinacion())).toBe(true)
    expect(darClases()).toBeNull()
  })

  it('sin coordinación, sin materia sigue el camino de siempre', () => {
    render(<PanelDelDocente />)
    expect(screen.getByRole('link', { name: PRIMEROS_PASOS.pasos.temario.titulo })).toBeTruthy()
    expect(document.querySelector('[data-contador]')).not.toBeNull()
    expect(darClases()).toBeNull()
  })

  it('fuera de «Hoy» el contador se queda', () => {
    estado.seccion = 'tareas'
    render(<PanelDelDocente coordinacion />)
    expect(document.querySelector('[data-contador]')).not.toBeNull()
  })
})

describe('L37-d · C518: el primer pintado, antes de que lleguen las materias', () => {
  it('si el servidor dice que no tiene materias, ya sale empezando por la coordinación', () => {
    conMaterias(null)
    render(<PanelDelDocente coordinacion coordinaSinMaterias />)
    expect(coordinacion().parentElement!.querySelector('a')).toBe(coordinacion())
    expect(darClases()).not.toBeNull()
    expect(document.querySelector('[data-contador]')).toBeNull()
    expect(document.querySelector('[data-accesos-leyendo]')).toBeNull()
  })

  it('cuando llega la cuenta, manda la cuenta', () => {
    conMaterias(1)
    render(<PanelDelDocente coordinacion coordinaSinMaterias />)
    expect(darClases()).toBeNull()
    expect(document.querySelector('[data-contador]')).not.toBeNull()
  })
})

describe('L46 · C585 · el Hoy de la coordinación tiene su h1', () => {
  it.each([true, false])('sin materias propias: %s', (sinMaterias) => {
    useAppStore.setState({ materiasDelDocente: sinMaterias ? 0 : 2 })
    render(<PanelDelDocente coordinacion cursosDelInstituto coordinaSinMaterias={sinMaterias} />)
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Hoy'])
  })
})
