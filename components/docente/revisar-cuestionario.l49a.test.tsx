// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RevisarCuestionario, type RevisarCuestionarioProps } from './revisar-cuestionario'
import { AVISOS_DE_CLAVE, EDITOR_NUMERICO, REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

/** L49 · C598, C599 y C603 en «Revisá y aprobá». Preguntas ficticias. */
afterEach(cleanup)

const ERROR = 'Escribí un número o una fracción, por ejemplo 5, 0,5 o 3/4.'
const numerica = (extra: Record<string, unknown> = {}) =>
  ({ id: 'q1', type: 'numeric', question: 'Enunciado', correctAnswer: 3, explanation: 'x', topic: 't', topicName: 'Tema', ...extra }) as Question

function montar(pregunta: Question, extra: Partial<RevisarCuestionarioProps> = {}) {
  const props: RevisarCuestionarioProps = {
    titulo: 'T', total: 1, estado: 'listo', preguntas: [{ id: 'q1', indice: 1, pregunta }],
    onEditar: vi.fn(), onRehacer: vi.fn(), onBorrar: vi.fn(), onCompletarFaltantes: vi.fn(), onGuardar: vi.fn(), guardando: false, ...extra,
  }
  const vista = render(<RevisarCuestionario {...props} />)
  return { props, vista }
}
const editar = () => fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
const campo = () => screen.getByLabelText(/número o fracción/) as HTMLInputElement
const escribir = (valor: string) => fireEvent.change(campo(), { target: { value: valor } })

describe('C598 · numérica ilegible', () => {
  it('el error va pegado al campo y el foco ahí', () => {
    const { props } = montar(numerica())
    editar()
    escribir('abc')
    fireEvent.click(screen.getByRole('button', { name: T.aplicar }))
    expect(props.onEditar).not.toHaveBeenCalled()
    const alerta = screen.getByRole('alert')
    expect(alerta.textContent).toBe(ERROR)
    expect(campo().parentElement!.parentElement!.contains(alerta)).toBe(true)
    expect(campo().getAttribute('aria-describedby')!.split(' ')).toContain(alerta.id)
    expect(document.activeElement).toBe(campo())
  })

  it('mientras bloquea no se ofrece «podés guardar igual»', () => {
    montar(numerica({ tolerance: 1000 }))
    editar()
    expect(screen.getByText(AVISOS_DE_CLAVE.podesGuardar)).toBeTruthy()
    escribir('abc')
    expect(screen.queryByText(AVISOS_DE_CLAVE.podesGuardar)).toBeNull()
  })
})

describe('C603 · decimales y miles', () => {
  it('el decimal se muestra como se escribió, sin la fracción deducida', () => {
    montar(numerica({ correctAnswer: 5.5 }))
    expect(screen.getByText(/Correcta:/).textContent).toBe('Correcta: 5,5')
  })

  it('debajo del campo, la ayuda de los miles', () => {
    montar(numerica())
    editar()
    const ayuda = screen.getByText(EDITOR_NUMERICO.ayudaDeMiles)
    expect(ayuda.textContent).toBe('El punto con tres cifras después cuenta como miles: 1.500 es mil quinientos.')
    expect(campo().getAttribute('aria-describedby')).toBe(ayuda.id)
  })
})

describe('C599 · «+ Agregar otra pregunta» no pierde el foco', () => {
  it('mientras agrega queda con aria-disabled, enfocado y sin volver a pedir', () => {
    const onAgregar = vi.fn()
    const { props, vista } = montar(numerica(), { onAgregar })
    screen.getByRole('button', { name: T.agregar }).focus()
    vista.rerender(<RevisarCuestionario {...props} onAgregar={onAgregar} agregando />)
    const boton = screen.getByRole('button', { name: T.agregando }) as HTMLButtonElement
    expect(boton.disabled).toBe(false)
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(boton)
    fireEvent.click(boton)
    expect(onAgregar).not.toHaveBeenCalled()
    vista.rerender(<RevisarCuestionario {...props} onAgregar={onAgregar} />)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: T.agregar }))
  })
})
