// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Correcciones } from './correcciones'
import { FichaPedagogica } from './ficha-pedagogica'
import { FICHA_VACIA } from '@/lib/fichas'
import { registroDeCambios } from '@/lib/cambios-sin-guardar'
import { FICHA_PEDAGOGICA as T } from '@/lib/textos'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

/** LS446 · Los formularios que no se autoguardan avisan al cerrar la pestaña mientras tienen cambios, y se callan al guardar. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const frena = () => {
  const evento = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(evento)
  return evento.defaultPrevented
}

describe('LS446 · la ficha', () => {
  const ficha = () => render(<FichaPedagogica url="/api/teacher/fichas?alumno=u1" nombreInicial="Ana" inicial={FICHA_VACIA} materias={[]} />)

  it('recién abierta no avisa; al escribir en un campo, sí', () => {
    ficha()
    expect(frena()).toBe(false)
    fireEvent.change(screen.getByPlaceholderText(T.campos.observaciones.ejemplo), { target: { value: 'Se distrae' } })
    expect(frena()).toBe(true)
    expect(registroDeCambios.hayCambios()).toBe(true)
  })

  it('al guardar se apaga; si vuelve a cambiar, se enciende de nuevo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    ficha()
    const campo = screen.getByPlaceholderText(T.campos.observaciones.ejemplo)
    fireEvent.change(campo, { target: { value: 'Se distrae' } })
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
    await waitFor(() => expect(frena()).toBe(false))
    fireEvent.change(campo, { target: { value: 'Se distrae menos' } })
    expect(frena()).toBe(true)
  })

  it('si el guardado falla, sigue avisando', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    ficha()
    fireEvent.change(screen.getByPlaceholderText(T.campos.observaciones.ejemplo), { target: { value: 'Algo' } })
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
    await waitFor(() => expect(screen.getByText(T.fallo)).toBeTruthy())
    expect(frena()).toBe(true)
  })
})

describe('LS446 · la corrección de un ensayo', () => {
  const ensayo = {
    respuestaId: 1,
    alumno: 'Alumna',
    grupo: 'Grupo',
    tarea: 'Tarea',
    consigna: 'Explicá',
    respuesta: 'Texto',
    guia: null,
    rubrica: [{ criterio: 'Claridad' }],
    sugerencia: null,
  } as unknown as EnsayoParaCorregir

  it('sin tocar nada no avisa; al escribir una devolución, sí', () => {
    render(<Correcciones inicial={[ensayo]} />)
    expect(frena()).toBe(false)
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Muy bien' } })
    expect(frena()).toBe(true)
  })

  it('al desmontarse (la tarjeta se confirmó y salió de la lista) se apaga', () => {
    const { unmount } = render(<Correcciones inicial={[ensayo]} />)
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Muy bien' } })
    unmount()
    expect(frena()).toBe(false)
  })
})
