// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
// L53: el plan ya llegó; la espera se prueba en teacher-subject-wizard.l53r.
vi.mock('@/components/docente/use-plan-vencido', () => ({ usePlanParaCrear: () => ({ llegado: true, vencido: null }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/teacher',
  useSearchParams: () => new URLSearchParams(''),
}))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { AvisoDeCambiosSinGuardar } from '@/components/sistema/aviso-de-cambios-sin-guardar'
import { CAMBIOS_SIN_GUARDAR as A, WIZARD_TEMARIO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { TeacherProgram } from '@/lib/types'
import { salirPorElLink } from '@/tests/lib/salir-por-un-link'

class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

afterEach(async () => {
  olvidarLecturas()
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})
beforeEach(() => {
  // EQB30.1: un borrador que dejó el caso anterior haría preguntar antes de mostrar los pasos.
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})

const PERFIL = { methodology: 'Resolvemos juntos y después practican.', complexity: 'Intermedia', assessmentStyle: 'mixto', degree: '' }
const materia = {
  id: 5,
  userId: 'docente-prueba',
  subjectName: 'Física de Prueba',
  iconName: 'book-open',
  colorName: 'teal',
  pedagogyProfile: PERFIL,
  units: [{ id: 'u-1', name: 'Unidad uno', topics: [{ id: 't-1', name: 'Tema uno' }] }],
  sourceFileName: null,
  createdAt: '2026-11-01T00:00:00Z',
  nivel: 'Secundario',
  grado: '3er Año',
  jurisdiccion: null,
  createdFrom: 'manual',
} as unknown as TeacherProgram
const FILA = { id: 5, user_id: 'docente-prueba', subject_name: 'Física de Prueba', icon_name: 'book-open', color_name: 'teal', pedagogy_profile: {}, units: [], created_at: '2026-11-01T00:00:00Z' }

function simularRed(guardado: () => Promise<Response>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') return guardado()
      if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: [] }), { status: 200 })
      return new Response(JSON.stringify({ subjects: [] }), { status: 200 })
    }),
  )
}

/** Como en la pantalla real: al guardar, el padre cierra el asistente (`onOpenChange(false)`). */
function Padre() {
  const [abierto, setAbierto] = useState(true)
  return (
    <>
      <AvisoDeCambiosSinGuardar />
      <a href="/hoy">Ir a Hoy</a>
      <TeacherSubjectWizard open={abierto} onOpenChange={setAbierto} onProgramCreated={() => {}} onProgramUpdated={() => {}} programToEdit={materia} />
    </>
  )
}

const editarYGuardar = async () => {
  fireEvent.change(screen.getByDisplayValue('Unidad uno'), { target: { value: 'Unidad editada' } })
  fireEvent.click(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[4]) }))
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name: WIZARD_TEMARIO.guardar }))
  })
}

/** LS466 · El asistente de la materia sigue «con cambios» hasta que el guardado sale bien. */
describe('TeacherSubjectWizard · aviso de cambios sin guardar según el resultado del guardado', () => {
  it('si el servidor rechaza el guardado, al salir por un link aparece el aviso', async () => {
    simularRed(async () => new Response(JSON.stringify({ error: 'Falló' }), { status: 500 }))
    render(<Padre />)
    await editarYGuardar()
    await waitFor(() => expect((screen.getByRole('button', { name: WIZARD_TEMARIO.guardar }) as HTMLButtonElement).disabled).toBe(false))
    expect(await salirPorElLink()).toBe(false)
    expect(screen.getByText(A.titulo)).toBeTruthy()
  })

  it('si falla la red, también', async () => {
    simularRed(async () => Promise.reject(new TypeError('red')))
    render(<Padre />)
    await editarYGuardar()
    await waitFor(() => expect((screen.getByRole('button', { name: WIZARD_TEMARIO.guardar }) as HTMLButtonElement).disabled).toBe(false))
    expect(await salirPorElLink()).toBe(false)
    expect(screen.getByText(A.titulo)).toBeTruthy()
  })

  it('mientras guarda todavía figura con cambios', async () => {
    simularRed(() => new Promise<Response>(() => {}))
    render(<Padre />)
    await editarYGuardar()
    expect(await salirPorElLink()).toBe(false)
    expect(screen.getByText(A.titulo)).toBeTruthy()
  })

  it('si guarda bien, el asistente se cierra y el link sigue su camino', async () => {
    simularRed(async () => new Response(JSON.stringify({ program: FILA }), { status: 200 }))
    render(<Padre />)
    await editarYGuardar()
    await waitFor(() => expect(screen.queryByRole('button', { name: WIZARD_TEMARIO.guardar })).toBeNull())
    expect(await salirPorElLink()).toBe(true)
    expect(screen.queryByText(A.titulo)).toBeNull()
  })
})
