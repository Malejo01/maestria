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

describe('C587: «Listo: guardar» con una pregunta sin terminar', () => {
  const sinEnunciado = { ...pregunta, id: 'q2', question: '' } as Question
  const montar = (borrandoIds: string[] = []) => {
    const onGuardar = vi.fn()
    render(
      <RevisarCuestionario
        titulo="T" total={2} estado="listo" preguntas={[{ id: 'q1', indice: 1, pregunta }, { id: 'q2', indice: 2, pregunta: sinEnunciado }]}
        borrandoIds={borrandoIds} onEditar={vi.fn()} onRehacer={vi.fn()} onBorrar={vi.fn()} onCompletarFaltantes={vi.fn()} onGuardar={onGuardar} guardando={false}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    return onGuardar
  }

  it('no guarda: abre su editor y enfoca el campo', () => {
    const onGuardar = montar()
    expect(onGuardar).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe('Completá el enunciado.')
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement?.closest('[data-editor-de]')?.getAttribute('data-editor-de')).toBe('q2')
  })

  it('la que se está borrando no frena', () => {
    expect(montar(['q2'])).toHaveBeenCalled()
  })
})

describe('C587: emparejamiento y numérica', () => {
  const montar = (p: Question) => {
    const onEditar = vi.fn()
    render(
      <RevisarCuestionario
        titulo="T" total={1} estado="listo" preguntas={[{ id: p.id, indice: 1, pregunta: p }]}
        onEditar={onEditar} onRehacer={vi.fn()} onBorrar={vi.fn()} onCompletarFaltantes={vi.fn()} onGuardar={vi.fn()} guardando={false}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    return onEditar
  }

  it('marca solo el lado vacío del par', () => {
    montar({ ...pregunta, type: 'matching', pairs: [{ left: 'perro', right: 'ladra' }, { left: 'gato', right: 'maúlla' }] } as unknown as Question)
    const vacio = screen.getByDisplayValue('maúlla')
    fireEvent.change(vacio, { target: { value: '' } })
    aplicar()
    expect(document.activeElement).toBe(vacio)
    expect([...document.querySelectorAll('[aria-invalid="true"]')]).toEqual([vacio])
    expect(screen.getByRole('alert').textContent).toBe('Completá el par 2.')
  })

  it.each(['', 'abc'])('una respuesta numérica en «%s» no se aplica con el número anterior', (valor) => {
    const onEditar = montar({ ...pregunta, type: 'numeric', correctAnswer: 42 } as unknown as Question)
    const campo = screen.getByDisplayValue('42')
    fireEvent.change(campo, { target: { value: valor } })
    aplicar()
    expect(onEditar).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe('Escribí un número o una fracción, por ejemplo 5, 0,5 o 3/4.')
    expect(document.activeElement).toBe(campo)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(campo, { target: { value: '7' } })
    aplicar()
    expect(onEditar).toHaveBeenCalledWith('q1', expect.objectContaining({ correctAnswer: 7 }))
  })
})
