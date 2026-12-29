// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
// L53: el plan ya llegó; la espera se prueba en teacher-subject-wizard.l53r.
vi.mock('@/components/docente/use-plan-vencido', () => ({ usePlanParaCrear: () => ({ llegado: true, vencido: null }) }))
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
  // El borrador local de un caso taparía los pasos del siguiente (se limpia ya desmontado).
  localStorage.clear()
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

describe('TeacherSubjectWizard · subir el programa sin archivo (L14-b)', () => {
  function simular(subjects: string[]) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: ['4to Año'] }))
        if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects }))
        return new Response(JSON.stringify({ axes: [{ eje: 'Movimiento', temas: ['MRU'] }] }))
      }),
    )
  }
  const montar = () =>
    render(<TeacherSubjectWizard open onOpenChange={() => {}} initialPath="import" programToEdit={pendiente} onProgramUpdated={() => {}} onProgramCreated={() => {}} />)
  const boton = (name: string) => screen.queryByRole('button', { name })

  it('el archivo va primero y debajo están «¿No tenés archivo?» y los dos botones secundarios', async () => {
    simular(['Física de Prueba'])
    montar()
    const archivo = screen.getByRole('button', { name: 'Leer archivo ficticio' })
    const pregunta = screen.getByText(SUBIR_PROGRAMA.sinArchivoPregunta)
    const plan = await screen.findByRole('button', { name: SUBIR_PROGRAMA.usarElPlan })
    const escribir = screen.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo })
    const sigue = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(sigue(archivo, pregunta)).toBe(true)
    expect(sigue(pregunta, plan)).toBe(true)
    expect(sigue(plan, escribir)).toBe(true)
    expect(pregunta.className).toContain('nota')
    expect(pregunta.className).toContain('text-texto-suave')
  })

  it('«Usar el plan oficial» abre el plan en el mismo paso, con el foco ahí y el archivo todavía a la vista', async () => {
    simular(['Física de Prueba'])
    montar()
    expect(screen.queryByText(WIZARD_TEMARIO.plan.titulo)).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: SUBIR_PROGRAMA.usarElPlan }))
    expect(await screen.findByRole('button', { name: /^Movimiento/ })).toBeTruthy()
    await waitFor(() => expect(document.activeElement?.textContent).toContain(WIZARD_TEMARIO.plan.titulo))
    expect(boton('Leer archivo ficticio')).toBeTruthy()
  })

  it('«Escribirlo yo» abre una unidad en blanco con el foco en su nombre, sin sumar otra al tocarlo de nuevo', async () => {
    simular(['Física de Prueba'])
    montar()
    fireEvent.click(screen.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo }))
    const nombre = await screen.findByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)
    await waitFor(() => expect(document.activeElement).toBe(nombre))
    fireEvent.click(screen.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo }))
    expect(screen.getAllByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)).toHaveLength(1)
    expect(document.activeElement).toBe(nombre)
  })

  it('«Escribirlo yo» y después «Usar el plan oficial»: la unidad en blanco se va y no frena el guardado', async () => {
    simular(['Física de Prueba'])
    montar()
    const plan = await screen.findByRole('button', { name: SUBIR_PROGRAMA.usarElPlan })
    fireEvent.click(screen.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo }))
    expect(await screen.findByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)).toBeTruthy()
    fireEvent.click(plan)
    expect(screen.queryByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: /^Movimiento/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar MRU' }))
    expect(screen.getAllByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad)).toHaveLength(1)
    expect(screen.queryByText(WIZARD_TEMARIO.bloqueos.unidadSinNombre)).toBeNull()
  })

  it('al pasar al plan oficial, una unidad con nombre se conserva', async () => {
    simular(['Física de Prueba'])
    montar()
    const plan = await screen.findByRole('button', { name: SUBIR_PROGRAMA.usarElPlan })
    fireEvent.click(screen.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo }))
    fireEvent.change(await screen.findByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad), { target: { value: 'Óptica' } })
    fireEvent.click(plan)
    expect((screen.getByPlaceholderText(WIZARD_TEMARIO.panel.nombreUnidad) as HTMLInputElement).value).toBe('Óptica')
  })

  it('sin plan oficial para ese nivel y año, solo queda «Escribirlo yo»', async () => {
    simular([])
    montar()
    await waitFor(() => expect(boton(SUBIR_PROGRAMA.usarElPlan)).toBeNull())
    expect(boton('Leer archivo ficticio')).toBeTruthy()
    expect(boton(SUBIR_PROGRAMA.escribirlo)).toBeTruthy()
  })
})
