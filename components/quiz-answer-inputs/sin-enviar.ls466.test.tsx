// @vitest-environment jsdom
import { vi } from 'vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { AnswerInput } from './index'
import { EssayInput } from './essay-input'
import { ShortAnswerInput } from './short-answer-input'
import { AvisoDeCambiosSinGuardar } from '@/components/sistema/aviso-de-cambios-sin-guardar'
import { salirPorElLink } from '@/tests/lib/salir-por-un-link'
import type { EssayQuestion, ShortAnswerQuestion } from '@/lib/types'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/quiz',
  useSearchParams: () => new URLSearchParams(''),
}))

afterEach(cleanup)

function intentarIrse(): boolean {
  const evento = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(evento)
  return evento.defaultPrevented
}

const corta = { type: 'short_answer', question: '¿Cuánto es 2+2?', acceptedAnswers: ['4'], explanation: 'x' } as unknown as ShortAnswerQuestion
const ensayo = { type: 'essay', question: 'Explicá', rubrica: [], explanation: 'x' } as unknown as EssayQuestion

describe('LS466 · texto sin enviar avisa al irse', () => {
  it('respuesta corta: vacía no avisa; con texto avisa; enviada deja de avisar', () => {
    const { rerender } = render(<ShortAnswerInput question={corta} value="" submitted={false} avisarAlSalir onChange={() => {}} />)
    expect(intentarIrse()).toBe(false)
    rerender(<ShortAnswerInput question={corta} value="cuatro" submitted={false} avisarAlSalir onChange={() => {}} />)
    expect(intentarIrse()).toBe(true)
    rerender(<ShortAnswerInput question={corta} value="cuatro" submitted avisarAlSalir onChange={() => {}} />)
    expect(intentarIrse()).toBe(false)
  })

  it('ensayo: con texto avisa; al pasar de pregunta (se desmonta) deja de avisar', () => {
    const { unmount } = render(<EssayInput question={ensayo} value="mi texto" submitted={false} avisarAlSalir onChange={() => {}} />)
    expect(intentarIrse()).toBe(true)
    unmount()
    expect(intentarIrse()).toBe(false)
  })

  it('ensayo: solo espacios no avisa', () => {
    render(<EssayInput question={ensayo} value="   " submitted={false} avisarAlSalir onChange={() => {}} />)
    expect(intentarIrse()).toBe(false)
  })

  it('sin avisarAlSalir (trabajo práctico) no avisa aunque haya texto', () => {
    render(<EssayInput question={ensayo} value="mi texto" submitted={false} onChange={() => {}} />)
    render(<ShortAnswerInput question={corta} value="algo" submitted={false} onChange={() => {}} />)
    expect(intentarIrse()).toBe(false)
  })

  it('desde el índice del cuestionario sí avisa, en respuesta corta y en ensayo', () => {
    const { unmount } = render(<AnswerInput question={corta} selection={{ type: 'short_answer', value: 'x' }} submitted={false} onChange={() => {}} />)
    expect(intentarIrse()).toBe(true)
    unmount()
    expect(intentarIrse()).toBe(false)
    render(<AnswerInput question={ensayo} selection={{ type: 'essay', value: 'x' }} submitted={false} onChange={() => {}} />)
    expect(intentarIrse()).toBe(true)
  })

  it('con texto escrito, un clic en un link de la app pregunta antes de salir; sin texto no', async () => {
    const { rerender } = render(
      <>
        <AvisoDeCambiosSinGuardar />
        <a href="/hoy">Ir a Hoy</a>
        <AnswerInput question={corta} selection={{ type: 'short_answer', value: '' }} submitted={false} onChange={() => {}} />
      </>
    )
    expect(await salirPorElLink()).toBe(true)
    rerender(
      <>
        <AvisoDeCambiosSinGuardar />
        <a href="/hoy">Ir a Hoy</a>
        <AnswerInput question={corta} selection={{ type: 'short_answer', value: 'escribí algo' }} submitted={false} onChange={() => {}} />
      </>
    )
    expect(await salirPorElLink()).toBe(false)
  })
})
