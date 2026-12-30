// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { EntrarAlPortal } from './entrar-al-portal'
import { GuardarAlVolver } from './guardar-al-volver'
import { SumarseAlCurso } from './sumarse-al-curso'
import { Portada } from './portada'
import { EntrarConGoogle } from '@/app/(publica)/preparar/entrar-con-google'
import { CURSOS_INSTITUTO, INGRESO, PORTAL, PORTAL_VUELTA, PREPARAR } from '@/lib/textos'
import type { IngresoEnApp } from '@/lib/app-de-meta'

/** L60-7b · Adentro de Instagram o Facebook, donde había un botón de Google va el ingreso por email (o, sin email, el aviso). */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const LINEA = 'Si Google no abre, entrá con tu email o abrí esta página en tu navegador.'
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})

const vuelta = (nombre: string | RegExp) => {
  const url = new URL(screen.getByRole('link', { name: nombre }).getAttribute('href')!, 'https://x.test')
  expect(url.pathname).toBe('/sign-in')
  return url.searchParams.get('callbackUrl')
}

const casos: { nombre: string; montar: (en: IngresoEnApp) => React.ReactElement; google: string; link: string; destino: string }[] = [
  {
    nombre: '/preparar',
    montar: (en) => <EntrarConGoogle ingresoEnApp={en} codigo={null} hrefDeRespaldo="/sign-in?rol=alumno&callbackUrl=%2Fpreparar" vuelta="/preparar" />,
    google: PREPARAR.entrar,
    link: INGRESO.email.abrir,
    destino: '/preparar',
  },
  {
    nombre: 'portal · «Ya tengo cuenta»',
    montar: (en) => <EntrarAlPortal ingresoEnApp={en} abierto slug="ies" materia="Análisis" alCerrar={() => {}} alEntrar={async () => null} />,
    google: PORTAL.portada.yaTengoCuenta,
    link: PORTAL.portada.yaTengoCuenta,
    destino: '/i/ies',
  },
  {
    nombre: 'portal · guardar el avance',
    montar: (en) => <GuardarAlVolver ingresoEnApp={en} slug="ies" />,
    google: PORTAL_VUELTA.boton,
    link: INGRESO.email.abrir,
    destino: '/i/ies',
  },
  {
    nombre: 'link de un curso',
    montar: (en) => <SumarseAlCurso ingresoEnApp={en} slug="ies" token="abc" curso="1.º A" docente="" instituto="IES" estado="sin_cuenta" />,
    google: CURSOS_INSTITUTO.sumarse.entrar,
    link: INGRESO.email.abrir,
    destino: '/i/ies/c/abc',
  },
]

describe.each(casos)('L60-7b · $nombre', ({ montar, google, link, destino }) => {
  it('afuera, como siempre', () => {
    render(montar(null))
    expect(screen.queryByText(LINEA)).toBeNull()
    expect(document.querySelector('a[href^="/sign-in"][data-ingreso-por-email]')).toBeNull()
  })
  it('adentro y con email: la línea y el link a /sign-in que vuelve acá, sin botón de Google', () => {
    render(montar('con-email'))
    expect(screen.getByText(LINEA)).toBeTruthy()
    expect(vuelta(link)).toBe(destino)
    expect(screen.queryByRole('button', { name: google })).toBeNull()
  })
  it('adentro y sin email: la línea y Google igual', () => {
    render(montar('sin-email'))
    expect(screen.getByText(/abrí esta página en tu navegador: tocá los tres puntos/)).toBeTruthy()
    expect(document.querySelector('[data-ingreso-por-email]')).toBeNull()
  })
})

describe('L60-7b · la portada pasa el dato y no toca la entrada como invitado', () => {
  const portal = { id: 1, slug: 'ies', nombre: 'IES', descripcion: '', materias: 1, carreras: [{ nombre: 'A', anios: [{ anio: 1, materias: [{ slug: 'a', nombre: 'A', unidades: 1, temas: 1 }] }] }] }
  it('a «Guardá tu progreso» de quien vuelve como invitado', () => {
    render(<Portada ingresoEnApp="con-email" portal={portal} quien={{ nombre: 'Ana', esInvitado: true }} empezadas={[{ id: 3, nombre: 'A' }]} />)
    expect(vuelta(INGRESO.email.abrir)).toBe('/i/ies')
  })
  it('el diálogo del nombre sigue igual', () => {
    render(<EntrarAlPortal ingresoEnApp="con-email" abierto slug="ies" materia="Análisis" alCerrar={() => {}} alEntrar={async () => null} />)
    expect(screen.getByLabelText(PORTAL.entrar.campo)).toBeTruthy()
    expect(screen.getByRole('button', { name: PORTAL.entrar.boton('Análisis') })).toBeTruthy()
  })
})
