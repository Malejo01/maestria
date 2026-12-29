// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L55 (C670) · La docente de un instituto sin materias ni cursos abiertos: «Armar mi primer curso» y sin la guía de la particular. */
const { nulo, estado } = vi.hoisted(() => ({ nulo: () => null, estado: { seccion: 'hoy', tareas: [] as unknown[], alumnos: 0, enLaSemana: null as number | null } }))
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
vi.mock('@/components/docente/demo-guiada', () => ({ AccionesDeLaDemo: nulo, DemoGuiada: () => <div data-demo-guiada="" />, useDemo: () => ({ arrancar: () => {}, creando: false, error: null }) }))
vi.mock('@/components/docente/esta-semana', async () => {
  const { createElement } = await import('react')
  return { EstaSemana: () => createElement('div', { 'data-semana-propia': '' }) }
})
vi.mock('@/components/docente/entro-de-nuevo', () => ({ EntroDeNuevo: nulo }))
vi.mock('@/components/docente/inicio-del-docente', () => ({ InicioDelDocente: nulo }))
vi.mock('@/components/docente/use-esta-semana', () => ({ useEstaSemana: () => ({ datos: estado.enLaSemana === null ? null : { resumen: { total: estado.enLaSemana } }, fallo: false }) }))
vi.mock('@/components/docente/copiar-tu-link', () => ({ CopiarTuLink: nulo }))
vi.mock('@/components/docente/esqueletos', () => ({ EsqueletoPanel: nulo }))
vi.mock('@/components/docente/aviso-de-prueba', () => ({ AvisoDePrueba: nulo }))
vi.mock('@/components/docente/estado-del-plan', () => ({ EstadoDelPlan: nulo }))
vi.mock('@/components/docente/contador-del-plan', async () => {
  const { createElement } = await import('react')
  return { ContadorDelPlan: () => createElement('div', { 'data-contador': '' }) }
})
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => <div data-guia="" /> }))
vi.mock('@/components/docente/use-plan-docente', () => ({ usePlanDocente: () => ({ datos: estado.alumnos ? { plan: { alumnos: estado.alumnos, modalidad: null } } : null, recargar: () => {}, cargado: true }) }))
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
    teacherQuizzes: estado.tareas,
    userProfile: { id: 'd' },
    tareasLeidas: true,
    version: 0,
  }),
}))

import { PanelDelDocente } from './panel-del-docente'
import { INSTITUCION, PRIMEROS_PASOS } from '@/lib/textos'
import { useAppStore } from '@/lib/store'

const boton = () => screen.queryByRole('link', { name: INSTITUCION.unirse.armarPrimerCurso })
const hay = (selector: string) => document.querySelector(selector) !== null
const guia = () => ({ pasos: hay('[data-primeros-pasos]'), sinMateria: hay('[data-sin-materia]'), demo: hay('[data-demo-guiada]'), comoFunciona: hay('[data-guia]'), semana: hay('[data-semana-propia]'), contador: hay('[data-contador]') })

beforeEach(() => {
  Object.assign(estado, { seccion: 'hoy', tareas: [], alumnos: 0, enLaSemana: null })
  useAppStore.setState({ materiasDelDocente: 0 })
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('C670 · docente de instituto sin materias propias', () => {
  it('el principal lleva a los cursos, y no hay guía de la particular', () => {
    render(<PanelDelDocente cursosDelInstituto armarPrimerCurso />)
    expect(boton()?.getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(screen.queryByRole('link', { name: PRIMEROS_PASOS.pasos.temario.titulo })).toBeNull()
    expect(guia()).toEqual({ pasos: false, sinMateria: false, demo: false, comoFunciona: false, semana: false, contador: false })
  })
  it('con cursos cerrados dice «Armar un curso», al mismo lugar', () => {
    render(<PanelDelDocente cursosDelInstituto armarPrimerCurso conCursosCerrados />)
    expect(screen.getByRole('link', { name: 'Armar un curso' }).getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(boton()).toBeNull()
  })
  it('si la cuenta del navegador trae materias, el inicio de siempre', () => {
    useAppStore.setState({ materiasDelDocente: 2 })
    render(<PanelDelDocente cursosDelInstituto armarPrimerCurso />)
    expect(boton()).toBeNull()
    expect(guia().pasos).toBe(true)
  })
  it.each([
    ['con tareas', { tareas: [{ id: 'eqa-t' }] }],
    ['con alumnos en el plan', { alumnos: 2 }],
    ['con alumnos en la semana', { enLaSemana: 3 }],
  ])('%s, «Esta semana» no se oculta y el botón sigue', (_caso, datos) => {
    Object.assign(estado, datos)
    render(<PanelDelDocente cursosDelInstituto armarPrimerCurso />)
    expect(guia().semana).toBe(true)
    expect(boton()).toBeTruthy()
  })
  it('la semana leída y vacía sigue oculta', () => {
    estado.enLaSemana = 0
    render(<PanelDelDocente cursosDelInstituto armarPrimerCurso />)
    expect(guia().semana).toBe(false)
  })
  it('la particular no cambia', () => {
    render(<PanelDelDocente />)
    expect(boton()).toBeNull()
    expect(screen.getByRole('link', { name: PRIMEROS_PASOS.pasos.temario.titulo })).toBeTruthy()
    expect(guia()).toMatchObject({ pasos: true, sinMateria: true, demo: true, comoFunciona: true })
  })
})
