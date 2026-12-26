// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { SUBIR_PROGRAMA, WIZARD_TEMARIO } from '@/lib/textos'
import type { TeacherProgram } from '@/lib/types'

/**
 * Tanda AF · AF2 — modoSubirPrograma (AE3), caracterizado antes del refactor.
 *
 * El lector de archivos es un stream NDJSON contra la IA: acá se reemplaza por
 * un botón que entrega unidades ficticias por las MISMAS props que usa el
 * wizard (`onUnitsSuggested`, `onSourceMetaChange`). Lo que se prueba es lo que
 * el wizard hace con ellas: completar la MISMA materia con PATCH, nunca crear otra.
 * Va en su propio archivo porque el mock del lector es de todo el módulo.
 */
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('@/components/program-file-import', () => ({
  ProgramFileImport: (props: {
    onUnitsSuggested: (u: unknown[]) => void
    onSourceMetaChange: (m: unknown) => void
  }) => (
    <button
      type="button"
      onClick={() => {
        props.onSourceMetaChange({ sourceFileName: 'programa-ficticio.pdf', sourceMimeType: 'application/pdf', sourceFileSizeBytes: 1234 })
        props.onUnitsSuggested([{ id: 'x', name: 'Óptica', topics: [{ id: 'y', name: 'Reflexión' }] }])
      }}
    >
      Leer archivo ficticio
    </button>
  ),
}))

afterEach(async () => {
  toast.mockClear()
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

const pendiente = {
  id: 9,
  userId: 'docente-prueba',
  subjectName: 'Física de Prueba',
  iconName: 'book-open',
  colorName: 'teal',
  pedagogyProfile: { methodology: 'Resolvemos juntos y después practican.', complexity: 'Intermedia', assessmentStyle: 'mixto', degree: '' },
  units: [],
  sourceFileName: null,
  createdAt: '2026-11-01T00:00:00Z',
  nivel: 'Secundario',
  grado: '4to Año',
  jurisdiccion: null,
  createdFrom: 'manual',
} as unknown as TeacherProgram

describe('TeacherSubjectWizard · modoSubirPrograma (AE3)', () => {
  it('leer el archivo y guardar: PATCH a /api/teacher/programs/9 con las unidades leídas, nunca POST', async () => {
    const llamadas: { url: string; method?: string; body?: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        llamadas.push({ url, method: init?.method, body: init?.body as string | undefined })
        if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: [] }))
        if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects: [] }))
        return new Response(JSON.stringify({ program: { id: 9, subject_name: 'Física de Prueba', units: [], created_at: '2026-11-02T00:00:00Z' } }))
      }),
    )
    const actualizada = vi.fn()
    const creada = vi.fn()
    render(
      <TeacherSubjectWizard open onOpenChange={() => {}} initialPath="import" programToEdit={pendiente} onProgramUpdated={actualizada} onProgramCreated={creada} />,
    )

    expect(screen.getByText(SUBIR_PROGRAMA.detalleDelArmado)).toBeTruthy()
    expect(screen.getByText(SUBIR_PROGRAMA.explicacion)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Leer archivo ficticio' }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[4]) }))
    fireEvent.click(await screen.findByRole('button', { name: WIZARD_TEMARIO.guardar }))

    await waitFor(() => expect(actualizada).toHaveBeenCalledTimes(1))
    const guardados = llamadas.filter((l) => l.method === 'POST' || l.method === 'PATCH')
    expect(guardados).toHaveLength(1)
    expect(guardados[0].url).toBe('/api/teacher/programs/9')
    expect(guardados[0].method).toBe('PATCH')
    expect(JSON.parse(guardados[0].body!)).toMatchObject({
      subjectName: 'Física de Prueba',
      nivel: 'Secundario',
      grado: '4to Año',
      createdFrom: 'upload',
      sourceFileName: 'programa-ficticio.pdf',
      sourceMimeType: 'application/pdf',
      units: [{ name: 'Óptica', topics: [{ name: 'Reflexión', origin: 'custom' }] }],
    })
    expect(creada).not.toHaveBeenCalled()
  })
})
