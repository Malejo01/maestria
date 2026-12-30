// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { NumericInput } from './numeric-input'
import { isCorrectNumeric } from '@/lib/answer-grading'
import type { NumericQuestion } from '@/lib/types'
import { RESPUESTA_NUMERICA } from '@/lib/textos'

/**
 * El input de respuesta numérica usaba `type="number"`, que en la mayoría de
 * los navegadores descarta la coma decimal. Un alumno en es-AR que escribía
 * `3,5` obtenía un valor vacío y el botón "Verificar" quedaba deshabilitado sin
 * explicación — no hay forma de que adivine que el problema es el separador.
 *
 * Estos tests fijan las cuatro cosas: que acepte texto, que interprete con
 * `parseNumericAnswer`, que muestre qué entendió, y que avise antes de enviar
 * cuando no entiende.
 */

const pregunta: NumericQuestion = {
  id: 'q1',
  type: 'numeric',
  topic: 't1',
  topicName: 'Fracciones',
  question: '¿Cuánto es 7 dividido 2?',
  explanation: '3,5.',
  correctAnswer: 3.5,
}

function renderInput(overrides: Partial<React.ComponentProps<typeof NumericInput>> = {}) {
  const onChange = vi.fn()
  render(
    <NumericInput
      question={pregunta}
      value={null}
      submitted={false}
      onChange={onChange}
      {...overrides}
    />
  )
  return { onChange, input: screen.getByRole('textbox') as HTMLInputElement }
}

afterEach(cleanup)

describe('acepta las formas que se escriben en Argentina', () => {
  it('NO es un input type=number — es el bug que rompía la coma', () => {
    const { input } = renderInput()
    expect(input.getAttribute('type')).toBe('text')
    // El teclado numérico del celular se conserva.
    expect(input.getAttribute('inputMode')).toBe('decimal')
  })

  it.each([
    ['3,5', 3.5, 'coma decimal — el caso que estaba roto'],
    ['3.5', 3.5, 'punto decimal'],
    ['7/2', 3.5, 'fracción'],
    ['\\frac{7}{2}', 3.5, 'fracción en LaTeX'],
    ['$3,5$', 3.5, 'envuelto en LaTeX'],
    ['50%', 0.5, 'porcentaje'],
    ['-4,25', -4.25, 'negativo con coma'],
    ['  3,5  ', 3.5, 'con espacios de sobra'],
  ])('interpreta %j como %s (%s)', (texto, esperado) => {
    const { onChange, input } = renderInput()
    fireEvent.change(input, { target: { value: texto } })
    expect(onChange.mock.lastCall?.[0]).toBe(esperado)
  })

  it('deja escribir lo que el alumno tipeó, sin reformatearlo mientras escribe', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: '7/2' } })
    // Si el componente sobreescribiera con "3,5" no se podría seguir editando.
    expect(input.value).toBe('7/2')
  })
})

describe('le muestra al alumno qué interpretamos', () => {
  it('confirma la lectura cuando la forma se transformó', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: '7/2' } })
    expect(screen.getByText(/Leímos:/)).toBeTruthy()
    expect(screen.getByText('3,5')).toBeTruthy()
  })

  it('usa coma decimal, que es como se lee acá', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: '1/2' } })
    expect(screen.getByText('0,5')).toBeTruthy()
    expect(screen.queryByText('0.5')).toBeNull()
  })

  it('no repite lo obvio cuando el alumno ya escribió la forma canónica', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: '3,5' } })
    expect(screen.queryByText(/Leímos:/)).toBeNull()
  })
})

describe('avisa ANTES de enviar cuando no puede interpretar', () => {
  it('explica el problema en vez de dejar el botón muerto sin causa', () => {
    const { onChange, input } = renderInput()
    fireEvent.change(input, { target: { value: 'tres y medio' } })

    // El padre recibe null, así que "Verificar" sigue deshabilitado — pero
    // ahora el alumno sabe por qué y cómo arreglarlo.
    expect(onChange.mock.lastCall?.[0]).toBe(null)
    expect(screen.getByText(/No entendimos ese número/)).toBeTruthy()
    expect(input.getAttribute('aria-invalid')).toBe('true')
  })

  it('no grita sobre un campo vacío', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: '3,5' } })
    fireEvent.change(input, { target: { value: '' } })
    expect(screen.queryByText(/No entendimos/)).toBeNull()
  })

  it('el aviso desaparece cuando el alumno corrige', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: 'x' } })
    expect(screen.getByText(/No entendimos ese número/)).toBeTruthy()

    fireEvent.change(input, { target: { value: '3,5' } })
    expect(screen.queryByText(/No entendimos/)).toBeNull()
  })

  it.each(['1 1/2', '1/0', '3 5'])('rechaza %j en vez de adivinar', (texto) => {
    // `1 1/2` es el caso peligroso: si se ignoraran los espacios se leería
    // 11/2 = 5,5. Mejor pedirle al alumno que lo reescriba.
    const { onChange, input } = renderInput()
    fireEvent.change(input, { target: { value: texto } })
    expect(onChange.mock.lastCall?.[0]).toBe(null)
  })
})

describe('la comparación usa la tolerancia por defecto', () => {
  it('0,33 cuenta como 1/3', () => {
    const tercio: NumericQuestion = { ...pregunta, correctAnswer: 1 / 3 }
    expect(isCorrectNumeric(tercio, 0.33)).toBe(true)
  })

  it('7/2 escrito como 3,5 acierta sin depender del punto flotante', () => {
    expect(isCorrectNumeric(pregunta, 7 / 2)).toBe(true)
  })

  it('un entero sigue sin tolerar al de al lado', () => {
    // defaultToleranceFor devuelve 0 para enteros: ninguna pregunta de
    // resultado entero cambia de veredicto respecto del comportamiento viejo.
    const entero: NumericQuestion = { ...pregunta, correctAnswer: 13 }
    expect(isCorrectNumeric(entero, 12)).toBe(false)
    expect(isCorrectNumeric(entero, 13)).toBe(true)
  })

  it('una tolerance explícita gana, incluso en 0', () => {
    const exacta: NumericQuestion = { ...pregunta, correctAnswer: 1 / 3, tolerance: 0 }
    expect(isCorrectNumeric(exacta, 0.33)).toBe(false)
  })
})

describe('estado ya enviado', () => {
  it('muestra la respuesta correcta con coma decimal', () => {
    render(
      <NumericInput
        question={pregunta}
        value={2}
        submitted
        isCorrect={false}
        onChange={vi.fn()}
      />
    )
    // O5: 3,5 es 7/2: la fracción va adelante y el decimal entre paréntesis.
    expect(document.body.textContent).toMatch(/Respuesta correcta: .*\(3,5\)/)
  })

  it('no muestra el aviso de interpretación una vez enviada', () => {
    render(
      <NumericInput question={pregunta} value={3.5} submitted isCorrect onChange={vi.fn()} />
    )
    expect(screen.queryByText(/Leímos:/)).toBeNull()
  })

  it('K1: el punto de miles se lee como miles y se lo dice', () => {
    const { input, onChange } = renderInput()
    expect(screen.getByText(/1\.500/)).toBeTruthy() // la ayuda del campo
    fireEvent.change(input, { target: { value: '1.500' } })
    expect(onChange.mock.lastCall?.[0]).toBe(1500)
    expect(screen.getByText(/el punto separa los miles/)).toBeTruthy()
  })

  it('K1: la correcta con decimal de máquina se muestra redondeada y con coma', () => {
    render(
      <NumericInput
        question={{ ...pregunta, correctAnswer: 0.9166666666666666 }}
        value={1}
        submitted
        isCorrect={false}
        onChange={vi.fn()}
      />
    )
    expect(document.body.textContent).toMatch(/Respuesta correcta: .*\(0,9167\)/)
  })

  it('K2: si la pregunta pide una fracción, el campo lo dice y pasa el texto tal cual', () => {
    const conFraccion: NumericQuestion = { ...pregunta, correctAnswer: 0.75, fraccion: { numerador: 3, denominador: 4 }, exigeIrreducible: true }
    const onChange = vi.fn()
    render(<NumericInput question={conFraccion} value={null} submitted={false} onChange={onChange} />)
    const input = screen.getByRole('textbox') as HTMLInputElement
    expect(input.placeholder).toMatch(/fracción/)
    expect(document.body.textContent).toMatch(/Escribí la fracción con la barra/)
    fireEvent.change(input, { target: { value: '6/8' } })
    expect(onChange).toHaveBeenLastCalledWith(0.75, '6/8')
  })

  it('K2: 6/8 contra la irreducible dice que no la simplificó del todo', () => {
    const conFraccion: NumericQuestion = { ...pregunta, correctAnswer: 0.75, fraccion: { numerador: 3, denominador: 4 }, exigeIrreducible: true }
    const { rerender } = render(<NumericInput question={conFraccion} value={null} submitted={false} onChange={vi.fn()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '6/8' } })
    rerender(<NumericInput question={conFraccion} value={0.75} submitted isCorrect={false} onChange={vi.fn()} />)
    expect(document.body.textContent).toMatch(/no la simplificaste del todo/)
  })
})

describe('LS12 · el campo corregido muestra lo que valió', () => {
  it('con una primera respuesta fijada distinta de lo escrito, el campo muestra la fijada', () => {
    const { rerender } = render(<NumericInput question={pregunta} value={null} submitted={false} onChange={vi.fn()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '7777' } })
    rerender(<NumericInput question={pregunta} value={1} submitted isCorrect={false} onChange={vi.fn()} />)
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('1')
  })

  it('si lo fijado es lo mismo que se escribió, se deja la forma escrita (1/2 no pasa a 0,5)', () => {
    const { rerender } = render(<NumericInput question={pregunta} value={null} submitted={false} onChange={vi.fn()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '1/2' } })
    rerender(<NumericInput question={pregunta} value={0.5} submitted isCorrect={false} onChange={vi.fn()} />)
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('1/2')
  })
})

describe('LS438 · dos respuestas numéricas en la misma pantalla no comparten ids', () => {
  it('cada campo señala a su propia ayuda', () => {
    const { container } = render(
      <>
        <NumericInput question={pregunta} value={null} submitted={false} onChange={vi.fn()} />
        <NumericInput question={pregunta} value={null} submitted={false} onChange={vi.fn()} />
      </>,
    )
    const campos = screen.getAllByRole('textbox')
    const destinos = campos.map((c) => c.getAttribute('aria-describedby'))
    expect(destinos[0]).toBeTruthy()
    expect(destinos[0]).not.toBe(destinos[1])
    for (const d of destinos) expect(container.querySelectorAll(`[id="${d}"]`)).toHaveLength(1)
  })

  it('con un número ilegible, el campo señala su aviso de error y no el de otro', () => {
    const { container } = render(
      <>
        <NumericInput question={pregunta} value={null} submitted={false} onChange={vi.fn()} />
        <NumericInput question={pregunta} value={null} submitted={false} onChange={vi.fn()} />
      </>,
    )
    const [a, b] = screen.getAllByRole('textbox')
    fireEvent.change(a!, { target: { value: '1//2x' } })
    const d = a!.getAttribute('aria-describedby')!
    expect(container.querySelector(`[id="${d}"]`)?.textContent).toMatch(/No entendimos/)
    expect(b!.getAttribute('aria-describedby')).not.toBe(d)
  })
})

/** ux84 · El teclado decimal de iOS no tiene «−» ni «/»: dos botones bajo el campo, en todas las numéricas. */
describe('ux84 · los botones «−» y «/»', () => {
  const menos = () => screen.getByRole('button', { name: RESPUESTA_NUMERICA.signoMenos })
  const barra = () => screen.getByRole('button', { name: RESPUESTA_NUMERICA.barraDeFraccion })

  it('están aunque la respuesta sea positiva y entera, y miden 44 px', () => {
    renderInput({ question: { ...pregunta, correctAnswer: 4 } })
    for (const boton of [menos(), barra()]) {
      expect(boton.getAttribute('type')).toBe('button')
      expect(boton.className.split(' ')).toEqual(expect.arrayContaining(['min-h-11', 'min-w-11']))
    }
  })

  it('insertan en la posición del cursor y devuelven el foco al campo', () => {
    const { input, onChange } = renderInput()
    fireEvent.change(input, { target: { value: '74' } })
    input.setSelectionRange(1, 1)
    fireEvent.click(barra())
    expect(input.value).toBe('7/4')
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(2)
    input.setSelectionRange(0, 0)
    fireEvent.click(menos())
    // Se escribe el guion de siempre, que es el que entiende la corrección.
    expect(input.value).toBe('-7/4')
    expect(input.selectionStart).toBe(1)
    expect(onChange).toHaveBeenLastCalledWith(-1.75, '-7/4')
  })

  it('con texto seleccionado, lo reemplazan', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: '35' } })
    input.setSelectionRange(0, 2)
    fireEvent.click(menos())
    expect(input.value).toBe('-')
  })

  it('con la barra matemática no se repiten: ella ya trae los dos signos', () => {
    renderInput({ question: { ...pregunta, question: 'Factorizá 60 en factores primos.', correctAnswer: 60 } })
    expect(screen.queryByRole('button', { name: RESPUESTA_NUMERICA.signoMenos })).toBeNull()
    expect(screen.queryByRole('button', { name: RESPUESTA_NUMERICA.barraDeFraccion })).toBeNull()
  })

  it('reemplazar un signo por el mismo deja el cursor después, y no salta en la tecla siguiente', () => {
    const { input } = renderInput()
    fireEvent.change(input, { target: { value: '-' } })
    input.setSelectionRange(0, 1)
    fireEvent.click(menos())
    expect([input.selectionStart, input.selectionEnd]).toEqual([1, 1])
    expect(document.activeElement).toBe(input)
    fireEvent.change(input, { target: { value: '-5' } })
    expect(input.selectionStart).toBe(2)
  })

  it('tienen el foco visible del sistema', () => {
    renderInput()
    for (const boton of [menos(), barra()]) {
      expect(boton.className.split(' ')).toEqual(expect.arrayContaining(['focus-visible:outline-2', 'focus-visible:outline-offset-2', 'focus-visible:outline-foco']))
    }
  })

  it.each([{ submitted: true }, { disabled: true }])('con la pregunta cerrada (%o) no se muestran', (props) => {
    renderInput(props)
    expect(screen.queryByRole('button', { name: RESPUESTA_NUMERICA.signoMenos })).toBeNull()
  })
})
