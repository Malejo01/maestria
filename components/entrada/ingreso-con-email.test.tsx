// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IngresoConEmail } from './ingreso-con-email'
import { INGRESO } from '@/lib/textos'

const { signIn, getProviders } = vi.hoisted(() => ({ signIn: vi.fn(), getProviders: vi.fn() }))
vi.mock('next-auth/react', () => ({ signIn, getProviders }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  signIn.mockResolvedValue({ error: 'CredentialsSignin', code: 'codigo_incorrecto' })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function hastaElCodigo() {
  const user = userEvent.setup()
  render(<IngresoConEmail callbackUrl="/" alEntrar={() => {}} />)
  await user.click(screen.getByRole('button', { name: INGRESO.email.abrir }))
  await user.type(screen.getByLabelText(INGRESO.email.etiquetaEmail), 'a@x.com')
  await user.click(screen.getByRole('button', { name: INGRESO.email.pedirCodigo }))
  await user.type(await screen.findByLabelText(INGRESO.email.etiquetaCodigo), '123456')
  return user
}

describe('EQC8.5 · «Entrar» con el código, sin red', () => {
  it('no llama a signIn (que sacaría de la app): se queda en el paso, con lo escrito y el aviso', async () => {
    getProviders.mockResolvedValue(null)
    const user = await hastaElCodigo()
    await user.click(screen.getByRole('button', { name: INGRESO.email.entrar }))
    expect(await screen.findByText(INGRESO.email.sinConexion)).toBeTruthy()
    expect(signIn).not.toHaveBeenCalled()
    expect((screen.getByLabelText(INGRESO.email.etiquetaCodigo) as HTMLInputElement).value).toBe('123456')
    expect((screen.getByRole('button', { name: INGRESO.email.entrar }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('al volver la red, entra con el mismo código', async () => {
    getProviders.mockResolvedValueOnce(null).mockResolvedValue({ codigo: {} })
    const user = await hastaElCodigo()
    await user.click(screen.getByRole('button', { name: INGRESO.email.entrar }))
    await screen.findByText(INGRESO.email.sinConexion)
    await user.click(screen.getByRole('button', { name: INGRESO.email.entrar }))
    expect(signIn).toHaveBeenCalledTimes(1)
  })
})

describe('si falla el servidor y no el código', () => {
  it('no dice «código incorrecto»: avisa que el ingreso no anda y deja probar con el mismo', async () => {
    getProviders.mockResolvedValue({ codigo: {} })
    signIn.mockResolvedValue({ error: 'Configuration' })
    const user = await hastaElCodigo()
    await user.click(screen.getByRole('button', { name: INGRESO.email.entrar }))
    expect(await screen.findByText(INGRESO.errores.configuracion)).toBeTruthy()
    expect(screen.queryByText(INGRESO.email.incorrecto)).toBeNull()
    expect((screen.getByLabelText(INGRESO.email.etiquetaCodigo) as HTMLInputElement).value).toBe('123456')
    expect((screen.getByRole('button', { name: INGRESO.email.entrar }) as HTMLButtonElement).disabled).toBe(false)
  })
})
