// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ConfirmarQuitar } from './quitar-alumnos'
import { CONFIRMAR } from '@/lib/textos'

afterEach(cleanup)

describe('L43 · C558 · quitar se confirma igual en la ficha y en el grupo', () => {
  it('en la ficha y la lista: «Sí, quitar» y «No quitar»', () => {
    render(<ConfirmarQuitar quienes={[{ userId: 'a', nombre: 'Ana Ruiz' }]} lote={false} onCerrar={() => {}} alQuitar={() => {}} />)
    expect(screen.getByRole('button', { name: 'Sí, quitar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'No quitar' })).toBeTruthy()
  })

  it('en el grupo (de curso o particular) y en la invitación: los mismos, sin género', () => {
    for (const q of [CONFIRMAR.quitarAlumno, CONFIRMAR.quitarInvitacion]) {
      expect(q.si).toBe('Sí, quitar')
      expect(q.no).toBe('No quitar')
    }
    expect(CONFIRMAR.quitarAlumno.siParticular).toBe('Sí, quitar')
  })
})
