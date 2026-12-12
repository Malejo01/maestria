// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ArmarDiagnostico } from './armar-diagnostico'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const unidades = [{ id: 'u1', name: 'Unidad I', topics: ['Naturales', 'Enteros', 'Fracciones'].map((name, i) => ({ id: `t${i}`, name })) }]

/** LS454 · «Generar» no arma dos diagnósticos con dos clics seguidos (los dos llegan antes de que React vuelva a dibujar). */
describe('Generar diagnóstico · doble clic', () => {
  it('un solo POST a /api/teacher/diagnosticos', async () => {
    const f = vi.fn(async (url: string) => {
      if (url === '/api/teacher/diagnosticos') return new Response(JSON.stringify({ diagnosticoId: 7 }), { status: 200 })
      return new Promise<Response>(() => {})
    })
    vi.stubGlobal('fetch', f)
    render(<ArmarDiagnostico abierto onCambiar={() => {}} destino={{ alumno: 'u9' }} nombre="Bruno" materia="Matemática" unidades={unidades} temasDificiles={[]} alTerminar={() => {}} />)
    fireEvent.click(screen.getByRole('radio', { name: /Integral/ }))
    const boton = screen.getByRole('button', { name: 'Generar' })
    await act(async () => {
      boton.click()
      boton.click()
    })
    expect(f.mock.calls.filter(([u]) => u === '/api/teacher/diagnosticos')).toHaveLength(1)
  })

  it('si falla, el botón se destraba y se puede reintentar', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 500 }))
    vi.stubGlobal('fetch', f)
    render(<ArmarDiagnostico abierto onCambiar={() => {}} destino={{ alumno: 'u9' }} nombre="Bruno" materia="Matemática" unidades={unidades} temasDificiles={[]} alTerminar={() => {}} />)
    fireEvent.click(screen.getByRole('radio', { name: /Integral/ }))
    await act(async () => {
      screen.getByRole('button', { name: 'Generar' }).click()
    })
    await act(async () => {
      screen.getByRole('button', { name: 'Generar' }).click()
    })
    expect(f).toHaveBeenCalledTimes(2)
  })
})
