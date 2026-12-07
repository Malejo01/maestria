// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MenuUsuario } from './menu-usuario'
import { COMO_HAGO as T } from '@/lib/textos'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated', update: vi.fn() }), signOut: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/teacher', useSearchParams: () => new URLSearchParams() }))

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.scrollIntoView = () => {}
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/**
 * AN5 puso «¿Cómo hago…?» en el menú de la cuenta; AT1 lo sacó (el menú bajó a siete renglones) y lo llevó al
 * buscador de la barra («Preguntarle a la ayuda»). Esto fija que no quede en ningún menú.
 */
describe('«¿Cómo hago…?» ya no está en el menú de la cuenta (AT1)', () => {
  it.each(['DOCENTE', 'ALUMNO'] as const)('el %s no lo ve', async (rol) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const usuario = userEvent.setup()
    render(<MenuUsuario nombre="Mónica" email={null} rol={rol} vistaPrevia={false} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    await screen.findByRole('menuitem', { name: /Ayuda/ })
    expect(screen.queryByRole('menuitem', { name: new RegExp(T.menu.replace('?', '\\?')) })).toBeNull()
    expect(document.querySelector('[data-menu-como-hago]')).toBeNull()
  })
})
