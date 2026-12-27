// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { PasesDelInstituto } from '@/components/alumno/pases-del-instituto'
import { AvisoDeAvanceEnElNavegador, GuardarProgreso } from '@/components/autodidacta/guardar-progreso'
import { TopeDelBasico } from '@/components/autodidacta/tope-del-basico'
import { EntrarConGoogle } from '@/app/(publica)/preparar/entrar-con-google'
import { AUTODIDACTA, CURSOS_INSTITUTO, INGRESO, PASES_DEL_INSTITUTO, PORTAL, PORTAL_MATERIA, PORTAL_VUELTA, PREPARAR } from '@/lib/textos'
import { EntrarAlPortal } from './entrar-al-portal'
import { GuardarAlVolver } from './guardar-al-volver'
import { SumarseAlCurso } from './sumarse-al-curso'

/** L19-b (C401) · Los ocho botones de Google de A: sin red se quedan en la app y avisan; con red, `antes` y después `signIn`. */
const m = vi.hoisted(() => ({ signIn: vi.fn(), getProviders: vi.fn(), guardarRol: vi.fn(), olvidarRol: vi.fn(), sesion: { actual: null as unknown } }))
vi.mock('next-auth/react', () => ({ signIn: m.signIn, getProviders: m.getProviders, useSession: () => ({ data: m.sesion.actual }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/rol-elegido', () => ({ guardarRolElegido: m.guardarRol, olvidarRolElegido: m.olvidarRol }))

const TOKEN = 'a'.repeat(43)
const oferta = { alcance: 'mesa_materia' as const, montoLista: 4000, monto: 4000, descuentoInstituto: null, turno: 'Mesa de prueba', hasta: '2027-03-12' }
const sumarse = () => <SumarseAlCurso slug="demo" token={TOKEN} curso="Análisis I" docente="Ana Docente" instituto="Instituto Demo" estado="sin_cuenta" />

const pantallas: { donde: string; ui: () => ReactElement; rol?: 'link'; boton: string; vuelta: string; conAntes: boolean }[] = [
  { donde: '«Ya tengo cuenta»', ui: () => <EntrarAlPortal abierto slug="demo" materia="Materia 1" alCerrar={() => {}} alEntrar={async () => null} />, boton: PORTAL.portada.yaTengoCuenta, vuelta: '/i/demo', conAntes: false },
  { donde: 'sumarse al curso', ui: sumarse, boton: CURSOS_INSTITUTO.sumarse.entrar, vuelta: `/i/demo/c/${TOKEN}`, conAntes: true },
  { donde: 'guardar al volver', ui: () => <GuardarAlVolver slug="demo" />, boton: PORTAL_VUELTA.boton, vuelta: '/i/demo', conAntes: true },
  { donde: 'guardar el progreso', ui: () => <GuardarProgreso volverA="/i/demo" />, boton: PORTAL_MATERIA.guardarBoton, vuelta: '/i/demo', conAntes: true },
  { donde: 'el aviso del resultado', ui: () => <AvisoDeAvanceEnElNavegador />, boton: PORTAL_MATERIA.guardarBoton, vuelta: '/aulas', conAntes: true },
  { donde: 'el tope del básico', ui: () => <TopeDelBasico invitado volverA="/i/demo" />, boton: AUTODIDACTA.topeDelBasico.entrar, vuelta: '/i/demo', conAntes: true },
  { donde: 'los pases del instituto', ui: () => <PasesDelInstituto materiaId={57} ofertas={[oferta]} invitado volverA="/i/demo" />, boton: PASES_DEL_INSTITUTO.caja.entrar, vuelta: '/i/demo', conAntes: true },
  { donde: '/preparar', ui: () => <EntrarConGoogle codigo={null} hrefDeRespaldo="/sign-in" vuelta="/preparar" />, rol: 'link', boton: PREPARAR.entrar, vuelta: '/preparar', conAntes: true },
]

beforeEach(() => {
  vi.clearAllMocks()
  m.signIn.mockResolvedValue(undefined)
  m.getProviders.mockResolvedValue({ google: {} })
  m.sesion.actual = null
  sessionStorage.clear()
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

describe.each(pantallas)('L19-b · entrar con Google desde $donde', ({ ui, rol = 'button', boton, vuelta, conAntes }) => {
  const elBoton = () => screen.getByRole(rol, { name: new RegExp(`(${boton}|${INGRESO.abriendoGoogle})`) })
  const trabado = () => elBoton().getAttribute('aria-disabled') === 'true' || (elBoton() as HTMLButtonElement).disabled === true

  it('con red entra con la vuelta de siempre; lo de antes corre primero', async () => {
    render(ui())
    await userEvent.click(elBoton())
    await waitFor(() => expect(m.signIn).toHaveBeenCalledWith('google', { callbackUrl: vuelta }))
    if (conAntes) expect(m.guardarRol.mock.invocationCallOrder[0]).toBeLessThan(m.signIn.mock.invocationCallOrder[0])
  })

  it('sin red no sale de la app: avisa, no corre lo de antes y el botón vuelve', async () => {
    m.getProviders.mockRejectedValue(new TypeError('Failed to fetch'))
    render(ui())
    await userEvent.click(elBoton())
    expect((await screen.findByRole('alert')).textContent).toBe(PORTAL.errores.sinRed)
    expect(m.signIn).not.toHaveBeenCalled()
    expect(m.guardarRol).not.toHaveBeenCalled()
    expect(trabado()).toBe(false)
  })

  it('mientras abre lo dice, queda trabado y un segundo toque no vuelve a llamar', async () => {
    let contestar = (_: unknown) => {}
    m.getProviders.mockReturnValue(new Promise((r) => { contestar = r }))
    render(ui())
    const el = elBoton()
    fireEvent.click(el)
    fireEvent.click(el)
    expect(elBoton().textContent).toContain(INGRESO.abriendoGoogle)
    expect(trabado()).toBe(true)
    contestar({ google: {} })
    await waitFor(() => expect(m.signIn).toHaveBeenCalledTimes(1))
    expect(m.getProviders).toHaveBeenCalledTimes(1)
  })
})

describe('L19-b · «Ya tengo cuenta» vuelve al mismo paso', () => {
  it('lleva carrera y año, y ninguna otra clave', async () => {
    window.history.replaceState(null, '', '/i/demo?carrera=otras&anio=2&utm=x&callbackUrl=https://otro')
    render(<EntrarAlPortal abierto slug="demo" materia="Materia 1" alCerrar={() => {}} alEntrar={async () => null} />)
    await userEvent.click(screen.getByRole('button', { name: PORTAL.portada.yaTengoCuenta }))
    await waitFor(() => expect(m.signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/demo?carrera=otras&anio=2' }))
  })

  it('el aviso sin red no queda para la materia siguiente', async () => {
    m.getProviders.mockResolvedValue(null)
    const dialogo = (abierto: boolean) => <EntrarAlPortal abierto={abierto} slug="demo" materia="Materia 1" alCerrar={() => {}} alEntrar={async () => null} />
    const { rerender } = render(dialogo(true))
    await userEvent.click(screen.getByRole('button', { name: PORTAL.portada.yaTengoCuenta }))
    await screen.findByRole('alert')
    rerender(dialogo(false))
    rerender(dialogo(true))
    expect(screen.queryByText(PORTAL.errores.sinRed)).toBeNull()
  })
})

describe('L19-b · sumarse al curso', () => {
  it('si la sesión llega mientras abre, decide el rol con la de ahora', async () => {
    let contestar = (_: unknown) => {}
    m.getProviders.mockReturnValue(new Promise((r) => { contestar = r }))
    const { rerender } = render(sumarse())
    await userEvent.click(screen.getByRole('button', { name: CURSOS_INSTITUTO.sumarse.entrar }))
    m.sesion.actual = { user: { role: 'DOCENTE' } }
    rerender(sumarse())
    contestar({ google: {} })
    await waitFor(() => expect(m.signIn).toHaveBeenCalled())
    expect(m.olvidarRol).toHaveBeenCalledTimes(1)
    expect(m.guardarRol).not.toHaveBeenCalled()
  })

  it('la docente en su propio curso tiene salida: «Ver tus cursos»', () => {
    render(<SumarseAlCurso slug="demo" token={TOKEN} curso="Análisis I" docente="Ana Docente" instituto="Instituto Demo" estado="propio" />)
    expect(screen.getByRole('link', { name: 'Ver tus cursos' }).getAttribute('href')).toBe('/teacher/institucion/cursos')
  })
})

/** C405 · Si mientras se comprueba la conexión se cierra lo que se tocó, o se desmonta, no se va a Google. */
describe('L19-b · lo que se cerró no entra con Google', () => {
  let contestar = (_: unknown) => {}
  beforeEach(() => {
    m.getProviders.mockReturnValue(new Promise((r) => { contestar = r }))
  })
  const llegaLaRed = async () => {
    await act(async () => {
      contestar({ google: {} })
      await vaciarPromesas()
    })
    expect(m.signIn).not.toHaveBeenCalled()
    expect(m.guardarRol).not.toHaveBeenCalled()
  }
  const dialogo = (abierto: boolean) => <EntrarAlPortal abierto={abierto} slug="demo" materia="Materia 1" alCerrar={() => {}} alEntrar={async () => null} />
  const tocar = (name: string) => userEvent.click(screen.getByRole('button', { name }))

  it('mientras abre Google, «Entrar a Materia 1» queda deshabilitado; sin red, vuelve', async () => {
    render(dialogo(true))
    const enviar = () => screen.getByRole('button', { name: PORTAL.entrar.boton('Materia 1') }) as HTMLButtonElement
    expect(enviar().disabled).toBe(false)
    await tocar(PORTAL.portada.yaTengoCuenta)
    expect(enviar().disabled).toBe(true)
    await act(async () => {
      contestar(null)
      await vaciarPromesas()
    })
    expect(enviar().disabled).toBe(false)
  })

  it('el diálogo cerrado', async () => {
    const { rerender } = render(dialogo(true))
    await tocar(PORTAL.portada.yaTengoCuenta)
    rerender(dialogo(false))
    await llegaLaRed()
  })

  it('«Ahora no» en «Guardá tu materia»', async () => {
    render(<GuardarAlVolver slug="demo" />)
    await tocar(PORTAL_VUELTA.boton)
    await tocar(PORTAL_VUELTA.cerrar)
    await llegaLaRed()
  })

  it('el aviso de progreso cerrado', async () => {
    render(<GuardarProgreso />)
    await tocar(PORTAL_MATERIA.guardarBoton)
    await tocar(PORTAL_MATERIA.guardarCerrar)
    await llegaLaRed()
  })

  it.each([
    ['el diálogo', dialogo(true), PORTAL.portada.yaTengoCuenta],
    ['«Guardá tu materia»', <GuardarAlVolver key="v" slug="demo" />, PORTAL_VUELTA.boton],
    ['el aviso de progreso', <GuardarProgreso key="p" />, PORTAL_MATERIA.guardarBoton],
    ['el aviso del resultado', <AvisoDeAvanceEnElNavegador key="r" />, PORTAL_MATERIA.guardarBoton],
  ])('se desmonta %s', async (_, ui, boton) => {
    const { unmount } = render(ui)
    await tocar(boton)
    unmount()
    await llegaLaRed()
  })
})
