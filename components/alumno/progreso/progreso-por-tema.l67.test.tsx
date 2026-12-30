// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'
import { useAppStore } from '@/lib/store'
import { ProgresoPorTema } from './progreso-por-tema'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: () => {} }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L67-2 · «Practicar esto», por su cuenta', () => {
  it('la materia, el tema, el año y el nivel llegan al modelo', async () => {
    useAppStore.setState({ userProfile: { nivel: 'Secundario', grado: '1er Año' } } as never)
    const temas = [{ materia: 'Geometría analítica', tema: 'La hipérbola', estado: 'a_reforzar', origen: { tareas: 1, practicas: 0, fechas: ['2026-12-01'] } }]
    const f = vi.fn(async (url: unknown) => new Response(JSON.stringify(String(url).includes('progreso') ? { temas } : { classrooms: [] }), { headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', f)
    render(<ProgresoPorTema />)
    fireEvent.click(await screen.findByRole('button', { name: 'Practicar esto' }))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Geometría analítica', 'La hipérbola', '1º Año', 'Secundario')
  })
})
