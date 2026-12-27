// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

// EQB16.3 · Una carga de /teacher pide el plan como mucho una vez, y ninguna si la página lo trajo del servidor.
// El avatar del menú (en el marco) monta y corre sus efectos ANTES de que la página hidrate: por eso se dibuja primero.

const url = vi.hoisted(() => ({ q: 'seccion=tareas' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(url.q),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }),
  signOut: vi.fn(),
}))
const real = vi.hoisted(() => ({ MisTareas: null as null | ((p: Record<string, unknown>) => unknown) }))
vi.mock('next/dynamic', () => ({
  default: (cargar: () => Promise<unknown>) => (props: Record<string, unknown>) => (String(cargar).includes('mis-tareas') && real.MisTareas ? real.MisTareas(props) : null),
}))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => ({}) }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/components/caparazon/recorrido-perezoso', () => ({ Recorrido: () => null }))
vi.mock('@/components/docente/materia-de-ejemplo', () => ({ AvisoDeEjemplo: () => null, EVENTO_EJEMPLO: 'ejemplo' }))
vi.mock('@/components/docente/primeros-pasos', () => ({ PrimerosPasos: () => null }))
vi.mock('@/components/docente/demo-guiada', () => ({ AccionesDeLaDemo: () => null, DemoGuiada: () => null }))
vi.mock('@/components/docente/item-ver-la-demo', () => ({ ItemVerLaDemo: () => null }))
vi.mock('@/components/docente/aviso-de-prueba', () => ({ AvisoDePrueba: () => null }))
vi.mock('@/components/docente/estado-del-plan', () => ({ EstadoDelPlan: () => null }))
vi.mock('@/components/docente/contador-del-plan', () => ({ ContadorDelPlan: () => null }))
vi.mock('@/components/docente/inicio-del-docente', () => ({ InicioDelDocente: () => null }))
vi.mock('@/components/docente/esta-semana', () => ({ EstaSemana: () => null }))
vi.mock('@/components/docente/entro-de-nuevo', () => ({ EntroDeNuevo: () => null }))
vi.mock('@/components/docente/accesos-grandes', () => ({ AccesosGrandes: () => null }))
vi.mock('@/components/docente/use-esta-semana', () => ({ useEstaSemana: () => ({ datos: null, fallo: false }) }))

import { PanelDelDocente } from './panel-del-docente'
import { MisTareas } from './mis-tareas'
import { MenuUsuario } from '@/components/caparazon/menu-usuario'
import type { PlanDelPanel } from './use-plan-docente'
import { useAppStore } from '@/lib/store'
import { olvidarLecturas } from '@/lib/pedir-json'
import { dejarPasar } from '@/tests/lib/turnos'

real.MisTareas = MisTareas as unknown as typeof real.MisTareas

const plan = { plan: { estado: 'activo', modalidad: 'curso', alumnos: 2, cupoGratis: 2 }, renovar: null } as unknown as PlanDelPanel
const pedidos: string[] = []
const delPlan = () => pedidos.filter((u) => u.startsWith('/api/teacher/plan'))
const pausa = () =>
  act(async () => {
    await dejarPasar(30)
  })

beforeEach(() => {
  pedidos.length = 0
  olvidarLecturas()
  window.history.replaceState(null, '', '/teacher')
  useAppStore.setState({ teacherQuizzes: [], teacherSection: 'materias', teacherPrograms: [], userProfile: null })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: string) => {
      const u = String(entrada)
      pedidos.push(u)
      if (u.startsWith('/api/teacher/programs')) return new Response(JSON.stringify({ programs: [{ id: 1, subjectName: 'Economía', level: 'secundario', units: [] }] }))
      if (u.startsWith('/api/teacher/quizzes')) return new Response(JSON.stringify({ quizzes: [] }))
      if (u.startsWith('/api/teacher/plan')) return new Response(JSON.stringify(plan))
      return new Response('{}')
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function cargar(seccion: string, delServidor: boolean) {
  url.q = seccion
  render(<MenuUsuario nombre="Laura" email="l@ejemplo.test" rol="DOCENTE" vistaPrevia={false} />)
  await pausa()
  render(<PanelDelDocente planInicial={delServidor ? plan : undefined} tareasIniciales={seccion === 'seccion=tareas' ? [] : undefined} />)
  await pausa()
  await pausa()
}

describe('EQB16.3 · el plan se pide como mucho una vez por carga', () => {
  it.each([
    ['Mis tareas', 'seccion=tareas'],
    ['Hoy', ''],
  ])('%s con el plan del servidor: ningún GET', async (_nombre, seccion) => {
    await cargar(seccion, true)
    expect(pedidos.some((u) => u.startsWith('/api/teacher/programs'))).toBe(true)
    expect(delPlan()).toEqual([])
    // El avatar recibe igual el plan.
    expect(document.querySelector('[data-plan="activo"]')).not.toBeNull()
  })

  it.each([
    ['Mis tareas', 'seccion=tareas'],
    ['Hoy', ''],
  ])('%s sin el plan del servidor: un GET', async (_nombre, seccion) => {
    await cargar(seccion, false)
    expect(delPlan()).toHaveLength(1)
  })

  it('fuera de /teacher el avatar pide el plan al montar, sin esperar a nadie', async () => {
    window.history.replaceState(null, '', '/teacher/calendario')
    render(<MenuUsuario nombre="Laura" email="l@ejemplo.test" rol="DOCENTE" vistaPrevia={false} />)
    await pausa()
    expect(delPlan()).toHaveLength(1)
  })
})
