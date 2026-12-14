// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmarCerrarGrupo } from './confirmar-cerrar-grupo'
import { CONFIRMAR, vocabularioDe } from '@/lib/textos'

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
  it('LS453 · el foco empieza en «No» y Tab pasa a «Sí»', async () => {
    render(<ConfirmarCerrarGrupo nombre="Grupo azul" alConfirmar={vi.fn()} alCancelar={vi.fn()} />)
    const no = screen.getByRole('button', { name: CONFIRMAR.cerrarGrupo.no })
    const si = screen.getByRole('button', { name: CONFIRMAR.cerrarGrupo.si })
    expect(no.compareDocumentPosition(si) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.activeElement).toBe(no)
    await userEvent.tab()
    expect(document.activeElement).toBe(si)
  })
})
