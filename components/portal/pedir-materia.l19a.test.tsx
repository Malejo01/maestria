// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PedirMateria } from './pedir-materia'
import { PEDIR_MATERIA as T, PORTAL } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Completa el formulario sin haber entrado (primero `/entrar`, después `/pedir-materia`) y lo manda. */
async function enviar(responder: (url: string) => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(responder))
  const user = userEvent.setup()
  render(<PedirMateria slug="instituto-demo" instituto="Instituto Demo" carreras={[]} anioInicial={2} carreraInicial="" yaEntro={false} />)
  await user.type(screen.getByLabelText(T.tuNombre), 'Ana')
  await user.type(screen.getByLabelText(T.nombre), 'Lengua (ficticia)')
  await user.upload(screen.getByLabelText(T.programa), new File(['%PDF-1.4 ficticio'], 'programa.pdf', { type: 'application/pdf' }))
  await user.click(screen.getByRole('button', { name: T.enviar }))
  return (await screen.findByRole('alert')).textContent
}

const respuesta = (status: number, cuerpo?: unknown) => new Response(cuerpo === undefined ? '' : JSON.stringify(cuerpo), { status })

describe('PedirMateria · L19-a · el error se dice bien', () => {
  it('un 429 de la entrada muestra el texto del servidor, no «ya pediste 3»', async () => {
    expect(await enviar(async () => respuesta(429, { error: 'Texto del servidor.' }))).toBe('Texto del servidor.')
  })

  it('un 429 de la entrada sin texto muestra el tope de entradas', async () => {
    expect(await enviar(async () => respuesta(429))).toBe(PORTAL.errores.tope)
  })

  it('un 429 del pedido sigue diciendo que ya pediste 3', async () => {
    const texto = await enviar(async (url) => (url.endsWith('/entrar') ? respuesta(200, { ok: true }) : respuesta(429, { error: T.errores.topeInvitado })))
    expect(texto).toBe(T.errores.topeInvitado)
  })

  it('sin red dice que no hay conexión', async () => {
    const texto = await enviar(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(texto).toBe(PORTAL.errores.sinRed)
    expect(T.errores.sinRed).toBe(PORTAL.errores.sinRed)
  })
})
