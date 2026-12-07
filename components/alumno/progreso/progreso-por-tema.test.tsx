// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ProgresoPorTema } from './progreso-por-tema'
import { useAppStore } from '@/lib/store'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: () => {} }) }))

const temas = [{ materia: 'Matemática', tema: 'Fracciones', estado: 'a_reforzar', origen: { tareas: 1, practicas: 0, fechas: ['2026-12-01'] } }]
const grupo = { id: 1, status: 'open', programaPendiente: false, subjectName: 'Matemática', units: [{ topics: [{ id: 't1', name: 'Fracciones' }] }] }

function simular(opciones: { classrooms: unknown[]; quedan?: number }) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const cuerpo = url.includes('progreso') ? { temas } : url.includes('guest/practica') ? { invitado: true, quedan: opciones.quedan ?? 3, gruposApagados: [] } : { classrooms: opciones.classrooms }
    return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
}

beforeEach(() => vi.unstubAllGlobals())
afterEach(cleanup)

describe('AZ2 · progreso por tema, para el invitado', () => {
  it('muestra el estado sin nota y practica con el grupo', async () => {
    simular({ classrooms: [grupo] })
    render(<ProgresoPorTema invitado />)
    expect(await screen.findByText('Fracciones')).toBeTruthy()
    expect(screen.getAllByText('A reforzar').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Practicar/ })).toBeTruthy()
  })

  it('sin cupo o sin grupo con ese tema, el invitado no ve «Practicar»', async () => {
    simular({ classrooms: [grupo], quedan: 0 })
    render(<ProgresoPorTema invitado />)
    await screen.findByText('Fracciones')
    expect(screen.queryByRole('button', { name: /Practicar/ })).toBeNull()
    cleanup()
    simular({ classrooms: [] })
    render(<ProgresoPorTema invitado />)
    await screen.findByText('Fracciones')
    expect(screen.queryByRole('button', { name: /Practicar/ })).toBeNull()
  })

  it('con cuenta y sin perfil, no se inventa un nivel: no hay botón', async () => {
    useAppStore.setState({ userProfile: null } as never)
    simular({ classrooms: [] })
    render(<ProgresoPorTema />)
    await screen.findByText('Fracciones')
    expect(screen.queryByRole('button', { name: 'Practicar esto' })).toBeNull()
  })

  it('con cuenta, perfil y sin grupo, practica por su cuenta', async () => {
    useAppStore.setState({ userProfile: { nivel: 'Secundario', grado: '1er Año' } } as never)
    simular({ classrooms: [] })
    render(<ProgresoPorTema />)
    expect(await screen.findByRole('button', { name: 'Practicar esto' })).toBeTruthy()
  })
})
