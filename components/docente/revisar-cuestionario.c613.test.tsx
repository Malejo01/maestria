// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RevisarCuestionario } from './revisar-cuestionario'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

/** C613 · «Listo: guardar» con cambios sin aplicar dice por qué no guarda. */
afterEach(cleanup)

const una = (id: string) => ({ id, type: 'true_false', question: `Enunciado ${id}`, correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' }) as Question

function montar() {
  const onGuardar = vi.fn()
  const onEditar = vi.fn()
  render(
    <RevisarCuestionario
      titulo="T" total={2} estado="listo" preguntas={[{ id: 'q1', indice: 1, pregunta: una('q1') }, { id: 'q2', indice: 2, pregunta: una('q2') }]}
      onEditar={onEditar} onRehacer={vi.fn()} onBorrar={vi.fn()} onCompletarFaltantes={vi.fn()} onGuardar={onGuardar} guardando={false}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 2' }))
  return { onGuardar, onEditar }
}
const escribir = (valor: string) => fireEvent.change(screen.getByDisplayValue('Enunciado q2'), { target: { value: valor } })
const listo = () => fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))

describe('C613', () => {
  it('con cambios sin aplicar: lo dice junto al editor, con «Aplicar cambios» enfocado', () => {
    const { onGuardar } = montar()
    escribir('Otro')
    listo()
    expect(onGuardar).not.toHaveBeenCalled()
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toBe('Tenés cambios sin aplicar en la pregunta 2. Aplicalos o descartalos antes de guardar.')
    const aplicar = screen.getByRole('button', { name: T.aplicar })
    expect(document.activeElement).toBe(aplicar)
    expect(aplicar.getAttribute('aria-describedby')).toBe(aviso.id)
    expect(aviso.closest('[data-pregunta-id]')?.getAttribute('data-pregunta-id')).toBe('q2')
    expect(screen.getByDisplayValue('Otro')).toBeTruthy()
  })

  it.each([T.aplicar, T.cancelar])('después de «%s» el aviso se va y se guarda', (boton) => {
    const { onGuardar } = montar()
    escribir('Otro')
    listo()
    fireEvent.click(screen.getByRole('button', { name: boton }))
    expect(screen.queryByRole('alert')).toBeNull()
    listo()
    expect(onGuardar).toHaveBeenCalled()
  })

  it('con el editor abierto sin cambios (o cambios deshechos a mano), guarda como siempre', () => {
    const { onGuardar } = montar()
    escribir('Otro')
    fireEvent.change(screen.getByDisplayValue('Otro'), { target: { value: 'Enunciado q2' } })
    listo()
    expect(onGuardar).toHaveBeenCalled()
  })
})
