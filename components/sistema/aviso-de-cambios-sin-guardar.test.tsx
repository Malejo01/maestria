// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/teacher/correcciones',
  useSearchParams: () => new URLSearchParams(''),
}))

import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { CAMBIOS_SIN_GUARDAR as T } from '@/lib/textos'
import { AvisoDeCambiosSinGuardar } from './aviso-de-cambios-sin-guardar'

afterEach(() => {
  cleanup()
  push.mockClear()
})

function pantalla(sucio: boolean) {
  const hook = renderHook(({ s }) => useCambiosSinGuardar(s), { initialProps: { s: sucio } })
  const vista = render(
    <>
      <AvisoDeCambiosSinGuardar />
      <a href="/hoy">Hoy</a>
      <a href="/teacher/correcciones">Acá</a>
      <a href="https://otro.test/x">Afuera</a>
      <a href="/hoy" target="_blank">Otra pestaña</a>
    </>,
  )
  return { hook, vista }
}

describe('LS446 · AvisoDeCambiosSinGuardar', () => {
  it('sin cambios, el clic en un link sigue su camino y no pregunta', () => {
    pantalla(false)
    const seguido = fireEvent.click(screen.getByText('Hoy'))
    expect(seguido).toBe(true)
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('con cambios, un clic en un link de la app se frena y pregunta', () => {
    pantalla(true)
    const seguido = fireEvent.click(screen.getByText('Hoy'))
    expect(seguido).toBe(false)
    expect(screen.getByText(T.titulo)).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('«Salir sin guardar» navega a donde iba; «Seguir editando» se queda', () => {
    pantalla(true)
    fireEvent.click(screen.getByText('Hoy'))
    fireEvent.click(screen.getByText(T.seguir))
    expect(push).not.toHaveBeenCalled()
    expect(screen.queryByText(T.titulo)).toBeNull()
    fireEvent.click(screen.getByText('Hoy'))
    fireEvent.click(screen.getByText(T.salir))
    expect(push).toHaveBeenCalledWith('/hoy')
  })

  it('no frena el mismo lugar, otro sitio ni una pestaña nueva', () => {
    pantalla(true)
    for (const nombre of ['Acá', 'Afuera', 'Otra pestaña']) {
      expect(fireEvent.click(screen.getByText(nombre)), nombre).toBe(true)
    }
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('si se guarda con el aviso abierto, el aviso se va', () => {
    const { hook } = pantalla(true)
    fireEvent.click(screen.getByText('Hoy'))
    expect(screen.getByText(T.titulo)).toBeTruthy()
    act(() => hook.rerender({ s: false }))
    expect(screen.queryByText(T.titulo)).toBeNull()
  })
})
