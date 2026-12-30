// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signIn } from 'next-auth/react'
import { IngresoCliente } from './ingreso-cliente'
import { vieneDePreparar } from '@/lib/codigo-del-link'
import { INGRESO, INSTITUCION } from '@/lib/textos'

let busqueda = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(busqueda),
}))
vi.mock('@/lib/hay-conexion-para-entrar', () => ({ hayConexionParaEntrar: async () => true }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ status: 'unauthenticated' }) }))

afterEach(() => {
  cleanup()
  busqueda = ''
})

describe('/sign-in · AQ4', () => {
  it('con ?error= de Auth.js dice qué pasó con un texto claro, nunca el código crudo', () => {
    busqueda = 'rol=docente&error=OAuthAccountNotLinked'
    render(<IngresoCliente conEmail />)
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toBe(INGRESO.errores.cuentaDistinta)
    expect(aviso.textContent).not.toContain('OAuth')
  })

  it('un error desconocido cae en el texto general', () => {
    busqueda = 'error=Rarisimo'
    render(<IngresoCliente conEmail={false} />)
    expect(screen.getByRole('alert').textContent).toBe(INGRESO.errores.generico)
  })

  it('LS118d · el aviso ya viene dibujado: el foco pasa a él al montar, para que el lector de pantalla lo anuncie', () => {
    busqueda = 'rol=docente&error=OAuthAccountNotLinked'
    render(<IngresoCliente conEmail />)
    const aviso = screen.getByRole('alert')
    expect(aviso.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(aviso)
  })

  it('LS118d · sin error el foco no se mueve', () => {
    render(<IngresoCliente conEmail />)
    expect(document.activeElement).toBe(document.body)
  })

  it('sin error no hay aviso', () => {
    render(<IngresoCliente conEmail />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('el aviso legal está una sola vez en la tarjeta (el pie de la entrada se esconde si hay uno)', () => {
    render(<IngresoCliente conEmail />)
    expect(document.querySelectorAll('[data-aviso-legal]')).toHaveLength(1)
  })

  it('LS33 · el aviso legal deja 16 px (mt-4) para que su zona táctil no tape el botón de arriba', () => {
    render(<IngresoCliente conEmail />)
    expect(document.querySelector('[data-aviso-legal]')!.className).toContain('mt-4')
  })

  it('al abrir el camino del email, Google sigue arriba pero pasa a ser la alternativa', async () => {
    render(<IngresoCliente conEmail />)
    const google = screen.getByRole('button', { name: INGRESO.conGoogle })
    const clasePrincipal = google.className
    await userEvent.click(screen.getByRole('button', { name: INGRESO.email.abrir }))
    const googleAhora = screen.getByRole('button', { name: INGRESO.conGoogle })
    expect(googleAhora.className).not.toBe(clasePrincipal)
    // Sigue antes que el formulario del email en el orden del documento.
    const campo = screen.getByLabelText(INGRESO.email.etiquetaEmail)
    expect(googleAhora.compareDocumentPosition(campo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('EQC8.1 · con el código pedido, Google no está', () => {
  it('se oculta en el paso del código y vuelve al cambiar el email', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<IngresoCliente conEmail />)
    await userEvent.click(screen.getByRole('button', { name: INGRESO.email.abrir }))
    await userEvent.type(screen.getByLabelText(INGRESO.email.etiquetaEmail), 'a@x.com')
    await userEvent.click(screen.getByRole('button', { name: INGRESO.email.pedirCodigo }))
    await screen.findByLabelText(INGRESO.email.etiquetaCodigo)
    expect(screen.queryByRole('button', { name: INGRESO.conGoogle })).toBeNull()
    expect(screen.queryByText(INGRESO.email.separador)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: INGRESO.email.cambiarEmail }))
    expect(screen.getByRole('button', { name: INGRESO.conGoogle })).toBeTruthy()
    vi.unstubAllGlobals()
  })
})

describe('/sign-in · L37 (C516) la invitación a un instituto', () => {
  it('llegando desde el link de invitación, dice que te invitaron y con qué cuenta entrar', () => {
    busqueda = `callbackUrl=${encodeURIComponent('/teacher/institucion/unirse/abc')}`
    render(<IngresoCliente conEmail />)
    expect(screen.getByText(INSTITUCION.unirse.sinSesion)).toBeTruthy()
  })

  it('con otro destino, la bajada de siempre', () => {
    busqueda = 'callbackUrl=%2Fteacher'
    render(<IngresoCliente conEmail />)
    expect(screen.queryByText(INSTITUCION.unirse.sinSesion)).toBeNull()
  })
})

describe('EQF7 · «Armar mi plan» de la portada', () => {
  const entrar = async (query: string) => {
    busqueda = query
    window.localStorage.clear()
    vi.mocked(signIn).mockClear()
    render(<IngresoCliente conEmail={false} />)
    await userEvent.setup().click(screen.getByRole('button', { name: INGRESO.conGoogle }))
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
    return vieneDePreparar(window.localStorage)
  }
  it('quien va a prepararse solo tiene la bienvenida corta', async () => {
    expect(await entrar('rol=alumno&callbackUrl=%2Fautodidacta')).toBe(true)
  })
  it('un docente, u otro destino, la de siempre', async () => {
    expect(await entrar('rol=docente&callbackUrl=%2Fautodidacta')).toBe(false)
    cleanup()
    expect(await entrar('rol=alumno&callbackUrl=%2Faulas')).toBe(false)
  })
})
