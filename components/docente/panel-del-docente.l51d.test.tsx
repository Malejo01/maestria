// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

/** L51 (C618) · «0 alumnos en tu curso» no se muestra en ninguna sección si solo da cursos del instituto. */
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
import { useAppStore } from '@/lib/store'

beforeEach(() => useAppStore.setState({ materiasDelDocente: 1 }))
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const contador = () => document.querySelector('[data-contador]')

describe.each(['hoy', 'materias', 'tareas', 'alumnos'])('la línea del plan en «%s»', (seccion) => {
  beforeEach(() => {
    estado.seccion = seccion
  })
  it('sin ella si solo da cursos del instituto', () => {
    render(<PanelDelDocente conCursoDelInstituto sinLineaDelPlan />)
    expect(contador()).toBeNull()
  })
  it('como siempre si no', () => {
    render(<PanelDelDocente />)
    expect(contador()).not.toBeNull()
  })
})
