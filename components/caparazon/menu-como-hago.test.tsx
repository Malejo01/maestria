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

describe('«¿Cómo hago…?» en el menú de la cuenta (AN5)', () => {
  it('el docente lo ve y abre el buscador en un diálogo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const usuario = userEvent.setup()
    render(<MenuUsuario nombre="Mónica" email={null} rol="DOCENTE" vistaPrevia={false} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    await usuario.click(await screen.findByRole('menuitem', { name: new RegExp(T.menu.replace('?', '\?')) }))
    expect(await screen.findByLabelText(T.etiqueta)).toBeTruthy()
  })

  it('el alumno no lo ve', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const usuario = userEvent.setup()
    render(<MenuUsuario nombre="Karina" email={null} rol="ALUMNO" vistaPrevia={false} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    await screen.findByRole('menuitem', { name: /Ayuda/ })
    expect(screen.queryByRole('menuitem', { name: new RegExp(T.menu.replace('?', '\?')) })).toBeNull()
  })
})
