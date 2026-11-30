// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ConfirmarCerrarGrupo } from './confirmar-cerrar-grupo'
import { CONFIRMAR } from '@/lib/textos'

afterEach(cleanup)

describe('ConfirmarCerrarGrupo (AG5)', () => {
  it('dice qué va a pasar y sólo cierra al confirmar', () => {
    const alConfirmar = vi.fn()
    const alCancelar = vi.fn()
    render(<ConfirmarCerrarGrupo nombre="3° A" alConfirmar={alConfirmar} alCancelar={alCancelar} />)
    expect(screen.getByText(CONFIRMAR.cerrarGrupo.titulo('3° A'))).toBeTruthy()
    expect(screen.getByText(CONFIRMAR.cerrarGrupo.detalle)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: CONFIRMAR.cerrarGrupo.no }))
    expect(alCancelar).toHaveBeenCalled()
    expect(alConfirmar).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: CONFIRMAR.cerrarGrupo.si }))
    expect(alConfirmar).toHaveBeenCalledTimes(1)
  })

  it('sin grupo no se dibuja', () => {
    render(<ConfirmarCerrarGrupo nombre={null} alConfirmar={() => {}} alCancelar={() => {}} />)
    expect(screen.queryByText(CONFIRMAR.cerrarGrupo.detalle)).toBeNull()
  })
})
