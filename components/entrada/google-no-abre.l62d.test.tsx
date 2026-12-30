// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { IngresoCliente } from '@/app/(entrada)/sign-in/[[...sign-in]]/ingreso-cliente'
import { EntrarConGoogle } from '@/app/(publica)/preparar/entrar-con-google'
import { EntrarAlPortal } from '@/components/portal/entrar-al-portal'

/** ux65-c · Sin el ingreso por email, la línea de Instagram no lo promete. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ status: 'unauthenticated' }) }))

const CON = 'Si Google no abre, entrá con tu email o abrí esta página en tu navegador.'
const SIN = 'Si Google no abre, abrí esta página en tu navegador: tocá los tres puntos y elegí «Abrir en el navegador».'
afterEach(cleanup)

const LUGARES = [
  ['/sign-in', (conEmail: boolean) => <IngresoCliente conEmail={conEmail} enApp />],
  ['/preparar', (conEmail: boolean) => <EntrarConGoogle codigo={null} hrefDeRespaldo="/sign-in" vuelta="/preparar" ingresoEnApp={conEmail ? 'con-email' : 'sin-email'} />],
  ['/i', (conEmail: boolean) => <EntrarAlPortal abierto slug="eqa" materia="Álgebra" alCerrar={() => {}} alEntrar={async () => null} ingresoEnApp={conEmail ? 'con-email' : 'sin-email'} />],
] as const

describe.each(LUGARES)('%s dentro de Instagram', (_, lugar) => {
  it('con email, la línea de siempre', () => {
    render(lugar(true))
    expect(screen.getByText(CON)).toBeTruthy()
    expect(screen.queryByText(SIN)).toBeNull()
  })
  it('sin email, dice cómo abrir en el navegador', () => {
    render(lugar(false))
    expect(screen.getByText(SIN)).toBeTruthy()
    expect(screen.queryByText(CON)).toBeNull()
  })
})
