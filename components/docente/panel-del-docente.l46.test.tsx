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
vi.mock('@/components/docente/esta-semana', async () => {
  const { createElement } = await import('react')
  return { EstaSemana: () => createElement('div', { 'data-semana-propia': '' }) }
})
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
import { CURSOS_INSTITUTO, ESTA_SEMANA } from '@/lib/textos'
import { useAppStore } from '@/lib/store'

const T = CURSOS_INSTITUTO.docente.enHoy
const botonDeLaGuia = () => screen.queryByRole('button', { name: /Tus primeros pasos/ })

beforeEach(() => {
  estado.seccion = 'hoy'
  useAppStore.setState({ materiasDelDocente: 0 })
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('C579 · docente con un curso del instituto y sin materias propias', () => {
  const dibujar = () => render(<PanelDelDocente cursosDelInstituto conCursoDelInstituto soloCursosDelInstituto />)

  it('sin la línea del plan ni los primeros pasos', () => {
    dibujar()
    expect(document.querySelector('[data-contador]')).toBeNull()
    expect(document.querySelector('[data-primeros-pasos]')).toBeNull()
    expect(botonDeLaGuia()).toBeNull()
  })
  it('«Esta semana» manda al seguimiento', () => {
    dibujar()
    expect(screen.getByRole('heading', { name: ESTA_SEMANA.titulo })).toBeTruthy()
    expect(screen.getByText(T.avanceEnSeguimiento)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.verSeguimiento }).getAttribute('href')).toBe('/teacher/institucion/seguimiento')
    expect(document.querySelector('[data-semana-propia]')).toBeNull()
    expect(document.querySelector('[data-reserva="esta-semana"]')).toBeNull()
  })
  it('sin ese caso, todo como estaba', () => {
    render(<PanelDelDocente cursosDelInstituto conCursoDelInstituto />)
    expect(document.querySelector('[data-contador]')).not.toBeNull()
    expect(document.querySelector('[data-primeros-pasos]')).not.toBeNull()
    expect(document.querySelector('[data-semana-propia]')).not.toBeNull()
    expect(screen.queryByText(T.avanceEnSeguimiento)).toBeNull()
  })
})
