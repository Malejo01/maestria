// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { EntrarAlPortal } from './entrar-al-portal'
import { PORTAL } from '@/lib/textos'

vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function entrar(respuesta: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(respuesta))
  render(<EntrarAlPortal abierto slug="instituto-demo" materia="Materia 1" alCerrar={() => {}} alEntrar={async () => null} />)
  fireEvent.change(screen.getByLabelText(PORTAL.entrar.campo), { target: { value: 'Ana' } })
  fireEvent.click(screen.getByRole('button', { name: PORTAL.entrar.boton('Materia 1') }))
}

describe('L18-b · la entrada del portal', () => {
  it('si el fetch falla por la red, dice que no hay conexión', async () => {
    entrar(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await screen.findByText(PORTAL.errores.sinRed)).toBeTruthy()
  })

  it('un 500 sigue diciendo «No pudimos entrarte»', async () => {
    entrar(async () => new Response('{}', { status: 500 }))
    expect(await screen.findByText(PORTAL.errores.red)).toBeTruthy()
  })
})

describe('L19-a · el diálogo con la materia en camino', () => {
  it('después de un 200 sigue deshabilitado y dice «Abriendo…»; un segundo toque no vuelve a entrar', async () => {
    entrar(async () => new Response('{}', { status: 200 }))
    const boton = (await screen.findByRole('button', { name: PORTAL.portada.abriendo })) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    fireEvent.click(boton)
    fireEvent.submit(boton.closest('form')!)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
