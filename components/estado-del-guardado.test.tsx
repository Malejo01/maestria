// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { EstadoDelGuardado } from './estado-del-guardado'
import { GUARDADO_DEL_RESULTADO as T } from '@/lib/textos'

afterEach(cleanup)

describe('EstadoDelGuardado · LS118b · la región viva existe antes del texto', () => {
  it('sin estado la región está, vacía; y el texto entra en ese mismo nodo (si nace con el texto, no se anuncia)', () => {
    const { rerender } = render(<EstadoDelGuardado estado={undefined} />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    rerender(<EstadoDelGuardado estado={{ tipo: 'guardando' }} />)
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toContain(T.guardando)
    rerender(<EstadoDelGuardado estado={{ tipo: 'guardado' }} />)
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toContain(T.guardado)
  })

  it('al quitar el estado, el texto sale y la región queda', () => {
    const { rerender } = render(<EstadoDelGuardado estado={{ tipo: 'guardado' }} />)
    const region = screen.getByRole('status')
    rerender(<EstadoDelGuardado estado={undefined} />)
    expect(screen.getByRole('status')).toBe(region)
    expect(screen.queryByText(T.guardado)).toBeNull()
  })
})
