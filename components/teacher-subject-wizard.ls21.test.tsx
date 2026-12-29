// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
// L53: el plan ya llegó; la espera se prueba en teacher-subject-wizard.l53r.
vi.mock('@/components/docente/use-plan-vencido', () => ({ usePlanParaCrear: () => ({ llegado: true, vencido: null }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { useEffect } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { WIZARD_TEMARIO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { TeacherProgram } from '@/lib/types'

/**
 * LS21 · El asistente del temario arranca limpio en cada apertura SIN un efecto que reinicie ~25 estados:
 * `key` = apertura (como en `share-quiz-dialog`, LS9). Datos ficticios.
 */
const montajes = vi.hoisted(() => ({ cuenta: 0 }))
const toast = vi.hoisted(() => vi.fn())
// El asistente llama a `useToast` en su propio render: un efecto de montaje acá cuenta cuántas veces se montó el interno.
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => {
    useEffect(() => {
      montajes.cuenta += 1
    }, [])
    return { toast }
  },
}))
vi.mock('@/components/program-file-import', () => ({
  ProgramFileImport: (props: { onNivelSugerido?: (s: { nivel: string; grado: string } | null) => void; onUnitsSuggested: (u: unknown[]) => void }) => (
    <button
      type="button"
      onClick={() => {
        props.onUnitsSuggested([{ id: 'x', name: 'Óptica', topics: [{ id: 'y', name: 'Reflexión' }] }])
        props.onNivelSugerido?.({ nivel: 'Secundario', grado: '2do año' })
      }}
    >
      Leer archivo ficticio
    </button>
  ),
}))

// LS136 · Sin un servidor, la lectura del plan oficial contestaba con un error después de la última aserción y movía el estado fuera de act.
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(async () => {
  montajes.cuenta = 0
  toast.mockClear()
  olvidarLecturas()
  cleanup()
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

function programa(extra: Partial<TeacherProgram> = {}): TeacherProgram {
  return {
    id: 1,
    userId: 'docente-prueba',
    subjectName: 'Física de Prueba',
    iconName: 'book-open',
    colorName: 'teal',
    pedagogyProfile: {} as TeacherProgram['pedagogyProfile'],
    units: [{ id: 'u-1', name: 'Unidad uno', topics: [{ id: 't-1', name: 'Tema uno' }] }],
    sourceFileName: null,
    createdAt: '2026-11-01T00:00:00Z',
    nivel: 'Secundario',
    grado: '3er Año',
    jurisdiccion: null,
    createdFrom: 'manual',
    ...extra,
  } as TeacherProgram
}

type Props = React.ComponentProps<typeof TeacherSubjectWizard>
const base: Props = { open: true, onOpenChange: () => {}, onProgramCreated: () => {}, onProgramUpdated: () => {} }
const pasoBoton = (n: 1 | 2 | 3 | 4) => screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[n]) })

describe('TeacherSubjectWizard · LS21 · arranque limpio por apertura', () => {
  it('abrir, cambiar, cerrar y reabrir: vuelve a lo guardado, sin rastro de lo que se tocó', async () => {
    const materia = programa()
    const { rerender } = render(<TeacherSubjectWizard {...base} programToEdit={materia} />)
    fireEvent.click(pasoBoton(2))
    const nombre = await screen.findByDisplayValue('Física de Prueba')
    fireEvent.change(nombre, { target: { value: 'Otra cosa' } })
    expect(screen.getByDisplayValue('Otra cosa')).toBeTruthy()

    // El padre cierra y limpia lo que se editaba, en el mismo render.
    rerender(<TeacherSubjectWizard {...base} open={false} programToEdit={null} />)
    await waitFor(() => expect(screen.queryByDisplayValue('Otra cosa')).toBeNull())

    rerender(<TeacherSubjectWizard {...base} open programToEdit={materia} />)
    // Abre en el temario (la materia tiene nivel y año) y el nombre es el guardado.
    expect(pasoBoton(3).getAttribute('aria-current')).toBe('step')
    fireEvent.click(pasoBoton(2))
    expect(await screen.findByDisplayValue('Física de Prueba')).toBeTruthy()
    expect(screen.queryByDisplayValue('Otra cosa')).toBeNull()
  })

  it('de editar a crear: la segunda apertura es un alta en blanco', async () => {
    const { rerender } = render(<TeacherSubjectWizard {...base} programToEdit={programa()} />)
    expect(screen.getByText(WIZARD_TEMARIO.tituloEditar)).toBeTruthy()
    rerender(<TeacherSubjectWizard {...base} open={false} programToEdit={null} />)
    await waitFor(() => expect(screen.queryByText(WIZARD_TEMARIO.tituloEditar)).toBeNull())
    rerender(<TeacherSubjectWizard {...base} open programToEdit={null} initialPath="curriculum" />)
    expect(screen.getByText(WIZARD_TEMARIO.tituloCrear)).toBeTruthy()
    expect(pasoBoton(1).getAttribute('aria-current')).toBe('step')
  })

  it('no se remonta al cerrar (ni cuando el padre limpia la materia a la vez): sólo al abrir', () => {
    const materia = programa()
    const { rerender } = render(<TeacherSubjectWizard {...base} programToEdit={materia} />)
    expect(montajes.cuenta).toBe(1)
    rerender(<TeacherSubjectWizard {...base} open={false} programToEdit={null} initialPath={null} />)
    expect(montajes.cuenta).toBe(1)
    rerender(<TeacherSubjectWizard {...base} open={false} programToEdit={null} initialPath="manual" />)
    expect(montajes.cuenta).toBe(1)
    rerender(<TeacherSubjectWizard {...base} open programToEdit={materia} />)
    expect(montajes.cuenta).toBe(2)
    // Cambiar la materia con el asistente abierto no pisa el borrador.
    rerender(<TeacherSubjectWizard {...base} open programToEdit={programa({ subjectName: 'Otra' })} />)
    expect(montajes.cuenta).toBe(2)
  })

  it('el año que se leyó del archivo se precarga; si el docente lo cambia o lo borra, manda lo suyo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const cuerpo = String(url).includes('/grades') ? { grades: ['1er Año', '2do Año', '3er Año'] } : { subjects: [], axes: [] }
        return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }),
    )
    render(<TeacherSubjectWizard {...base} initialPath="import" />)
    fireEvent.change(await screen.findByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
    fireEvent.click(await screen.findByRole('button', { name: 'Leer archivo ficticio' }))
    fireEvent.click(pasoBoton(1))

    const anio = () => document.getElementById('wizard-grado') as HTMLInputElement
    await waitFor(() => expect(anio().value).toBe('2do Año'))

    fireEvent.click(screen.getByRole('button', { name: '3er Año' }))
    expect(anio().value).toBe('3er Año')
    fireEvent.change(anio(), { target: { value: '' } })
    // Borrarlo a mano no lo vuelve a poner.
    expect(anio().value).toBe('')
  })
})
