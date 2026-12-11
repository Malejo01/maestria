// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** BK7 · El enlace «Tengo un código de mi profe» al pie de la lista: para el alumno, no para el docente en vista previa. */
const sesion = vi.hoisted(() => ({ rol: 'ALUMNO' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: sesion.rol } }, status: 'authenticated' }) }))
vi.mock('@/components/autodidacta/lo-leido', () => ({ LoLeido: () => null }))

import Pagina from './page'

let estadoDeLaLista: Record<string, unknown>
beforeEach(() => {
  estadoDeLaLista = { disponible: true, mayorDeEdad: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => estadoDeLaLista,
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

describe('/autodidacta · BO2 · sin declaración de mayor de 18 al entrar', () => {
  it('sin mayor_de_18_el se ve la lista y el formulario, no «Antes de empezar» ni «mayores de 18»', async () => {
    estadoDeLaLista = { disponible: true, mayorDeEdad: false, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] }
    render(<Pagina />)
    expect(await screen.findByText('Historia')).toBeTruthy()
    expect(screen.queryByText(/Antes de empezar/)).toBeNull()
    expect(screen.queryByText(/mayores? de 18/i)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})

describe('/autodidacta · BK5c', () => {
  it('con todas aprobadas y ninguna activa: «Tus materias aprobadas están más abajo», sin «Todavía no subiste…»', async () => {
    estadoDeLaLista = { ...estadoDeLaLista, materias: [], archivadas: [{ id: 9, nombre: 'Álgebra' }] }
    render(<Pagina />)
    expect(await screen.findByText('Tus materias aprobadas están más abajo.')).toBeTruthy()
    expect(screen.queryByText(/Todavía no subiste/)).toBeNull()
  })
  it('la pantalla vacía: el botón lleva al formulario y le da el foco', async () => {
    estadoDeLaLista = { ...estadoDeLaLista, materias: [], archivadas: [] }
    Element.prototype.scrollIntoView = vi.fn()
    render(<Pagina />)
    const boton = await screen.findByRole('link', { name: /Subir mi primera materia/ })
    fireEvent.click(boton)
    expect(document.activeElement?.closest('form')?.querySelector('#nueva-materia')).not.toBeNull()
  })
  it('con la fecha pasada, la lista dice cuándo fue', async () => {
    estadoDeLaLista = { ...estadoDeLaLista, materias: [{ id: 1, nombre: 'Historia', fechaExamen: '2020-03-04', temas: 3 }] }
    render(<Pagina />)
    expect(await screen.findByText(/El examen fue el 4\/3\/2020/)).toBeTruthy()
    expect(screen.queryByText(/El examen es hoy/)).toBeNull()
  })
})
