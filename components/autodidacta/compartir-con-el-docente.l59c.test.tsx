// @vitest-environment jsdom
/** L59 · O2: la casilla sigue en el curso cerrado y se puede desmarcar y volver a marcar. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CURSOS_INSTITUTO } from '@/lib/textos'

const pedirJson = vi.hoisted(() => vi.fn())
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { CompartirConElDocente, olvidarCambiosDelCurso } from './compartir-con-el-docente'

const T = CURSOS_INSTITUTO.cerrado

afterEach(() => {
  cleanup()
  olvidarCambiosDelCurso()
  vi.clearAllMocks()
})

describe('O2 · curso cerrado', () => {
  it('desmarca y vuelve a marcar', async () => {
    pedirJson.mockResolvedValueOnce({ data: { curso: null, cerrado: true, sumaEnTotales: true } })
    render(<CompartirConElDocente materiaId={7} />)
    const casilla = (await screen.findByRole('checkbox', { name: T.totales.casilla })) as HTMLInputElement
    expect(casilla.checked).toBe(true)
    pedirJson.mockResolvedValueOnce({ data: { sumaEnTotales: false } })
    fireEvent.click(casilla)
    await waitFor(() => expect(casilla.checked).toBe(false))
    expect(pedirJson.mock.calls[1][1]).toMatchObject({ method: 'PUT', body: '{"sumaEnTotales":false}' })
    expect(screen.getByText(T.totales.noSuma)).toBeTruthy()
    pedirJson.mockResolvedValueOnce({ data: { sumaEnTotales: true } })
    fireEvent.click(casilla)
    await waitFor(() => expect(casilla.checked).toBe(true))
  })

  it('si no sumaba, el aviso de cerrado sin casilla', async () => {
    pedirJson.mockResolvedValueOnce({ data: { curso: null, cerrado: true } })
    render(<CompartirConElDocente materiaId={7} />)
    await screen.findByText(new RegExp(T.titulo))
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})
