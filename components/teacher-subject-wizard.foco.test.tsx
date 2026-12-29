// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
// L53: el plan ya llegó; la espera se prueba en teacher-subject-wizard.l53r.
vi.mock('@/components/docente/use-plan-vencido', () => ({ usePlanParaCrear: () => ({ llegado: true, vencido: null }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { WIZARD_TEMARIO } from '@/lib/textos'

/** EQB23.3 · Foco al sumar la unidad y al cambiar de paso (H3), y cabecera fija con su X (H10). Datos ficticios. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
  vi.stubGlobal('ResizeObserver', RO)
})

function montar() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: ['4to Año'] }))
      if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects: ['Física'] }))
      return new Response(JSON.stringify({ axes: [{ eje: 'Movimiento', temas: ['MRU', 'MRUV'] }] }))
    }),
  )
  render(<TeacherSubjectWizard open onOpenChange={() => {}} onProgramCreated={() => {}} initialPath="curriculum" />)
}

const continuar = () => fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.continuar }))
const paso = () => document.querySelector('[data-paso-corto]') as HTMLElement

async function llegarAlTemario() {
  fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
  fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
  continuar()
  fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
  continuar()
}

describe('EQB23.3 · el foco en Crear materia', () => {
  it('al cambiar de paso, el foco va a «Paso N de 4» (adelante y atrás)', async () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: /Nivel Secundario/ }))
    fireEvent.click(await screen.findByRole('button', { name: '4to Año' }))
    continuar()
    await waitFor(() => expect(document.activeElement).toBe(paso()))
    expect(paso().textContent).toBe(WIZARD_TEMARIO.pasoDe(2, 4, WIZARD_TEMARIO.pasos[2]))
    fireEvent.click(screen.getByRole('button', { name: WIZARD_TEMARIO.atras }))
    await waitFor(() => expect(paso().textContent).toBe(WIZARD_TEMARIO.pasoDe(1, 4, WIZARD_TEMARIO.pasos[1])))
    await waitFor(() => expect(document.activeElement).toBe(paso()))
  })

  it('después de «Sumar toda la unidad», el foco va al título «Tu temario»', async () => {
    montar()
    await llegarAlTemario()
    const sumar = await screen.findByRole('button', { name: 'Sumar toda la unidad: Movimiento' })
    sumar.focus()
    fireEvent.click(sumar)
    const titulo = await screen.findByRole('heading', { name: WIZARD_TEMARIO.panel.titulo })
    await waitFor(() => expect(document.activeElement).toBe(titulo))
    expect(titulo.getAttribute('tabindex')).toBe('-1')
  })
})

describe('EQB23.3 · la cabecera de Crear materia queda fija', () => {
  it('es sticky, con el fondo del diálogo, y trae la única X', () => {
    montar()
    const cabecera = document.querySelector('[data-cabecera-de-materia]') as HTMLElement
    expect(cabecera.className).toContain('sticky')
    expect(cabecera.className).toContain('bg-background')
    expect(cabecera.parentElement?.getAttribute('role')).toBe('dialog')
    const equis = screen.getAllByRole('button', { name: 'Cerrar' })
    expect(equis).toHaveLength(1)
    expect(cabecera.contains(equis[0])).toBe(true)
  })

  it('al abrir, el foco queda en el diálogo y no en la X', async () => {
    montar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('dialog')))
  })
})
