// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { FichaAlumno } from './ficha-alumno'
import { FICHA_VACIA } from '@/lib/fichas'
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

describe('EQD1.4 · un diagnóstico sin su cuestionario, en la planilla de la ficha', () => {
  it('dice «Diagnóstico», no «Práctica libre»', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    const intento = { id: 1, tarea: null, tareaId: null, materia: 'Matemática', temas: ['Funciones'], correctas: 3, calificadas: 5, sinCalificar: 0, completadoEl: '2026-12-01T12:00:00.000Z', deTarea: false, diagnostico: true, asignacionId: null, pistas: null }
    const inicial = {
      ficha: {
        userId: 'alu-1', nombre: 'Alumna', contexto: '', sinCuenta: false, materias: [{ id: 100, nombre: 'Matemática' }],
        ultimaVez: null, temas: [], intentos: [intento], errores: [], grupoParaMarcar: 9, tareaPendiente: null,
        poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 1 } },
        temaQueMejoro: null,
      },
      hayLa051: true,
      grupos: [{ classroomId: 9, materiaId: 100, materia: 'Matemática', preparacion: null }],
      pedagogica: { disponible: true, nombre: 'Alumna', origen: 'ficha', materias: [], grupo: null, ficha: { ...FICHA_VACIA } },
      ahora: '2026-12-08T10:00:00.000Z',
    } as unknown as FichaInicial
    render(<FichaAlumno userId="alu-1" inicial={inicial} />)
    const tabla = screen.getAllByRole('table', { hidden: true }).find((t) => t.textContent?.includes('3'))!
    expect(tabla.textContent).toContain('Diagnóstico')
    expect(tabla.textContent).not.toContain('Práctica libre')
  })
})
