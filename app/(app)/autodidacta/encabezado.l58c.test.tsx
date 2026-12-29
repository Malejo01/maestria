// @vitest-environment jsdom
/** L58 · C695: con materias el encabezado invita a seguir; «Subí el programa» queda en «Agregar otra materia». Datos ficticios. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => null }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))

import { AutodidactaCliente, type AutodidactaInicial } from './autodidacta-cliente'
import { AUTODIDACTA } from '@/lib/textos'

const SEGUIR = 'Seguí con tu plan hasta el día del examen.'
const materia = { id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function pantalla(materias: unknown[], puedeAgregar = true) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ materias: [] }) })))
  render(<AutodidactaCliente inicial={{ estado: { disponible: true, materias, archivadas: [] }, resumen: [], puedeAgregar } as unknown as AutodidactaInicial} />)
  return document.querySelector('header')!.textContent
}

describe('C695', () => {
  it('con materias, el encabezado invita a seguir y la frase de subir aparece al agregar otra', () => {
    expect(pantalla([materia])).toContain(SEGUIR)
    expect(screen.queryByText(AUTODIDACTA.entradaDetalle)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.lista.agregarOtra }))
    expect(screen.getByText(AUTODIDACTA.entradaDetalle)).toBeTruthy()
  })

  it('con el tope lleno también invita a seguir', () => {
    expect(pantalla([materia], false)).toContain(SEGUIR)
  })

  it('sin materias, como antes, una sola vez', () => {
    const encabezado = pantalla([])
    expect(encabezado).toContain(AUTODIDACTA.entradaDetalle)
    expect(encabezado).not.toContain(SEGUIR)
    expect(screen.getAllByText(AUTODIDACTA.entradaDetalle)).toHaveLength(1)
  })
})
