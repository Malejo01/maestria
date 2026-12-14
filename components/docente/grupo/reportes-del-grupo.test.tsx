// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ReportesDelGrupo } from './reportes-del-grupo'
import { REPORTES_DEL_GRUPO as T } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const reporte = { id: 1, texto: 'La respuesta está mal', dondeQuedo: { cuestionario: 'Tarea 1', cuestionarioId: 5, preguntaIndice: 2 }, pregunta: { question: '¿Cuánto es 2+2?' } }

describe('ReportesDelGrupo — plegado a una línea (AG)', () => {
  it('muestra una línea con la cuenta y despliega el detalle al tocarla', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ reportes: [reporte] }), { status: 200 })))
    render(<ReportesDelGrupo grupoId={4} />)
    const linea = await screen.findByRole('button', { name: T.titulo(1) })
    expect(linea.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('«La respuesta está mal»').closest('ul')?.className).toContain('hidden')
    fireEvent.click(linea)
    expect(linea.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('«La respuesta está mal»').closest('ul')?.className).not.toContain('hidden')
  })

  it('sin reportes no se dibuja nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ reportes: [] }), { status: 200 })))
    const { container } = render(<ReportesDelGrupo grupoId={4} />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    // Se vacían las promesas pendientes: se afirma que NO se dibuja nada y no hay evento que esperar (la lectura ya terminó o está por terminar).
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(container.textContent).toBe('')
  })
})
