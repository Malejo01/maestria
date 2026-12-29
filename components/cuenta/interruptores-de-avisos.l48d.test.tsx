// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'

import { InterruptoresDeAvisos } from './interruptores-de-avisos'
import { PREFERENCIAS_POR_DEFECTO } from '@/lib/email/tipos'

/** L48-7 · El aviso sobre el plan no tiene interruptor: «Mis avisos» no promete que no llega nada si no hay baja general. */
const APAGADOS = { ...PREFERENCIAS_POR_DEFECTO, bienvenida: false, semanal: false, practico: false }
const aviso = () => document.querySelector('[data-ningun-mail]')?.textContent

afterEach(cleanup)

describe('Mis avisos sin ningún interruptor', () => {
  it('con los tres apagados dice que solo llegan los avisos del plan', () => {
    render(<InterruptoresDeAvisos inicial={APAGADOS} />)
    expect(aviso()).toBe('Solo te llegan avisos sobre tu plan.')
  })
  it('con la baja general no llega ninguno', () => {
    render(<InterruptoresDeAvisos inicial={{ ...APAGADOS, bajaTotalEl: '2027-03-01T00:00:00Z' }} />)
    expect(aviso()).toBe('No te llega ningún mail.')
  })
})
