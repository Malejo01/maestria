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
    expect(container.querySelector('section')).toBeNull()
  })
})

describe('EQC13.2 · «Ya la revisé»', () => {
  const dos = [reporte, { ...reporte, id: 2, texto: 'Falta una opción' }]
  const servidor = (patch: () => Response) =>
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'PATCH' ? patch() : new Response(JSON.stringify({ reportes: dos }), { status: 200 })))
  const abrir = async () => {
    render(<ReportesDelGrupo grupoId={4} />)
    fireEvent.click(await screen.findByRole('button', { name: T.titulo(2) }))
    return screen.getAllByRole('button', { name: /Ya la revisé/ })
  }
  const anunciado = () => screen.getAllByRole('status').map((e) => e.textContent).join(' ')

  it('saca el reporte sin recargar, lleva el foco al siguiente y lo anuncia', async () => {
    servidor(() => new Response('{"ok":true}', { status: 200 }))
    const [primero] = await abrir()
    fireEvent.click(primero)
    await waitFor(() => expect(screen.queryByText('«La respuesta está mal»')).toBeNull())
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('/api/teacher/grupos/4/reportes/1', expect.objectContaining({ method: 'PATCH' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Ya la revisé/ })))
    expect(anunciado()).toContain(T.revisado)
  })

  it('con el último, el foco queda en el texto de que no hay más', async () => {
    servidor(() => new Response('{"ok":true}', { status: 200 }))
    await abrir()
    for (let i = 0; i < 2; i++) {
      const antes = screen.getAllByRole('button', { name: /Ya la revisé/ }).length
      fireEvent.click(screen.getAllByRole('button', { name: /Ya la revisé/ })[0])
      await waitFor(() => expect(screen.queryAllByRole('button', { name: /Ya la revisé/ })).toHaveLength(antes - 1))
    }
    await waitFor(() => expect(document.activeElement?.textContent).toBe(T.sinPendientes))
  })

  it('con 404 el reporte sale de la lista, sin reintento ni «lo marcaste», y el foco pasa al siguiente', async () => {
    servidor(() => new Response('{"error":"Ese reporte ya no está."}', { status: 404 }))
    const [primero] = await abrir()
    fireEvent.click(primero)
    await waitFor(() => expect(screen.queryByText('«La respuesta está mal»')).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: /Reintentar/ })).toBeNull()
    expect(anunciado()).toContain('Ese reporte ya no está.')
    expect(anunciado()).not.toContain(T.revisado)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Ya la revisé/ })))
  })

  it('al marcar el último, la región que anuncia es la misma que ya estaba', async () => {
    servidor(() => new Response('{"ok":true}', { status: 200 }))
    await abrir()
    const region = screen.getByRole('status')
    for (let i = 0; i < 2; i++) {
      const antes = screen.getAllByRole('button', { name: /Ya la revisé/ }).length
      fireEvent.click(screen.getAllByRole('button', { name: /Ya la revisé/ })[0])
      await waitFor(() => expect(screen.queryAllByRole('button', { name: /Ya la revisé/ })).toHaveLength(antes - 1))
    }
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toContain(T.revisado)
  })

  it('si falla, el reporte sigue y se puede reintentar', async () => {
    let falla = true
    servidor(() => (falla ? new Response('{"error":"No se pudo"}', { status: 500 }) : new Response('{"ok":true}', { status: 200 })))
    const [primero] = await abrir()
    fireEvent.click(primero)
    expect((await screen.findByRole('alert')).textContent).toBeTruthy()
    expect(screen.getByText('«La respuesta está mal»')).toBeTruthy()
    falla = false
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/ }))
    await waitFor(() => expect(screen.queryByText('«La respuesta está mal»')).toBeNull())
  })
})
