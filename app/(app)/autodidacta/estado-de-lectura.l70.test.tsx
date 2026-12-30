// @vitest-environment jsdom
/** L70-3 · «Leyendo…» y lo que se leyó se anuncian en una región de estado que ya está montada. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
vi.mock('@/components/autodidacta/archivo-del-programa', () => ({
  ArchivoDelPrograma: ({ onElegido }: { onElegido: (f: File) => void }) => (
    <button type="button" onClick={() => onElegido(new File(['x'], 'Antropologia.pdf', { type: 'application/pdf' }))}>
      Elegir programa de prueba
    </button>
  ),
}))

import { AutodidactaCliente } from './autodidacta-cliente'
import { AUTODIDACTA as T } from '@/lib/textos'

let responder: () => void
beforeEach(() => {
  const lectura = new Promise<void>((r) => (responder = r))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/curriculum/parse-program') await lectura
      return {
        ok: true,
        status: 200,
        json: async () =>
          url === '/api/curriculum/parse-program'
            ? { units: [{ name: 'Unidad A', topics: [{ name: 'Uno' }, { name: 'Dos' }] }], extractionMethod: 'ai' }
            : { disponible: true, materias: [], archivadas: [] },
      }
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Me preparo solo · estado de la lectura del programa', () => {
  it('la región está antes de elegir y después contiene «Leyendo…» y el resultado', async () => {
    render(<AutodidactaCliente />)
    const boton = await screen.findByRole('button', { name: 'Elegir programa de prueba' })
    const region = () => document.querySelector<HTMLElement>('[data-estado-de-lectura]')!
    expect(region()?.getAttribute('role')).toBe('status')
    expect(region().className).toContain('empty:sr-only')
    expect(region().childNodes.length).toBe(0)
    const antes = region()
    fireEvent.click(boton)
    await waitFor(() => expect(antes.textContent).toContain(T.leyendo))
    responder()
    await waitFor(() => expect(antes.textContent).toContain(T.temasLeidos(1, 2)))
  })
})
