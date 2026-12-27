// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ProgresoPorTema } from './progreso-por-tema'
import { useAppStore } from '@/lib/store'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: () => {} }) }))

const temas = [{ materia: 'Matemática', tema: 'Fracciones', estado: 'a_reforzar', origen: { tareas: 1, practicas: 0, fechas: ['2026-12-01'] } }]
const grupo = { id: 1, status: 'open', programaPendiente: false, subjectName: 'Matemática', units: [{ topics: [{ id: 't1', name: 'Fracciones' }] }] }

function simular(opciones: { classrooms: unknown[]; quedan?: number; temas?: unknown[] }) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const cuerpo = url.includes('progreso') ? { temas: opciones.temas ?? temas } : url.includes('guest/practica') ? { invitado: true, quedan: opciones.quedan ?? 3, gruposApagados: [] } : { classrooms: opciones.classrooms }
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

  it('muestra 6 temas, «Ver todos los temas (N)» abre el resto y «Ver menos» lo vuelve a plegar (AZ6)', async () => {
    const muchos = Array.from({ length: 9 }, (_, i) => ({ materia: 'Lengua', tema: `Tema número ${i + 1}`, estado: 'regular', origen: { tareas: 2, practicas: 1, fechas: [] } }))
    simular({ classrooms: [], temas: muchos })
    render(<ProgresoPorTema invitado />)
    await screen.findByText('Tema número 1')
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    const ver = screen.getByRole('button', { name: 'Ver todos los temas (9)' })
    expect(ver.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(ver)
    expect(screen.getAllByRole('listitem')).toHaveLength(9)
    fireEvent.click(screen.getByRole('button', { name: 'Ver menos temas' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
  })

  it('sin notas ni porcentajes, y la procedencia en una línea chica sin selector', async () => {
    simular({ classrooms: [], temas: [{ materia: 'Lengua', tema: 'Clases de palabras', estado: 'a_reforzar', origen: { tareas: 3, practicas: 1, fechas: ['2026-12-01'] } }] })
    const { container } = render(<ProgresoPorTema invitado />)
    await screen.findByText('Clases de palabras')
    expect(screen.getByText('Viene de 3 tareas y tu práctica')).toBeTruthy()
    expect(container.textContent).not.toMatch(/\d+[.,]\d|%/)
    // El estado es un rótulo: ningún botón lleva su nombre.
    expect(screen.queryByRole('button', { name: /A reforzar/ })).toBeNull()
  })
})

describe('LS47 · «Por tema» vacío', () => {
  it('«Ir a mis tareas» es el botón principal (una sola acción para empezar), no el secundario', async () => {
    simular({ classrooms: [grupo], temas: [] })
    render(<ProgresoPorTema invitado />)
    const accion = await screen.findByRole('link', { name: 'Ir a mis tareas' })
    expect(accion.getAttribute('href')).toBe('/aulas')
    // El principal del sistema lleva el fondo de acción; el secundario, borde sobre tarjeta.
    expect(accion.className).toContain('bg-accion')
    expect(accion.className).not.toContain('bg-superficie-tarjeta')
  })
})

describe('ProgresoPorTema · LS95c · sesión vencida', () => {
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<ProgresoPorTema />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('EQD5.3 · un 401 sesion_vencida no pinta CargaFallida ni queda cargando: dice que no pudo leer el progreso', async () => {
    const avisada = simularSesionVencida()
    render(<ProgresoPorTema />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.getByText('Tu sesión venció, así que no pudimos leer tu progreso.')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('EQC9.1 · el tema se practica en su materia', () => {
  it('con el mismo tema en otra materia, el invitado no ve «Practicar»', async () => {
    // El de la materia del tema (mismo nombre) no lo tiene en su temario; el de Biología, sí.
    simular({ classrooms: [{ ...grupo, subjectName: 'Biología' }, { ...grupo, id: 99, units: [], unidadesDePractica: [] }] })
    render(<ProgresoPorTema invitado />)
    await screen.findByText('Fracciones')
    expect(screen.queryByRole('button', { name: /Practicar/ })).toBeNull()
  })
})

describe('EQC15.3 · «Practicar» usa el grupo del intento', () => {
  it('si ya no está en ese grupo, practica en el que tiene ahora', async () => {
    simular({ classrooms: [grupo], temas: [{ ...temas[0], grupoId: 9 }] })
    render(<ProgresoPorTema />)
    expect(await screen.findByRole('button', { name: /Practicar Fracciones/ })).toBeTruthy()
  })

  it('si ese grupo cerró, con cuenta practica por su cuenta y no en otro grupo con el mismo tema', async () => {
    useAppStore.setState({ userProfile: { nivel: 'Secundario', grado: '1er Año' } } as never)
    simular({ classrooms: [grupo, { ...grupo, id: 9, status: 'closed' }], temas: [{ ...temas[0], grupoId: 9 }] })
    render(<ProgresoPorTema />)
    expect(await screen.findByRole('button', { name: 'Practicar esto' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Practicar Fracciones/ })).toBeNull()
  })
})
