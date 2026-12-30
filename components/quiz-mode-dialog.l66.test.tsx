// @vitest-environment jsdom
/** L66 · Con el tope de tareas, el diálogo del repaso no promete que la IA arme el resto. */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QuizModeDialog } from './quiz-mode-dialog'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'

afterEach(cleanup)

const T = PAGINA_DEL_GRUPO.tareas.masErradas
const dialogo = (llegaron: number, pedidas: number, sinIA?: boolean) =>
  render(
    <QuizModeDialog open onOpenChange={() => {}} onSelectMode={() => {}} rol="docente" showQuestionCountSelector questionCountValue={String(pedidas)} isQuestionCountValid minQuestionCount={1} maxQuestionCount={50} repasoLlegaron={llegaron} sinIA={sinIA} />,
  )

describe('QuizModeDialog · repaso con más preguntas de las cargadas', () => {
  it.each([
    [2, 'Por ahora MaestrIA no arma preguntas nuevas: con 2 preguntas se usan las cargadas, sin IA.'],
    [1, 'Por ahora MaestrIA no arma preguntas nuevas: con 1 pregunta se usa la cargada, sin IA.'],
  ])('con %i cargadas y el tope', (llegaron, frase) => {
    dialogo(llegaron, 6, true)
    expect(screen.getByText(frase)).toBeTruthy()
    expect(screen.queryByText(T.dialogoArmaMas(6 - llegaron, llegaron))).toBeNull()
  })
  it('sin el tope, como siempre', () => {
    dialogo(2, 6)
    expect(screen.getByText(T.dialogoArmaMas(4, 2))).toBeTruthy()
  })
  it('con el tope y solo lo cargado, el texto de siempre', () => {
    dialogo(2, 2, true)
    expect(screen.getByText(T.dialogoSoloCargadas)).toBeTruthy()
  })
})
