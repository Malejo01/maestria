// @vitest-environment jsdom
/** L63 (ux75) · El diálogo de «Quitar» de la coordinación dice cuántos cursos se cierran y, si pasa, que cuándo dejan de verse los totales. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GestionDeLaInstitucion, type DocenteVista } from './gestion-de-la-institucion'
import { INSTITUCION } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(cleanup)

const g = INSTITUCION.gestion
const AVISO = 'Si quedan menos de 3 cursos con 5 o más alumnos que comparten, los totales dejan de verse.'
const abrir = (d: Partial<DocenteVista>) => {
  render(<GestionDeLaInstitucion conTotales minimos={{ cursos: 3, alumnos: 5 }} invitaciones={[]} docentes={[{ userId: 'a', nombre: 'Ana', esCoordinacion: false, ...d }]} />)
  fireEvent.click(screen.getByRole('button', { name: g.docentes.quitarA('Ana') }))
  return screen.getByRole('alertdialog').textContent!
}

describe('el diálogo de «Quitar»', () => {
  it('dice cuántos cursos se cierran', () => {
    expect(abrir({ cursosAbiertos: 2 })).toContain('Se cierran 2 cursos del instituto para siempre')
  })
  it('sin cursos abiertos, lo dice en vez de anunciar un cierre', () => {
    const texto = abrir({ cursosAbiertos: 0 })
    expect(texto).toContain('No tiene cursos abiertos en el instituto.')
    expect(texto).not.toContain('se cierran')
  })
  it('sin el dato, la frase sin número', () => {
    expect(abrir({ cursosAbiertos: null })).toContain('Sus cursos del instituto se cierran para siempre')
  })
  it('la frase de los totales es la misma para cualquiera con cursos, y no va sin cursos', () => {
    expect(abrir({ cursosAbiertos: 1 })).toContain(AVISO)
    cleanup()
    expect(abrir({ cursosAbiertos: 0 })).not.toContain(AVISO)
  })
})
