// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L18-b · Los temas escritos se leen solos al salir del campo; si quedó texto sin usar, el aviso dice qué tocar. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))

import { AutodidactaCliente as Pagina } from './autodidacta-cliente'
import { AUTODIDACTA } from '@/lib/textos'

const E = AUTODIDACTA.escribirTemas

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ disponible: true, materias: [], archivadas: [] }) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function abrirElCampo() {
  render(<Pagina />)
  fireEvent.click(await screen.findByRole('button', { name: E.boton }))
  const campo = (await screen.findByLabelText(E.etiqueta)) as HTMLTextAreaElement
  campo.focus()
  return campo
}
const otroCampo = () => screen.getByLabelText(AUTODIDACTA.nombre) as HTMLInputElement

describe('L18-b · los temas al salir del campo', () => {
  it('se leen solos, sin tocar «Usar estos temas»', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites\nDerivadas' } })
    otroCampo().focus()
    expect(await screen.findByText(E.anotamos(1, 2))).toBeTruthy()
    expect(screen.queryByText(E.tocaUsar)).toBeNull()
  })

  it('con texto sin usar, el aviso dice que toque «Usar estos temas»', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites\nDerivadas' } })
    expect(screen.getByText(E.tocaUsar).id).toBe('crear-materia-falta')
    expect(screen.queryByText(AUTODIDACTA.faltaParaCrear(true, true))).toBeNull()
  })

  it('si no se pudo leer, el error queda sin robar el foco y el aviso sigue diciendo qué tocar', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites, derivadas, integrales, series' } })
    otroCampo().focus()
    expect(await screen.findByText(E.todoEnUnRenglon)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(otroCampo()))
    expect(screen.getByText(E.tocaUsar)).toBeTruthy()
  })

  it('el campo vacío no reclama nada al salir', async () => {
    await abrirElCampo()
    otroCampo().focus()
    expect(screen.queryByText(E.sinTemas)).toBeNull()
    expect(screen.getByText(AUTODIDACTA.faltaParaCrear(true, true))).toBeTruthy()
  })

  it('volver a salir sin cambios no deshace lo que se desmarcó', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites\nDerivadas' } })
    otroCampo().focus()
    await screen.findByText(E.anotamos(1, 2))
    const casilla = screen.getByRole('checkbox', { name: /Derivadas/ }) as HTMLInputElement
    fireEvent.click(casilla)
    campo.focus()
    otroCampo().focus()
    expect((screen.getByRole('checkbox', { name: /Derivadas/ }) as HTMLInputElement).checked).toBe(false)
  })
})
