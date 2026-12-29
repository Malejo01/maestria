// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'

const push = vi.fn()
const replace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => '/teacher/correcciones',
  useSearchParams: () => new URLSearchParams(''),
}))

import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { CAMBIOS_SIN_GUARDAR as T, GENERANDO_PREGUNTAS as G } from '@/lib/textos'
import { AvisoDeCambiosSinGuardar } from './aviso-de-cambios-sin-guardar'

afterEach(() => {
  cleanup()
  push.mockClear()
  replace.mockClear()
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
      <a href="/hoy" onClick={(e) => e.preventDefault()}>Abre panel</a>
      <a href="/hoy" role="button">Como botón</a>
      <a href="/hoy" data-sin-aviso>Sin aviso</a>
      <a href="/hoy" data-reemplazar data-scroll="false">Reemplaza</a>
    </>,
  )
  return { hook, vista }
}

/** El aviso se decide en la fase siguiente (setTimeout 0), cuando ya corrieron todos los onClick del link. */
const clic = async (texto: string) => {
  let seguido = true
  await act(async () => {
    seguido = fireEvent.click(screen.getByText(texto))
    await new Promise((r) => setTimeout(r, 0))
  })
  return seguido
}

describe('LS446 · AvisoDeCambiosSinGuardar', () => {
  it('sin cambios, el clic en un link sigue su camino y no pregunta', async () => {
    pantalla(false)
    expect(await clic('Hoy')).toBe(true)
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('con cambios, un clic en un link de la app se frena y pregunta', async () => {
    pantalla(true)
    expect(await clic('Hoy')).toBe(false)
    expect(screen.getByText(T.titulo)).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('«Salir sin guardar» navega a donde iba; «Seguir editando» se queda', async () => {
    pantalla(true)
    await clic('Hoy')
    fireEvent.click(screen.getByText(T.seguir))
    expect(push).not.toHaveBeenCalled()
    expect(screen.queryByText(T.titulo)).toBeNull()
    await clic('Hoy')
    fireEvent.click(screen.getByText(T.salir))
    expect(push).toHaveBeenCalledWith('/hoy', undefined)
  })

  it('un link con replace y scroll={false} sale con replace y sin scroll', async () => {
    pantalla(true)
    await clic('Reemplaza')
    fireEvent.click(screen.getByText(T.salir))
    expect(replace).toHaveBeenCalledWith('/hoy', { scroll: false })
    expect(push).not.toHaveBeenCalled()
  })

  it('no frena el mismo lugar, otro sitio ni una pestaña nueva', async () => {
    pantalla(true)
    for (const nombre of ['Acá', 'Afuera', 'Otra pestaña']) {
      expect(await clic(nombre), nombre).toBe(true)
    }
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('un link cuyo onClick hace preventDefault (abre un panel) no pregunta, y su onClick corre', async () => {
    pantalla(true)
    const propio = vi.fn((e: MouseEvent) => e.preventDefault())
    const a = document.createElement('a')
    a.href = '/hoy'
    a.textContent = 'Panel propio'
    a.addEventListener('click', propio)
    document.body.appendChild(a)
    await clic('Panel propio')
    expect(propio).toHaveBeenCalledTimes(1)
    await clic('Abre panel')
    expect(screen.queryByText(T.titulo)).toBeNull()
    a.remove()
  })

  it('un link con role="button" o data-sin-aviso no es una salida', async () => {
    pantalla(true)
    for (const nombre of ['Como botón', 'Sin aviso']) expect(await clic(nombre), nombre).toBe(true)
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('si se guarda con el aviso abierto, el aviso se va', async () => {
    const { hook } = pantalla(true)
    await clic('Hoy')
    expect(screen.getByText(T.titulo)).toBeTruthy()
    act(() => hook.rerender({ s: false }))
    expect(screen.queryByText(T.titulo)).toBeNull()
  })
})

describe('L47 · C589, generando', () => {
  function generando(conCambios = false) {
    renderHook(() => useCambiosSinGuardar(true, 'generando'))
    if (conCambios) renderHook(() => useCambiosSinGuardar(true))
    render(
      <>
        <AvisoDeCambiosSinGuardar />
        <a href="/hoy">Hoy</a>
      </>,
    )
  }

  it('dice que se cortan, con «Seguir acá» y «Salir igual»', async () => {
    generando()
    expect(await clic('Hoy')).toBe(false)
    expect(screen.getByText(G.detalle)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: G.seguir }))
    expect(push).not.toHaveBeenCalled()
    await clic('Hoy')
    fireEvent.click(screen.getByRole('button', { name: G.salir }))
    expect(push).toHaveBeenCalledWith('/hoy', undefined)
  })

  it('con otro formulario sin guardar a la vez, manda el aviso de la generación', async () => {
    generando(true)
    await clic('Hoy')
    expect(screen.getByText(G.detalle)).toBeTruthy()
    expect(screen.queryByText(T.titulo)).toBeNull()
  })
})

describe('L47 · C589, el aviso no queda pegado', () => {
  it('si la generación termina con el diálogo abierto, se cierra, no navega y no reaparece con la ruta vieja', async () => {
    const hook = renderHook(({ s }) => useCambiosSinGuardar(s, 'generando'), { initialProps: { s: true } })
    render(
      <>
        <AvisoDeCambiosSinGuardar />
        <a href="/hoy">Hoy</a>
      </>,
    )
    await clic('Hoy')
    expect(screen.getByText(G.detalle)).toBeTruthy()

    act(() => hook.rerender({ s: false }))
    expect(screen.queryByText(G.detalle)).toBeNull()

    act(() => hook.rerender({ s: true }))
    expect(screen.queryByText(G.detalle)).toBeNull()
    expect(push).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })
})
