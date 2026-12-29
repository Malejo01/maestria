// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

/** L45 · C571–C578: el visitante sin cuenta. */
const m = vi.hoisted(() => ({ ruta: '/', sesion: 'unauthenticated', viewer: null as unknown, conError: null as string | null }))
vi.mock('next/navigation', () => ({
  usePathname: () => m.ruta,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(m.conError ? { error: m.conError } : {}),
  redirect: () => {
    throw new Error('redirect')
  },
  notFound: () => {
    throw new Error('notFound')
  },
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: m.sesion, data: null }), signIn: vi.fn(), signOut: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer, getTeacherViewer: async () => null }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => null }))
vi.mock('@/components/sistema/boton-modo', () => ({ BotonModo: () => null }))
vi.mock('@/components/caparazon/foco-al-navegar', () => ({ FocoAlNavegar: () => null }))
vi.mock('@/components/publico/cambiar-cookies', () => ({ CambiarCookies: () => null }))

import RaizPage from '@/app/(entrada)/page'
import ProbarPage from '@/app/(entrada)/probar/page'
import MuestraPage from '@/app/(entrada)/probar/[nivel]/page'
import AyudaPage from '@/app/(publica)/ayuda/page'
import { MarcoDeEntrada } from '@/components/entrada/marco-de-entrada'
import { IngresoCliente } from '@/app/(entrada)/sign-in/[[...sign-in]]/ingreso-cliente'
import { CuestionarioDeMuestra } from '@/components/muestra/cuestionario-de-muestra'
import { segmentoDeNivel, NIVELES_DE_MUESTRA } from '@/lib/muestra'

beforeEach(() => Object.assign(m, { ruta: '/', sesion: 'unauthenticated', viewer: null, conError: null }))
afterEach(cleanup)

describe('C571 · el pie de la portada', () => {
  it('lleva a Precios, Ayuda y Novedades, con alto táctil', async () => {
    render(await RaizPage())
    const nav = within(screen.getByRole('navigation', { name: 'Más de MaestrIA' }))
    for (const [nombre, href] of [['Precios', '/precios'], ['Ayuda', '/ayuda'], ['Novedades', '/novedades']]) {
      const a = nav.getByRole('link', { name: nombre })
      expect(a.getAttribute('href')).toBe(href)
      expect(a.className).toContain('min-h-11')
    }
  })
})

describe('C572 · «Ingresar» junto al botón de tema', () => {
  const ver = () => render(<MarcoDeEntrada>x</MarcoDeEntrada>)
  it.each(['/', '/privacidad', '/terminos'])('en %s, sin cuenta, lleva a /sign-in', (ruta) => {
    m.ruta = ruta
    ver()
    expect(screen.getByRole('link', { name: 'Ingresar' }).getAttribute('href')).toBe('/sign-in')
  })
  it('no está en el ingreso ni en otras pantallas, ni con sesión', () => {
    for (const ruta of ['/sign-in', '/probar', '/aula/ABC234']) {
      m.ruta = ruta
      ver()
      expect(screen.queryByRole('link', { name: 'Ingresar' })).toBeNull()
      cleanup()
    }
    m.ruta = '/'
    m.sesion = 'authenticated'
    ver()
    expect(screen.queryByRole('link', { name: 'Ingresar' })).toBeNull()
  })
})

describe('C573 · las legales son públicas y sin «Cargando»', () => {
  it.each(['privacidad', 'terminos'])('/%s vive en (publica), no en (app)', (ruta) => {
    expect(existsSync(`app/(publica)/${ruta}/page.tsx`)).toBe(true)
    expect(existsSync(`app/(app)/${ruta}/page.tsx`)).toBe(false)
  })
  it.each(['privacidad', 'terminos'])('/%s tiene cómo volver a la portada (fuera de la barra)', async (ruta) => {
    const { default: Pagina } = await import(`../app/(publica)/${ruta}/page.tsx`)
    render(createElement(Pagina))
    expect(screen.getByRole('link', { name: /MaestrIA/ }).getAttribute('href')).toBe('/')
  })
})

describe('C574 · sin palabras pegadas', () => {
  it.each(['privacidad', 'terminos'])('/%s: ninguna etiqueta queda pegada a la palabra de al lado', async (ruta) => {
    const { default: Pagina } = await import(`../app/(publica)/${ruta}/page.tsx`)
    const { container } = render(createElement(Pagina))
    const pegadas: string[] = []
    for (const el of container.querySelectorAll('p strong, p em, p a, p code, li strong, li em, li a, li code')) {
      const antes = el.previousSibling?.textContent ?? ''
      const despues = el.nextSibling?.textContent ?? ''
      const texto = el.textContent ?? ''
      if (/[\p{L}\d,;:]$/u.test(antes) && /^\p{L}/u.test(texto)) pegadas.push(`${antes.slice(-20)}|${texto}`)
      if (/[\p{L}\d.,;:)]$/u.test(texto) && /^[\p{L}\d(]/u.test(despues)) pegadas.push(`${texto}|${despues.slice(0, 20)}`)
    }
    expect(pegadas).toEqual([])
  })
})

describe('C575 · la barra de la muestra usa los tokens', () => {
  it('el <progress> tiene el fondo y el avance del sistema', () => {
    render(<CuestionarioDeMuestra nivel={NIVELES_DE_MUESTRA[0]} />)
    const clases = screen.getByRole('progressbar').className
    expect(clases).toContain('appearance-none')
    expect(clases).toContain('[&::-webkit-progress-value]:bg-accion')
    expect(clases).toContain('[&::-moz-progress-bar]:bg-accion')
  })
})

describe('C576 · sin correo no se sugiere pedir un código', () => {
  it.each([
    [false, 'No pudimos darte acceso con esa cuenta. Probá con otra cuenta.'],
    [true, 'No pudimos darte acceso con esa cuenta. Probá con otra o pedí un código por email.'],
  ])('conEmail=%s', (conEmail, texto) => {
    m.ruta = '/sign-in'
    m.conError = 'AccessDenied'
    render(<IngresoCliente conEmail={conEmail} />)
    expect(screen.getByRole('alert').textContent).toBe(texto)
  })
})

describe('C577 · la ayuda sin cuenta, separada', () => {
  it('sin cuenta: «Para docentes» y «Para alumnos»', async () => {
    render(await AyudaPage())
    const docentes = screen.getByRole('heading', { level: 2, name: 'Para docentes' })
    const alumnos = screen.getByRole('heading', { level: 2, name: 'Para alumnos' })
    const deAlumnos = alumnos.parentElement!.querySelectorAll('li')
    expect([...deAlumnos].map((li) => li.querySelector('a')!.getAttribute('href'))).toEqual(['/ayuda/practicar-y-mi-progreso'])
    expect(docentes.parentElement!.querySelectorAll('li').length).toBeGreaterThan(10)
  })
  it('con cuenta: una sola lista, sin esos títulos', async () => {
    m.viewer = { id: 'a', isGuest: false, role: 'ALUMNO' }
    render(await AyudaPage())
    expect(screen.queryByRole('heading', { name: 'Para docentes' })).toBeNull()
    expect(document.querySelectorAll('[data-guias]')).toHaveLength(1)
  })
})

describe('C578 · sin JavaScript, /probar avisa', () => {
  const aviso = '<noscript><p'
  it('en la elección de nivel y en el cuestionario', async () => {
    for (const el of [ProbarPage(), await MuestraPage({ params: Promise.resolve({ nivel: segmentoDeNivel(NIVELES_DE_MUESTRA[0]) }) })]) {
      const html = renderToStaticMarkup(el)
      expect(html).toContain(aviso)
      expect(html).toContain('Para responder, activá JavaScript.')
    }
  })
})
