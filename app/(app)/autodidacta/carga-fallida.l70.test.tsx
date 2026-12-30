// @vitest-environment jsdom
/** L70-4 · Si la lista no carga, se puede reintentar y la pantalla conserva su título. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const pedirJson = vi.hoisted(() => vi.fn())
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))

import { AutodidactaCliente } from './autodidacta-cliente'
import { AUTODIDACTA as T, CARGA_FALLIDA } from '@/lib/textos'

afterEach(() => {
  cleanup()
  pedirJson.mockReset()
})

describe('Me preparo solo · la lista no carga', () => {
  it('dice qué no cargó, tiene h1 y «Reintentar» la vuelve a pedir', async () => {
    let falla = true
    pedirJson.mockImplementation(async (url: string) => {
      if (url !== '/api/autodidacta') return { error: 'x' }
      return falla ? { error: 'detalle técnico ficticio' } : { data: { disponible: true, materias: [], archivadas: [] } }
    })
    render(<AutodidactaCliente />)
    const boton = await screen.findByRole('button', { name: CARGA_FALLIDA.reintentar })
    expect(screen.getByRole('heading', { level: 1, name: T.titulo }).className).toContain('sr-only')
    expect(screen.getByText(CARGA_FALLIDA.titulo(T.queCargamosLaLista))).toBeTruthy()
    expect(document.body.textContent).not.toContain('detalle técnico ficticio')
    falla = false
    fireEvent.click(boton)
    expect(await screen.findByText(T.entradaDetalle)).toBeTruthy()
    expect(screen.queryByRole('button', { name: CARGA_FALLIDA.reintentar })).toBeNull()
  })
})
