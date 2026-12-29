// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import { AvisoDelPiloto } from './aviso-del-piloto'

afterEach(cleanup)

describe('AvisoDelPiloto (L48-7)', () => {
  it('dice hasta cuándo son gratis, desde cuándo cuentan y lleva a los planes', () => {
    render(<AvisoDelPiloto aviso={{ ultimoDiaGratis: '2027-03-15', primerDiaEnElPlan: '2027-03-16' }} />)
    const texto = document.querySelector('[data-aviso-del-piloto]')?.textContent ?? ''
    expect(texto).toContain('15 de marzo')
    expect(texto).toContain('16 de marzo')
    expect(screen.getByRole('link').getAttribute('href')).toBe('/precios')
  })
})
