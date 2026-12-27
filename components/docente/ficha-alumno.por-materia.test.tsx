// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { FichaAlumno } from './ficha-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const tema = (materia: string | undefined, estado: 'flojo' | 'dominado', correctas: number) => ({ tema: 'Funciones', ...(materia ? { materia } : {}), estado, correctas, calificadas: 10 })
const ficha = (temas: unknown[]) => ({
  ficha: {
    userId: 'alu-1', nombre: 'Ana', contexto: '', sinCuenta: false, materias: [{ id: 1, nombre: 'Matemática' }, { id: 2, nombre: 'Física' }],
    ultimaVez: null, temas, intentos: [], errores: [], grupoParaMarcar: 3, grupos: [3], tareaPendiente: null,
    poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
    temaQueMejoro: null,
  },
  hayLa051: false, grupos: [], ahora: '2026-12-27T10:00:00.000Z',
}) as unknown as FichaInicial

describe('EQD1.3 · la ficha dice de qué materia es cada tema', () => {
  it('con dos materias, el mismo tema se lee dos veces y cada uno con la suya', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    render(<FichaAlumno userId="alu-1" inicial={ficha([tema('Física', 'flojo', 1), tema('Matemática', 'dominado', 9)])} />)
    expect(screen.getAllByText('Funciones (Física)').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Funciones (Matemática)').length).toBeGreaterThan(0)
  })

  it('sin materia puesta, como antes', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    render(<FichaAlumno userId="alu-1" inicial={ficha([tema(undefined, 'flojo', 1)])} />)
    expect(screen.getAllByText('Funciones').length).toBeGreaterThan(0)
  })
})
