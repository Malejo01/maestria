// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CuestionarioDeMuestra } from './cuestionario-de-muestra'
import { PREGUNTAS_DE_MUESTRA } from '@/lib/muestra'
import { PRACTICA_SIN_CUENTA } from '@/lib/textos'

/** AG8 · la muestra de un nivel se recorre entera, corrige en el navegador y no pide nada a la red. */
const T = PRACTICA_SIN_CUENTA.muestra

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CuestionarioDeMuestra', () => {
  it('Primario: la primera pregunta es de opción múltiple; se comprueba y se explica', async () => {
    const pedido = vi.fn()
    vi.stubGlobal('fetch', pedido)
    const usuario = userEvent.setup()
    render(<CuestionarioDeMuestra nivel="Primario" />)

    expect(screen.getByText(PREGUNTAS_DE_MUESTRA.Primario[0].question)).toBeTruthy()
    const comprobar = screen.getByRole('button', { name: T.comprobar }) as HTMLButtonElement
    expect(comprobar.disabled).toBe(true)

    const primera = PREGUNTAS_DE_MUESTRA.Primario[0]
    if (primera.type !== 'multiple_choice') throw new Error('se esperaba opción múltiple')
    await usuario.click(screen.getAllByRole('radio')[primera.correctAnswer])
    await usuario.click(screen.getByRole('button', { name: T.comprobar }))

    expect(screen.getByText(T.acerto)).toBeTruthy()
    expect(screen.getByText(primera.explanation)).toBeTruthy()
    expect(pedido).not.toHaveBeenCalled()
  })

  it('al terminar las cinco dice el cierre y ofrece crear la cuenta, sin pedir nada a la red', async () => {
    const pedido = vi.fn()
    vi.stubGlobal('fetch', pedido)
    const usuario = userEvent.setup()
    render(<CuestionarioDeMuestra nivel="Primario" />)

    // Verdadero/Falso, opción múltiple y numérica: se responde a lo que toque en cada una.
    for (let i = 0; i < 5; i++) {
      const q = PREGUNTAS_DE_MUESTRA.Primario[i]
      if (q.type === 'multiple_choice') await usuario.click(screen.getAllByRole('radio')[q.correctAnswer])
      else if (q.type === 'true_false') await usuario.click(screen.getAllByRole('radio')[q.correctAnswer ? 0 : 1])
      else if (q.type === 'numeric') await usuario.type(screen.getByRole('textbox'), String(q.correctAnswer))
      await usuario.click(screen.getByRole('button', { name: T.comprobar }))
      expect(screen.getByText(T.acerto)).toBeTruthy()
      await usuario.click(screen.getByRole('button', { name: i === 4 ? T.verResultado : T.siguiente }))
    }

    expect(screen.getByText(T.resultado(5, 5))).toBeTruthy()
    expect(screen.getByText(T.cierre)).toBeTruthy()
    // EQF7: quien estudia no cae en el ingreso de docentes.
    expect(screen.getByRole('link', { name: T.paraEnsenar }).getAttribute('href')).toBe('/sign-in?rol=docente')
    expect(screen.getByRole('link', { name: T.paraEstudiar }).getAttribute('href')).toBe('/sign-in?rol=alumno&callbackUrl=%2Fautodidacta')
    expect(pedido).not.toHaveBeenCalled()
  })

  it('al pasar a la pregunta siguiente el foco va al título', async () => {
    const usuario = userEvent.setup()
    render(<CuestionarioDeMuestra nivel="Primario" />)
    const primera = PREGUNTAS_DE_MUESTRA.Primario[0]
    if (primera.type !== 'multiple_choice') throw new Error('se esperaba opción múltiple')
    await usuario.click(screen.getAllByRole('radio')[primera.correctAnswer])
    await usuario.click(screen.getByRole('button', { name: T.comprobar }))
    await usuario.click(screen.getByRole('button', { name: T.siguiente }))
    expect(document.activeElement?.tagName).toBe('H1')
    expect(document.activeElement?.textContent).toBe(PREGUNTAS_DE_MUESTRA.Primario[1].question)
  })

  it('una respuesta equivocada muestra cuál era y la explicación', async () => {
    const usuario = userEvent.setup()
    render(<CuestionarioDeMuestra nivel="Secundario" />)
    const q = PREGUNTAS_DE_MUESTRA.Secundario[0]
    if (q.type !== 'multiple_choice') throw new Error('se esperaba opción múltiple')
    await usuario.click(screen.getAllByRole('radio')[q.correctAnswer === 0 ? 1 : 0])
    await usuario.click(screen.getByRole('button', { name: T.comprobar }))
    expect(screen.getByText(T.erro)).toBeTruthy()
    expect(screen.getByText(T.laRespuesta, { exact: false })).toBeTruthy()
    expect(screen.getByText(q.explanation)).toBeTruthy()
  })
})

describe('el cierre de la muestra', () => {
  it('ofrece crear la cuenta, probar otro nivel (una sola vez) y volver al inicio', async () => {
    const usuario = userEvent.setup()
    render(<CuestionarioDeMuestra nivel="Primario" />)
    for (let i = 0; i < 5; i++) {
      const q = PREGUNTAS_DE_MUESTRA.Primario[i]
      if (q.type === 'multiple_choice') await usuario.click(screen.getAllByRole('radio')[q.correctAnswer])
      else if (q.type === 'true_false') await usuario.click(screen.getAllByRole('radio')[q.correctAnswer ? 0 : 1])
      else if (q.type === 'numeric') await usuario.type(screen.getByRole('textbox'), String(q.correctAnswer))
      await usuario.click(screen.getByRole('button', { name: T.comprobar }))
      await usuario.click(screen.getByRole('button', { name: i === 4 ? T.verResultado : T.siguiente }))
    }
    expect(screen.getAllByRole('link', { name: T.otroNivel })).toHaveLength(1)
    expect(screen.getByRole('link', { name: T.volver }).getAttribute('href')).toBe('/')
  })
})

describe('CuestionarioDeMuestra · LS118b · la región viva existe antes del resultado', () => {
  it('la región está desde el primer render, vacía, y «acertaste» entra en ese mismo nodo', async () => {
    const usuario = userEvent.setup()
    render(<CuestionarioDeMuestra nivel="Primario" />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    const primera = PREGUNTAS_DE_MUESTRA.Primario[0]
    if (primera.type !== 'multiple_choice') throw new Error('se esperaba opción múltiple')
    await usuario.click(screen.getAllByRole('radio')[primera.correctAnswer])
    await usuario.click(screen.getByRole('button', { name: T.comprobar }))
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toContain(T.acerto)
  })
})
