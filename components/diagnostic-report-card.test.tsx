// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { DiagnosticReportCard } from './diagnostic-report-card'
import { dejarPasar } from '@/tests/lib/turnos'

/**
 * Tanda AF · AF4. El reporte del diagnóstico del alumno no reserva lugar ni
 * muestra un texto de carga: la mayoría de los alumnos no tiene diagnóstico y
 * un recuadro que aparece y desaparece mueve toda la página. Fetch simulado.
 */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DiagnosticReportCard — mientras carga (AF4)', () => {
  it('no dibuja nada ni dice «Buscando tu diagnóstico…» mientras la lectura sigue en curso', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    const { container } = render(<DiagnosticReportCard />)
    // Se deja pasar un rato: comprueba que sigue vacío, sin spinner ni texto.
    await dejarPasar(50)
    expect(container.innerHTML).toBe('')
    expect(screen.queryByText(/Buscando/)).toBeNull()
  })

  it('si el alumno no rindió el diagnóstico, sigue sin dibujar nada (silencio legítimo)', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ report: null })))
    vi.stubGlobal('fetch', f)
    const { container } = render(<DiagnosticReportCard />)
    await waitFor(() => expect(f).toHaveBeenCalled())
    // Se vacían las promesas pendientes: comprueba que NO se dibuja nada.
    await vaciarPromesas()
    expect(container.innerHTML).toBe('')
  })

  it('si la consulta falla, SÍ se ve el aviso (no se confunde con «no rindió»)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Falló de prueba' }), { status: 500 })))
    render(<DiagnosticReportCard />)
    expect(await screen.findByText(/No pudimos cargar tu reporte del diagnóstico/)).toBeTruthy()
    expect(screen.getByText(/Falló de prueba/)).toBeTruthy()
  })

  it('con un reporte, aparece algo recién cuando llegó (nunca un texto de carga antes)', async () => {
    let soltar: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((res) => (soltar = res))))
    const { container } = render(<DiagnosticReportCard />)
    expect(container.innerHTML).toBe('')
    soltar(
      new Response(
        JSON.stringify({ report: { date: '2026-08-20', attempts: 1, units: [], unattributedAnswers: 0, shortAnswerTotal: 0 } }),
      ),
    )
    await waitFor(() => expect(container.innerHTML).not.toBe(''))
    expect(screen.queryByText(/Buscando/)).toBeNull()
  })
})
