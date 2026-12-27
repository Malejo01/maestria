// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IngresoCliente } from '@/app/(entrada)/sign-in/[[...sign-in]]/ingreso-cliente'
import { Caparazon } from '@/components/caparazon/caparazon'
import { LinkDeGrupo } from './link-de-grupo'
import type { ResultadoVistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { GRUPO, INGRESO, INVITADO } from '@/lib/textos'

/** EQC8.5 · Sin red, `signIn('google')` navega a la página de error del navegador: se comprueba antes. */
const { signIn, getProviders } = vi.hoisted(() => ({ signIn: vi.fn(), getProviders: vi.fn() }))
vi.mock('next-auth/react', () => ({ signIn, getProviders, signOut: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/aulas',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const inicial = {
  ok: true,
  vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe' }, viewer: null, pendientes: [] },
} as unknown as ResultadoVistaDelGrupo
const invitado = { nombre: 'Ana', email: null, rol: 'ALUMNO' as const, esInvitado: true, esAdmin: false }

const pantallas = [
  { donde: 'el ingreso', dibujar: () => render(<IngresoCliente conEmail={false} />), boton: INGRESO.conGoogle, aviso: INGRESO.email.sinConexion, abriendo: INGRESO.abriendoGoogle },
  { donde: 'el link del grupo', dibujar: () => render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />), boton: GRUPO.yaTengoCuenta, aviso: GRUPO.sinConexion, abriendo: INGRESO.abriendoGoogle },
  { donde: 'el aviso de invitado', dibujar: () => render(<Caparazon quien={invitado}><p>x</p></Caparazon>), boton: INVITADO.crearCuenta, aviso: INGRESO.email.sinConexion, abriendo: INGRESO.abriendoGoogle },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe.each(pantallas)('EQC8.5 · entrar con Google desde $donde', ({ dibujar, boton, aviso, abriendo }) => {
  const elBoton = () => screen.getByRole('button', { name: new RegExp(`^(${boton}|${abriendo})`) }) as HTMLButtonElement

  it('sin red se queda donde está y avisa; con red, entra', async () => {
    getProviders.mockResolvedValueOnce(null).mockResolvedValue({ google: {} })
    const user = userEvent.setup()
    dibujar()
    await user.click(elBoton())
    expect(await screen.findByText(aviso)).toBeTruthy()
    expect(signIn).not.toHaveBeenCalled()
    expect(elBoton().disabled).toBe(false)
    await user.click(elBoton())
    // El aviso se va en el mismo toque: se mira antes de esperar a `signIn`.
    expect(screen.queryByText(aviso)).toBeNull()
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
  })

  it('el toque responde enseguida y no se puede repetir', async () => {
    let contestar = (_: unknown) => {}
    getProviders.mockReturnValue(new Promise((r) => { contestar = r }))
    const user = userEvent.setup()
    dibujar()
    await user.dblClick(elBoton())
    expect(elBoton().disabled).toBe(true)
    // EQC9.4: dice qué está haciendo, no solo se apaga.
    expect(elBoton().textContent).toContain(INGRESO.abriendoGoogle)
    contestar({ google: {} })
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1))
    expect(getProviders).toHaveBeenCalledTimes(1)
  })
})
