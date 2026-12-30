// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PracticarAMedida } from './practicar-a-medida'
import { AUTODIDACTA } from '@/lib/textos'
import { TIPOS_SIN_PASE } from '@/lib/autodidacta'

/** L59 (K3) · Sin pase la pantalla no ofrece lo que el servidor no va a dar. */
const unidades = [{ id: 'u', name: 'Unidad eqa', topics: [{ id: 't', name: 'Tema eqa' }] }]

afterEach(cleanup)

const montar = (soloTipos?: typeof TIPOS_SIN_PASE) => {
  const onEmpezar = vi.fn()
  render(<PracticarAMedida unidades={unidades} estados={[]} onEmpezar={onEmpezar} area="lengua" todoTildado soloTipos={soloTipos} />)
  return onEmpezar
}
const empezar = () => fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.practicar.empezarYa(10) }))

describe('K3 · práctica a medida', () => {
  it('sin pase no muestra ni pide la respuesta corta', () => {
    const onEmpezar = montar(TIPOS_SIN_PASE)
    expect(screen.queryByText(/respuesta corta/i)).toBeNull()
    empezar()
    const tipos = onEmpezar.mock.calls[0][2] as string[]
    expect(tipos.length).toBeGreaterThan(0)
    for (const t of tipos) expect(TIPOS_SIN_PASE).toContain(t)
  })
  it('con pase, como siempre', () => {
    montar()
    expect(screen.getAllByText(/respuesta corta/i).length).toBeGreaterThan(0)
  })
})
