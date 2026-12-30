// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** ux67 · A 390, si falla la lectura del programa el aviso va junto a «Elegir el programa», no debajo de «Crear mi materia». */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
vi.mock('@/components/autodidacta/archivo-del-programa', () => ({
  ArchivoDelPrograma: ({ onElegido }: { onElegido: (f: File) => void }) => (
    <button type="button" onClick={() => onElegido(new File(['x'], 'foto.png', { type: 'image/png' }))}>
      Elegir programa de prueba
    </button>
  ),
}))

import { AutodidactaCliente } from './autodidacta-cliente'
import { AUTODIDACTA as T } from '@/lib/textos'

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url === '/api/curriculum/parse-program'
        ? { ok: false, status: 422, json: async () => ({ error: 'No pudimos leer ese archivo.' }) }
        : { ok: true, status: 200, json: async () => ({ disponible: true, materias: [], archivadas: [] }) },
    ),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ux67 · el aviso de lectura', () => {
  it('se anuncia y va antes de «Escribir los temas»', async () => {
    render(<AutodidactaCliente />)
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir programa de prueba' }))
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain('No pudimos leer ese archivo.')
    const escribir = screen.getByRole('button', { name: T.escribirTemas.boton })
    expect(aviso.compareDocumentPosition(escribir) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })
})
