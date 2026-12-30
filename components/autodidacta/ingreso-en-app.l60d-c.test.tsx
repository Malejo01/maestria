// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AvisoDeAvanceEnElNavegador, GuardarProgreso } from './guardar-progreso'
import { TopeDelBasico } from './tope-del-basico'
import { IngresoEnAppProvider } from '@/components/entrada/ingreso-en-app'
import type { IngresoEnApp } from '@/lib/app-de-meta'
import { AUTODIDACTA, INGRESO, PORTAL_MATERIA } from '@/lib/textos'

/** L60-7c · El invitado del portal que practica adentro de Instagram o Facebook: donde había Google va el ingreso por email. */
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))

const LINEA = 'Si Google no abre, entrá con tu email o abrí esta página en tu navegador.'
afterEach(cleanup)

const casos = [
  { nombre: 'Guardá tu progreso', pieza: <GuardarProgreso volverA="/i/ies" />, google: PORTAL_MATERIA.guardarBoton },
  { nombre: 'el aviso del resultado', pieza: <AvisoDeAvanceEnElNavegador volverA="/i/ies" />, google: PORTAL_MATERIA.guardarBoton },
  { nombre: 'el tope del básico', pieza: <TopeDelBasico invitado volverA="/i/ies" />, google: AUTODIDACTA.topeDelBasico.entrar },
]

const montar = (en: IngresoEnApp, pieza: React.ReactElement) => render(<IngresoEnAppProvider valor={en}>{pieza}</IngresoEnAppProvider>)

describe.each(casos)('L60-7c · $nombre', ({ pieza, google }) => {
  it('sin el dato (afuera), como siempre', () => {
    render(pieza)
    expect(screen.queryByText(LINEA)).toBeNull()
    expect(screen.getByRole('button', { name: google })).toBeTruthy()
  })
  it('adentro y con email: la línea y el link a /sign-in que vuelve al instituto, sin botón de Google', () => {
    montar('con-email', pieza)
    expect(screen.getByText(LINEA)).toBeTruthy()
    const url = new URL(screen.getByRole('link', { name: INGRESO.email.abrir }).getAttribute('href')!, 'https://x.test')
    expect([url.pathname, url.searchParams.get('callbackUrl')]).toEqual(['/sign-in', '/i/ies'])
    expect(screen.queryByRole('button', { name: google })).toBeNull()
  })
  it('adentro y sin email: la línea y Google igual', () => {
    montar('sin-email', pieza)
    expect(screen.getByText(/abrí esta página en tu navegador: tocá los tres puntos/)).toBeTruthy()
    expect(screen.getByRole('button', { name: google })).toBeTruthy()
  })
})

it('L60-7c · con cuenta, el tope no cambia aunque esté adentro de la app', () => {
  montar('con-email', <TopeDelBasico invitado={false} />)
  expect(screen.queryByText(LINEA)).toBeNull()
})
