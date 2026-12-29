// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PedirMateria } from './pedir-materia'
import { PEDIR_MATERIA as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const dibujar = (o: { yaEntro?: boolean; carreras?: string[]; anioInicial?: number | null } = {}) => {
  const pedido = vi.fn()
  vi.stubGlobal('fetch', pedido)
  render(<PedirMateria slug="instituto-demo" instituto="Instituto Demo" carreras={o.carreras ?? []} anioInicial={o.anioInicial ?? null} carreraInicial="" yaEntro={o.yaEntro ?? false} conAviso />)
  return { user: userEvent.setup(), pedido, mandar: () => screen.getByRole('button', { name: T.enviar }) }
}
const conFoco = (el: () => HTMLElement) => waitFor(() => expect(document.activeElement).toBe(el()))
const programa = () => new File(['%PDF-1.4 ficticio'], 'programa.pdf', { type: 'application/pdf' })

describe('PedirMateria · L20-d · el foco va al primer campo que falla', () => {
  it('con todo vacío y sin haber entrado: tu nombre', async () => {
    const { user, mandar, pedido } = dibujar()
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.tuNombre))
    expect(pedido).not.toHaveBeenCalled()
  })

  it('ya adentro: el nombre de la materia', async () => {
    const { user, mandar } = dibujar({ yaEntro: true })
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.nombre))
  })

  it('sigue el orden del formulario: año, carrera, programa y email', async () => {
    const { user, mandar } = dibujar({ yaEntro: true, carreras: ['Carrera A', 'Carrera B'] })
    await user.type(screen.getByLabelText(T.email), 'sin-arroba')
    await user.type(screen.getByLabelText(T.nombre), 'Lengua (ficticia)')
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.anio))
    await user.selectOptions(screen.getByLabelText(T.anio), '2')
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.carrera))
    await user.selectOptions(screen.getByLabelText(T.carrera), 'Carrera A')
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.programa))
    await user.upload(screen.getByLabelText(T.programa), programa())
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.email))
  })

  it('mandar dos veces con el mismo error vuelve a llevar el foco al campo', async () => {
    const { user, mandar } = dibujar({ yaEntro: true })
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.nombre))
    await user.click(mandar())
    await conFoco(() => screen.getByLabelText(T.nombre))
  })

  it('elegir un archivo que no sirve no mueve el foco', async () => {
    const { user } = dibujar({ yaEntro: true })
    const email = screen.getByLabelText(T.email)
    await user.upload(screen.getByLabelText(T.programa), new File(['x'], 'foto.pdf', { type: 'application/pdf' }))
    email.focus()
    await waitFor(() => expect(document.activeElement).toBe(email))
  })
})
