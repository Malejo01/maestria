// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ConfirmarCerrarGrupo } from './confirmar-cerrar-grupo'
import { vocabularioDe } from '@/lib/textos'

afterEach(cleanup)

describe('LS5 · ConfirmarCerrarGrupo', () => {
  it('con modalidad curso habla de curso y respeta el nombre que puso el docente', () => {
    render(<ConfirmarCerrarGrupo nombre="Grupo azul" alConfirmar={vi.fn()} alCancelar={vi.fn()} vocabulario={vocabularioDe('curso')} />)
    expect(screen.getByText('¿Cerrar el curso Grupo azul?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sí, cerrar el curso' })).toBeTruthy()
  })
  it('sin vocabulario sigue diciendo grupo', () => {
    render(<ConfirmarCerrarGrupo nombre="Grupo azul" alConfirmar={vi.fn()} alCancelar={vi.fn()} />)
    expect(screen.getByText('¿Cerrar el grupo Grupo azul?')).toBeTruthy()
  })
})
