// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AvisoDelInstituto } from './aviso-del-instituto'
import { anotarQueVieneDeInstitutos } from '@/lib/aviso-del-instituto'

/** ux68 (L62) · La línea del instituto en el panel: solo para quien llegó desde /institutos, y una vez. */
const LINEA = 'La página del instituto y los totales de la coordinación los activamos nosotros. Mientras tanto, probá MaestrIA con tus cursos.'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('AvisoDelInstituto', () => {
  it('sin la marca (u otro origen) no dice nada', () => {
    anotarQueVieneDeInstitutos('cursos')
    anotarQueVieneDeInstitutos(null)
    render(<AvisoDelInstituto />)
    expect(screen.queryByText(LINEA)).toBeNull()
  })

  it('con origen=institutos lo dice, y a la visita siguiente ya no', () => {
    anotarQueVieneDeInstitutos('institutos')
    render(
      <StrictMode>
        <AvisoDelInstituto />
      </StrictMode>,
    )
    expect(screen.getByText(LINEA)).toBeTruthy()
    cleanup()
    render(<AvisoDelInstituto />)
    expect(screen.queryByText(LINEA)).toBeNull()
  })
})
