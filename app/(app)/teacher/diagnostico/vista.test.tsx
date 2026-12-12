// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@/components/diagnostic-course-report', () => ({
  DiagnosticCourseReport: ({ report }: { report: { etiqueta: string } }) => <p>reporte {report.etiqueta}</p>,
}))

import { DiagnosticoDelDiezDeAgosto } from './vista'
import { olvidarLecturas } from '@/lib/pedir-json'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status })
const reporte = (etiqueta: string) => ({ report: { etiqueta, students: 1, attempts: 1 } })
const PROGRAMAS = { programs: [{ id: 3, subjectName: 'Álgebra' }] }

let llamadas: string[] = []
beforeEach(() => {
  llamadas = []
  olvidarLecturas()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/teacher/diagnostico · LS76 · lecturas', () => {
  it('lee los programas y el reporte una sola vez cada uno', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      llamadas.push(url)
      return url.includes('diagnostic-report') ? json(reporte('mapa')) : json(PROGRAMAS)
    }))
    render(<DiagnosticoDelDiezDeAgosto />)
    await screen.findByText('reporte mapa')
    expect(llamadas.filter((l) => l.startsWith('/api/teacher/programs'))).toHaveLength(1)
    expect(llamadas.filter((l) => l.startsWith('/api/teacher/diagnostic-report'))).toHaveLength(1)
  })

  it('al cambiar de programa, una respuesta vieja que llega tarde no pisa la nueva', async () => {
    let soltarMapa: (r: Response) => void = () => {}
    const mapaTarde = new Promise<Response>((r) => { soltarMapa = r })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      llamadas.push(url)
      if (url.startsWith('/api/teacher/programs')) return json(PROGRAMAS)
      return url.includes('programa=3') ? json(reporte('algebra')) : mapaTarde
    }))
    render(<DiagnosticoDelDiezDeAgosto />)
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: '3' } })
    await screen.findByText('reporte algebra')
    soltarMapa(json(reporte('mapa')))
    // Se vacían las promesas pendientes: comprueba que la respuesta tardía NO pisa el reporte.
    await vaciarPromesas()
    expect(screen.queryByText('reporte mapa')).toBeNull()
    expect(screen.getByText('reporte algebra')).toBeTruthy()
  })

  it('un error del servidor se ve como error, no como «sin datos»', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.includes('diagnostic-report') ? json({ error: 'Se rompió el reporte' }, 500) : json(PROGRAMAS)))
    render(<DiagnosticoDelDiezDeAgosto />)
    await waitFor(() => expect(screen.getByText(/Se rompió el reporte/)).toBeTruthy())
  })

  it('si el pedido nuevo falla, no queda el reporte viejo junto al error; «Reintentar» lo vuelve a pedir', async () => {
    let falla = true
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('/api/teacher/programs')) return json(PROGRAMAS)
      if (!url.includes('programa=3')) return json(reporte('mapa'))
      return falla ? json({ error: 'Se rompió el reporte' }, 500) : json(reporte('algebra'))
    }))
    render(<DiagnosticoDelDiezDeAgosto />)
    await screen.findByText('reporte mapa')
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: '3' } })
    await screen.findByText(/Se rompió el reporte/)
    expect(screen.queryByText('reporte mapa')).toBeNull()
    // El estado de error es el del sistema (con «Reintentar»), no el gris de «Sin datos.».
    expect(screen.queryByText('Sin datos.')).toBeNull()
    falla = false
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await screen.findByText('reporte algebra')
    expect(screen.queryByText(/Se rompió el reporte/)).toBeNull()
  })

  it('sin reporte y sin error dice «Sin datos.»', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.startsWith('/api/teacher/programs') ? json(PROGRAMAS) : json({ report: null }))))
    render(<DiagnosticoDelDiezDeAgosto />)
    expect(await screen.findByText('Sin datos.')).toBeTruthy()
  })
})
