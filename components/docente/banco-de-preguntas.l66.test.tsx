// @vitest-environment jsdom
/** L66 · Con el tope de tareas, el selector del banco no promete que la IA complete. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn(async () => ({ data: { total: 8, preguntas: [], filtros: { materias: [], unidades: [], temas: [], tipos: [] } } })) }))

import { ElegirDelBanco } from './banco-de-preguntas'
import { BANCO as T } from '@/lib/textos'

afterEach(cleanup)

const abrir = async (conTope?: boolean, conBancoDelPrograma?: boolean) => {
  render(<ElegirDelBanco materiaId={5} temas={[]} elegidas={new Map()} onCambiar={() => {}} conTope={conTope} conBancoDelPrograma={conBancoDelPrograma} />)
  fireEvent.click(await screen.findByRole('button', { name: T.sumarCon(0) }))
}

describe('ElegirDelBanco', () => {
  it('con el tope, dice que se arma solo con las elegidas', async () => {
    await abrir(true)
    expect(screen.getByText('Por ahora se arma solo con las que elijas: tildá 5 o más.')).toBeTruthy()
    expect(screen.queryByText(T.elegirDetalle)).toBeNull()
  })
  it('con el tope y banco del programa, no dice «solo con las que elijas»', async () => {
    await abrir(true, true)
    expect(screen.getByText('Por ahora se arma sin IA: con las que elijas y las del banco del programa.')).toBeTruthy()
    expect(screen.queryByText(/tildá/)).toBeNull()
  })
  it('sin el tope, como siempre', async () => {
    await abrir()
    expect(screen.getByText(T.elegirDetalle)).toBeTruthy()
  })
})
