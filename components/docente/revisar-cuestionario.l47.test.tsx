// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RevisarCuestionario, type RevisarCuestionarioProps } from './revisar-cuestionario'
import type { Question } from '@/lib/types'

/** L47 · C587: no se aplica una pregunta sin enunciado o sin la opción correcta. */
afterEach(cleanup)

const pregunta = { id: 'q1', type: 'multiple_choice', question: 'Enunciado', options: ['cuatro', 'cinco'], correctAnswer: 1, explanation: 'x', topic: 't', topicName: 'Tema' } as Question

function abrir() {
  const onEditar = vi.fn()
  const props: RevisarCuestionarioProps = {
    titulo: 'T', total: 1, estado: 'listo', preguntas: [{ id: 'q1', indice: 1, pregunta }],
    onEditar, onRehacer: vi.fn(), onBorrar: vi.fn(), onCompletarFaltantes: vi.fn(), onGuardar: vi.fn(), guardando: false,
  }
  render(<RevisarCuestionario {...props} />)
  fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
  return onEditar
}
const aplicar = () => fireEvent.click(screen.getByRole('button', { name: 'Aplicar cambios' }))

describe('C587 en la revisión de lo generado', () => {
  it.each([
    ['Enunciado', 'Completá el enunciado.'],
    ['cinco', 'Completá la opción B.'],
    // La incorrecta también: al alumno le saldría un botón en blanco.
    ['cuatro', 'Completá la opción A.'],
  ])('vaciar «%s» no se aplica: error junto al campo, y el foco ahí', (valor, mensaje) => {
    const onEditar = abrir()
    const campo = screen.getByDisplayValue(valor)
    fireEvent.change(campo, { target: { value: '   ' } })
    aplicar()
    expect(onEditar).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe(mensaje)
    expect(document.activeElement).toBe(campo)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(campo.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
  })

  it('al completarlo se va el error y se aplica', () => {
    const onEditar = abrir()
    const campo = screen.getByDisplayValue('Enunciado')
    fireEvent.change(campo, { target: { value: '' } })
    aplicar()
    fireEvent.change(campo, { target: { value: 'Otro enunciado' } })
    expect(screen.queryByRole('alert')).toBeNull()
    aplicar()
    expect(onEditar).toHaveBeenCalledWith('q1', expect.objectContaining({ question: 'Otro enunciado' }))
  })
})
