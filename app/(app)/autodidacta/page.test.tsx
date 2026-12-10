// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** BK7 · El enlace «Tengo un código de mi profe» al pie de la lista: para el alumno, no para el docente en vista previa. */
const sesion = vi.hoisted(() => ({ rol: 'ALUMNO' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: sesion.rol } }, status: 'authenticated' }) }))
vi.mock('@/components/autodidacta/lo-leido', () => ({ LoLeido: () => null }))

import Pagina from './page'

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ disponible: true, mayorDeEdad: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] }),
    })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/autodidacta · «Tengo un código de mi profe»', () => {
  it('un alumno lo ve y lleva al campo del código', async () => {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    const enlace = await screen.findByRole('link', { name: 'Tengo un código de mi profe' })
    expect(enlace.getAttribute('href')).toBe('/aulas?codigo=1#join-code')
  })
  it('un docente en vista previa no lo ve', async () => {
    sesion.rol = 'DOCENTE'
    render(<Pagina />)
    await screen.findByText('Historia')
    expect(screen.queryByRole('link', { name: 'Tengo un código de mi profe' })).toBeNull()
  })
})
