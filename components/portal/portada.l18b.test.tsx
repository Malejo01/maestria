// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Portada } from './portada'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PORTAL } from '@/lib/textos'

vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const portal: PortalDeInstituto = {
  id: 1,
  slug: 'instituto-demo',
  nombre: 'Instituto Demo',
  descripcion: '',
  materias: 1,
  carreras: [{ nombre: 'Carrera', anios: [{ anio: 1, materias: [{ slug: 'materia-1', nombre: 'Materia 1', unidades: 1, temas: 2 }] }] }],
}

/** Quien ya entró y toca una materia va directo a armarla. */
async function tocar(respuesta: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(respuesta))
  render(<Portada portal={portal} quien={{ nombre: 'Ana', esInvitado: true }} />)
  fireEvent.click(await screen.findByRole('button', { name: /Materia 1/ }))
}

describe('L18-b · armar la materia desde la portada', () => {
  it('si el fetch falla por la red, dice que no hay conexión', async () => {
    await tocar(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await screen.findByText(PORTAL.errores.sinRed)).toBeTruthy()
  })

  it('un 500 sin mensaje dice que no se pudo armar (L19-a, C400)', async () => {
    await tocar(async () => new Response('{}', { status: 500 }))
    expect(await screen.findByText(PORTAL.errores.noSePudo)).toBeTruthy()
  })
})
