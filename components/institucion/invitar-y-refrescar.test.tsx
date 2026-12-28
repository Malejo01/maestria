// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { InvitarYRefrescar } from './invitar-y-refrescar'
import { INSTITUCION } from '@/lib/textos'

const T = INSTITUCION.invitar

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  refresh.mockReset()
})

describe('InvitarYRefrescar · L28-c (C452)', () => {
  it('al generar el link refresca la pantalla y el link queda a la vista', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 })))
    render(<InvitarYRefrescar />)
    await userEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.listo)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('si no se pudo generar, no refresca', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 500 })))
    render(<InvitarYRefrescar />)
    await userEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.error)
    expect(refresh).not.toHaveBeenCalled()
  })
})
