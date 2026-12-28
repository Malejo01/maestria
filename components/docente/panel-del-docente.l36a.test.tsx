// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { nulo, estado } = vi.hoisted(() => ({
  nulo: () => null,
  estado: {
    materias: [] as unknown[],
    leidas: true,
    conError: false,
    demoDisponible: true,
    arrancar: vi.fn(),
    esperandoPasos: undefined as boolean | undefined,
    pasosSinMateria: undefined as boolean | undefined,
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
    PrimerosPasos: ({ sinMateria, alMostrar, alContar }: { sinMateria?: boolean; alMostrar: (m: 'lista') => void; alContar: (c: { hechos: number; total: number; mandada: boolean }) => void }) => {
      estado.pasosSinMateria = sinMateria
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
import { PRIMEROS_PASOS } from '@/lib/textos'
import { useAppStore } from '@/lib/store'

/** C504 · La cuenta sin filtros del store: la que habría dejado la lectura que simula `estado`. */
const contarMaterias = () => useAppStore.setState({ materiasDelDocente: estado.leidas && !estado.conError ? estado.materias.length : null })

beforeEach(() => {
  Object.assign(estado, { materias: [], leidas: false, conError: false })
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})
const renderPanel = () => {
  contarMaterias()
  return render(<PanelDelDocente />)
}
const lugar = () => document.querySelector('[data-accesos-grandes]')
const esqueleto = () => document.querySelector('[data-accesos-leyendo]')

describe('C500 · sin materia, nada que después desaparezca', () => {
  it('antes de leer las materias no hay ningún botón de acceso', () => {
    renderPanel()
    expect(esqueleto()!.getAttribute('aria-busy')).toBe('true')
    expect(esqueleto()!.querySelectorAll('a, button')).toHaveLength(0)
    expect(lugar()).toBeNull()
    expect(document.querySelector('[data-sin-materia]')).toBeNull()
  })

  it('leídas y sin ninguna, aparece el camino de la materia y no los accesos', () => {
    const { rerender } = renderPanel()
    estado.leidas = true
    contarMaterias()
    rerender(<PanelDelDocente />)
    expect(screen.getByRole('link', { name: PRIMEROS_PASOS.pasos.temario.titulo })).toBeTruthy()
    expect(lugar()).toBeNull()
    expect(esqueleto()).toBeNull()
  })

  it.each([
    ['con una materia', { materias: [{ id: 1 }] }],
    ['si la lectura falló', { conError: true }],
  ])('%s, aparecen los accesos', (_n, cambios) => {
    Object.assign(estado, { leidas: true }, cambios)
    renderPanel()
    expect(esqueleto()).toBeNull()
    expect(lugar()!.querySelectorAll('a')).toHaveLength(4)
  })
})

describe('C504 · un filtro en «Mis materias» no deja a «Hoy» sin materia', () => {
  it('con un filtro y la lista vacía, «Hoy» sigue con los accesos', () => {
    Object.assign(estado, { leidas: true })
    useAppStore.setState({ materiasDelDocente: 2 })
    render(<PanelDelDocente />)
    expect(lugar()!.querySelectorAll('a')).toHaveLength(4)
    expect(document.querySelector('[data-sin-materia]')).toBeNull()
  })

  it('sin la cuenta sin filtros todavía, es «leyendo»', () => {
    Object.assign(estado, { leidas: true })
    useAppStore.setState({ materiasDelDocente: null })
    render(<PanelDelDocente />)
    expect(esqueleto()).toBeTruthy()
    expect(document.querySelector('[data-sin-materia]')).toBeNull()
  })
})
