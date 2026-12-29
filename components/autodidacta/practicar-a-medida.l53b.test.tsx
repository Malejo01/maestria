// @vitest-environment jsdom
/** L53 · C656: las preguntas pueden salir del banco del programa, así que el botón no promete «Generar»: «Empezar con N preguntas». */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PracticarAMedida } from './practicar-a-medida'

afterEach(cleanup)

const unidades = [{ id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] }]
const montar = (props: Record<string, unknown> = {}) => {
  const onEmpezar = vi.fn()
  render(<PracticarAMedida unidades={unidades} estados={[]} onEmpezar={onEmpezar} todoTildado {...props} />)
  return onEmpezar
}
const botones = () => screen.queryAllByRole('button', { name: /^(Empezar|Generar)/ }).map((b) => b.textContent)

describe('C656', () => {
  it('dice «Empezar con N preguntas», nunca «Generar»', () => {
    montar()
    expect(botones()).toEqual(['Empezar con 10 preguntas'])
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '1' } })
    expect(botones()).toEqual(['Empezar con 1 pregunta'])
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '99' } })
    expect(botones()).toEqual(['Empezar'])
  })

  it('el primer día en el portal hay un solo botón, el de arriba, y Enter en la cantidad también empieza', () => {
    const onEmpezar = montar({ conTema: true, conDatos: false })
    expect(botones()).toEqual(['Empezar con 5 preguntas'])
    expect(screen.getByRole('button', { name: 'Empezar con 5 preguntas' }).closest('[data-empezar-ya]')).not.toBeNull()
    fireEvent.submit(screen.getByRole('textbox').closest('form')!)
    expect(onEmpezar).toHaveBeenCalledTimes(1)
  })

  it('ese día, el aviso de por qué no se puede va junto al botón', () => {
    montar({ conTema: true, conDatos: false, deshabilitado: true, aviso: <p>Sin cupo</p> })
    const aviso = screen.getByText('Sin cupo')
    expect(aviso.closest('[data-empezar-ya]')).not.toBeNull()
  })
})
