// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L39-d (C532) · El buscador de /admin/planes filtra en el navegador. */
import { BuscadorDeDocentes } from './buscador-de-docentes'
import { PLANES_ADMIN as T } from '@/lib/textos'

const filas = [
  { id: 'a', buscable: 'María Gómez maria@ejemplo.test', contenido: <input aria-label="nota de María" /> },
  { id: 'b', buscable: 'Juan Pérez jp@ejemplo.test', contenido: <p>Juan Pérez</p> },
]
const montar = () => render(<BuscadorDeDocentes filas={filas} />)
const campo = () => screen.getByRole('searchbox', { name: T.buscar }) as HTMLInputElement
const buscar = (q: string) => fireEvent.change(campo(), { target: { value: q } })
const visibles = () => screen.queryAllByRole('listitem').length

afterEach(cleanup)

describe('el buscador de docentes', () => {
  it('con la búsqueda vacía se ve todo, y el teclado del celular dice «buscar»', () => {
    montar()
    expect(visibles()).toBe(2)
    expect(campo().getAttribute('enterkeyhint')).toBe('search')
    expect(campo().hasAttribute('name')).toBe(false)
  })

  it('filtra por nombre, sin importar acentos ni mayúsculas, o por mail', () => {
    montar()
    buscar('  gomez ')
    expect(visibles()).toBe(1)
    expect(screen.getByText('Juan Pérez').closest('li')!.hidden).toBe(true)
    buscar('JP@')
    expect(screen.getByRole('listitem').textContent).toBe('Juan Pérez')
  })

  it('ocultar una fila no le borra lo escrito', () => {
    montar()
    const nota = screen.getByLabelText('nota de María') as HTMLInputElement
    fireEvent.change(nota, { target: { value: 'comprobante 1' } })
    buscar('juan')
    buscar('')
    expect(visibles()).toBe(2)
    expect(nota.value).toBe('comprobante 1')
  })

  it('sin coincidencias lo anuncia; «Ver todos» limpia y deja el foco en el buscador', async () => {
    montar()
    expect(screen.queryByRole('button', { name: T.verTodos })).toBeNull()
    buscar('zzz')
    expect(screen.getByRole('status').textContent).toBe(T.sinResultados('zzz'))
    fireEvent.click(screen.getByRole('button', { name: T.verTodos }))
    expect(visibles()).toBe(2)
    await waitFor(() => expect(document.activeElement).toBe(campo()))
  })
})
