// @vitest-environment jsdom
/** L70-3 · Al mandar el pedido, el foco no se pierde: va al mensaje de enviado. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { PedirMateria } from './pedir-materia'
import { PEDIR_MATERIA as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PedirMateria · foco', () => {
  it('pasa al mensaje de enviado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"ok":true}', { status: 200 })))
    const user = userEvent.setup()
    render(<PedirMateria slug="instituto-demo" instituto="Instituto Demo" carreras={[]} anioInicial={2} carreraInicial="" yaEntro />)
    await user.type(screen.getByLabelText(T.nombre), 'Lengua (ficticia)')
    await user.upload(screen.getByLabelText(T.programa), new File(['%PDF-1.4 ficticio'], 'programa.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: T.enviar }))
    await waitFor(() => expect(document.activeElement?.textContent).toBe(T.gracias))
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1')
  })
})
