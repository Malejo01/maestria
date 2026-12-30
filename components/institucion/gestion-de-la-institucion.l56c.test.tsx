// @vitest-environment jsdom
/** L56 · C679: al quitar a un docente, con los totales prendidos se avisa que sus cursos dejan de contar. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INSTITUCION } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { GestionDeLaInstitucion } from './gestion-de-la-institucion'

const g = INSTITUCION.gestion
const AVISO = 'Los cursos del instituto dejan de contar en los totales de la coordinación.'

afterEach(cleanup)

function abrir(conTotales?: boolean) {
  render(<GestionDeLaInstitucion invitaciones={[]} docentes={[{ userId: 'd1', nombre: 'Docente', esCoordinacion: false }]} conTotales={conTotales} />)
  fireEvent.click(screen.getByRole('button', { name: g.docentes.quitarA('Docente') }))
  return screen.getByRole('alertdialog').textContent
}

describe('C679', () => {
  it('con la llave, lo avisa además de lo que ya decía', () => {
    const texto = abrir(true)
    expect(texto).toContain(g.confirmar.detalle)
    expect(texto).toContain(AVISO)
  })

  it('sin la llave, no', () => {
    expect(abrir()).not.toContain(AVISO)
  })
})
