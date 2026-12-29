// @vitest-environment jsdom
/** L51 · C615: con la casilla marcada no se dice «Todavía no compartís nada» ni se ofrece «Ver la casilla». */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const estado = vi.hoisted(() => ({ compartir: false }))
vi.mock('@/lib/pedir-json', () => ({
  pedirJson: async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') estado.compartir = JSON.parse(String(init.body)).compartir
    return { data: { curso: { id: 4, nombre: 'Análisis I', docente: 'Ana', activo: true, compartir: estado.compartir }, compartir: estado.compartir, respondio: false } }
  },
}))

import { CURSOS_INSTITUTO } from '@/lib/textos'
import { CompartirConElDocente, olvidarCambiosDelCurso } from './compartir-con-el-docente'

const T = CURSOS_INSTITUTO.consentimiento

beforeEach(() => {
  olvidarCambiosDelCurso()
  estado.compartir = false
})
afterEach(cleanup)

describe('C615', () => {
  it('sin marcar están las dos líneas; marcada, ninguna; al desmarcar, vuelven', async () => {
    render(<CompartirConElDocente materiaId={70} />)
    const casilla = await screen.findByRole('checkbox', { name: T.casilla })
    expect(screen.getByText(T.recienSumada.detalle)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.recienSumada.ancla })).toBeTruthy()

    await userEvent.click(casilla)
    await waitFor(() => expect(screen.queryByText(T.recienSumada.detalle)).toBeNull())
    expect(screen.queryByRole('link', { name: T.recienSumada.ancla })).toBeNull()
    expect(screen.getByText(T.recienSumada.titulo('Análisis I'))).toBeTruthy()

    await userEvent.click(screen.getByRole('checkbox', { name: T.casilla }))
    await waitFor(() => expect(screen.getByText(T.recienSumada.detalle)).toBeTruthy())
  })
})
