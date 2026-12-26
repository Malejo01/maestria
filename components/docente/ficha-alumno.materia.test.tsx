// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FichaAlumno } from './ficha-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'
import { MANDAR_A_ALUMNOS } from '@/lib/textos'

/** EQC9.1 · Lo que encontró QA: «Funciones» floja en una materia y bien en la otra. La tarea sale de donde le fue mal. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
afterEach(cleanup)

const materias = [{ id: 1, nombre: 'Matemática' }, { id: 2, nombre: 'Física' }]

function dibujar(bienEnMate: number, bienEnFisica: number) {
  const inicial = {
    ficha: {
      userId: 'alu-1', nombre: 'Alumna de Prueba', contexto: '', sinCuenta: false, materias, ultimaVez: null,
      temas: [{
        tema: 'Funciones', correctas: bienEnMate + bienEnFisica, calificadas: 12, estado: 'flojo',
        porMateria: [{ materiaId: 1, correctas: bienEnMate, calificadas: 6 }, { materiaId: 2, correctas: bienEnFisica, calificadas: 6 }],
      }],
      intentos: [], errores: [], grupoParaMarcar: 11, tareaPendiente: null,
      poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
      temaQueMejoro: null,
    },
    hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z',
    mandar: {
      disponible: true, permitido: true,
      grupos: materias.map((m) => ({ classroomId: 10 + m.id, nombre: m.nombre, materiaId: m.id, materia: m.nombre })),
      tareas: materias.map((m) => ({ id: m.id, title: `Guardada de ${m.nombre}`, teacher_program_id: m.id, question_count: 5, status: 'saved', tipo: null, borrador: null })),
    },
  } as unknown as FichaInicial
  render(<FichaAlumno userId="alu-1" inicial={inicial} />)
}

describe.each([
  ['floja en Física', 6, 1, 2, 'Física'],
  ['floja en Matemática', 1, 6, 1, 'Matemática'],
])('EQC9.1 · %s', (_caso, mate, fisica, materiaId, nombre) => {
  it('arma y manda en esa materia', () => {
    dibujar(mate, fisica)
    const href = screen.getByRole('link', { name: MANDAR_A_ALUMNOS.ficha.armarNueva }).getAttribute('href') as string
    const consulta = new URLSearchParams(href.split('?')[1])
    expect(consulta.get('materia')).toBe(String(materiaId))
    expect(consulta.getAll('temas')).toEqual(['Funciones'])
    fireEvent.click(screen.getByRole('button', { name: MANDAR_A_ALUMNOS.ficha.boton }))
    expect(screen.getByRole('button', { name: nombre }).getAttribute('aria-pressed')).toBe('true')
  })
})
