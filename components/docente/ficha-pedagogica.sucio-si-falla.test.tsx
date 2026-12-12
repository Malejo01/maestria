// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/teacher/alumnos',
  useSearchParams: () => new URLSearchParams(''),
}))

import { FichaPedagogica } from './ficha-pedagogica'
import { AvisoDeCambiosSinGuardar } from '@/components/sistema/aviso-de-cambios-sin-guardar'
import { FICHA_VACIA } from '@/lib/fichas'
import { CAMBIOS_SIN_GUARDAR as A, FICHA_PEDAGOGICA as T } from '@/lib/textos'
import { salirPorElLink } from '@/tests/lib/salir-por-un-link'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function montar() {
  return render(
    <>
      <AvisoDeCambiosSinGuardar />
      <a href="/hoy">Ir a Hoy</a>
      <FichaPedagogica url="/api/teacher/fichas?alumno=u1" nombreInicial="Ana" inicial={FICHA_VACIA} materias={[]} />
    </>,
  )
}

const escribirYGuardar = async () => {
  fireEvent.change(screen.getByLabelText(T.campos.nombre.etiqueta), { target: { value: 'Ana María' } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
  })
}

/** LS466 · La ficha sigue «con cambios» hasta que el guardado sale bien. */
describe('FichaPedagogica · aviso de cambios sin guardar según el resultado del guardado', () => {
  it('si el guardado falla, al salir por un link aparece el aviso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    montar()
    await escribirYGuardar()
    await waitFor(() => expect(document.querySelector('[data-estado-del-guardado]')?.textContent).toBe(T.fallo))
    expect(await salirPorElLink()).toBe(false)
    expect(screen.getByText(A.titulo)).toBeTruthy()
  })

  it('si falla la red, también', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('red'))))
    montar()
    await escribirYGuardar()
    expect(await salirPorElLink()).toBe(false)
    expect(screen.getByText(A.titulo)).toBeTruthy()
  })

  it('si guarda bien, el link sigue su camino y no pregunta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })))
    montar()
    await escribirYGuardar()
    await waitFor(() => expect(document.querySelector('[data-estado-del-guardado]')?.textContent).toBe(T.guardado))
    expect(await salirPorElLink()).toBe(true)
    expect(screen.queryByText(A.titulo)).toBeNull()
  })

  it('mientras guarda todavía figura con cambios (el pedido no terminó)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    montar()
    await escribirYGuardar()
    expect(await salirPorElLink()).toBe(false)
    expect(screen.getByText(A.titulo)).toBeTruthy()
  })
})
