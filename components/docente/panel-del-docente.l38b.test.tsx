// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { nulo, estado } = vi.hoisted(() => ({ nulo: () => null, estado: { seccion: 'hoy', semana: { datos: null as unknown, fallo: false } } }))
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
vi.mock('@/components/docente/subir-programa-diferido', () => ({ SubirPrograma: nulo, useSubirPrograma: () => ({ abrir: () => {}, botonProps: () => ({}), dialogoProps: {} }) }))
vi.mock('@/components/docente/entro-de-nuevo', () => ({ EntroDeNuevo: nulo }))
vi.mock('@/components/docente/inicio-del-docente', () => ({ InicioDelDocente: nulo }))
vi.mock('@/components/docente/use-esta-semana', () => ({ EVENTO_VER_DETALLE_SEMANA: 'ver', useEstaSemana: () => ({ ...estado.semana, leer: async () => {} }) }))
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
import { ESTA_SEMANA } from '@/lib/textos'
import { useAppStore } from '@/lib/store'

const semanaCon = (total: number) => ({
  datos: {
    resumen: { total, practicaron: 0, nadie: false, frase: 'La frase de la semana.', filas: [] },
    ultimaTarea: null,
    programaPendiente: null,
    examenes: [],
  },
  fallo: false,
})
const reserva = () => document.querySelector('[data-reserva="esta-semana"]')
const semanaVacia = () => document.querySelector('[data-esta-semana-vacia="sin-alumnos"]')
const conMaterias = (n: number | null) => useAppStore.setState({ materiasDelDocente: n })

beforeEach(() => {
  estado.semana = semanaCon(0)
  conMaterias(0)
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('L38-b · C522: quien coordina y no da clases no lee sobre alumnos propios', () => {
  it('sin alumnos, «Esta semana» no se dibuja', () => {
    render(<PanelDelDocente coordinacion />)
    expect(semanaVacia()).toBeNull()
    expect(document.body.textContent).not.toContain('tu primer alumno')
  })

  it('tampoco en el primer pintado, con la cuenta todavía sin llegar (C518)', () => {
    conMaterias(null)
    render(<PanelDelDocente coordinacion coordinaSinMaterias />)
    expect(document.body.textContent).not.toContain('tu primer alumno')
  })

  it('mientras se lee, no reserva lugar para algo que no va a aparecer', () => {
    estado.semana = { datos: null, fallo: false }
    render(<PanelDelDocente coordinacion />)
    expect(reserva()).toBeNull()
  })

  it('con alumnos se muestra como siempre', () => {
    estado.semana = semanaCon(2)
    render(<PanelDelDocente coordinacion />)
    expect(screen.getByText('La frase de la semana.')).toBeTruthy()
  })

  it('si la lectura falla, se sigue avisando', () => {
    estado.semana = { datos: null, fallo: true }
    render(<PanelDelDocente coordinacion />)
    expect(screen.getByText(ESTA_SEMANA.fallo.detalle)).toBeTruthy()
  })

  it('sin coordinación, o con materias propias, el vacío queda como antes', () => {
    render(<PanelDelDocente />)
    expect(screen.getByText(ESTA_SEMANA.vacio.detalle)).toBeTruthy()
    cleanup()
    conMaterias(1)
    render(<PanelDelDocente coordinacion />)
    expect(screen.getByText(ESTA_SEMANA.vacio.detalle)).toBeTruthy()
  })
})
