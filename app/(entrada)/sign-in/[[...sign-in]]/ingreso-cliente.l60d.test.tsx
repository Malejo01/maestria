// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IngresoCliente } from './ingreso-cliente'
import { INGRESO } from '@/lib/textos'

/** L60-7 · Adentro de Instagram o Facebook, el email va primero: Google no abre ahí. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('rol=docente'),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ status: 'unauthenticated' }) }))

const LINEA = 'Si Google no abre, entrá con tu email o abrí esta página en tu navegador.'
afterEach(cleanup)

const email = () => screen.getByRole('button', { name: INGRESO.email.abrir })
const google = () => screen.getByRole('button', { name: INGRESO.conGoogle })
const vaAntes = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('L60-7 · /sign-in adentro de una app de Meta', () => {
  it('con email: la línea, el email como principal y Google después', () => {
    render(<IngresoCliente conEmail enApp />)
    const linea = screen.getByText(LINEA)
    expect(vaAntes(linea, email())).toBe(true)
    expect(vaAntes(email(), google())).toBe(true)
    expect(email().className).toContain('bg-accion ')
    expect(google().className).not.toContain('bg-accion ')
  })
  it('al abrir el email, el formulario queda arriba de Google; con el código pedido, ni Google ni la línea', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<IngresoCliente conEmail enApp />)
    await userEvent.click(email())
    const campo = screen.getByLabelText(INGRESO.email.etiquetaEmail)
    expect(vaAntes(campo, google())).toBe(true)
    await userEvent.type(campo, 'eqa@staging.invalid')
    await userEvent.click(screen.getByRole('button', { name: INGRESO.email.pedirCodigo }))
    await screen.findByLabelText(INGRESO.email.etiquetaCodigo)
    expect(screen.queryByRole('button', { name: INGRESO.conGoogle })).toBeNull()
    expect(screen.queryByText(LINEA)).toBeNull()
    vi.unstubAllGlobals()
  })
  it('sin email disponible: solo la línea, arriba de Google', () => {
    render(<IngresoCliente conEmail={false} enApp />)
    expect(vaAntes(screen.getByText(INGRESO.googleNoAbreSinEmail), google())).toBe(true)
    expect(screen.queryByRole('button', { name: INGRESO.email.abrir })).toBeNull()
    expect(google().className).toContain('bg-accion ')
  })
  it('afuera, todo igual: sin la línea y Google primero', () => {
    render(<IngresoCliente conEmail />)
    expect(screen.queryByText(LINEA)).toBeNull()
    expect(vaAntes(google(), email())).toBe(true)
    expect(google().className).toContain('bg-accion ')
  })
})
